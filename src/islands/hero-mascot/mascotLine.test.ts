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

  describe('desktop course + budget form', () => {
    it('asks the budget after a course, or cheers when the budget is there', () => {
      expect(nextLine(HELLO, { kind: 'course', hasBudget: false })).toEqual({ key: 'mascot.budget', mood: 'replying', holdMs: SHORT_MS });
      expect(nextLine(HELLO, { kind: 'course', hasBudget: true })).toEqual({ key: 'mascot.ready', mood: 'replying', holdMs: SHORT_MS });
    });

    it('says the budget back when the student leaves the field', () => {
      const b = nextLine(HELLO, { kind: 'budget', amount: '3,000' });
      expect(b).toEqual({ key: 'mascot.budget-ok', vars: { amount: '3,000' }, mood: 'replying', holdMs: SHORT_MS });
      expect(nextLine(b, { kind: 'rest' })).toEqual(HELLO);
    });

    it('asks for whatever "Cari laptop" found empty', () => {
      expect(nextLine(HELLO, { kind: 'missing', field: 'course' }).key).toBe('mascot.course');
      expect(nextLine(HELLO, { kind: 'missing', field: 'budget' }).key).toBe('mascot.budget');
    });

    it('a tap asks for the field it put the cursor in', () => {
      expect(nextLine(HELLO, { kind: 'tap', want: 'course' }).key).toBe('mascot.course');
      expect(nextLine(HELLO, { kind: 'tap', want: 'budget' }).key).toBe('mascot.budget');
      expect(nextLine(HELLO, { kind: 'tap', want: 'ready' }).key).toBe('mascot.ready');
      expect(nextLine(HELLO, { kind: 'tap', want: 'ask' }).key).toBe('mascot.course');
    });

    it('nothing in the form interrupts the thinking line', () => {
      const c = nextLine(HELLO, { kind: 'asking' });
      expect(nextLine(c, { kind: 'course', hasBudget: true })).toBe(c);
      expect(nextLine(c, { kind: 'budget', amount: '3,000' })).toBe(c);
      expect(nextLine(c, { kind: 'tap', want: 'ready' })).toBe(c);
    });
  });
});
