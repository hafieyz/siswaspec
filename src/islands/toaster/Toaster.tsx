// Toasts (owner, 2026-12-07): Sonner, fed by app.showToast through the
// bridge. The old #toast in index.html is the fallback, used until this
// island has mounted or if it fails to load (ADR 0007).
//
// Sonner's own inline <style> is stripped at build time (vite.config.ts,
// the CSP has no 'unsafe-inline' for style elements); its stylesheet is
// imported here as a file instead. The site's colours and the bottom offset
// (above the phone's bottom bar and the compare bar) come from styles.css.
import { useEffect } from 'react';
import { Toaster as Sonner, toast } from 'sonner';
import 'sonner/dist/styles.css';
import { on } from '@/lib/bridge';
import { useTheme } from '@/lib/useTheme';

const OFFSET = { bottom: 'var(--toast-bottom)' };

export default function Toaster() {
  const theme = useTheme();
  useEffect(() => {
    const offShow = on('siswaspec:toast', ({ message, action, duration }) => {
      toast(message, {
        duration,
        action: action ? { label: action.label, onClick: () => action.onClick() } : undefined,
      });
    });
    const offHide = on('siswaspec:toast-hide', () => { toast.dismiss(); });
    return () => { offShow(); offHide(); };
  }, []);
  return <Sonner position="bottom-center" theme={theme} offset={OFFSET} mobileOffset={OFFSET} visibleToasts={3} />;
}
