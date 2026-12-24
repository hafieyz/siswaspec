import { describe, expect, it, vi } from 'vitest';
import { currentTheme, emit, on, readAdvisor, readAvatarMood, readPodium, readReviewWall, readTab, onHeroAsk } from './bridge';

describe('bridge events', () => {
  it('delivers a typed detail to a listener', () => {
    const target = new EventTarget();
    const cb = vi.fn();
    on('siswaspec:island-mounted', cb, target);
    emit('siswaspec:island-mounted', { name: 'probe' }, target);
    expect(cb).toHaveBeenCalledWith({ name: 'probe' });
  });

  it('stops delivering after unsubscribe', () => {
    const target = new EventTarget();
    const cb = vi.fn();
    const off = on('siswaspec:island-mounted', cb, target);
    off();
    emit('siswaspec:island-mounted', { name: 'probe' }, target);
    expect(cb).not.toHaveBeenCalled();
  });

  it('ignores an event of that name with no detail', () => {
    const target = new EventTarget();
    const cb = vi.fn();
    on('siswaspec:island-mounted', cb, target);
    target.dispatchEvent(new Event('siswaspec:island-mounted'));
    expect(cb).not.toHaveBeenCalled();
  });
});

describe('currentTheme', () => {
  const el = (v: string | null) => ({ getAttribute: () => v }) as unknown as Element;
  it('reads data-theme="dark" as dark', () => expect(currentTheme(el('dark'))).toBe('dark'));
  it('reads anything else as light, like SiswaTheme.current()', () => {
    expect(currentTheme(el('light'))).toBe('light');
    expect(currentTheme(el(null))).toBe('light');
    expect(currentTheme(el('sepia'))).toBe('light');
  });
});

describe('readPodium', () => {
  const doc = (podium?: string) => ({ querySelector: () => (podium === undefined ? null : { dataset: { podium } }) }) as unknown as Document;
  const top3 = { state: 'ready', places: [{ name: 'A', score: 3 }, { name: 'B', score: 2 }, { name: 'C', score: 1 }] };

  it('reads a top 3 from the placeholder', () => {
    expect(readPodium(doc(JSON.stringify(top3)))).toEqual(top3);
  });

  it('counts anything else as empty', () => {
    const empty = { state: 'empty', places: [] };
    expect(readPodium(doc())).toEqual(empty);
    expect(readPodium(doc('not json'))).toEqual(empty);
    expect(readPodium(doc(JSON.stringify({ state: 'ready', places: top3.places.slice(0, 2) })))).toEqual(empty);
    expect(readPodium(doc(JSON.stringify({ state: 'ready', places: [...top3.places.slice(0, 2), { name: 'C', score: 'x' }] })))).toEqual(empty);
  });
});

describe('readTab and readAdvisor', () => {
  const doc = (dataset: Record<string, string>) => ({ body: { dataset } }) as unknown as Document;

  it('reads the current page, Utama when unknown', () => {
    expect(readTab(doc({ tab: 'explore' }))).toBe('explore');
    expect(readTab(doc({}))).toBe('dashboard');
  });

  it('reads Tanya\'s state, idle when unknown or unreadable', () => {
    const failed = { state: 'failed', message: 'Jawapan terputus.', retry: true };
    expect(readAdvisor(doc({ advisor: JSON.stringify(failed) }))).toEqual(failed);
    expect(readAdvisor(doc({ advisor: JSON.stringify({ state: 'working' }) }))).toEqual({ state: 'working', message: '', retry: false });
    expect(readAdvisor(doc({}))).toEqual({ state: 'idle', message: '', retry: false });
    expect(readAdvisor(doc({ advisor: '{"state":"boom"}' }))).toEqual({ state: 'idle', message: '', retry: false });
    expect(readAdvisor(doc({ advisor: 'nope' }))).toEqual({ state: 'idle', message: '', retry: false });
  });
});

describe('readAvatarMood', () => {
  const doc = (dataset: Record<string, string>) => ({ body: { dataset } }) as unknown as Document;

  it('reads the mascot\'s mood, idle when unknown', () => {
    expect(readAvatarMood(doc({ avatarMood: 'thinking' }))).toBe('thinking');
    expect(readAvatarMood(doc({ avatarMood: 'replying' }))).toBe('replying');
    expect(readAvatarMood(doc({ avatarMood: 'auto' }))).toBe('idle');
    expect(readAvatarMood(doc({ avatarMood: 'boom' }))).toBe('idle');
    expect(readAvatarMood(doc({}))).toBe('idle');
  });
});

describe('onHeroAsk', () => {
  // A stand-in Ask box: the tests run without a browser page.
  const setup = () => {
    const box = Object.assign(new EventTarget(), { value: '', dataset: {} as Record<string, string> });
    const doc = { getElementById: (id: string) => (id === 'hero-input' ? box : null) } as unknown as Document;
    const seen: string[] = [];
    const off = onHeroAsk((s) => seen.push(`${s.kind}:${s.empty}`), doc);
    return { box, seen, off };
  };
  it('tells the mascot when the student focuses or types in the box', () => {
    const { box, seen, off } = setup();
    box.dispatchEvent(new Event('focus'));
    box.value = 'CS'; box.dispatchEvent(new Event('input'));
    expect(seen).toEqual(['focus:true', 'input:false']);
    off();
  });
  it('stays quiet when the page itself puts the cursor back (data-quiet-focus)', () => {
    const { box, seen, off } = setup();
    box.dataset.quietFocus = '1';
    box.dispatchEvent(new Event('focus'));
    expect(seen).toEqual([]);
    off();
  });
});

describe('readReviewWall', () => {
  const doc = (reviews?: string) => ({ querySelector: () => ({ dataset: { reviews } }) }) as unknown as Document;
  const r = { id: 'a', name: 'Aina', from: 'UM · Undang-undang', laptop: 'Acer Swift 3', price: 'RM 2,500', rating: 4, text: 'Ok', photo: 'https://x.test/p' };

  it('reads whole cards and drops the rest', () => {
    expect(readReviewWall(doc(JSON.stringify([r, { ...r, name: 3 }, { ...r, rating: 9 }, null])))).toEqual([r]);
    expect(readReviewWall(doc('nope'))).toEqual([]);
    expect(readReviewWall(doc())).toEqual([]);
  });
  it('takes only a web address as a photo', () => {
    expect(readReviewWall(doc(JSON.stringify([{ ...r, photo: 'javascript:alert(1)' }])))[0].photo).toBeNull();
    expect(readReviewWall(doc(JSON.stringify([{ ...r, photo: null }])))[0].photo).toBeNull();
  });
});
