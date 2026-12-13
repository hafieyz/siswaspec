// The island loader (ADR 0007): the only new script every page loads, so it
// stays tiny and imports no React. It finds <div data-island="<name>">
// placeholders and, once the page has loaded, loads each island only when it
// comes near the screen. If
// anything fails, the placeholder keeps its old markup and data-island-state
// reads "failed".
import type { ComponentType } from 'react';
import { emit } from './lib/bridge';

type IslandModule = { default: ComponentType };

// Every island, by its data-island name. A name not listed here is an error.
const islands: Record<string, () => Promise<IslandModule>> = {
  probe: () => import('./islands/probe/Probe'),
  'hero-floaters': () => import('./islands/hero-floaters/HeroFloaters'),
  toaster: () => import('./islands/toaster/Toaster'),
  podium: () => import('./islands/podium/Podium'),
  dock: () => import('./islands/dock/Dock'),
  tips: () => import('./islands/tips/Tips'),
  avatar: () => import('./islands/avatar/Avatar'),
  'hero-mascot': () => import('./islands/hero-mascot/HeroMascot'),
};

async function load(el: HTMLElement, name: string): Promise<void> {
  el.dataset.islandState = 'loading';
  try {
    const [{ mountIsland }, mod] = await Promise.all([import('./lib/mount'), islands[name]()]);
    await mountIsland(el, mod.default);
    el.dataset.islandState = 'mounted';
    emit('siswaspec:island-mounted', { name });
  } catch (err) {
    el.dataset.islandState = 'failed';
    console.error(`[islands] ${name} failed to load; keeping the fallback`, err);
  }
}

// Islands wait until the page has loaded and the browser is idle, then load
// as they come near the screen. Their JS (React) must never compete with the
// fonts and the first paint: the hero's Headline is the Lighthouse LCP
// element, and on a short page (before the reviews arrive) even the invisible
// probe at the bottom counts as near the screen. Every island has working
// markup underneath, so nothing the visitor needs waits for this.
function afterLoad(cb: () => void): void {
  const idle = () => (typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback(cb, { timeout: 3000 }) : setTimeout(cb, 300));
  if (document.readyState === 'complete') idle();
  else window.addEventListener('load', idle, { once: true });
}

function start(): void {
  afterLoad(() => {
    const ask = document.querySelector<HTMLElement>("#hero-ask .hero-ask-send");
    if (ask) void import("./lib/liquidGlass").then(({ addGlass }) => addGlass(ask)).catch(() => {});
  });
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const el = entry.target as HTMLElement;
      io.unobserve(el);
      void load(el, el.dataset.island!);
    }
  }, { rootMargin: '400px 0px' });

  document.querySelectorAll<HTMLElement>('[data-island]').forEach((el) => {
    const name = el.dataset.island ?? '';
    if (!Object.hasOwn(islands, name)) {
      el.dataset.islandState = 'failed';
      console.error(`[islands] unknown island "${name}"`);
      return;
    }
    el.dataset.islandState = 'waiting';
    afterLoad(() => io.observe(el));
  });
}

start();
