import { useSyncExternalStore } from 'react';

// The same query and the same live check as Motion.reduced() in motion.js, so
// old and new parts of the page always agree (ADR 0005). Every island
// animation must stop when this returns true.
export const REDUCE_QUERY = '(prefers-reduced-motion: reduce)';

function query(): MediaQueryList | null {
  try { return window.matchMedia ? window.matchMedia(REDUCE_QUERY) : null; } catch { return null; }
}

function subscribe(cb: () => void): () => void {
  const mq = query();
  if (!mq) return () => {};
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, () => !!query()?.matches, () => false);
}
