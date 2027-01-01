# Third-party components and libraries

Every component or library added under the React + Tailwind plan is listed
here (ADR 0011). Only free, commercial-use licences (MIT, Apache-2.0 or
similar); paid components only with the owner's approval.

## Shipped to visitors (in dist/islands/)

| Name | Version | Source | Licence | Where used |
|------|---------|--------|---------|------------|
| React, React DOM | 19.3.1 | https://github.com/facebook/react | MIT | Every island (lazy chunk) |
| clsx | 2.1.1 | https://github.com/lukeed/clsx | MIT | `cn()` in `src/lib/utils.ts` |
| tailwind-merge | 3.7.3 | https://github.com/dcastil/tailwind-merge | MIT | `cn()` in `src/lib/utils.ts` |
| Sonner | 2.0.8 | https://github.com/emilkowalski/sonner | MIT | Toasts, the toaster island (`src/islands/toaster/`); its inline `<style>` is stripped at build time for the CSP (`vite.config.ts`) |
| Motion | 15.0.1 | https://github.com/motiondivision/motion | MIT | The podium island's animation (`src/islands/podium/`): only `motion/mini`'s animate and Motion's spring, about 4 KB gzip (the React components with LazyMotion were about 31 KB, too much for ADR 0010) |
| Tailwind CSS (generated CSS only) | 4.3.5 | https://github.com/tailwindlabs/tailwindcss | MIT | `src/styles/islands.css` |
| SiswaSpecs mascot in 3D (pictures) | 2026-12-28 | Made for the site owner (`scripts/mascot/`, docs/specs/mascot-3d.md), after their SiswaVariant2 artwork of 2026-12-12 | Owned by the site owner | Every mascot on the site: `assets/brand/siswa-mascot*.webp` and `mascot-*.webp`. The way the frames are played and the eyes move (`src/lib/siswa-motion.ts`) comes from the SiswaVariant2 package |
| pdf.js (`pdfjs-dist`, build for older browsers) | 6.5.438 | https://github.com/mozilla/pdf.js | Apache-2.0; its two picture decoders JBIG2 (BSD-3-Clause, from PDFium) and OpenJPEG (BSD-2-Clause) keep their own licence files | Turns a partner shop's SSM certificate from PDF into a picture, in the shop's browser (`rakan-ssm.js`, docs/specs/ssm-certificate.md). `dist/vendor/pdfjs/`, about 550 KB gzip, downloaded only when a shop chooses a PDF; the decoders only for a scanned PDF that needs them |
| Bricolage Grotesque, Geist (Latin variable fonts, Fontsource) | 5.3.1 | https://fontsource.org | SIL OFL 1.1 | Every page, from `vendor/fonts/` (ADR 0016) |

## Build and test only (not shipped)

| Name | Version | Licence |
|------|---------|---------|
| Vite, @vitejs/plugin-react | 8.4.1, 6.3.1 | MIT |
| @tailwindcss/vite | 4.3.5 | MIT |
| TypeScript | 6.0.3 | Apache-2.0 |
| Vitest | 5.1.2 | MIT |
| Playwright | 1.63.0 | Apache-2.0 |
| axe-core | 4.14.1 | MPL-2.0 (test tool only, not shipped) |
| Lighthouse | 13.7.0 | Apache-2.0 |
| three.js | 0.187.0 | MIT (only to take the mascot's pictures, `scripts/make-mascot.mjs`; not in `package.json`) |
| Rolldown (its minifier) | 1.3.4 | MIT (minifies the site's scripts in `dist/`, `scripts/minify-static.mjs`; already part of Vite) |
| Lightning CSS | 1.33.0 | MPL-2.0 (build tool only: minifies `styles.css` in `dist/`; none of its code ships; already used by Tailwind's Vite plugin) |

## 21st.dev / shadcn components

| Name | Source | Where used | Changes |
|------|--------|------------|---------|
| Live Activity Dock | 21st.dev community component, code supplied by the owner (2026-12-08) | `src/components/ui/live-activity-dock.tsx`, the phone dock island (`src/islands/dock/`) | Site colours (`--success` for chart-2), inline check mark instead of lucide-react, Malay words, visible labels, current page, `attrs` for the old page's click handler, site reduced-motion hook |
| Marquee 03 | 21st.dev community component, code supplied by the owner (2026-12-24) | `src/components/ui/marquee.tsx`, the moving review wall island (`src/islands/review-wall/`) | Rebuilt: the supplied code left out its `card` and `marquee` parts. CSS keyframes in `islands.css`, loop copy without tab stops, stops for touch, keyboard, off screen and reduced motion, site colours; the demo's invented people, reviews and outside photos not copied |
| Quick Match design (no code copied) | 21st.dev community designs, all MIT: Progress Bar Stepper (`sean0205/c-stepper-11`), Icon Card Radio Group (`sean0205/c-radio-group-11`), Increment Slider (`coss.com/p-slider-14`), Meter (`redrob-labs/meter`) | `index.html` `#view-quickmatch`, `app.js` Quick Match, `styles.css` Quick Match section (docs/specs/quickmatch-premium.md) | Rebuilt in plain HTML, CSS and JS: no React, Radix or lucide-react; site colours and fonts, Malay words, native range input, reduced motion |
| Lucide icons (redrawn) | https://lucide.dev, ISC | `app.LINE_ICONS`: code, chart, building, pen, film, stethoscope, sparkles, zap, scale | Paths redrawn in the site's line-icon format, no package |

## Images

| Name | Source | Licence | Where used |
|------|--------|---------|------------|
| Icons8 Shopee, Lazada and WhatsApp icons (100px PNG) | https://icons8.com | Icons8 free licence: a visible link to Icons8 is required, so the footer reads "Ikon oleh Icons8" / "Icons by Icons8" linking to https://icons8.com. Do not hide or remove it while these icons are used | `assets/icons/`: shop links and WhatsApp buttons (`app.shopIcon`), Teroka shop chips (docs/specs/shop-icons.md) |
| Simple Icons 16.42.0: Facebook, Instagram, Threads and TikTok | https://github.com/simple-icons/simple-icons | CC0-1.0 (the shapes). The marks belong to their owners: used only for a link to an account there, in one colour, not changed | `shop-links.js`, links on partner cards (docs/specs/shop-links.md) |

## Map data

| Name | Source | Licence | Where used |
|------|--------|---------|------------|
| Natural Earth 1:10m, states and provinces | https://www.naturalearthdata.com | Public domain (no credit required) | `aid-shapes.js`, the outlines of the 16 states on Bantuan Laptop, made simpler. The state pictures in `aid-icons.js` are our own: no flags or coats of arms |

## Outside services loaded by the page

| Name | Source | Terms | Where used |
|------|--------|-------|------------|
| Cloudflare Web Analytics beacon | https://static.cloudflareinsights.com/beacon.min.js | Cloudflare's terms (free service) | End of `index.html` (ADR 0015) |
