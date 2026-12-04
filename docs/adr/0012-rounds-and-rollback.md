# 0012 Small rounds, preview before merge, rollback by revert

Status: Accepted (2026-12-04)

## Decision
- Each round: branch → draft PR (CI green) → Netlify deploy preview checked by
  the owner → merge only on the owner's say-so.
- Round 1 is foundation only, with no visible change (spec, "Rounds").
- The pilot is a self-contained section (Leaderboard podium, tips, or Quick
  Match result cards); the owner picks it. The AI answer area moves last.
- No measurement freeze.
- A bad round is undone by reverting its PR. No feature flags or kill
  switches.
