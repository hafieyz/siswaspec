# 0003 Vite build into dist/, file layout, pinned toolchain

Status: Accepted (2026-12-04)

## Decision
- Vite builds the site into `dist/`. Netlify runs `npm run build` and
  publishes `dist/` (set in `netlify.toml`).
- Existing files are copied into `dist/` unchanged: `index.html`, the `.js`
  and `.css` files, `data/`, `assets/`, `vendor/`, `_headers`, `_redirects`.
- New code:
  - `src/islands/<name>/` one folder per island;
  - `src/components/ui/` 21st.dev and shadcn components;
  - `src/lib/` shared helpers (bridge, reduced-motion hook, `cn()`).
- Node 22 is pinned (`.nvmrc`, `engines`, Netlify `NODE_VERSION`).
  `package-lock.json` is committed; CI uses `npm ci`.
- React only, no server rendering.

## Consequences
- The site gains a build step. A broken build fails the Netlify deploy instead
  of shipping, and CI catches it first (ADR 0009).
- Tests run against `dist/`, which is what Netlify serves.
