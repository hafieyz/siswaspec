// The chat header mascot (owner, 2026-12-12): the SiswaSpecs mascot in place
// of the sparkle beside "SiswaSpecs AI". Its mood follows the advisor through
// the bridge (ADR 0006): it looks down and types while an answer is being
// worked out, talks while the words stream in, and otherwise blinks and
// follows the pointer. It is decoration (aria-hidden): the title beside it
// already names the AI. The sparkle stays until the sprite sheet has loaded,
// and for good if it never does (ADR 0007).
import { useEffect, useRef, useState } from 'react';
import { on, readAvatarMood } from '@/lib/bridge';
import { REDUCE_QUERY } from '@/lib/useReducedMotion';
import { mountAvatar, type AvatarPlayer } from '@/lib/siswa-motion';

// The same sheet as the hero mascot, so the browser loads it once.
const SHEET = '/assets/brand/siswa-mascot.webp';

const Sparkle = () => (
  <svg className="ai-avatar-sparkle" aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3l-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3z" />
  </svg>
);

export default function Avatar() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<AvatarPlayer | null>(null);
  const [mood, setMood] = useState(readAvatarMood);
  const [ready, setReady] = useState(false);

  useEffect(() => on('siswaspec:avatar-mood', (d) => setMood(d.mood)), []);

  useEffect(() => {
    if (!canvas.current) return;
    const p = mountAvatar(canvas.current, SHEET, { reducedQuery: REDUCE_QUERY, onReady: () => setReady(true) });
    player.current = p;
    p.setMood(readAvatarMood());
    return () => { p.destroy(); player.current = null; };
  }, []);

  useEffect(() => { player.current?.setMood(mood); }, [mood]);

  return (
    <>
      {!ready && <Sparkle />}
      <canvas ref={canvas} className="ai-avatar-canvas" aria-hidden="true" width={132} height={132} hidden={!ready} />
    </>
  );
}
