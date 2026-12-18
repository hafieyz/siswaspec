// What the hero mascot says and how it moves (owner, 2026-12-12, from the
// hero mockup): it reacts only to what the student does, never on a timer.
// A short line ("Bajet anda berapa?") rests back to the greeting after a
// moment; the others stay until the next thing happens.
import type { AvatarMood } from '@/lib/siswa-motion';

export type LineKey =
  | 'mascot.hello' | 'mascot.budget' | 'mascot.listening' | 'mascot.checking' | 'mascot.course';

export interface MascotLine {
  key: LineKey;
  mood: Exclude<AvatarMood, 'auto'>;
  /** ms before it rests back to the greeting; 0 = it stays. */
  holdMs: number;
}

export type MascotSignal =
  | { kind: 'focus'; empty: boolean }   // the Ask box got the cursor
  | { kind: 'input'; empty: boolean }   // the student typed (or cleared it)
  | { kind: 'asking' }                  // a question was sent
  | { kind: 'full' }                    // the hero is back to full ("Mula semula")
  | { kind: 'tap' }                     // the mascot was clicked
  | { kind: 'rest' };                   // a short line's time is up

export const SHORT_MS = 2300;
export const HELLO: MascotLine = { key: 'mascot.hello', mood: 'idle', holdMs: 0 };

const short = (key: LineKey): MascotLine => ({ key, mood: 'replying', holdMs: SHORT_MS });

export function nextLine(now: MascotLine, s: MascotSignal): MascotLine {
  // Nothing the student does interrupts "Sekejap, saya semak…" but a new
  // question or the way back to the full hero.
  const busy = now.key === 'mascot.checking';
  switch (s.kind) {
    case 'focus': return s.empty ? short('mascot.budget') : now;
    case 'input': return s.empty ? HELLO : { key: 'mascot.listening', mood: 'idle', holdMs: 0 };
    case 'asking': return { key: 'mascot.checking', mood: 'thinking', holdMs: 0 };
    case 'tap': return busy ? now : short('mascot.course');
    case 'full': return HELLO;
    case 'rest': return now.holdMs ? HELLO : now;
  }
}
