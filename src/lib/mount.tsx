// Mounts one island into its placeholder (ADR 0007). The placeholder's old
// markup is the fallback: it stays in place until the island has rendered,
// and comes back (with its event listeners intact) if the island throws.
import { Component, StrictMode, useEffect, type ComponentType, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/islands.css';

class Boundary extends Component<{ onError: (err: unknown) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(err: unknown) { this.props.onError(err); }
  render() { return this.state.failed ? null : this.props.children; }
}

function Ready({ onReady, children }: { onReady: () => void; children: ReactNode }) {
  useEffect(onReady, []); // runs after every child has committed
  return children;
}

export function mountIsland(el: HTMLElement, Island: ComponentType): Promise<void> {
  const fallback = Array.from(el.childNodes);
  const host = document.createElement('div');
  host.style.display = 'contents';
  const root = createRoot(host);
  let mounted = false;

  return new Promise((resolve, reject) => {
    const onError = (err: unknown) => {
      if (mounted) el.replaceChildren(...fallback);
      el.dataset.islandState = 'failed';
      setTimeout(() => root.unmount(), 0); // not during React's own commit
      if (mounted) console.error(`[islands] ${el.dataset.island} crashed; showing the fallback`, err);
      else reject(err);
    };
    const onReady = () => {
      mounted = true;
      el.replaceChildren(host);
      resolve();
    };
    root.render(
      <StrictMode>
        <Boundary onError={onError}>
          <Ready onReady={onReady}><Island /></Ready>
        </Boundary>
      </StrictMode>,
    );
  });
}
