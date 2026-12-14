import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EventRow, MovieTile } from '@/components/cards';
import { Notice, T } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { C, R, S } from '@/lib/theme';
import type { SearchResults } from '@/lib/types';

export default function Search() {
  const [q, setQ] = useState('');
  const [found, setRes] = useState<SearchResults | null>(null);
  const [searchError, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { width } = useWindowDimensions();
  const ctrl = useRef<AbortController | null>(null);

  // Search as they type, a moment after they stop.
  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) return;
    const t = setTimeout(async () => {
      ctrl.current?.abort();
      const c = new AbortController();
      ctrl.current = c;
      setBusy(true);
      try {
        setRes(await api.search(text, c.signal));
        setError(null);
      } catch (e) {
        if (!(e instanceof ApiError && e.code === 'ABORTED')) setError(e instanceof ApiError ? e.message : 'Search failed.');
      } finally {
        if (ctrl.current === c) setBusy(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  // Under two letters nothing is searched, and old results are hidden.
  const active = q.trim().length >= 2;
  const res = active ? found : null;
  const error = active ? searchError : null;
  const empty = res && !res.movies.length && !res.events.length && !res.venues.length;
  const tileW = (width - S.lg * 2 - S.md * 2) / 3;
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: C.paper }}>
      <View style={{ padding: S.lg, gap: S.sm }}>
        <T variant="title">Search</T>
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Films, matches, concerts, venues, cities"
          placeholderTextColor={C.muted}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
          accessibilityLabel="Search"
          testID="search-input"
          style={{ backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: R.pill, paddingHorizontal: S.lg, paddingVertical: 12, fontSize: 16, color: C.ink }}
        />
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: S.lg, paddingBottom: S.xxl, gap: S.md }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {error && <Notice tone="error" text={error} />}
        {active && busy && !res && <T variant="small">Searching…</T>}
        {empty && <T style={{ color: C.muted }}>Nothing matches “{q.trim()}”. Try a film, a team, a venue or a city.</T>}
        {!!res?.movies.length && (
          <View>
            <T variant="heading" style={{ marginBottom: S.md }}>Films</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.md }}>
              {res.movies.map((m) => <MovieTile key={m.id} movie={m} width={tileW} />)}
            </View>
          </View>
        )}
        {!!res?.events.length && <T variant="heading" style={{ marginTop: S.md }}>Events</T>}
        {res?.events.map((e) => <EventRow key={e.id} event={e} />)}
        {!!res?.venues.length && <T variant="heading" style={{ marginTop: S.md }}>Venues</T>}
        {res?.venues.map((v) => (
            <Pressable key={v.slug} accessibilityRole="button" accessibilityHint="Shows what's on at this venue" onPress={() => setQ(v.name)} style={{ backgroundColor: C.card, borderRadius: R.md, borderWidth: 1, borderColor: C.line, padding: S.md }}>
              <T style={{ fontWeight: '700' }}>{v.name}</T>
              <T variant="small">{[v.address, v.city].filter(Boolean).join(', ')}</T>
            </Pressable>
        ))}
        {!res && !error && q.trim().length < 2 && <T style={{ color: C.muted }}>Type at least two letters.</T>}
      </ScrollView>
    </SafeAreaView>
  );
}
