# 0005 shadcn components as owned source; Motion allowed under rules

Status: Accepted (2026-12-04)

## Decision
- **shadcn, standard setup:** `components.json`, the `cn()` helper in
  `src/lib/utils.ts`, components copied into `src/components/ui/` as source we
  own and edit (not an npm package we cannot change).
- shadcn's colour names (`--primary`, `--background`, `--foreground`,
  `--muted`, `--border`, `--ring` …) are mapped onto the site's variables, so
  shadcn components take SiswaSpecs colours in light and dark.
- **Motion** (formerly Framer Motion, MIT, about 35 KB compressed) is allowed,
  loaded only by islands that use it, and counted in the speed budget
  (ADR 0010).
- Every animation stops under "reduce motion" through one shared hook in
  `src/lib/` that follows the same rule as the existing `Motion.reduced()` in
  `motion.js` (`prefers-reduced-motion: reduce`, checked live), so old and new
  parts of the page always agree.

## Consequences
- Each component is adapted with the checklist in the spec before it ships.
