import { describe, expect, it } from 'vitest';
import { HELLO, SHORT_MS, nextLine } from './mascotLine';

describe('nextLine', () => {
  it('asks the budget when the empty Ask box gets the cursor, then rests', () => {
    const a = nextLine(HELLO, { kind: 'focus', empty: true });
    expect(a).toEqual({ key: 'mascot.budget', mood: 'replying', holdMs: SHORT_MS });
    expect(nextLine(a, { kind: 'rest' })).toEqual(HELLO);
  });

  it('keeps quiet when the box already has text', () => {
    const listening = nextLine(HELLO, { kind: 'input', empty: false });
    expect(nextLine(listening, { kind: 'focus', empty: false })).toBe(listening);
  });

  it('listens while typing and greets again when cleared', () => {
    const l = nextLine(HELLO, { kind: 'input', empty: false });
    expect(l).toEqual({ key: 'mascot.listening', mood: 'idle', holdMs: 0 });
    expect(nextLine(l, { kind: 'rest' })).toBe(l);
    expect(nextLine(l, { kind: 'input', empty: true })).toEqual(HELLO);
  });

  it('thinks once a question is sent, and a tap does not interrupt it', () => {
    const c = nextLine(HELLO, { kind: 'asking' });
    expect(c).toEqual({ key: 'mascot.checking', mood: 'thinking', holdMs: 0 });
    expect(nextLine(c, { kind: 'tap' })).toBe(c);
    expect(nextLine(c, { kind: 'full' })).toEqual(HELLO);
  });

  it('asks the course when tapped', () => {
    expect(nextLine(HELLO, { kind: 'tap' })).toEqual({ key: 'mascot.course', mood: 'replying', holdMs: SHORT_MS });
  });
});
