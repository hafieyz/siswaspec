# 0023 One page may be shown inside other websites; ours may show our own

Status: Accepted (2026-12-27).

## Context
A partner shop can put a badge on its own website
(`docs/specs/partner-badge.md`). The badge is an `<iframe>` of `/lencana`. Our
CSP says `frame-ancestors 'none'`, and the shop's page `/rakan` must show the
real badge as a preview, which `default-src 'none'` blocks.

## Decision
- `/lencana` is forwarded to the API in `netlify.toml`. Netlify does not add
  `_headers` to forwarded answers, so the API sends that page's own rules: no
  scripts, no forms and no `frame-ancestors` (`*` would block files on a computer
  and sandboxed website builder previews).
- Every page of this site keeps `frame-ancestors 'none'`.
- Add `frame-src 'self'`, for the preview. The only page of ours that allows
  being shown in a frame is `/lencana`.
- Our script on the shop's website was rejected: it could change or break it.

## Consequences
- The badge page must stay free of scripts and of anything a visitor can do
  except follow its link, because any website can show it.
- A page added to the forward later would also lose `_headers`. A test keeps
  the forward to exactly `/lencana`.
