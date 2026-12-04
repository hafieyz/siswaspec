# 0009 Tests pass every round; CI blocks merges

Status: Accepted (2026-12-04); enforcement amended by [0013](0013-merge-gate-is-a-working-rule.md)

## Decision
- Every round keeps all tests green: the 15 browser test files in
  `tests/browser/`, axe in light and dark mode, and the script tests
  (`node --test .github/scripts/*.test.mjs`).
- Each new island gets its browser test written **first**. It checks: the
  island mounts, the fallback shows if it fails, dark mode, reduce motion,
  axe clean, 44px phone targets.
- Playwright stays the main tool and runs against the built `dist/`.
  Vitest is added only for pure logic in `src/lib/` (bridge, formatters), not
  components.
- A GitHub Actions workflow on every PR runs: `npm ci`, `tsc --noEmit`,
  `npm run build`, Vitest, the script tests, every browser test against
  `dist/`, the speed budget (ADR 0010), the CSP check (ADR 0008) and
  `npm audit` (ADR 0011). Any failure blocks the merge (as a working rule;
  see ADR 0013).

## Consequences
- Tests that reach into old globals are rewritten only when that code moves.
