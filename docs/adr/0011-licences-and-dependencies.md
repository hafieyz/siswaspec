# 0011 Free licences only; dependency hygiene

Status: Accepted (2026-12-04)

## Decision
- Only free, commercial-use licences (MIT, Apache-2.0, or similar
  permissive). Each component or library is recorded in `THIRD_PARTY.md`
  (name, source URL, licence, where used). Paid components only with the
  owner's approval.
- Exact versions pinned in `package.json`; `package-lock.json` committed.
- Dependabot opens weekly grouped PRs, which go through the same CI.
- `npm audit --omit=dev --audit-level=high` fails CI.
- No new runtime dependency without a line in the PR saying why and its
  compressed size.
