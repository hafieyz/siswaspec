import { describe, expect, it, vi } from 'vitest';
import { currentTheme, emit, on } from './bridge';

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
