import { Link, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EventRow, MovieTile } from '@/components/cards';
import { Chip, ErrorState, Loading, T } from '@/components/ui';
import { api, type When } from '@/lib/api';
import { useCity } from '@/lib/city';
import { readJson, writeJson } from '@/lib/storage';
import { C, S } from '@/lib/theme';
import { useAsync } from '@/lib/use-async';
import type { HomeData } from '@/lib/types';

const WHEN: { id: When | null; label: string }[] = [
  { id: null, label: 'Any day' },
  { id: 'today', label: 'Today' },
  { id: 'weekend', label: 'This weekend' },
  { id: 'week', label: 'This week' },
];

export default function Home() {
  const { city, setCity } = useCity();
  const { width } = useWindowDimensions();
  const [category, setCategory] = useState<string | null>(null);
  const [when, setWhen] = useState<When | null>(null);
  const cacheKey = `home:v1:${city.slug}`;
  // The last listing shows at once (also offline) while a fresh one loads.
  const cached = useAsync(() => readJson<HomeData>(cacheKey), [cacheKey]);
  const fresh = useAsync<HomeData>(
    () =>
      api.home({ city: city.slug, when: when ?? undefined }).then((d) => {
        if (!when) void writeJson(cacheKey, d);
        // The server may know the city by another name, or not at all any more.
        if (d.city.slug !== city.slug || d.city.name !== city.name) setCity(d.city);
        return d;
      }),
    [city.slug, when],
    'Could not load events.',
  );
  const data = fresh.data ?? (when ? null : cached.data);
  const error = fresh.error;
  const load = fresh.reload;

  const categories = useMemo(() => {
    const seen = new Map<string, string>();
    for (const e of data?.events ?? []) seen.set(e.category_slug, e.category);
    return [...seen.entries()];
  }, [data]);
  const events = useMemo(() => (data?.events ?? []).filter((e) => !category || e.category_slug === category), [data, category]);
  const showMovies = !category || category === 'movies';
  const tileW = Math.min(170, (width - S.lg * 2 - S.md) / 2.3);

  if (!data && error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return <Loading label="Finding what's on…" />;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.paper }}>
      <FlatList
        data={category === 'movies' ? [] : events}
        keyExtractor={(e) => e.id}
        contentContainerStyle={{ paddingBottom: S.xxl }}
        refreshControl={<RefreshControl refreshing={fresh.reloading} onRefresh={load} tintColor={C.brand} />}
        ListHeaderComponent={
          <View>
            <View style={styles.top}>
              <View style={{ flex: 1 }}>
                <T variant="eyebrow">Grandstand</T>
                <Pressable onPress={() => router.push('/cities')} accessibilityRole="button" accessibilityLabel={`City: ${city.name}. Change city`} testID="city-button">
                  <T variant="title">{city.name} ▾</T>
                </Pressable>
              </View>
              <Link href="/search" asChild>
                <Pressable style={styles.searchBtn} accessibilityRole="button" accessibilityLabel="Search">
                  <T variant="small" style={{ color: C.muted }}>Search films, matches, venues</T>
                </Pressable>
              </Link>
            </View>
            <T style={{ paddingHorizontal: S.lg, color: C.muted, marginBottom: S.md }}>See the view from your seat in 3D before you buy.</T>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              <Chip label="All" active={!category} onPress={() => setCategory(null)} />
              <Chip label="Movies" active={category === 'movies'} onPress={() => setCategory('movies')} />
              {categories.map(([slug, name]) => (
                <Chip key={slug} label={name} active={category === slug} onPress={() => setCategory(slug)} />
              ))}
            </ScrollView>

            {showMovies && data.movies.length === 0 && (
              <T style={{ paddingHorizontal: S.lg, marginTop: S.lg, color: C.muted }} testID="movies-empty">
                {data.loading ? `Finding cinemas and showtimes in ${city.name}. Pull down to refresh in a minute.` : `No shows in ${city.name} right now.`}
              </T>
            )}

            {showMovies && data.movies.length > 0 && (
              <View style={{ marginTop: S.lg }}>
                <T variant="heading" style={styles.section}>Now showing</T>
                <FlatList
                  horizontal
                  data={data.movies}
                  keyExtractor={(m) => m.id}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: S.lg, gap: S.md }}
                  renderItem={({ item }) => <MovieTile movie={item} width={tileW} />}
                />
              </View>
            )}

            {category !== 'movies' && (
              <View style={{ marginTop: S.xl }}>
                <T variant="heading" style={styles.section}>Live events</T>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.chips, { paddingBottom: S.md }]}>
                  {WHEN.map((w) => <Chip key={w.label} label={w.label} active={when === w.id} onPress={() => setWhen(w.id)} />)}
                </ScrollView>
              </View>
            )}
          </View>
        }
        renderItem={({ item }) => <View style={{ paddingHorizontal: S.lg, marginBottom: S.md }}><EventRow event={item} /></View>}
        ListEmptyComponent={
          category === 'movies' ? undefined : (
            <T style={{ paddingHorizontal: S.lg, color: C.muted }}>
              {when ? 'Nothing on in that window. Try another day.' : `No matches or events in ${city.name} in the next two weeks.`}
            </T>
          )
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: S.lg, paddingTop: S.md, paddingBottom: S.sm, gap: S.md },
  searchBtn: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingHorizontal: S.lg, paddingVertical: 12 },
  chips: { paddingHorizontal: S.lg, gap: S.sm },
  section: { paddingHorizontal: S.lg, marginBottom: S.md },
});
