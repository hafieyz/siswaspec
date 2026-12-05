// The hero's Floaters (spec: docs/specs/hero-redesign.md): small 3D pictures
// of laptops, computer parts, price tags and course icons around the Headline
// (Microsoft Fluent Emoji 3D, MIT). Decorative only: the placeholder is
// aria-hidden, the pictures have empty alt, nothing takes clicks or focus.
//
// - They drift slowly (CSS) and, on desktop, lean toward the pointer.
// - When a question is sent they gather into the Ask box and fade; hero.js
//   waits for that before it makes the hero Compact (which hides them).
// - Reduced motion: they stand still and never gather.
// - Only the current layout's pictures load (5 on phones, 10 on desktop).
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { askBoxCenter, heroCompact, on } from '@/lib/bridge';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { DESKTOP, PHONE, src } from './layout';

const DESKTOP_QUERY = '(min-width: 900px)';

export default function HeroFloaters() {
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const finePointer = useMediaQuery('(hover: hover) and (pointer: fine)');
  const reduced = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'idle' | 'gathering'>('idle');
  const list = desktop ? DESKTOP : PHONE;

  // Gather into the Ask box on send; back to rest when the full hero returns.
  useEffect(() => {
    const offAsk = on('siswaspec:asking', () => {
      const el = root.current;
      if (!el || reduced || heroCompact()) return;
      const c = askBoxCenter(el);
      if (!c) return;
      const r = el.getBoundingClientRect();
      el.querySelectorAll<HTMLElement>('[data-floater]').forEach((f) => {
        const b = f.getBoundingClientRect();
        f.style.setProperty('--gx', `${c.x - (b.left - r.left + b.width / 2)}px`);
        f.style.setProperty('--gy', `${c.y - (b.top - r.top + b.height / 2)}px`);
      });
      setState('gathering');
    });
    const offMode = on('siswaspec:hero-mode', ({ compact }) => {
      if (compact) return;
      root.current?.querySelectorAll<HTMLElement>('[data-floater]').forEach((f) => { f.style.removeProperty('--gx'); f.style.removeProperty('--gy'); });
      setState('idle');
    });
    return () => { offAsk(); offMode(); };
  }, [reduced]);

  // Desktop with a mouse: lean toward the pointer (CSS reads --px / --py).
  useEffect(() => {
    const el = root.current;
    if (!el || !desktop || !finePointer || reduced) return;
    let raf = 0, x = 0, y = 0;
    const move = (e: PointerEvent) => {
      x = e.clientX; y = e.clientY;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const clamp = (v: number) => Math.max(-1, Math.min(1, v));
        el.style.setProperty('--px', clamp((x - (r.left + r.width / 2)) / (r.width / 2)).toFixed(3));
        el.style.setProperty('--py', clamp((y - (r.top + r.height / 2)) / (r.height / 2)).toFixed(3));
      });
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      window.removeEventListener('pointermove', move);
      cancelAnimationFrame(raf);
      el.style.removeProperty('--px'); el.style.removeProperty('--py');
    };
  }, [desktop, finePointer, reduced]);

  return (
    <div ref={root} className="floaters" data-state={state} data-motion={reduced ? 'still' : 'on'}>
      {list.map((f) => {
        const style = {
          left: `${f.x}%`,
          top: desktop ? `${f.y}%` : `${f.y}px`,
          width: `${f.size}px`,
          '--depth': f.depth,
          '--dur': `${f.dur}s`,
          '--delay': `${-(f.x % f.dur)}s`, // start mid-loop, each at its own point
        } as CSSProperties;
        return (
          <div key={f.id} className="floater" data-floater={f.id} data-kind={f.kind} style={style}>
            <div className="floater-lean">
              <div className="floater-drift">
                <img className="floater-img" src={src(f.kind)} alt="" width={f.size} height={f.size} decoding="async" draggable={false} />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
