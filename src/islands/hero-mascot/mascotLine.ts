// What the hero mascot says and how it moves (owner, 2026-12-12, from the
// hero mockup): it reacts only to what the student does, never on a timer.
// A short line ("Bajet anda berapa?") rests back to the greeting after a
// moment; the others stay until the next thing happens. On desktop it also
// follows the course + budget form (owner's Choice 2 mockup, 2026-12-12).
import type { AvatarMood } from '@/lib/siswa-motion';
import type { HeroEntryTarget, HeroFinderSignal } from '@/lib/bridge';

export type LineKey =
  | 'mascot.hello' | 'mascot.budget' | 'mascot.listening' | 'mascot.checking' | 'mascot.course'
  | 'mascot.ready' | 'mascot.budget-ok';

export interface MascotLine {
  key: LineKey;
  /** Filled into the line ("RM{amount}, ngam!"). */
  vars?: Record<string, string>;
  mood: Exclude<AvatarMood, 'auto'>;
  /** ms before it rests back to the greeting; 0 = it stays. */
  holdMs: number;
}

export type MascotSignal =
  | { kind: 'focus'; empty: boolean }   // the Ask box got the cursor
  | { kind: 'input'; empty: boolean }   // the student typed (or cleared it)
  | { kind: 'asking' }                  // a question was sent
  | { kind: 'full' }                    // the hero is back to full ("Mula semula")
  | { kind: 'tap'; want?: HeroEntryTarget } // the mascot was clicked (desktop: where the cursor went)
  | { kind: 'rest' }                    // a short line's time is up
  | HeroFinderSignal;                   // the desktop course + budget form

export const SHORT_MS = 2300;
export const HELLO: MascotLine = { key: 'mascot.hello', mood: 'idle', holdMs: 0 };

const short = (key: LineKey, vars?: Record<string, string>): MascotLine =>
  vars ? { key, vars, mood: 'replying', holdMs: SHORT_MS } : { key, mood: 'replying', holdMs: SHORT_MS };

const ASK_FOR: Record<HeroEntryTarget, LineKey> = {
  course: 'mascot.course', budget: 'mascot.budget', ready: 'mascot.ready', ask: 'mascot.course',
};

export function nextLine(now: MascotLine, s: MascotSignal): MascotLine {
  // Nothing the student does interrupts "Sekejap, saya semak…" but a new
  // question or the way back to the full hero.
  const busy = now.key === 'mascot.checking';
  switch (s.kind) {
    case 'focus': return s.empty ? short('mascot.budget') : now;
    case 'input': return s.empty ? HELLO : { key: 'mascot.listening', mood: 'idle', holdMs: 0 };
    case 'asking': return { key: 'mascot.checking', mood: 'thinking', holdMs: 0 };
    case 'tap': return busy ? now : short(ASK_FOR[s.want ?? 'course']);
    case 'course': return busy ? now : short(s.hasBudget ? 'mascot.ready' : 'mascot.budget');
    case 'budget': return busy ? now : short('mascot.budget-ok', { amount: s.amount });
    case 'missing': return busy ? now : short(s.field === 'course' ? 'mascot.course' : 'mascot.budget');
    case 'full': return HELLO;
    case 'rest': return now.holdMs ? HELLO : now;
  }
}
