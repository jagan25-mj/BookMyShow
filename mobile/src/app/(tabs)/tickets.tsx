import { LinearGradient } from 'expo-linear-gradient';
import { Link, router } from 'expo-router';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Notice, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { dateTimeLabel } from '@/lib/format';
import { syncedLabel, usableTickets } from '@/lib/offline-tickets';
import { C, R, S, hsl } from '@/lib/theme';
import { useTickets } from '@/lib/tickets';

export default function Tickets() {
  const { user } = useAuth();
  const { saved, syncing, error, sync } = useTickets();

  if (!user) {
    return (
      <SafeAreaView edges={['top']} style={{ flex: 1, padding: S.xl, justifyContent: 'center', gap: S.lg }}>
        <T variant="title">Your tickets live here</T>
        <T style={{ color: C.muted }}>Sign in to see your bookings. Tickets are saved on the phone, so they open at the gate even without a signal.</T>
        <Button title="Sign in" onPress={() => router.push('/sign-in')} />
      </SafeAreaView>
    );
  }
  const list = saved?.bookings ?? [];
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.paper }}>
      <FlatList
        data={list}
        keyExtractor={(b) => b.ref}
        contentContainerStyle={{ padding: S.lg, gap: S.md }}
        refreshControl={<RefreshControl refreshing={syncing} onRefresh={sync} tintColor={C.brand} />}
        ListHeaderComponent={
          <View style={{ gap: S.sm, marginBottom: S.sm }}>
            <T variant="title">Tickets</T>
            <T variant="small">{syncing ? 'Syncing…' : syncedLabel(saved?.syncedAt ?? null)} · Saved on this phone for offline use</T>
            {error && <Notice text={error} />}
          </View>
        }
        ListEmptyComponent={
          saved ? (
            <View style={{ gap: S.md, marginTop: S.xl }}>
              <T style={{ color: C.muted }}>No upcoming bookings. Find a film, match or concert and pick your seats in 3D.</T>
              <Button title="Browse what's on" kind="ghost" onPress={() => router.navigate('/')} />
            </View>
          ) : undefined
        }
        renderItem={({ item: b }) => {
          const n = usableTickets(b).length;
          return (
            <Link href={{ pathname: '/booking/[ref]', params: { ref: b.ref } }} asChild>
              <Pressable accessibilityRole="link" testID="booking-row" style={{ borderRadius: R.lg, overflow: 'hidden', backgroundColor: C.card, borderWidth: 1, borderColor: C.line }}>
                <LinearGradient colors={[C.ink, hsl(b.hero_hue, 55, 26)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: S.lg }}>
                  <T variant="eyebrow" style={{ color: 'rgba(255,255,255,.7)' }}>{b.ref}</T>
                  <T style={{ color: C.white, fontWeight: '800', fontSize: 18, marginTop: 4 }} numberOfLines={2}>{b.title}</T>
                </LinearGradient>
                <View style={{ padding: S.md, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ flex: 1 }}>
                    <T style={{ fontWeight: '600' }}>{dateTimeLabel(b.starts_at)}</T>
                    <T variant="small" numberOfLines={1}>{b.venue_name}, {b.city}</T>
                  </View>
                  <T style={{ fontWeight: '700', color: b.status === 'cancelled' ? C.bad : C.brand }}>
                    {b.status === 'cancelled' ? 'Cancelled' : `${n} ticket${n === 1 ? '' : 's'} ›`}
                  </T>
                </View>
              </Pressable>
            </Link>
          );
        }}
      />
    </SafeAreaView>
  );
}
