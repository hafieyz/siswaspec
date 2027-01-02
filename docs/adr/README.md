# Architecture decision records

One file per decision, numbered in order. An ADR is never edited to change its
decision: a later ADR supersedes it and says so. Status is one of Accepted,
Superseded by NNNN.

| # | Decision |
|---|----------|
| [0001](0001-gradual-react-islands.md) | Move to React gradually, as islands inside the current page |
| [0002](0002-typescript-for-new-code.md) | TypeScript for new React code |
| [0003](0003-vite-build-and-layout.md) | Vite build into `dist/`, file layout, pinned toolchain |
| [0004](0004-tailwind-v4-on-site-tokens.md) | Tailwind v4 on the site's own CSS variables, no prefix |
| [0005](0005-shadcn-and-motion.md) | shadcn components as owned source; Motion allowed under rules |
| [0006](0006-bridge-between-islands-and-old-code.md) | Islands and old code talk only through a typed bridge |
| [0007](0007-island-mounting-and-fallback.md) | Placeholder mounting, lazy loading, old markup as fallback |
| [0008](0008-csp-stays-strict.md) | The security policy does not loosen for components |
| [0009](0009-tests-and-ci-gate.md) | Tests pass every round; CI blocks merges |
| [0010](0010-phone-speed-budget.md) | Phone speed budget enforced in CI |
| [0011](0011-licences-and-dependencies.md) | Free licences only; dependency hygiene |
| [0012](0012-rounds-and-rollback.md) | Small rounds, preview before merge, rollback by revert |
| [0013](0013-merge-gate-is-a-working-rule.md) | The merge gate is a working rule (no branch protection on this plan); amends 0009 |
| [0014](0014-lazada-sg-image-host.md) | Allow Lazada's Singapore image host (`sg-test-11.slatic.net`) in `img-src` |
| [0015](0015-cloudflare-web-analytics.md) | Cloudflare Web Analytics: the one outside script (`script-src`, `connect-src`) |
| [0016](0016-self-hosted-fonts.md) | Serve the fonts from the site, not Google Fonts; narrows `style-src` and `font-src` |
| [0017](0017-lighthouse-baseline-75.md) | Lighthouse mobile baseline raised from 70 to 75 after the page-speed work; amends 0010 |
| [0018](0018-ci-runs-once-per-ready-pr.md) | CI runs once per ready PR (no drafts, no pushes to main), one job, docs-only PRs skip it; amends 0013 |
| [0019](0019-makakami-badge.md) | MakaKami listing badge in the footer: allow `makakami.com.my` in `img-src` |
| [0020](0020-kofi-button.md) | Ko-fi button in the footer, picture served from this site |
| [0021](0021-review-photo-bucket.md) | Review photos: allow our private photo bucket in `img-src` |
| [0022](0022-review-photos-from-api.md) | Review photos on Teroka: allow our API in `img-src` |
| [0023](0023-partner-badge-frame.md) | Partner badge: `/lencana` may be shown inside other websites; add `frame-src 'self'` |
| [0024](0024-preview-builds.md) | Pull request previews run on sample data and cannot reach the live API; amends 0012 |

The full plan, guard rails and round list are in
[docs/specs/react-tailwind.md](../specs/react-tailwind.md).
