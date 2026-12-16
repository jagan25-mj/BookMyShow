import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Poster } from '@/components/cards';
import { Chip, ErrorState, Loading, T } from '@/components/ui';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/use-async';
import { useCity } from '@/lib/city';
import { dayLabel, istDate, rupees, runtime, timeLabel } from '@/lib/format';
import { C, R, S } from '@/lib/theme';
import type { MovieCard, Showtime } from '@/lib/types';

export default function Movie() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { city } = useCity();
  const { data, error, reload } = useAsync<{ movie: MovieCard; showtimes: Showtime[] }>(() => api.movie(slug, city.slug), [slug, city.slug], 'Could not load this film.');
  const [day, setDay] = useState<string | null>(null);

  const days = useMemo(() => [...new Set((data?.showtimes ?? []).map((s) => istDate(s.starts_at)))], [data]);
  const chosen = day && days.includes(day) ? day : days[0];
  const venues = useMemo(() => {
    const by = new Map<string, Showtime[]>();
    for (const s of data?.showtimes ?? []) {
      if (istDate(s.starts_at) !== chosen) continue;
      const k = `${s.venue_name}`;
      by.set(k, [...(by.get(k) ?? []), s]);
    }
    return [...by.entries()];
  }, [data, chosen]);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const m = data.movie;
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: S.xxl }}>
      <Stack.Screen options={{ title: m.title }} />
      <View style={{ flexDirection: 'row', gap: S.lg, padding: S.lg }}>
        <Poster movie={m} width={130} />
        <View style={{ flex: 1, gap: 4 }}>
          <T variant="title">{m.title}</T>
          {m.rating_x10 != null && <T style={{ fontWeight: '700' }}>★ {(m.rating_x10 / 10).toFixed(1)}/10</T>}
          <T variant="small">{m.certificate} · {runtime(m.runtime_min)}</T>
          <T variant="small">{m.genres.join(', ')}</T>
          <T variant="small">{m.languages.join(', ')} · {m.formats.join(', ')}</T>
        </View>
      </View>
      {m.synopsis ? <T style={{ paddingHorizontal: S.lg, color: C.ink }}>{m.synopsis}</T> : m.tagline ? <T style={{ paddingHorizontal: S.lg }}>{m.tagline}</T> : null}
      {m.source === 'tmdb' && <T variant="small" style={{ paddingHorizontal: S.lg, marginTop: S.sm, color: C.muted }}>Film details and poster: TMDB.</T>}

      <T variant="heading" style={{ paddingHorizontal: S.lg, marginTop: S.xl, marginBottom: S.md }}>Shows in {city.name}</T>
      {!days.length ? (
        <T style={{ paddingHorizontal: S.lg, color: C.muted }}>No upcoming shows in {city.name}. Try another city from Home.</T>
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: S.lg, gap: S.sm }}>
            {days.map((d) => <Chip key={d} label={dayLabel(`${d}T12:00:00+05:30`)} active={d === chosen} onPress={() => setDay(d)} />)}
          </ScrollView>
          <View style={{ padding: S.lg, gap: S.md }}>
            {venues.map(([venue, shows]) => (
              <View key={venue} style={styles.venue}>
                <T style={{ fontWeight: '700' }}>{venue}</T>
                {shows[0]?.address ? <T variant="small">{shows[0].address}</T> : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm, marginTop: S.md }}>
                  {shows.map((s) => {
                    const full = s.free <= 0;
                    const low = !full && s.free / Math.max(1, s.total) < 0.2;
                    return (
                      <Pressable
                        key={s.id}
                        disabled={full}
                        testID="showtime"
                        accessibilityRole="button"
                        accessibilityLabel={`${timeLabel(s.starts_at)}, ${s.screen}, ${s.format ?? ''} ${s.language ?? ''}${full ? ', sold out' : ''}`}
                        onPress={() => router.push({ pathname: '/book/[id]', params: { id: s.id } })}
                        style={[styles.time, full && { opacity: 0.4 }, low && { borderColor: C.flare }]}>
                        <T style={{ fontWeight: '700', color: full ? C.muted : C.ok }}>{timeLabel(s.starts_at)}</T>
                        <T variant="small" style={{ fontSize: 11 }}>{[s.format, s.language].filter(Boolean).join(' · ')}</T>
                        {s.min_price != null && <T variant="small" style={{ fontSize: 11 }}>{full ? 'Sold out' : `from ${rupees(s.min_price)}`}</T>}
                        {s.source === 'sample' && <T variant="small" style={{ fontSize: 10, color: C.muted }}>SAMPLE</T>}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}
            {venues.some(([, list]) => list.some((s) => s.source === 'sample')) && (
              <T variant="small" style={{ color: C.muted }}>
                These cinemas are real (OpenStreetMap). Shows marked sample are a typical schedule until the cinema adds its own, and hall layouts are typical for each screen's size.
              </T>
            )}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  venue: { backgroundColor: C.card, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, padding: S.lg },
  time: { borderWidth: 1, borderColor: C.line, borderRadius: R.md, paddingHorizontal: S.md, paddingVertical: S.sm, alignItems: 'center', minWidth: 92 },
});
