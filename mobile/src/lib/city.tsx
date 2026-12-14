import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { readJson, writeJson } from './storage';
import type { City } from './types';

/** The city the person browses, remembered on the phone. */
const KEY = 'city:v1';
export const DEFAULT_CITY: City = { slug: 'bengaluru', name: 'Bengaluru' };

const Ctx = createContext<{ city: City; setCity(c: City): void; ready: boolean } | null>(null);

export function CityProvider({ children }: { children: ReactNode }) {
  const [city, setCityState] = useState<City>(DEFAULT_CITY);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    readJson<City>(KEY).then((c) => {
      if (c?.slug) setCityState(c);
      setReady(true);
    });
  }, []);
  const value = useMemo(
    () => ({
      city,
      ready,
      setCity(c: City) {
        setCityState(c);
        void writeJson(KEY, c);
      },
    }),
    [city, ready],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCity() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useCity outside CityProvider');
  return v;
}
