// Glow Card Grid, from 21st.dev (community component), code supplied by the
// owner (2026-12-12), copied in as source we own (ADR 0005). Adapted:
// - React types imported, not read from the UMD global;
// - the site's reduced-motion hook (ADR 0005): with reduce on, the glow does
//   not follow the pointer;
// - pointer moves are batched to one update per frame;
// - "use client" dropped (no server components here, components.json rsc: false);
// - GlowCard takes any content: `glow` is the decorative thing blurred behind
//   the card (hidden from screen readers), `children` the card itself. The
//   demo's fixed-height avatar card and select-none are gone, so text cards
//   size to their text and stay selectable;
// - the blurred glow is skipped when nothing can move it (reduced motion, or
//   a touch-only screen: hover:none) and has no will-change: six permanent
//   blurred layers slowed every repaint (a theme switch took 60-220 ms
//   instead of 15 ms in tests/browser/islands.cjs).
// Used by the tips island (src/islands/tips). The demo's outside avatars
// (unavatar.io) are not copied: the CSP allows no outside images.
import * as React from "react";
import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";
import { useReducedMotion } from "@/lib/useReducedMotion";

export type GlowCardGridProps = React.ComponentPropsWithoutRef<"div"> & {
  // Card parameters
  cardRadius?: number;

  // Icon parameters
  iconBlur?: number;
  iconSaturate?: number;
  iconBrightness?: number;
  iconScale?: number;
  iconOpacity?: number;

  // Border parameters
  borderWidth?: number;
  borderBlur?: number;
  borderSaturate?: number;
  borderBrightness?: number;
  borderContrast?: number;

  children: React.ReactNode;
};

export function GlowCardGrid({
  cardRadius = 16,

  iconBlur = 25,
  iconSaturate = 5.0,
  iconBrightness = 1.3,
  iconScale = 4,
  iconOpacity = 0.3,

  borderWidth = 3,
  borderBlur = 10,
  borderSaturate = 4.2,
  borderBrightness = 2.5,
  borderContrast = 2.5,

  className,
  style,
  ...props
}: GlowCardGridProps) {
  const gridRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) return;
    let frame = 0;
    let last: PointerEvent | null = null;

    const update = () => {
      frame = 0;
      const event = last;
      if (!gridRef.current || !event) return;

      const cards = gridRef.current.querySelectorAll<HTMLElement>(
        "[data-slot='glow-card']",
      );

      cards.forEach((card) => {
        const rect = card.getBoundingClientRect();

        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;

        const x = (event.clientX - centerX) / (rect.width / 2);
        const y = (event.clientY - centerY) / (rect.height / 2);

        card.style.setProperty("--pointer-x", x.toFixed(3));
        card.style.setProperty("--pointer-y", y.toFixed(3));
      });
    };

    const handlePointerMove = (event: PointerEvent) => {
      last = event;
      if (!frame) frame = requestAnimationFrame(update);
    };

    document.addEventListener("pointermove", handlePointerMove);

    return () => {
      document.removeEventListener("pointermove", handlePointerMove);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [reduced]);

  return (
    <div
      ref={gridRef}
      className={cn(
        "grid w-full gap-4 sm:grid-cols-2 md:grid-cols-3",
        className,
      )}
      style={
        {
          "--card-radius": `${cardRadius}px`,
          "--card-icon-blur": `${iconBlur}px`,
          "--card-icon-saturate": iconSaturate,
          "--card-icon-brightness": iconBrightness,
          "--card-icon-scale": iconScale,
          "--card-icon-opacity": iconOpacity,
          "--card-border-width": `${borderWidth}px`,
          "--card-border-blur": `${borderBlur}px`,
          "--card-border-saturate": borderSaturate,
          "--card-border-brightness": borderBrightness,
          "--card-border-contrast": borderContrast,
          ...style,
        } as React.CSSProperties
      }
      {...props}
    />
  );
}

export type GlowCardProps = React.ComponentPropsWithoutRef<"div"> & {
  /** Decorative: shown big and blurred behind the card, following the pointer. */
  glow: React.ReactNode;
  children: React.ReactNode;
};

export function GlowCard({ glow, children, className, ...props }: GlowCardProps) {
  const reduced = useReducedMotion();
  return (
    <div
      data-slot="glow-card"
      className={cn(
        "relative h-full w-full overflow-hidden rounded-(--card-radius) ring-1 ring-border transition-[translate,scale] active:scale-[0.98]",
        className,
      )}
      {...props}
    >
      {/* The size container sits on its own layer: on the card itself it
          would stop the card growing with its text (the demo's fixed h-52). */}
      {!reduced && <div className="@container-size pointer-events-none absolute inset-0 [@media(hover:none)]:hidden overflow-hidden rounded-(--card-radius) [clip-path:inset(0_round_var(--card-radius))]">
        <div
          aria-hidden="true"
          className={cn(
            "absolute inset-0 flex items-center justify-center",
            "translate-x-[calc(var(--pointer-x,-10)*50cqi)] translate-y-[calc(var(--pointer-y,-10)*50cqh)] translate-z-0 scale-(--card-icon-scale)",
            "blur-(--card-icon-blur) brightness-(--card-icon-brightness) saturate-(--card-icon-saturate)",
            "opacity-(--card-icon-opacity)",
          )}
        >
          {glow}
        </div>
      </div>}

      <div className="relative z-1 h-full">{children}</div>

      <div
        className={cn(
          "pointer-events-none absolute inset-0 translate-z-0 rounded-(--card-radius)",
          "border-(length:--card-border-width) border-solid border-transparent",
          "backdrop-blur-(--card-border-blur) backdrop-brightness-(--card-border-brightness) backdrop-contrast-(--card-border-contrast) backdrop-saturate-(--card-border-saturate)",
          "[clip-path:inset(0_round_var(--card-radius))]",
        )}
        style={
          {
            maskImage:
              "linear-gradient(#fff 0 100%), linear-gradient(#fff 0 100%)",
            maskOrigin: "border-box, padding-box",
            maskClip: "border-box, padding-box",
            maskComposite: "exclude",
            WebkitMaskComposite: "xor",
          } as React.CSSProperties
        }
      />
    </div>
  );
}

export default GlowCardGrid;
