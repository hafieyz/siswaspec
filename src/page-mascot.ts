// The moving mascot on a plain page (jadi-rakan.html), without React: each
// <canvas data-mascot> takes the place of the still picture before it once the
// sheet has loaded. It waits for the page, and for its own turn on screen, so
// the language that is not showing loads nothing.
import { mountAvatar } from './lib/siswa-motion';

const SHEET = '/assets/brand/siswa-mascot.webp';

function start(): void {
  const seen = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      seen.unobserve(target);
      const canvas = target.querySelector<HTMLCanvasElement>('canvas[data-mascot]')!;
      mountAvatar(canvas, SHEET, {
        onReady: () => {
          canvas.hidden = false;
          target.querySelector('img')!.hidden = true;
        },
      });
    }
  });
  document.querySelectorAll('canvas[data-mascot]').forEach((c) => seen.observe(c.parentElement!));
}

if (document.readyState === 'complete') start();
else window.addEventListener('load', start, { once: true });
