// A column that scrolls forever: its content, then a hidden copy of it, moved
// by half their height. After 21st.dev's Marquee 03 (THIRD_PARTY.md).
//
// The motion and every way of stopping it are CSS (src/styles/islands.css,
// "Marquee"). Children come from a function, so the copy can be drawn without
// tab stops: it is for the eye and the pointer only.
import { useRef, type CSSProperties, type FocusEvent, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface MarqueeProps {
  /** Seconds for one full round. */
  duration: number;
  reverse?: boolean;
  className?: string;
  children: (copy: boolean) => ReactNode;
}

export function Marquee({ duration, reverse = false, className, children }: MarqueeProps) {
  const track = useRef<HTMLDivElement>(null);
  // Keyboard focus: the card may be above the visible part, where nothing can
  // scroll to it. Put the column at its start first, then show the card.
  const onFocus = (e: FocusEvent<HTMLDivElement>) => {
    if (!e.target.matches(':focus-visible')) return;
    track.current?.getAnimations().forEach((a) => { a.currentTime = reverse ? duration * 1000 - 1 : 0; });
    e.target.scrollIntoView({ block: 'nearest' });
  };
  return (
    <div className={cn('marquee', className)} onFocus={onFocus} onBlur={(e) => { e.currentTarget.scrollTop = 0; }}>
      <div ref={track} className="marquee-track" data-reverse={reverse || undefined}
        style={{ '--marquee-duration': `${duration}s` } as CSSProperties}>
        <div className="marquee-half">{children(false)}</div>
        <div className="marquee-half marquee-copy" aria-hidden="true">{children(true)}</div>
      </div>
    </div>
  );
}
