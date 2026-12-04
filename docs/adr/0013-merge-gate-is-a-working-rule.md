# 0013 The merge gate is a working rule, not a GitHub setting

Status: Accepted (2026-12-04). Amends how ADR 0009 is enforced.

## Context
ADR 0009 says a CI failure blocks the merge "(branch protection on `main`)".
The repository is private on a free personal GitHub account, where branch
protection and rulesets are not available ("Upgrade to GitHub Pro or make this
repository public to enable this feature"). The owner chose not to upgrade or
make the repository public.

## Decision
- CI (`.github/workflows/ci.yml`, jobs **checks** and **lighthouse**) still
  runs on every PR and every push to `main`, and shows on the PR.
- A PR is merged only when both jobs are green on its latest commit **and**
  the owner has said to merge it. Whoever merges (owner or agent) checks the
  status first. This is a working rule, not enforced by GitHub.
- A red or still-running CI is never merged, whatever the instruction; it is
  reported back instead.
- If the repository later moves to GitHub Pro or becomes public, require
  **CI / checks** and **CI / lighthouse** for pull requests to `main`. Don't
  block direct pushes, because the daily Lazada fetch pushes data to `main`.

## Consequences
- Nothing technically stops a red merge; the rule relies on discipline.
- Pushes straight to `main` (the Lazada data fetch) are checked by CI after
  the fact; a red run there is reported and fixed in a follow-up PR.
