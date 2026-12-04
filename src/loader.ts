// The island loader (ADR 0007): the only new script every page loads, so it
// stays tiny and imports no React. It finds <div data-island="<name>">
// placeholders and loads each island only when it comes near the screen. If
// anything fails, the placeholder keeps its old markup and data-island-state
// reads "failed".
import type { ComponentType } from 'react';
import { emit } from './lib/bridge';

type IslandModule = { default: ComponentType };

// Every island, by its data-island name. A name not listed here is an error.
const islands: Record<string, () => Promise<IslandModule>> = {
  probe: () => import('./islands/probe/Probe'),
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

function start(): void {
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
    io.observe(el);
  });
}

start();
