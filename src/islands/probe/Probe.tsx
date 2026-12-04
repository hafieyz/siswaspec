// The invisible test island (round 1). It shows nothing to visitors; it exists
// so tests/browser/islands.cjs can prove mounting, Tailwind on the site's own
// variables, dark mode, the reduced-motion hook, the bridge and the fallback.
import { cn } from '@/lib/utils';
import { useReducedMotion } from '@/lib/useReducedMotion';
import { useTheme } from '@/lib/useTheme';

export default function Probe() {
  // Test hook: proves the fallback comes back when an island throws.
  if (document.documentElement.dataset.islandProbeThrow === '1') throw new Error('probe asked to throw');
  const theme = useTheme();
  const reduced = useReducedMotion();
  return (
    <span
      data-probe=""
      data-probe-theme={theme}
      data-reduced={String(reduced)}
      className={cn('block mt-4 p-2 font-sans text-accent-deep dark:underline', 'p-sm')}
    >
      probe
    </span>
  );
}
