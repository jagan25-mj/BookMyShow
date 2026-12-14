import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, RefreshControl, ScrollView, View } from 'react-native';
import { TicketCard } from '@/components/TicketCard';
import { Button, Card, ErrorState, Loading, Notice, T } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { API_URL } from '@/lib/config';
import { dateTimeLabel, rupees } from '@/lib/format';
import { syncedLabel } from '@/lib/offline-tickets';
import { C, S } from '@/lib/theme';
import { useTickets } from '@/lib/tickets';
import { useAsync } from '@/lib/use-async';
import type { BookingDetail } from '@/lib/types';

export default function Booking() {
  const { ref, new: fresh } = useLocalSearchParams<{ ref: string; new?: string }>();
  const { user } = useAuth();
  const tickets = useTickets();
  const saved = tickets.find(ref);
  const [cancelling, setCancelling] = useState(false);
  const [now] = useState(() => Date.now());
  const remember = tickets.remember;
  // The server's copy when online; the one saved on the phone otherwise.
  const live = useAsync<BookingDetail | null>(
    () =>
      user
        ? api.booking(ref).then(async ({ booking: b }) => {
            if (new Date(b.starts_at).getTime() > Date.now() - 12 * 3600_000) await remember(b);
            return b;
          })
        : Promise.resolve(null),
    [ref, user?.id],
    'Could not load this booking.',
  );
  const booking = live.data ?? saved ?? null;
  const offline = live.offline;
  const error = live.offline ? null : live.error;
  const load = live.reload;

  const cancel = () =>
    Alert.alert('Cancel this booking?', 'Your tickets stop working at once. Any payment is refunded as the refund policy says.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Cancel booking',
        style: 'destructive',
        onPress: async () => {
          setCancelling(true);
          try {
            await api.cancel(ref);
            load();
            void tickets.sync();
          } catch (e) {
            Alert.alert('Could not cancel', e instanceof ApiError ? e.message : 'Please try again.');
          } finally {
            setCancelling(false);
          }
        },
      },
    ]);

  if (!user) return <ErrorState message="Sign in to see your tickets." onRetry={() => router.push('/sign-in')} />;
  if (!booking && error) return <ErrorState message={error} onRetry={load} />;
  if (!booking) return offline ? <ErrorState message="You're offline and this booking isn't saved on this phone." onRetry={load} /> : <Loading />;

  const b = booking;
  const isMovie = b.category_slug === 'movies';
  const cancelled = b.status === 'cancelled';
  const cancellable = b.cancellable ?? (b.status === 'confirmed' && new Date(b.starts_at).getTime() - now > 24 * 3600_000);
  return (
    <ScrollView
      contentContainerStyle={{ padding: S.lg, gap: S.lg, paddingBottom: S.xxl }}
      refreshControl={<RefreshControl refreshing={live.reloading} onRefresh={load} tintColor={C.brand} />}>
      <Stack.Screen options={{ title: b.ref }} />
      {fresh === '1' && b.status === 'confirmed' && (
        <View style={{ backgroundColor: C.ok, borderRadius: 16, padding: S.lg }} accessibilityRole="alert">
          <T variant="title" style={{ color: C.white }}>You're booked!</T>
          <T style={{ color: 'rgba(255,255,255,.9)' }}>Your tickets are saved on this phone and open without a signal. Show each QR code at the entrance.</T>
        </View>
      )}
      {offline && <Notice text={`Offline: showing the copy saved on this phone. ${syncedLabel(tickets.saved?.syncedAt ?? null)}.`} />}
      <View>
        <T variant="eyebrow">Booking {b.ref}</T>
        <T variant="title" style={{ marginTop: 4 }}>{b.title}</T>
        <T style={{ color: C.muted, marginTop: 2 }}>{dateTimeLabel(b.starts_at)} · {b.venue_name}, {b.city}{isMovie && b.format ? ` · ${b.format} · ${b.language}` : ''}</T>
      </View>
      {cancelled && (
        <Notice tone="error" text={`This booking was cancelled. Its tickets no longer work.${b.refund_paise > 0 ? ` A refund of ${rupees(b.refund_paise)} is on its way (5 to 7 working days).` : b.payment === 'paid' ? ' Your refund is being processed.' : ''}`} />
      )}

      {b.tickets.map((t, i) => (
        <TicketCard key={t.code} ticket={t} index={i} count={b.tickets.length} isMovie={isMovie} bookingVoid={cancelled} />
      ))}

      <Card style={{ gap: 4 }}>
        <T variant="heading">Payment</T>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T>Tickets</T><T>{rupees(b.seats_paise)}</T></View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T variant="small">Convenience fee</T><T variant="small">{rupees(b.fees_paise)}</T></View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T variant="small">GST on fee</T><T variant="small">{rupees(b.tax_paise)}</T></View>
        {b.discount_paise > 0 && <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T style={{ color: C.ok }}>Offer {b.promo_code}</T><T style={{ color: C.ok }}>−{rupees(b.discount_paise)}</T></View>}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: C.line, paddingTop: 6, marginTop: 4 }}>
          <T variant="heading">Total</T><T variant="heading">{rupees(b.total_paise)}</T>
        </View>
        <T variant="small">{b.payment === 'paid' ? 'Paid online' : b.payment === 'refunded' ? 'Refunded' : 'No payment taken'}</T>
      </Card>

      {b.status === 'confirmed' && (
        <Button title="Add to calendar" kind="ghost" onPress={() => Linking.openURL(`${API_URL}/api/events/${b.event_id}/calendar`)} />
      )}
      {cancellable && !offline && <Button title="Cancel booking" kind="danger" busy={cancelling} onPress={cancel} />}
      {b.status === 'confirmed' && !cancellable && <T variant="small" style={{ textAlign: 'center' }}>Bookings can be cancelled up to 24 hours before the start.</T>}
    </ScrollView>
  );
}
