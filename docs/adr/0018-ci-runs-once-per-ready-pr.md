# 0018 CI runs once per ready PR

Status: Accepted (2026-12-08). Amends ADR 0013 (when CI runs and what the merge
gate checks) and the Lighthouse job described in ADR 0017.

## Context
The repository is private, so GitHub Actions minutes count against the free
plan's 2,000 a month. On 8 December 1,802 minutes were used, with 24 days to
the reset. Almost all of it was CI: two jobs (about 10 and 2 minutes, each
paying its own setup) on every push to every PR, drafts included, and again
on `main` after every merge and every data commit. Changes are already
tested locally before each push, so most runs repeated a green result.

## Decision
- CI runs only on pull requests that are ready for review: when one is
  opened ready, marked ready, reopened, or gets a new commit while ready.
  Drafts and pushes to `main` do not run it.
- One job, **CI / checks**, does everything the two jobs did, Lighthouse
  included, so setup is paid once. Playwright's Chromium is cached.
- Lighthouse on the base commit (the noise reference) runs only after the
  Lighthouse check fails.
- PRs that change only `docs/` or Markdown files skip CI, and may be merged
  on the owner's word without checks.
- The flow: test locally, push a draft; when the owner says to merge, mark it
  ready, wait for one green **CI / checks**, then merge.

## Consequences
- About 12 to 15 minutes per merged PR instead of 40 to 60.
- Data commits to `main` (Lazada fetch, spec extraction) are no longer
  checked by site CI afterwards. Their own workflows already run their unit
  tests and the models.json contract check before they commit.
- A problem that only shows on a draft's CI now shows when it is marked
  ready; a red run there is fixed before merging, as before.
- Should the minutes stop mattering (public repository or a paid plan), this
  can go back to running on every push.
