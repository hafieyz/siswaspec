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
  /** app.showToast: the toaster island shows it (Sonner). */
  'siswaspec:toast': { message: string; action?: { label: string; onClick: () => void }; duration: number };
  /** app.hideToast: close any toast (a new question retires "Buat asal"). */
  'siswaspec:toast-hide': Record<string, never>;
  /** app.renderLeaderboard wrote a new top 3 (read it with readPodium). */
  'siswaspec:podium': PodiumData;
  /** app.switchTab showed a page (the dock marks it; read it with readTab). */
  'siswaspec:tab': { tab: string };
  /** advisor.setStatus: Tanya's state for the dock (read it with readAdvisor). */
  'siswaspec:advisor': AdvisorState;
}

/**
 * Tanya's state, for the dock. "working": an answer is coming; "done": the
 * answer arrived; "failed": it did not (message is the site's error text,
 * retry says whether "Cuba lagi" makes sense); "idle": nothing going on.
 */
export interface AdvisorState { state: 'working' | 'done' | 'failed' | 'idle'; message: string; retry: boolean }

/** One place on the podium: the university and its Leaderboard score. */
export interface PodiumPlace { name: string; score: number }
/** "ready": a real top 3 (places 1, 2, 3); "empty": no top 3 yet, places []. */
export interface PodiumData { state: 'ready' | 'empty'; places: PodiumPlace[] }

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

/**
 * The podium's current data. app.renderLeaderboard keeps it as JSON on the
 * placeholder (data-podium), so an island that mounts after the event still
 * gets it. Anything unreadable counts as empty.
 */
export function readPodium(doc: Document = document): PodiumData {
  const raw = doc.querySelector<HTMLElement>('[data-island="podium"]')?.dataset.podium;
  try {
    const d = JSON.parse(raw ?? '') as PodiumData;
    const ok = d.state === 'ready' && Array.isArray(d.places) && d.places.length === 3
      && d.places.every((p) => typeof p?.name === 'string' && Number.isFinite(p?.score));
    return ok ? { state: 'ready', places: d.places.map((p) => ({ name: p.name, score: p.score })) } : { state: 'empty', places: [] };
  } catch {
    return { state: 'empty', places: [] };
  }
}

/** The page showing now. app.switchTab keeps it on <body data-tab>. */
export function readTab(doc: Document = document): string {
  return doc.body?.dataset.tab || 'dashboard';
}

const ADVISOR_STATES = ['working', 'done', 'failed', 'idle'] as const;

/**
 * Tanya's state. advisor.setStatus keeps it as JSON on <body data-advisor>,
 * so an island that mounts after the event still gets it. Anything
 * unreadable counts as idle.
 */
export function readAdvisor(doc: Document = document): AdvisorState {
  const idle: AdvisorState = { state: 'idle', message: '', retry: false };
  try {
    const d = JSON.parse(doc.body?.dataset.advisor ?? '') as Partial<AdvisorState>;
    if (!ADVISOR_STATES.includes(d.state as AdvisorState['state'])) return idle;
    return { state: d.state!, message: typeof d.message === 'string' ? d.message : '', retry: d.retry === true };
  } catch {
    return idle;
  }
}
