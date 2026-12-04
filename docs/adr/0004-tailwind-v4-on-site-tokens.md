# 0004 Tailwind v4 on the site's own CSS variables, no prefix

Status: Accepted (2026-12-04)

## Context
The site already has classes with Tailwind's names: `hidden`, `sr-only`,
`text-center`, `mt-3`, `mt-4`, `mb-3`. Each has the same effect and value as
Tailwind's (`mt-3` = 0.75rem, `mt-4` = 1rem), so the collision is harmless.

## Decision
- Tailwind v4, **no prefix**, so 21st.dev code pastes in without renaming
  classes.
- **One source of truth:** Tailwind's theme (colours, fonts, spacing, radius)
  points at the CSS variables in `styles.css` (`--accent`, `--ink`, `--paper`,
  `--space-md` …). Islands match the site and follow the same light and dark
  values.
- **Dark mode** follows the site's theme switch: a custom variant on
  `[data-theme="dark"]`, not only `prefers-color-scheme`.
- **Preflight (global reset) off** while islands live inside the old page, so
  it cannot restyle existing elements. It is turned on in the round that moves
  the shell, with its own ADR.

## Consequences
- Colours are never hard-coded in islands; a new colour is a new variable in
  `styles.css` first.
- Islands may need a few base styles that preflight would have given; they go
  in the island, not globally.
