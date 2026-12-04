# 0012 Small rounds, preview before merge, rollback by revert

Status: Accepted (2026-12-04)

## Decision
- Each round: branch → draft PR (CI green) → Netlify deploy preview checked by
  the owner → merge only on the owner's say-so.
- Round 1 is foundation only, with no visible change (spec, "Rounds").
- The pilot is a self-contained section; the owner picks it. The AI answer
  area moves last.
- No measurement freeze.
- A bad round is undone by reverting its PR. No feature flags or kill
  switches.

## Amendment (2026-12-04): the hero is the pilot
The owner picked the Dashboard hero as the pilot (`docs/specs/hero-redesign.md`)
instead of the podium, tips or Quick Match cards. The rule that the AI answer
area moves last is relaxed only as far as the Compact hero needs: the Answer
shows right under the Ask box after the first question. Streaming, steps,
cards and counts are unchanged and still move last.
