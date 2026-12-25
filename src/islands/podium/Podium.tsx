// The Leaderboard podium (owner, 2026-12-07): our own build in the style of
// 21st.dev's "Leaderboard Podium" (its code is not used). Three blocks shown
// 2-1-3, 1st tallest, a short-name badge on each place ("UTM") and a crown on
// 1st; the scores count up.
//
// - Data: app.renderLeaderboard keeps the top 3 on the placeholder and fires
//   siswaspec:podium; readPodium (bridge) is the only way in (ADR 0006).
// - No real top 3 yet: an empty podium with only "?" badges on screen ("Belum
//   ada" for screen readers) and the mascot on 1st, never made-up names.
// - It plays once, when it first comes into view, and again only when the
//   top 3 itself changes. Reduced motion: everything in place at once.
// - Animation: Motion's mini animate (motion/mini, a few KB, on the browser's
//   own Web Animations) with Motion's spring. Motion's React components with
//   LazyMotion cost about 31 KB gzip, which the islands budget (ADR 0010)
//   cannot take.
// - Only transforms and opacity move, and the placeholder reserves the
//   podium's height (styles.css), so nothing on the page shifts.
// - Reading order is 1, 2, 3 (an <ol>); CSS shows 2-1-3.
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { animate } from 'motion/mini';
import { spring } from 'motion';
import { on, readPodium, type PodiumData } from '@/lib/bridge';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { shortName } from './shortName';
import { t } from '@/lib/i18n';

// The blocks rise 3rd, 2nd, then 1st, so the winner lands last.
const PLACES = [
  { place: 1, label: t('podium.first'), delay: 0.3 },
  { place: 2, label: t('podium.second'), delay: 0.15 },
  { place: 3, label: t('podium.third'), delay: 0 },
] as const;
const HEAD_AFTER = 0.35; // the badge and name follow their block
const COUNT_MS = 1000;

// Where each part starts before it plays (constant objects, so React never
// rewrites them over the end state Motion leaves behind).
// The empty podium's 1st place is for the mascot (owner, 2026-12-25). It is
// the site's own markup (app.emptyPal), so the island only makes room for it.
// A constant, so React calls it once and leaves the contents alone.
const palPlace = (el: HTMLDivElement | null) => { if (el && !el.firstChild) document.dispatchEvent(new CustomEvent('siswaspec:podium-empty', { detail: el })); };

const HEAD_FROM: CSSProperties = { opacity: 0, transform: 'translateY(12px)' };
const CROWN_FROM: CSSProperties = { opacity: 0, transform: 'scale(0.4) rotate(-20deg) translateY(6px)' };
const BLOCK_FROM: CSSProperties = { transform: 'scaleY(0)' };

function useInViewOnce(ref: RefObject<Element | null>): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); }
    }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, [ref, seen]);
  return seen;
}

function useCountUp(target: number, run: boolean, still: boolean, delayS: number): number {
  const [value, setValue] = useState(still ? target : 0);
  useEffect(() => {
    if (still) { setValue(target); return; }
    if (!run) { setValue(0); return; }
    let raf = 0;
    const start = performance.now() + delayS * 1000;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / COUNT_MS));
      setValue(Math.round(target * (1 - (1 - t) ** 3)));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, run, still, delayS]);
  return value;
}

function Crown() {
  return (
    <svg className="podium-crown-icon" viewBox="0 0 24 16" aria-hidden="true" focusable="false">
      <path d="M2 14 L1 3 L7.5 8 L12 1 L16.5 8 L23 3 L22 14 Z" />
    </svg>
  );
}

function Place({ spec, data, play, still }: { spec: (typeof PLACES)[number]; data: PodiumData; play: boolean; still: boolean }) {
  const entry = data.state === 'ready' ? data.places[spec.place - 1] : null;
  const headDelay = spec.delay + HEAD_AFTER;
  const score = useCountUp(entry?.score ?? 0, play && !!entry, still, headDelay);
  const badge = entry ? shortName(entry.name) : '?';
  const head = useRef<HTMLDivElement>(null);
  const crown = useRef<HTMLSpanElement>(null);
  const block = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!play || still || !head.current || !block.current) return;
    const runs = [
      animate(block.current, { transform: ['scaleY(0)', 'scaleY(1)'] }, { type: spring, duration: 0.7, bounce: 0.25, delay: spec.delay }),
      animate(head.current, { opacity: [0, 1], transform: ['translateY(12px)', 'translateY(0px)'] }, { duration: 0.4, ease: 'easeOut', delay: headDelay }),
    ];
    if (crown.current) {
      runs.push(animate(crown.current, { opacity: [0, 1], transform: ['scale(0.4) rotate(-20deg) translateY(6px)', 'scale(1) rotate(0deg) translateY(0px)'] }, { type: spring, duration: 0.6, bounce: 0.5, delay: headDelay + 0.3 }));
    }
    return () => runs.forEach((r) => r.cancel());
  }, [play, still, spec.delay, headDelay]);

  return (
    <li className="podium-place" data-place={spec.place}>
      <div ref={head} className="podium-head" style={still ? undefined : HEAD_FROM}>
        {spec.place === 1 && !entry && <div className="podium-pal" ref={palPlace} />}
        {spec.place === 1 && entry && (
          <span ref={crown} className="podium-crown" style={still ? undefined : CROWN_FROM}>
            <Crown />
          </span>
        )}
        {(entry || spec.place !== 1) && <span className="podium-badge" aria-hidden="true" data-long={badge.length > 4 || undefined}>{badge}</span>}
        <span className="sr-only">{spec.label}: </span>
        {entry ? (
          <a className="uni-link podium-name" role="button" tabIndex={0} data-uni={entry.name} title={entry.name}><span className="podium-name-text">{entry.name}</span></a>
        ) : (
          // Empty: the "?" badge says it on screen; the words are for screen readers.
          <span className="sr-only">{t('podium.empty')}</span>
        )}
        {entry && <span className="podium-score" aria-hidden="true">{score}</span>}
        {entry && <span className="sr-only">{t('podium.score', { score: entry.score })}</span>}
      </div>
      <div ref={block} className="podium-block" aria-hidden="true" style={still ? undefined : BLOCK_FROM}>
        <span className="podium-rank">{spec.place}</span>
      </div>
    </li>
  );
}

function Stage({ data, still }: { data: PodiumData; still: boolean }) {
  const ref = useRef<HTMLOListElement>(null);
  const inView = useInViewOnce(ref);
  const play = still || inView;
  return (
    <ol ref={ref} className="podium-stage" aria-label={t('podium.stage-label')}>
      {PLACES.map((spec) => <Place key={spec.place} spec={spec} data={data} play={play} still={still} />)}
    </ol>
  );
}

export default function Podium() {
  const [data, setData] = useState<PodiumData>(() => readPodium());
  useEffect(() => on('siswaspec:podium', () => setData(readPodium())), []);
  const still = useReducedMotion();
  // A new top 3 is a new Stage, so it plays again (once it is in view).
  const key = data.state + ':' + data.places.map((p) => `${p.name}=${p.score}`).join('|');
  return (
    <div className="podium-island" data-podium-state={data.state}>
      <Stage key={key} data={data} still={still} />
    </div>
  );
}
