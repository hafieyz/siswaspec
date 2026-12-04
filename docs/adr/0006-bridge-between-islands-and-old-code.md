# 0006 Islands and old code talk only through a typed bridge

Status: Accepted (2026-12-04)

## Decision
`src/lib/bridge.ts` is the only meeting point:
- The old code announces changes as DOM events on `document`, named
  `siswaspec:<thing>` (for example `siswaspec:compare-changed`), with a typed
  `detail`.
- Islands call a short, named list of functions the old code exposes (for
  example "open Quick Match"). The list is written in `bridge.ts`, with types.

Islands never read or write `app.*` or `advisor.*` internals. The old code
never reaches into an island. Adding an event or function means adding it to
`bridge.ts` in the same PR.

## Consequences
- Either side can be replaced without touching the other.
- The bridge has unit tests (Vitest, ADR 0009).
- Browser tests that reach into `app.`/`advisor.` (about 81 references) are
  rewritten only when the code they touch moves.
