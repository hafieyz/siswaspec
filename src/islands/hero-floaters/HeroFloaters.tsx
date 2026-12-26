// The hero's Floaters (spec: docs/specs/hero-redesign.md): small 3D pictures
// of laptops, computer parts, price tags and course icons around the Headline
// (Microsoft Fluent Emoji 3D, MIT). Decorative only: the placeholder is
// aria-hidden, the pictures have empty alt, nothing takes clicks or focus.
//
// - They drift slowly (CSS) and, on desktop, lean toward the pointer.
// - When a question is sent they fade out with the Headline (hero.js and
//   styles.css); they used to gather into the Ask box (removed 2026-12-05).
// - Reduced motion: they stand still.
// - During a festive theme they are the theme's pictures, and the sparks take
//   its colour (docs/specs/festive-mascot.md).
// - Only the current layout's pictures load (4 around the mascot on both).
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { currentTheme } from '../festive/festive';
import { DESKTOP, FESTIVE_DESKTOP, FESTIVE_PHONE, PHONE, src } from './layout';

const DESKTOP_QUERY = '(min-width: 900px)';

export default function HeroFloaters() {
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const finePointer = useMediaQuery('(hover: hover) and (pointer: fine)');
  const reduced = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const [theme] = useState(currentTheme);
  const pictures = theme?.pictures;
  // Every festive greeting is wider than the usual one, so on phones the
  // pictures move clear of it even when the theme has none of its own.
  const list = desktop ? (pictures ? FESTIVE_DESKTOP : DESKTOP) : theme ? FESTIVE_PHONE : PHONE;

  // The sparks are plain markup in the hero; styles.css colours them by theme.
  // By id: an island's effects run before it is put on the page (mount.tsx).
  useEffect(() => {
    const hero = document.getElementById('hero');
    if (hero && theme) hero.dataset.festive = theme.look ?? 'greeting'; // the greeting's place depends on it too
  }, [theme]);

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
    <div ref={root} className="floaters" data-motion={reduced ? 'still' : 'on'}>
      {list.map((f, i) => {
        const picture = pictures ? pictures[i] : src(f.kind);
        if (!picture) return null;
        const style = {
          left: `${f.x}%`,
          top: desktop ? `${f.y}%` : f.fromBottom ? `calc(100% - ${f.y}px)` : `${f.y}px`,
          width: `${f.size}px`,
          '--depth': f.depth,
          '--dur': `${f.dur}s`,
          '--n': i,
          '--delay': `${-(f.x % f.dur)}s`, // start mid-loop, each at its own point
        } as CSSProperties;
        return (
          <div key={f.id} className="floater" data-floater={f.id} data-kind={pictures ? undefined : f.kind} data-band={desktop ? undefined : f.fromBottom ? 'bottom' : 'top'} style={style}>
            <div className="floater-lean">
              <div className="floater-drift">
                <img className="floater-img" src={picture} alt="" width={f.size} height={f.size} decoding="async" draggable={false} />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
