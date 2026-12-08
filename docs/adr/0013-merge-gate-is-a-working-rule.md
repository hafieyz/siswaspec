# 0013 The merge gate is a working rule, not a GitHub setting

Status: Accepted (2026-12-04). Amends how ADR 0009 is enforced. When CI runs,
the single job and the docs-only exception: amended by ADR 0018 (2026-12-08).

## Context
ADR 0009 says a CI failure blocks the merge "(branch protection on `main`)".
The repository is private on a free personal GitHub account, where branch
protection and rulesets are not available ("Upgrade to GitHub Pro or make this
repository public to enable this feature"). The owner chose not to upgrade or
make the repository public.

## Decision
- CI (`.github/workflows/ci.yml`, job **checks**) runs on every PR that is
  ready for review and shows on the PR (ADR 0018: not on drafts, not on
  pushes to `main`).
- A PR is merged only when that job is green on its latest commit **and**
  the owner has said to merge it. Whoever merges (owner or agent) checks the
  status first. This is a working rule, not enforced by GitHub.
- A red or still-running CI is never merged, whatever the instruction; it is
  reported back instead.
- PRs that change only `docs/` or Markdown files skip CI and may be merged
  on the owner's word without checks (ADR 0018).
- If the repository later moves to GitHub Pro or becomes public, require
  **CI / checks** for pull requests to `main`. Don't
  block direct pushes, because the daily Lazada fetch pushes data to `main`.

## Consequences
- Nothing technically stops a red merge; the rule relies on discipline.
- Pushes straight to `main` (the Lazada data fetch, spec extraction) are not
  checked by site CI (ADR 0018); their own workflows test their data first.
