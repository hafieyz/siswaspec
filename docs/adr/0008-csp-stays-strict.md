# 0008 The security policy does not loosen for components

Status: Accepted (2026-12-04)

## Context
`_headers` sets `script-src 'self'`, `style-src 'self'
https://fonts.googleapis.com`, `style-src-attr 'unsafe-inline'`, and lists
the only image and connect hosts allowed.

## Decision
- No `'unsafe-inline'` or `'unsafe-eval'` for scripts, no inline `<style>`
  elements, and no new outside hosts.
- Inline `style="…"` attributes are already allowed; that is what animations
  use.
- A component that injects a `<style>` tag, loads a CDN font or script, or
  fetches remote images is rewritten or rejected. `_headers` is not loosened
  to let it through.
- A CI check fails the PR if the `Content-Security-Policy` line in `_headers`
  changes and no new ADR is added in the same PR.

## Consequences
- Some 21st.dev components need adapting (fonts, images, style injection).
