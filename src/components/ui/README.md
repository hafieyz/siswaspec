# 21st.dev and shadcn components

Copied in as source we own (ADR 0005). Before a component ships it must pass
the adaptation checklist in `docs/specs/react-tailwind.md`: Malay copy, site
colours and fonts, reduce motion and the theme toggle, 44px phone targets,
axe clean in light and dark, no outside fonts/CDNs/images or injected
`<style>`, and a line in `THIRD_PARTY.md`.

| File | Component | Used by |
|---|---|---|
| `live-activity-dock.tsx` | Live Activity Dock (21st.dev) | the phone dock island, `src/islands/dock/` |
| `glow-card-grid.tsx` | Glow Card Grid (21st.dev) | the Tip Pelajar Baharu island, `src/islands/tips/` |
| `marquee.tsx` | Marquee (after Marquee 03, 21st.dev) | the moving review wall island, `src/islands/review-wall/` |

What was changed in each, and the credits: `THIRD_PARTY.md`.
