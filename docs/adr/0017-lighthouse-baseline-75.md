# 0017 Raise the Lighthouse mobile baseline from 70 to 75

Status: Accepted (2026-12-07). Amends the Lighthouse number in ADR 0010.

## Context
ADR 0010 fails a pull request whose Lighthouse mobile performance score
(median of 3 on the CI runner) is more than 5 points below the baseline in
`budgets.json`. The baseline was 70, so the floor was 65, and by early
December main had drifted down to 63-65, right at the floor.

The page-speed work in #96-#99 brought it back up:
- #96: site scripts `defer`, the map library loads only on Kedai berdekatan.
- #97: size-matched fallback fonts, the Ask box shipped visible (no layout shift).
- #98: fonts served from the site, no Google Fonts stylesheet blocking paint (ADR 0016).
- #99: no layout shift when the advisor is down (always the case on CI,
  where the advisor refuses requests that do not come from siswaspecs.com).

Main's medians on the CI runner since then: 78 (before #98), 76 (main with
#98, measured as the base in #99's run), and 75 for #99 itself. Single runs
ranged from 71 to 80.

## Decision
- Baseline 75: main's CI median, rounded down to the nearest 5 (the owner's
  rule, 2026-12-07). `maxDrop` stays 5, so the floor is 70.
- 3 runs, median, mobile preset: unchanged.

## Consequences
- A change that gives back most of the #96-#99 gain now fails CI, where
  before it would have passed down to 65.
- The margin between the latest medians (75-78) and the floor (70) is 5-8
  points, about the spread seen between single runs. A pull request that
  fails by a point or two should be re-run once before it is treated as a
  regression.
- The remaining cost is Largest Contentful Paint (5-7 s on the runner). A
  later improvement there may justify raising the baseline again, by a new ADR.
