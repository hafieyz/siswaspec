# 0001 Move to React gradually, as islands inside the current page

Status: Accepted (2026-12-04)

## Context
The site is about 10,500 lines of vanilla JS and CSS with no build step
(`index.html`, `app.js`, `advisor.js`, `styles.css` and friends) and 15
Playwright browser tests. We want React and Tailwind so we can use 21st.dev
components. A full rewrite would freeze features for weeks, throw away
working, tested behaviour (the AI flow, Quick Match, Teroka, the map) and make
any regression hard to trace.

## Decision
Move gradually. Each round replaces one self-contained part of the page with a
React "island" mounted inside the existing page. The old code keeps running
everything else. The page shell (header, nav, footer) moves last; until then
`index.html` stays the page.

## Consequences
- Every round ships on its own and can be reverted on its own (ADR 0012).
- For a while two styles of code live side by side, joined by the bridge
  (ADR 0006).
- Some global choices (Tailwind's reset, ADR 0004) wait until the shell moves.
