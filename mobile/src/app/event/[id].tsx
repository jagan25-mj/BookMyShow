import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, Share, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, ErrorState, Loading, T } from '@/components/ui';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/use-async';
import { dateTimeLabel, rupees, runtime } from '@/lib/format';
import { C, S, hsl } from '@/lib/theme';
import type { EventResponse } from '@/lib/types';

export default function Event() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, reload } = useAsync<EventResponse>(() => api.event(id), [id], 'Could not load this event.');

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const e = data.event;
  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: e.title }} />
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <LinearGradient colors={[C.ink, hsl(e.hero_hue, 55, 22)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ padding: S.xl, paddingTop: S.xxl }}>
          <T variant="eyebrow" style={{ color: 'rgba(255,255,255,.7)' }}>{e.category}</T>
          <T variant="display" style={{ color: C.white, marginTop: S.sm }}>{e.title}</T>
          {e.tagline ? <T style={{ color: 'rgba(255,255,255,.8)', marginTop: S.sm }}>{e.tagline}</T> : null}
          <T style={{ color: C.white, fontWeight: '700', marginTop: S.lg }}>{dateTimeLabel(e.starts_at)}</T>
          <T style={{ color: 'rgba(255,255,255,.8)' }}>{e.venue_name}, {e.city}</T>
        </LinearGradient>

        <View style={{ padding: S.lg, gap: S.md }}>
          {e.description ? <T>{e.description}</T> : null}
          {e.source === 'fixture' ? (
            <T variant="small" style={{ color: C.muted }}>A real {e.competition ?? 'league'} fixture: date and kick-off from TheSportsDB and can change. Ticket prices are Grandstand's.</T>
          ) : null}
          {e.capacity_published ? <T variant="small">Capacity {e.capacity_published.toLocaleString('en-IN')} seats (published figure).</T> : null}
          {e.is_approximate && e.layout_note ? <T variant="small" style={{ color: C.muted }}>Seat map: {e.layout_note}</T> : null}
          <Card style={{ gap: 6 }}>
            <T variant="heading">Details</T>
            <T variant="small">Duration: {runtime(e.duration_min)}</T>
            {e.language ? <T variant="small">Language: {e.language}</T> : null}
            {e.age_limit ? <T variant="small">Age {e.age_limit}+</T> : null}
            {e.address ? <T variant="small">{e.address}</T> : null}
            <T variant="small">Up to {e.max_per_order} tickets per booking</T>
          </Card>
          <Card style={{ gap: 8 }}>
            <T variant="heading">Prices</T>
            {e.prices.map((p) => (
              <View key={p.price_category} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: p.price_category === 'A' ? C.vip : C.seatFree }} />
                  <T>{p.label}</T>
                </View>
                <T style={{ fontWeight: '700' }}>{p.free > 0 ? rupees(p.price_paise) : 'Sold out'}</T>
              </View>
            ))}
            <T variant="small">A convenience fee and GST on the fee are added at checkout.</T>
          </Card>
          <Button title="Share" kind="ghost" onPress={() => Share.share({ message: `${e.title}, ${dateTimeLabel(e.starts_at)} at ${e.venue_name}. ${data.shareUrl}` })} />
        </View>
      </ScrollView>
      <SafeAreaView edges={['bottom']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.line, padding: S.lg }}>
        <Button
          testID="pick-seats"
          title={data.onSale && data.seatMap ? 'Pick seats in 3D' : e.status === 'sold_out' ? 'Sold out' : 'Not on sale'}
          disabled={!data.onSale || !data.seatMap}
          onPress={() => router.push({ pathname: '/book/[id]', params: { id: e.id } })}
        />
      </SafeAreaView>
    </View>
  );
}
