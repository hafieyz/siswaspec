// When the Utama tile shows Tanya's live state (owner, 2026-12-08):
// - only once you have left Utama while an answer is still coming (on Utama
//   the thinking orb already shows it);
// - running dot while it comes, a check when it arrives, "!" when it fails;
// - it clears as soon as you are back on Utama, however you got there.
import type { AdvisorState } from '@/lib/bridge';

type Advisor = AdvisorState['state'];
export interface TanyaTrack { tab: string; advisor: Advisor; away: boolean }
export type TanyaShows = 'none' | 'running' | 'done' | 'failed';

const HOME = 'dashboard';

export function initialTanya(tab: string, advisor: Advisor): TanyaTrack {
  return { tab, advisor, away: tab !== HOME && advisor === 'working' };
}

export function nextTanya(s: TanyaTrack, change: { tab: string } | { advisor: Advisor }): TanyaTrack {
  if ('tab' in change) {
    const tab = change.tab;
    if (tab === HOME) return { ...s, tab, away: false };
    return { ...s, tab, away: s.away || s.advisor === 'working' };
  }
  const advisor = change.advisor;
  if (advisor === 'idle') return { ...s, advisor, away: false };
  if (advisor === 'working') return { ...s, advisor, away: s.away || s.tab !== HOME };
  return { ...s, advisor };
}

export function tanyaShows(s: TanyaTrack): TanyaShows {
  if (!s.away || s.tab === HOME) return 'none';
  if (s.advisor === 'working') return 'running';
  if (s.advisor === 'done') return 'done';
  if (s.advisor === 'failed') return 'failed';
  return 'none';
}
