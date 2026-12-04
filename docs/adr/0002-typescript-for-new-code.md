# 0002 TypeScript for new React code

Status: Accepted (2026-12-04)

## Decision
All new code under `src/` is TypeScript (`.ts`/`.tsx`) with `strict` on. The
existing `.js` files are not converted; they are replaced island by island.
The bridge (ADR 0006) is where the types of the old code's events and
functions are written down.

## Consequences
- 21st.dev and shadcn components are TypeScript already; they paste in as is.
- `tsc --noEmit` runs in CI (ADR 0009).
