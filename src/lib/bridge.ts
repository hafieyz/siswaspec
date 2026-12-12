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
  /** app.renderDashboard wrote the Tip Pelajar Baharu (read them with readTips). */
  'siswaspec:tips': TipsData;
  /** advisor: the chat header mascot's mood (read it with readAvatarMood). */
  'siswaspec:avatar-mood': { mood: AvatarMood };
  /** hero.js: something happened in the desktop course + budget form. */
  'siswaspec:hero-finder': HeroFinderSignal;
}

/**
 * The desktop course + budget form (hero.js): a course was picked (and
 * whether the budget is already filled in), a budget was entered (as
 * "3,000"), or "Cari laptop" found a field empty.
 */
export type HeroFinderSignal =
  | { kind: 'course'; hasBudget: boolean }
  | { kind: 'budget'; amount: string }
  | { kind: 'missing'; field: 'course' | 'budget' };

/**
 * The chat header mascot's mood: "thinking" while an answer is being worked
 * out, "replying" while its words stream in, "idle" otherwise.
 */
export type AvatarMood = 'idle' | 'thinking' | 'replying';

/** One line-icon shape, as app.LINE_ICONS keeps it: [tag, attributes]. */
export type IconShape = [string, Record<string, string | number>];
/** One tip, already in the page's language. */
export interface Tip { id: string; title: string; content: string; icon: IconShape[] }
export interface TipsData { tips: Tip[] }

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

const ICON_TAGS = ['path', 'rect', 'circle', 'line', 'polyline', 'polygon', 'ellipse'];

/**
 * The tips. app.renderDashboard keeps them as JSON on the placeholder
 * (data-tips), so the island gets them even if it mounts after the event.
 * Anything unreadable is dropped; icon shapes keep only SVG shape tags.
 */
export function readTips(doc: Document = document): TipsData {
  const raw = doc.querySelector<HTMLElement>('[data-island="tips"]')?.dataset.tips;
  try {
    const d = JSON.parse(raw ?? '') as TipsData;
    if (!Array.isArray(d.tips)) return { tips: [] };
    const tips = d.tips
      .filter((t) => typeof t?.id === 'string' && typeof t.title === 'string' && typeof t.content === 'string')
      .map((t) => ({
        id: t.id, title: t.title, content: t.content,
        icon: (Array.isArray(t.icon) ? t.icon : []).filter(
          (sh): sh is IconShape => Array.isArray(sh) && ICON_TAGS.includes(sh[0]) && typeof sh[1] === 'object' && sh[1] !== null,
        ),
      }));
    return { tips };
  } catch {
    return { tips: [] };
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

const AVATAR_MOODS = ['idle', 'thinking', 'replying'] as const;

/** The mascot's mood. The advisor keeps it on <body data-avatar-mood>. */
export function readAvatarMood(doc: Document = document): AvatarMood {
  const m = doc.body?.dataset.avatarMood;
  return AVATAR_MOODS.includes(m as AvatarMood) ? (m as AvatarMood) : 'idle';
}

/** What the student is doing in the hero's Ask box. */
export type HeroAskSignal = { kind: 'focus' | 'input'; empty: boolean };

/**
 * Follows the hero's Ask box (#hero-input): the student's focus, and typing
 * (whether the box is now empty). Returns the function that stops listening.
 */
export function onHeroAsk(cb: (s: HeroAskSignal) => void, doc: Document = document): () => void {
  const box = doc.getElementById('hero-input') as HTMLTextAreaElement | null;
  if (!box) return () => {};
  // data-quiet-focus: the page put the cursor back itself (after an answer,
  // "Mula semula"); the mascot only reacts to the student's own focus.
  const focus = () => { if (!box.dataset.quietFocus) cb({ kind: 'focus', empty: !box.value.trim() }); };
  const input = () => cb({ kind: 'input', empty: !box.value.trim() });
  box.addEventListener('focus', focus);
  box.addEventListener('input', input);
  return () => { box.removeEventListener('focus', focus); box.removeEventListener('input', input); };
}

/** Where focusHeroEntry put the cursor. */
export type HeroEntryTarget = 'course' | 'budget' | 'ready' | 'ask';

/**
 * Puts the cursor where the student should go next, without scrolling: on
 * desktop's course + budget form, the first empty field, else "Cari laptop";
 * otherwise (Tanya AI mode, phones, the Compact hero) the Ask box.
 */
export function focusHeroEntry(doc: Document = document): HeroEntryTarget {
  const finder = doc.getElementById('hero-finder');
  const visible = !!finder && finder.getClientRects().length > 0;
  if (visible) {
    const course = doc.getElementById('hero-course') as HTMLSelectElement | null;
    const budget = doc.getElementById('hero-budget') as HTMLInputElement | null;
    const send = finder.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (course && !course.value) { course.focus({ preventScroll: true }); return 'course'; }
    if (budget && !budget.value.trim()) { budget.focus({ preventScroll: true }); return 'budget'; }
    send?.focus({ preventScroll: true });
    return 'ready';
  }
  focusHeroAsk(doc);
  return 'ask';
}

/** Puts the cursor in the hero's Ask box without scrolling the page. */
export function focusHeroAsk(doc: Document = document): void {
  const box = doc.getElementById('hero-input') as HTMLTextAreaElement | null;
  if (box && !box.disabled) box.focus({ preventScroll: true });
}
