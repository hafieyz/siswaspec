# 0007 Placeholder mounting, lazy loading, old markup as fallback

Status: Accepted (2026-12-04)

## Decision
- The HTML keeps a placeholder, `<div data-island="<name>">`, with the old
  markup inside it as the fallback.
- One small loader script finds the placeholders on the page and loads only
  those islands, lazily, when they come near the screen
  (`IntersectionObserver`).
- If an island fails to load or throws while mounting, the old markup stays,
  and the failure is logged to the console. Visitors never see a blank gap.

## Consequences
- An island's browser test checks the fallback by blocking its chunk.
- The loader is the only always-loaded new JS; it must stay tiny.
