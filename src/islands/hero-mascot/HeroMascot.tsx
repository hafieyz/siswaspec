// The hero mascot (owner, 2026-12-12, from the hero mockup): the SiswaSpecs
// mascot above the Headline, with a speech bubble that reacts to the student
// (mascotLine.ts). Decoration: the scene is aria-hidden, because the Ask box
// and the status line already say everything the bubble says.
//
// - First paint is a 10 KB still picture (index.html); this island loads
//   after the page has, and swaps in the animation once its sheet is ready.
//   The sheet is the one the chat header mascot uses, so it loads once.
// - Clicking the mascot puts the cursor in the Ask box on desktop and the
//   bubble asks for the course; on phones (no hover) it only changes the
//   bubble, so the keyboard never pops up.
// - It animates only while on screen; reduced motion holds one still pose.
// - The desktop hero draws the big sheet; resizing across 900px swaps it.
// - During a festive theme it wears one accessory and its first greeting
//   changes (docs/specs/festive-mascot.md); the other lines do not.
import { useEffect, useRef, useState } from 'react';
import { focusHeroAsk, on, onHeroAsk } from '@/lib/bridge';
import { t } from '@/lib/i18n';
import { REDUCE_QUERY } from '@/lib/useReducedMotion';
import { mountAvatar, pickSheet, type AvatarPlayer, type Decorate } from '@/lib/siswa-motion';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { currentTheme, FLAG } from '../festive/festive';
import { HELLO, nextLine, type MascotSignal } from './mascotLine';

export const SHEET = '/assets/brand/siswa-mascot.webp';
export const SHEET_HD = '/assets/brand/siswa-mascot-hd.webp';
export const STILL = '/assets/brand/siswa-mascot-still.webp';

export default function HeroMascot() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<AvatarPlayer | null>(null);
  const [ready, setReady] = useState(false);
  const [line, setLine] = useState(HELLO);
  const [theme] = useState(currentTheme);
  const wear = useRef<Decorate | null>(null);
  const send = (s: MascotSignal) => setLine((now) => nextLine(now, s));

  // Live, so a window that grows past 900px (or shrinks below it) swaps the
  // sheet; the still picture shows while the new one loads.
  const desktop = useMediaQuery('(min-width: 900px)');
  const mood = useRef(HELLO.mood);
  useEffect(() => {
    if (!canvas.current) return;
    // The canvas is hidden until the sheet loads, so measure the mascot box
    // (sized by CSS). The big sheet is for the big desktop hero only: phones
    // keep the small one to spare mobile data.
    const box = canvas.current.closest('.hero-mascot');
    const shown = box ? Math.max(box.clientWidth, box.clientHeight) : 0;
    // Before the hero has laid out the box can measure 0; on desktop the
    // mascot is always big, so that counts as the big sheet.
    const sheet = !desktop ? SHEET : shown ? pickSheet(shown, window.devicePixelRatio, SHEET, SHEET_HD) : SHEET_HD;
    setReady(false);
    const p = mountAvatar(canvas.current, sheet, { reducedQuery: REDUCE_QUERY, onReady: () => setReady(true), decorate: (...a) => wear.current?.(...a) });
    p.setMood(mood.current);
    player.current = p;
    return () => { p.destroy(); player.current = null; };
  }, [desktop]);

  // The accessory comes in its own file, after the mascot. If it can't load,
  // the mascot stays as usual.
  useEffect(() => {
    const look = theme?.look;
    if (!look || look === 'merdeka') return; // its flag is a picture, below
    let gone = false;
    import('../festive/wear')
      .then(({ loadWear }) => loadWear(look, () => window.matchMedia(REDUCE_QUERY).matches))
      .then((w) => { if (!gone) { wear.current = w; player.current?.refresh(); } })
      .catch(() => {});
    return () => { gone = true; wear.current = null; };
  }, [theme]);

  useEffect(() => {
    const offAsk = onHeroAsk((s) => send(s));
    const offAsking = on('siswaspec:asking', () => send({ kind: 'asking' }));
    const offMode = on('siswaspec:hero-mode', ({ compact }) => { if (!compact) send({ kind: 'full' }); });
    return () => { offAsk(); offAsking(); offMode(); };
  }, []);

  // A short line rests back to the greeting.
  useEffect(() => {
    mood.current = line.mood;
    player.current?.setMood(line.mood);
    if (!line.holdMs) return;
    const id = setTimeout(() => send({ kind: 'rest' }), line.holdMs);
    return () => clearTimeout(id);
  }, [line]);

  const tap = () => {
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) focusHeroAsk();
    send({ kind: 'tap' });
  };

  return (
    <div className="hero-mascot-stage" onClick={tap}>
      <p className="hero-bubble" key={line.key}>{t(theme && line.key === HELLO.key ? theme.hello : line.key)}</p>
      {theme?.look === 'merdeka' && <img className="hero-flag" src={FLAG} alt="" width={72} height={100} decoding="async" />}
      {!ready && <img className="hero-mascot-img" src={STILL} alt="" width={320} height={320} decoding="async" />}
      <canvas ref={canvas} className="hero-mascot-canvas" width={320} height={320} hidden={!ready} />
    </div>
  );
}
