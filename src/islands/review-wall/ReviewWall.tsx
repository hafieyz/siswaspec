// The moving review wall in Teroka (docs/specs/review-wall.md): columns of
// review cards that drift up and down, one on phones, two, then three.
//
// - Data: app.renderExploreView keeps the cards on the placeholder and fires
//   siswaspec:review-wall; readReviewWall (bridge) is the only way in
//   (ADR 0006). Everything a student wrote is rendered as text.
// - A card carries data-act="review-open", which the old page's click handler
//   answers with the whole review (like the dock's buttons).
// - It stops under the mouse, with keyboard focus, 4 seconds after a touch,
//   behind an open review, and off screen. Reduced motion never gets here:
//   the page shows its plain cards.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Marquee } from '@/components/ui/marquee';
import { on, readReviewWall, type WallReview } from '@/lib/bridge';
import { t } from '@/lib/i18n';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { deal, repeats } from './columns';

const TOUCH_PAUSE_MS = 4000;
const SECONDS_PER_CARD = 11;

function Photo({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  // Decorative here: the open review shows it with its description.
  return <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)}
    className="block aspect-video w-full bg-paper-2 object-cover" />;
}

function WallCard({ r, copy }: { r: WallReview; copy: boolean }) {
  return (
    <button type="button" data-act="review-open" data-id={r.id} aria-haspopup="dialog" tabIndex={copy ? -1 : undefined} aria-hidden={copy || undefined}
      className="wall-card block w-full cursor-pointer overflow-hidden rounded-lg border border-solid border-border bg-card p-0 text-left font-sans text-ink transition-colors hover:border-accent-deep">
      {r.photo && <Photo src={r.photo} />}
      <span className="flex flex-col gap-2.5 p-md">
        <span className="flex items-center gap-2.5">
          <span aria-hidden="true" className="grid size-9 flex-none place-items-center rounded-full bg-accent-wash text-sm font-bold">{r.name.charAt(0).toUpperCase()}</span>
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold">{r.name}</span>
            <span className="block truncate text-xs text-muted-foreground">{r.from}</span>
          </span>
        </span>
        <span className="flex items-baseline justify-between gap-sm text-sm">
          <span className="min-w-0 font-semibold wrap-anywhere">{r.laptop}</span>
          <span className="flex-none font-semibold tabular-nums">{r.price}</span>
        </span>
        <span role="img" aria-label={t('strip.stars-aria', { n: r.rating })} className="text-sm leading-none text-gold">
          {'★'.repeat(r.rating)}<span className="text-muted-foreground">{'☆'.repeat(5 - r.rating)}</span>
        </span>
        {r.text && <span className="wall-quote text-sm leading-normal text-ink-2 wrap-anywhere">“{r.text}”</span>}
      </span>
    </button>
  );
}

export default function ReviewWall() {
  const [reviews, setReviews] = useState<WallReview[]>(() => readReviewWall());
  useEffect(() => on('siswaspec:review-wall', () => setReviews(readReviewWall())), []);
  const two = useMediaQuery('(min-width: 640px)');
  const three = useMediaQuery('(min-width: 960px)');
  const columns = useMemo(() => deal(reviews, three ? 3 : two ? 2 : 1).filter((c) => c.length), [reviews, two, three]);

  const wall = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver((es) => setAway(!es[es.length - 1].isIntersecting));
    if (wall.current) io.observe(wall.current);
    return () => io.disconnect();
  }, []);

  const [touched, setTouched] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const onPointerDown = (e: { pointerType: string }) => {
    if (e.pointerType === 'mouse') return;
    clearTimeout(timer.current);
    setTouched(true);
    timer.current = setTimeout(() => setTouched(false), TOUCH_PAUSE_MS);
  };

  return (
    <div ref={wall} onPointerDown={onPointerDown} data-paused={away || touched || undefined} role="group" aria-label={t('wall.title')}
      className="review-wall marquee-group relative flex h-full gap-4 overflow-hidden">
      {columns.map((col, c) => (
        <Marquee key={c} reverse={c % 2 === 1} duration={col.length * repeats(col.length) * SECONDS_PER_CARD} className="min-w-0 flex-1">
          {(copy) => Array.from({ length: repeats(col.length) }, (_, n) =>
            col.map((r) => <WallCard key={`${n}-${r.id}`} r={r} copy={copy || n > 0} />))}
        </Marquee>
      ))}
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-linear-to-b from-paper to-transparent" />
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-paper to-transparent" />
    </div>
  );
}
