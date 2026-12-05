import { useCallback, useSyncExternalStore } from 'react';

// A live media query, e.g. useMediaQuery('(min-width: 900px)').
export function useMediaQuery(q: string): boolean {
  const mq = useCallback(() => { try { return window.matchMedia ? window.matchMedia(q) : null; } catch { return null; } }, [q]);
  const subscribe = useCallback((cb: () => void) => {
    const m = mq();
    if (!m) return () => {};
    m.addEventListener('change', cb);
    return () => m.removeEventListener('change', cb);
  }, [mq]);
  return useSyncExternalStore(subscribe, () => !!mq()?.matches, () => false);
}
