# 0010 Phone speed budget enforced in CI

Status: Accepted (2026-12-04)

## Decision
- **Bundle size:** a small script sums the compressed (gzip) JS each page
  loads from `dist/` and fails if more than **120 KB** above the recorded
  baseline. The baseline lives in the repo.
- **Lighthouse:** Lighthouse CI runs the mobile preset **3 times** against the
  built site and takes the median. It fails if the performance score is more
  than **5 points** below the recorded baseline.
- Islands load only where used (ADR 0007).
- Raising either baseline needs a new ADR.

## Consequences
- React (about 45 KB compressed) plus Motion (about 35 KB) leave about 40 KB
  for components on a page that uses both; heavy components get rejected or
  trimmed.
