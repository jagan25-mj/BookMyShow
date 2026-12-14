import { router } from 'expo-router';
import { FlatList, Pressable, View } from 'react-native';
import { ErrorState, Loading, T } from '@/components/ui';
import { api } from '@/lib/api';
import { useAsync } from '@/lib/use-async';
import { useCity } from '@/lib/city';
import { C, S } from '@/lib/theme';
import type { City } from '@/lib/types';

export default function Cities() {
  const { city, setCity } = useCity();
  const { data: cities, error, reload } = useAsync<City[]>(() => api.home({ city: city.slug }).then((d) => d.cities), [], 'Could not load cities.');
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!cities) return <Loading />;
  return (
    <FlatList
      data={cities}
      keyExtractor={(c) => c.slug}
      contentContainerStyle={{ padding: S.lg }}
      ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: C.line }} />}
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: item.slug === city.slug }}
          onPress={() => { setCity(item); router.back(); }}
          style={{ paddingVertical: S.lg, flexDirection: 'row', justifyContent: 'space-between' }}>
          <T variant="heading">{item.name}</T>
          {item.slug === city.slug && <T style={{ color: C.brand, fontWeight: '700' }}>✓</T>}
        </Pressable>
      )}
    />
  );
}
