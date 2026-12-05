// The hero's Floaters (spec: docs/specs/hero-redesign.md): small laptops,
// parts, price tags and course icons around the Headline. Decorative only:
// the placeholder is aria-hidden and nothing here takes clicks or focus.
//
// - They drift slowly (CSS) and, on desktop, lean toward the pointer.
// - When a question is sent they gather into the Ask box and fade; hero.js
//   waits for that before it makes the hero Compact (which hides them).
// - Reduced motion: they stand still, never gather, and three.js never loads.
// - Desktop: the solid ones (laptop, RAM, GPU, CPU) become three.js models
//   (scene3d.ts); until then, or without WebGL, their drawings show.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { askBoxCenter, heroCompact, on } from '@/lib/bridge';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useTheme } from '@/lib/useTheme';
import { ICONS } from './icons';
import { DESKTOP, PHONE, SOLID } from './layout';
import type { Scene } from './scene3d';

const DESKTOP_QUERY = '(min-width: 900px)';

export default function HeroFloaters() {
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const finePointer = useMediaQuery('(hover: hover) and (pointer: fine)');
  const reduced = useReducedMotion();
  const theme = useTheme();
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Scene | null>(null);
  const [state, setState] = useState<'idle' | 'gathering'>('idle');
  const [live3d, setLive3d] = useState(false);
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

  // Desktop 3D, after the page has loaded and the browser is idle.
  useEffect(() => {
    if (!desktop || reduced) return;
    let cancelled = false;
    const go = async () => {
      const { startScene, webglAvailable } = await import('./scene3d');
      if (cancelled || !webglAvailable() || !root.current || !canvas.current) return;
      try {
        const s = await startScene(root.current, canvas.current, theme);
        if (cancelled) { s.dispose(); return; }
        scene.current = s;
        setLive3d(true);
      } catch (err) {
        console.warn('[hero-floaters] 3D unavailable; keeping the drawings', err);
      }
    };
    const idle = (cb: () => void) => {
      if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(cb, { timeout: 2000 });
      else setTimeout(cb, 200);
    };
    const start = () => idle(() => { void go(); });
    if (document.readyState === 'complete') start(); else window.addEventListener('load', start, { once: true });
    return () => {
      cancelled = true;
      window.removeEventListener('load', start);
      scene.current?.dispose();
      scene.current = null;
      setLive3d(false);
    };
    // The theme is not a dependency: the effect below applies it to the
    // running scene without restarting it.
  }, [desktop, reduced]);

  useEffect(() => { scene.current?.setTheme(theme); }, [theme]);

  return (
    <div ref={root} className="floaters" data-state={state} data-3d={live3d ? 'live' : 'off'} data-motion={reduced ? 'still' : 'on'}>
      {list.map((f) => {
        const Icon = ICONS[f.kind];
        const style = {
          left: `${f.x}%`,
          top: desktop ? `${f.y}%` : `${f.y}px`,
          width: `${f.size}px`,
          '--depth': f.depth,
          '--dur': `${f.dur}s`,
          '--delay': `${-(f.x % f.dur)}s`, // start mid-loop, each at its own point
        } as CSSProperties;
        return (
          <div key={f.id} className="floater" data-floater={f.id} data-kind={f.kind} data-solid={desktop && SOLID.has(f.kind) ? '' : undefined} style={style}>
            <div className="floater-lean">
              <div className="floater-drift"><Icon /></div>
            </div>
          </div>
        );
      })}
      {desktop && !reduced && <canvas ref={canvas} className="floaters-canvas" />}
    </div>
  );
}
