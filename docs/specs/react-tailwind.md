# React + Tailwind migration: plan and guard rails

Status: Agreed 2026-12-04. Decisions are recorded as ADRs in
[docs/adr/](../adr/README.md); this spec ties them together.

## Why
To use 21st.dev components (React + Tailwind, shadcn-compatible) on
SiswaSpecs without a risky rewrite, without slowing phones down, and without
weakening the security policy.

## Goals
- Use 21st.dev components where the owner's UI/UX instructions place them.
- Ship in small rounds, each tested, previewed and revertible.
- Keep every existing feature and test working throughout.

## Non-goals
- A full rewrite in one go.
- Converting existing `.js` files to TypeScript for its own sake.
- Server rendering, a router, or a state library.

## Anti-goals (failure even if it "works")
- The phone site gets noticeably slower.
- The CSP is loosened to fit a component.
- A blank gap where a section used to be.
- Copy that is no longer Malay, or colours and fonts that no longer match.

## Architecture (ADRs 0001–0007)
- **Islands:** one self-contained part of the page at a time becomes a React
  island inside the current `index.html`; the old code runs the rest. The
  shell (header, nav, footer) moves last.
- **Language:** TypeScript (`strict`) for everything under `src/`.
- **Build:** Vite into `dist/`; Netlify runs `npm run build` and publishes
  `dist/`. Existing files are copied unchanged. Node 22 pinned; lockfile
  committed.
- **Layout:** `src/islands/<name>/`, `src/components/ui/`, `src/lib/`.
- **Tailwind v4:** no prefix (the overlapping classes `hidden`, `sr-only`,
  `text-center`, `mt-3`, `mt-4`, `mb-3` have identical values). Theme points
  at the CSS variables in `styles.css`. Dark mode on `[data-theme="dark"]`.
  Preflight off until the shell moves.
- **shadcn:** `components.json`, `cn()` in `src/lib/utils.ts`, components
  copied into `src/components/ui/` and owned; shadcn colour names mapped to the
  site's variables.
- **Motion:** allowed, only in islands that use it; one shared
  reduced-motion hook matching `Motion.reduced()`.
- **Bridge:** `src/lib/bridge.ts` is the only meeting point. Old code emits
  `siswaspec:<thing>` DOM events; islands call a short named list of
  functions. No reaching into `app.*`/`advisor.*` or into islands.
- **Mounting:** `<div data-island="<name>">` holds the old markup as fallback;
  one tiny loader mounts present islands lazily when near the screen; on
  failure the old markup stays.

## Guard rails
| Rail | Rule | Enforced by |
|------|------|-------------|
| Tests | 15 browser files, axe light + dark, script tests stay green; each island's test written first | CI (ADR 0009) |
| CI gate | PR workflow: `npm ci`, `tsc`, build, Vitest, script tests, browser tests on `dist/`, budget, CSP check, audit; no merge unless CI / checks is green and the owner says merge; runs once per ready PR | Working rule (ADR 0013, 0018) |
| Speed | ≤ 120 KB gzip JS added per page vs baseline; Lighthouse mobile median of 3 ≥ baseline − 5 | CI (ADR 0010) |
| CSP | No unsafe-inline/eval scripts, no inline `<style>`, no new hosts; CSP change needs an ADR in the same PR | CI (ADR 0008) |
| Licences | MIT/Apache-style only, listed in `THIRD_PARTY.md`; paid only with approval | Review (ADR 0011) |
| Dependencies | Exact pins, weekly Dependabot, `npm audit` high fails, new runtime dep needs why + size | CI + review |
| Baselines | Raising a speed baseline needs an ADR | Review |

### Component adaptation checklist
Every 21st.dev component, before it ships:
- [ ] Copy in Malay, matching the rest of the site.
- [ ] Site colours and fonts (variables), not the component's own.
- [ ] Stops animating under "reduce motion"; follows the theme toggle.
- [ ] Tap targets at least 44px on phones.
- [ ] axe clean in light and dark.
- [ ] No outside fonts, CDNs, scripts or images; no injected `<style>`.
- [ ] Licence recorded in `THIRD_PARTY.md`.

### Island browser test must check
Mounts; fallback stays when its chunk is blocked; dark mode; reduce motion;
axe clean (light, dark); 44px phone targets; no page errors.

## Rounds (ADR 0012)
Each round: branch → draft PR (CI green) → Netlify preview checked by the
owner → merge on the owner's say-so. Rollback = revert the PR.

1. **Foundation (no visible change).** Vite, React, TypeScript, Tailwind v4,
   shadcn setup, `netlify.toml`, the PR workflow (tests, axe, budget, CSP
   check, audit), baselines recorded, Dependabot, `bridge.ts`, the loader,
   the reduced-motion hook, and one invisible test island proving mounting,
   styles, dark mode and the fallback.
2. **Pilot.** The Dashboard hero (`docs/specs/hero-redesign.md`, ADR 0012
   amendment), after a 21st.dev component the owner picked.
3. **Further rounds** in the order of the owner's UI/UX instructions.
4. **AI answer area** (streaming, steps, cards, counts) once the pattern is
   proven. The hero pilot only moves where the Answer sits (under the Ask
   box in the Compact hero).
5. **Shell** (header, nav, footer) last; turns on Tailwind preflight (new ADR).

## Implementation notes (round 1)
- **Tailwind utilities are unlayered.** `styles.css` begins with an unlayered
  `* { margin: 0; padding: 0; box-sizing: border-box }`, which beats every
  layered rule, so layered utilities would silently lose all `p-*`/`m-*`.
  Theme variables stay layered (the site's own variables win); utilities are
  unlayered and win by specificity. `tests/browser/islands.cjs` checks the old
  page's computed styles are identical with and without the islands CSS.
- **Shared variable names.** Where the site already defines a variable that
  Tailwind uses, the site's value applies in islands: `--text-sm` (0.8125rem),
  `--radius-lg` (10px), `--shadow-sm` (none), `--ease-out`. `--radius-sm` (3px)
  and `--radius-md` (8px) were added to `styles.css` with the values the old
  CSS already used as fallbacks, so Tailwind cannot redefine them.
- **shadcn colour names:** `primary` is the amber brand colour (`--accent`);
  shadcn's `accent` is a quiet hover background (`--accent-wash`). Site names
  (`ink`, `paper`, `rule`, `accent-deep`, `gold` …) are available too.
  Site spacing steps are `xs`–`xl` (`p-sm` = `--space-sm`), and `cn()` knows them.
- **Budget counts every islands chunk**, lazy ones included (the most a page
  can load). Round 1: about 78 KB gzip, almost all React; about 42 KB left.
- **Lighthouse baseline** is the median CI measured on the pre-migration site
  on the CI runner (the job measures the base commit after a failure, for
  reference).
- **Merge gate** (ADR 0013): branch protection isn't available on this
  private repository's free plan, so the gate is a working rule. Merge only
  when "CI / checks" is green on the PR's latest commit (ADR 0018)
  and the owner has said to merge; never merge a red or running CI. If the
  plan changes, require that check for pull requests only (the daily Lazada
  fetch pushes data straight to `main`).

## Left to the builder
Exact loader code, the baseline-recording script, Lighthouse CI config
details, and naming of individual bridge events, within the rules above.
