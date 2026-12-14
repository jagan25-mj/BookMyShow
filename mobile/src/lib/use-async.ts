import { useCallback, useEffect, useState } from 'react';
import { ApiError } from './api';

/**
 * Loads something when its inputs change. `reload` loads again (pull to refresh, Try again).
 * Results arrive only through the promise, so a slow answer for old inputs never overwrites
 * the answer for new ones.
 */
export function useAsync<T>(load: () => Promise<T>, deps: unknown[], fallbackError = 'Could not load this.') {
  const [state, setState] = useState<{ key: string; data: T | null; error: string | null; offline?: boolean }>({ key: '', data: null, error: null });
  const [round, setRound] = useState(0);
  const [reloading, setReloading] = useState(false);
  const key = JSON.stringify(deps);
  useEffect(() => {
    let live = true;
    load().then(
      (data) => {
        if (!live) return;
        setState({ key, data, error: null });
        setReloading(false);
      },
      (e) => {
        if (!live) return;
        setState((s) => ({ key, data: s.key === key ? s.data : null, error: e instanceof ApiError ? e.message : fallbackError, offline: e instanceof ApiError && e.offline }));
        setReloading(false);
      },
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, round]);
  const reload = useCallback(() => {
    setReloading(true);
    setRound((r) => r + 1);
  }, []);
  const fresh = state.key === key;
  return { data: fresh ? state.data : null, error: fresh ? state.error : null, offline: fresh && !!state.offline, reload, reloading, setData: (data: T) => setState({ key, data, error: null }) };
}
