// Tip Pelajar Baharu as glow cards (owner, 2026-12-12): the Glow Card Grid
// (src/components/ui/glow-card-grid.tsx) around the same six tips.
//
// - Data: app.renderDashboard keeps the tips on the placeholder and fires
//   siswaspec:tips; readTips (bridge) is the only way in (ADR 0006). Titles
//   and text are rendered as text, icons only from the site's own shapes.
// - Each card holds the same <details class="tip-card"> as the plain cards:
//   open on desktop, closed on phones (titles only, tap to read), and
//   crossing 640px resets them, as before (styles.css keeps the look).
// - The glow is the tip's own line icon, blurred, in the amber accent.
//   Reduced motion: the glow stays out of view (the grid ignores the pointer).
import { useEffect, useState, type SVGProps } from 'react';
import { GlowCard, GlowCardGrid } from '@/components/ui/glow-card-grid';
import { on, readTips, type IconShape, type TipsData } from '@/lib/bridge';

const PHONE = '(max-width: 640px)'; // app.SHEET_QUERY

function LineIcon({ shapes, ...props }: { shapes: IconShape[] } & SVGProps<SVGSVGElement>) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...props}>
      {shapes.map(([Tag, attrs], i) => {
        const El = Tag as 'path';
        return <El key={i} {...(attrs as SVGProps<SVGPathElement>)} />;
      })}
    </svg>
  );
}

function usePhone(): boolean {
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches);
  useEffect(() => {
    const mq = window.matchMedia(PHONE);
    const cb = () => setPhone(mq.matches);
    mq.addEventListener('change', cb);
    return () => mq.removeEventListener('change', cb);
  }, []);
  return phone;
}

export default function Tips() {
  const [data, setData] = useState<TipsData>(() => readTips());
  useEffect(() => on('siswaspec:tips', () => setData(readTips())), []);
  const phone = usePhone();
  // Which tips the reader opened; reset when the page crosses 640px.
  const [open, setOpen] = useState<Record<string, boolean>>({});
  useEffect(() => setOpen({}), [phone]);

  return (
    <GlowCardGrid
      className="tips-container tips-glow min-[721px]:grid-cols-3"
      cardRadius={10}
      iconOpacity={0.35}
      // The demo's 4.2 saturation turns the site's warm-brown card red all
      // round the rim; near 1 the rim stays neutral and only the glow tints it.
      borderSaturate={1.4}
      borderContrast={1.2}
      borderBrightness={1.8}
    >
      {data.tips.map((tip) => (
        <GlowCard key={tip.id} className="bg-card" glow={<LineIcon shapes={tip.icon} className="size-20 text-accent-deep" />}>
          <details
            className="tip-card"
            open={open[tip.id] ?? !phone}
            onToggle={(e) => {
              const now = e.currentTarget.open;
              setOpen((o) => (o[tip.id] === now ? o : { ...o, [tip.id]: now }));
            }}
          >
            <summary><h3><LineIcon shapes={tip.icon} className="tip-icon" />{tip.title}</h3></summary>
            <p>{tip.content}</p>
          </details>
        </GlowCard>
      ))}
    </GlowCardGrid>
  );
}
