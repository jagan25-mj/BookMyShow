import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { ErrorState, Loading, T } from '@/components/ui';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/use-async';
import { useCity } from '@/lib/city';
import { C, S } from '@/lib/theme';
import type { City } from '@/lib/types';

/** Finds the nearest Grandstand city from the phone's location (asked once, used once, not stored). */
function UseMyLocation({ onCity }: { onCity(c: City): void }) {
  const [state, setState] = useState<'idle' | 'busy' | 'denied' | 'failed'>('idle');
  const locate = async () => {
    setState('busy');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return setState('denied');
      const pos = (await Location.getLastKnownPositionAsync({ maxAge: 600_000 })) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
      const { city } = await api.nearestCity(pos.coords.latitude, pos.coords.longitude);
      onCity(city);
    } catch {
      setState('failed');
    }
  };
  return (
    <Pressable accessibilityRole="button" onPress={locate} disabled={state === 'busy'} style={{ paddingVertical: S.lg }} testID="use-my-location">
      <T variant="heading" style={{ color: C.brand }}>{state === 'busy' ? 'Finding you…' : '◎ Use my location'}</T>
      {state === 'denied' && <T variant="small">Location is off for Grandstand. Pick a city below instead.</T>}
      {state === 'failed' && <T variant="small">Couldn't find your city just now. Pick one below.</T>}
    </Pressable>
  );
}

export default function Cities() {
  const { city, setCity } = useCity();
  const { data: cities, error, reload } = useAsync<City[]>(() => api.home({ city: city.slug }).then((d) => d.cities), [], 'Could not load cities.');
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!cities) return <Loading />;
  const pick = (c: City) => {
    setCity(c);
    router.back();
  };
  return (
    <FlatList
      data={cities}
      keyExtractor={(c) => c.slug}
      contentContainerStyle={{ padding: S.lg }}
      ListHeaderComponent={<UseMyLocation onCity={pick} />}
      ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: C.line }} />}
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: item.slug === city.slug }}
          onPress={() => pick(item)}
          style={{ paddingVertical: S.lg, flexDirection: 'row', justifyContent: 'space-between' }}>
          <T variant="heading">{item.name}</T>
          {item.slug === city.slug && <T style={{ color: C.brand, fontWeight: '700' }}>✓</T>}
        </Pressable>
      )}
    />
  );
}
