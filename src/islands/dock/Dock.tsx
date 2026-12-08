// The phone dock (owner, 2026-12-08): 21st.dev's Live Activity Dock in place
// of the phone bottom bar. The old #bottom-nav in index.html is its fallback
// (ADR 0007), and desktop keeps its header navbar.
//
// - The 21st.dev look (owner picked it over a labelled version): square icon
//   tiles in a compact dock centred above the bottom edge. Each tile is named
//   for screen readers (Utama, Teroka, ...). The page you are on is a soft
//   amber tile with a dot under it (aria-current="page"); Lagi gets the same
//   look while one of its pages (Bandingkan, Kongsi, Q&A) shows.
// - The tiles carry the old bar's data-act / data-arg, so app.js's delegated
//   click handler does the switching, and Lagi keeps id="bottom-nav-more" so
//   the Lagi sheet opens from it and gives focus back to it (ADR 0006).
// - Tanya's live state is on the Utama tile, only once you have left Utama
//   while an answer is coming (tanyaActivity.ts): a running dot, then a check
//   or "!". Tapping the tile then opens a card above the dock with "Lihat
//   jawapan" (or "Cuba lagi"); it never opens by itself.
// - It hides while a sheet is open and while typing in the Ask box (the old
//   bar's rules, styles.css), and floats above the phone's home bar.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { LiveActivityDock, type DockItem } from '@/components/ui/live-activity-dock';
import { on, readAdvisor, readTab, type AdvisorState } from '@/lib/bridge';
import { initialTanya, nextTanya, tanyaShows } from './tanyaActivity';

const MORE_TABS = ['compare', 'share', 'qa'];

const icon = (paths: ReactNode) => (
  <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">{paths}</svg>
);

const ICONS = {
  dashboard: icon(<><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /></>),
  explore: icon(<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>),
  leaderboard: icon(<><path d="M8 21h8" /><path d="M12 17v4" /><path d="M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M17 5h3v2a3 3 0 0 1-3 3" /><path d="M7 5H4v2a3 3 0 0 0 3 3" /></>),
  quickmatch: icon(<><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /><circle cx="12" cy="12" r="0.5" /></>),
  more: icon(<><circle cx="5" cy="12" r="1.25" /><circle cx="12" cy="12" r="1.25" /><circle cx="19" cy="12" r="1.25" /></>),
};

const TABS = [
  { id: 'dashboard', label: 'Utama' },
  { id: 'explore', label: 'Teroka' },
  { id: 'leaderboard', label: 'Leaderboard' },
  { id: 'quickmatch', label: 'Quick Match' },
] as const;

const goHome = { 'data-act': 'tab', 'data-arg': 'dashboard' };

export default function Dock() {
  const [tab, setTab] = useState(readTab);
  const [advisor, setAdvisor] = useState<AdvisorState>(readAdvisor);
  const [track, setTrack] = useState(() => initialTanya(readTab(), readAdvisor().state));
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    const offTab = on('siswaspec:tab', ({ tab: t }) => { setTab(t); setTrack((s) => nextTanya(s, { tab: t })); });
    const offAdvisor = on('siswaspec:advisor', (a) => { setAdvisor(a); setTrack((s) => nextTanya(s, { advisor: a.state })); });
    return () => { offTab(); offAdvisor(); };
  }, []);

  const shows = tanyaShows(track);
  // A new state never arrives with its card already open (it opens on a tap only).
  useEffect(() => { setExpanded(null); }, [shows]);

  const items = useMemo<DockItem[]>(() => {
    const tiles: DockItem[] = TABS.map(({ id, label }) => ({
      id, label, icon: ICONS[id], current: tab === id, attrs: { 'data-act': 'tab', 'data-arg': id },
    }));
    const home = tiles[0];
    home.liveLabel = 'Jawapan Tanya';
    if (shows === 'running') home.status = 'running';
    if (shows === 'done') {
      home.status = 'done';
      home.attrs = { 'data-arg': 'dashboard' };
      home.activity = {
        title: 'Jawapan sedia',
        detail: 'Tanya SiswaSpecs sudah menjawab soalan anda.',
        actions: [{ label: 'Lihat jawapan', tone: 'primary', attrs: goHome }],
      };
    }
    if (shows === 'failed') {
      home.status = 'error';
      home.attrs = { 'data-arg': 'dashboard' };
      home.activity = {
        title: 'Jawapan tidak sampai',
        detail: advisor.message || undefined,
        actions: advisor.retry
          ? [{ label: 'Lihat', tone: 'ghost', attrs: goHome }, { label: 'Cuba lagi', tone: 'primary', attrs: { 'data-act': 'ai-retry' } }]
          : [{ label: 'Lihat', tone: 'primary', attrs: goHome }],
      };
    }
    tiles.push({
      id: 'more', label: 'Lagi', icon: ICONS.more,
      attrs: {
        id: 'bottom-nav-more', 'data-act': 'more-open', 'aria-haspopup': 'dialog', 'aria-controls': 'more-sheet',
        ...(MORE_TABS.includes(tab) ? { 'data-current': 'true' } : {}),
      },
    });
    return tiles;
  }, [tab, shows, advisor.message, advisor.retry]);

  return (
    <nav id="bottom-nav" className="bottom-nav is-dock" aria-label="Navigasi bawah">
      <LiveActivityDock
        items={items}
        reflection={false}
        aria-label="Halaman"
        expandedId={expanded}
        onExpandedChange={setExpanded}
        className="dock-shell"
      />
    </nav>
  );
}
