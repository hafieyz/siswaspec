import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// tailwind-merge must know the site's named spacing steps (src/styles/islands.css)
// to see that `p-2 p-sm` conflict.
const twMerge = extendTailwindMerge({ extend: { theme: { spacing: ['xs', 'sm', 'md', 'lg', 'xl'] } } });

/** shadcn's class helper: joins classes and lets later Tailwind classes win. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
