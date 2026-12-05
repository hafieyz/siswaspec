// The only meeting point between React islands and the old code (ADR 0006).
//
// - Events: the old code (and the island loader) announce changes as DOM
//   events named `siswaspec:<thing>`. Every event and its detail type is
//   listed in BridgeEvents; adding one means adding it here in the same PR.
// - Functions: islands read the old page only through the functions below.
//   They never touch `app`, `advisor` or other old internals, and the old code
//   never reaches into an island.

export type Theme = 'light' | 'dark';

export interface BridgeEvents {
  /** The island loader mounted an island (data-island="<name>"). */
  'siswaspec:island-mounted': { name: string };
  /** advisor.ask accepted a question (the hero's Floaters gather on it). */
  'siswaspec:asking': { text: string };
  /** hero.js switched the hero between full and Compact. */
  'siswaspec:hero-mode': { compact: boolean };
}

export type BridgeEventName = keyof BridgeEvents;

export function on<K extends BridgeEventName>(
  name: K,
  cb: (detail: BridgeEvents[K]) => void,
  target: EventTarget = document,
): () => void {
  const listener = (e: Event) => {
    const detail = (e as CustomEvent<BridgeEvents[K] | null>).detail;
    if (detail != null) cb(detail);
  };
  target.addEventListener(name, listener);
  return () => target.removeEventListener(name, listener);
}

export function emit<K extends BridgeEventName>(name: K, detail: BridgeEvents[K], target: EventTarget = document): void {
  target.dispatchEvent(new CustomEvent(name, { detail }));
}

/** The page theme, read the same way as SiswaTheme.current() in theme.js. */
export function currentTheme(root: Element = document.documentElement): Theme {
  return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

/** Calls cb with the new theme whenever theme.js changes data-theme. */
export function onThemeChange(cb: (theme: Theme) => void, root: Element = document.documentElement): () => void {
  const mo = new MutationObserver(() => cb(currentTheme(root)));
  mo.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  return () => mo.disconnect();
}

/** True while the hero is Compact (hero.js sets the class on #hero). */
export function heroCompact(doc: Document = document): boolean {
  return !!doc.getElementById('hero')?.classList.contains('is-compact');
}

/** The Ask box's centre, in px relative to `el`'s top-left; null if absent or hidden. */
export function askBoxCenter(el: Element, doc: Document = document): { x: number; y: number } | null {
  const box = doc.getElementById('hero-ask');
  if (!box) return null;
  const b = box.getBoundingClientRect();
  if (!b.width || !b.height) return null;
  const r = el.getBoundingClientRect();
  return { x: b.left + b.width / 2 - r.left, y: b.top + b.height / 2 - r.top };
}
