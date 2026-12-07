# Browser checks

Playwright scripts that check the site in a real browser. They aren't part of
the site: `_redirects` returns 404 for `/tests/*` on Netlify.

Each script mocks the advisor and API hosts, so nothing leaves your machine,
and exits non-zero on failure.

```bash
# from the repo root
npm ci
npm run build                          # builds dist/ (islands + the old site)
npm run test:browser                   # every script, against dist/
npm run test:browser -- islands.cjs    # one script
```

The runner serves `dist/` on `127.0.0.1:8765`, points `AXE` at the installed
`axe-core`, and exits non-zero if any script fails. CI runs it on every PR. Each script
runs with `scripts/hermetic.cjs` preloaded: requests to outside hosts the
script does not mock itself are aborted, and Google Fonts are served from the
saved copy in `tests/fixtures/google-fonts` (layout checks depend on them). A failing script is retried once; passing on the retry
is reported as FLAKY. A script still running after 5 minutes is killed and fails.
To run a script by hand, serve `dist/` (`node scripts/serve.mjs`) and
`node tests/browser/<name>.cjs`; set `SITE=http://host:port` to test somewhere
else.

| Script | Checks |
|---|---|
| `islands.cjs` | React islands foundation: the invisible probe island mounts lazily near the screen; Tailwind takes the site's colours, fonts and spacing; dark mode follows the theme toggle; reduced-motion hook (initial and live); bridge events; `cn()` merging; fallback kept when the chunk fails or the island throws; islands CSS restyles nothing on the old page; real CSP with no violations; axe light and dark |
| `phone-split.cjs` | Events and chats carry the phone/desktop flag; Teroka Model listing clicks are counted |
| `sizes.cjs` | On phones (360px): tap targets at least 44px, text at least 13px (body copy 14px); no sideways scroll at 320px |
| `bottom-nav.cjs` | Phone bottom bar (Utama, Teroka, Leaderboard, Quick Match, Lagi), the "Lagi" sheet, a Tanya AI link landing focused in the Utama box (also from an open sheet), the bar with AI off, desktop header Leaderboard and no Tanya AI |
| `shortlist-phone.cjs` | Compact compare bar on phones: one row above the bottom bar, 44px actions, share/compare/clear work; desktop keeps the words |
| `dash-hero.cjs` | Hero redesign: Headline, Ask box (grows to 3 lines), Example chips, Floaters (10 desktop / 10 phone in two mirrored bands, 20px from the border and visibly moving on phones, aria-hidden, never over the content, drift, lean, fade on send, still with reduced motion, three.js on desktop only), Compact hero in the same box (fade, then the Ask box slides to the top; Answer inside the box, full width, no inner scroll; "Mula semula" in reverse), no motion for a returning visitor or reduced motion, advisor-down Quick Match, phone fit |
| `hero-hint.cjs` | Changing hint in the Ask box: six hints in order every 3s with a slide, one round then rest, stops on typing, pauses in a hidden tab, still with reduced motion and in the Compact hero, aria-hidden layer lined up with the real placeholder, fits one line at 360px, a tap only focuses |
| `tanya-button.cjs` | Hallmark fixes to the Tanya button: a pill as tall as the text area and centred, 14px label, one focus ring at a time; disabled main and secondary buttons dimmed with a not-allowed cursor and no hover change, site-wide |
| `review-invite.cjs` | Review invite and Headline: "Laptop yang ngam dengan course anda. Meh tanya." (accent), the pill above the Headline links to Kongsi and counts `hero_review_click`, hidden in the Compact hero and back after "Mula semula", shown when the advisor is down, hidden after a Review is sent from the device, no Floater over it at 360px and 390px (all with fewer than 6 Reviews, so no Review strip) |
| `review-strip.cjs` | Review strip: only from 6 Reviews with text, the 12 newest (first name, university, course, laptop, spoken stars, about 90 characters with "…"), the invite reads "N senior dah kongsi. Anda?", about 40s a loop, pauses on hover, focus, its button and a hidden tab, loop copies hidden, Compact hero hides it, a card opens that laptop's Reviews in Teroka and counts `hero_review_card_click`, text shown as text, reduced motion still and scrollable, phones (bottom Floaters give way, above the bottom bar), 1280x720 and 1366x768 without scrolling |
| `answer-screen.cjs` | Answer screen in the Compact hero: centred 720px column (Ask box lined up, "Mula semula" at its edge, cards two per row), the Ask box at the bottom (sticks above the bottom bar and compare bar, rests at the box end), "Mula semula" button at the top right, order, over-budget line, "Lihat di Shopee" with a line icon, 65ch replies, short disclaimer with cards, status above the box, slide down, one scroll on a follow-up, cursor back on desktop only, bottom bar hidden while typing on phones |
| `chat-thread.cjs` | Chat thread: every turn stays in full (earlier cards keep working, own ids, not rebuilt by a new turn), question bubbles on the right with a hidden "Anda:", per-turn budget line and note, chips and disclaimer once, scroll to the new question on send, reload and back to Utama, "Mula semula" with "Buat asal", the three equal card buttons ("Kenapa ini?" with a turning chevron), short labels and 44px on phones, shop line icon |
| `leaderboard-page.cjs` | Utama is the hero only: stats, leaderboard and tips live on the Leaderboard page (`#/leaderboard`, headed "Leaderboard", in that order); the hero fills the screen at 1280, 1366, 390 and 360px and Utama doesn't scroll; no footer on Utama, footer on every other page; header and bottom bar show Leaderboard and no Tanya AI, no bar label cut off; old `#/leaderboard/…` links open the page; a Tanya AI link elsewhere opens Utama focused in the box |
| `compare-polish.cjs` | Bandingkan polish: each laptop card shows its photo (Lazada incl. the Singapore CDN, Shopee thumbnail), the laptop icon when none or broken, "Lihat di Lazada/Shopee"; photo survives a reload, a disallowed host never shows; bottom bar has no Bandingkan on the Bandingkan page (kept on Teroka), Kosongkan is a button, share opens WhatsApp with every laptop (price, shop, link) then the site; 1280px and 390px |
| `design-fixes.cjs` | Design critique round: input and chip borders 3:1 in light mode; empty "Tanya" message (announced, cleared on typing); tip titles line up (phones and desktop); 40px desktop nav tabs and "Cuba Quick Match"; theme toggle at the header's right edge; "Utama" on both layouts; Malay headings; skip link and distinct nav landmark names; "Berdasarkan N ulasan graduan · Kongsi ulasan anda" (44px on phones, opens Kongsi); stat cards above a 1280×720 fold; axe light and dark, desktop and phone |
| `dash-charts.cjs` | Phone Dashboard tips open on tap, page length, axe; desktop shows open tips |
| `teroka-cards.cjs` | Phone Teroka: short equal tabs, one-line specs with RAM/storage never cut, 2-line quotes with "Baca lagi"/"Tutup"; desktop unchanged |
| `teroka-models.cjs` | Phone Teroka Model tab: compact rows (thumb, clean name, price, one spec line, the "Shopee ↗" button in the row of three), placeholder for missing photos, search matches clean names; no 3D-era overflow |
| `motion-chat.cjs` | Motion round: `motion.js` and reduced-motion switch; follow-up chips (ask_for course/budget, laptop cards, hidden chips, tap sends and counts, "Bandingkan N ini" replaces with Batal undo, never stale); thinking orb (in the Dashboard answer area) follows step signals; busy glow on the hero box; failure mid-step |
| `motion-hero.cjs` | Motion round: hero box idle glow (stops on focus/typing, focus ring kept, pauses off screen), fixed placeholder ("Tanya susulan…" after the first question or for a restored conversation), reduced motion |
| `dash-leaderboard.cjs` | Dashboard AI PR A: no graduate charts; the Leaderboard (on its own page again since 2026-12-05: order stats, Leaderboard, tips; top 10, "Lihat semua universiti" with ranks 11+ and unranked, no empty expander, phone length); old `#/leaderboard/…` links open the page, one Back press leaves the site |
| `dash-ai.cjs` | Dashboard AI PR B: no chat panel or floating button; answers under the hero box (latest turn, "Sebelum ini (N)", "Mula semula", cards in a row on desktop); old saved greeting ignored; no second run while streaming; every Tanya AI lands in the box and asks are counted by source; busy glow, errors keep the question, down/capped states, one screen-reader announcement, "Mula semula" mid-answer; "Tanya lagi" pill on phones |
| `motion-site.cjs` | Motion round: Dashboard count-up (screen readers get the final number), cards rise in below the fold, Quick Match stagger, one-time button shimmer on phones, tab cross-fade (not on first load, not under reduced motion), tab-switching follow-ups land on a working view |
| `whatsapp-share.cjs` | WhatsApp share: Teroka cards are a `div` (photo and name a shop link, "Lihat di Lazada" full width, WhatsApp and Bandingkan side by side; phones one row of three, 44px, labels fit), the wa.me message (name, "RM 3,009 di Lazada (harga pada 6 Dis)", the affiliate link with no note after it, the site) with each shop's own date, `listing_whatsapp_share` and not a shop click, Bandingkan toggle (`listing_compare_add`, specs and price in Bandingkan, out again, the limit, pressed after a re-render), text shown as text, the Answer card's WhatsApp button and `answer_card_whatsapp_share` |
| `shop-cards.cjs` | Lazada: Teroka Model lists Shopee and Lazada together ("Lihat di Lazada", no rating line, tracking link, `listing_lazada_click`); rows without `shop` stay Shopee; Lazada photos load under the real CSP, photos on other hosts are never requested; Semua / Shopee / Lazada filter (44px on phones); AI and Quick Match cards labelled by shop with `card_lazada_click` / `quickmatch_lazada_click`; a Lazada listing in Bandingkan keeps its shop and link; new disclaimer and copy |
| `stale-shop.cjs` | A shop whose prices are over 60 days old is hidden from Cari Model: old Shopee leaves Lazada only (filter hidden, Lazada's date shown, a line says why, no Shopee source in the footnote); both fresh shows both; old Lazada is hidden the same way; both old shows an honest empty message. Tests that need the real Shopee rows serve them with today's date (`tests/fixtures/fresh-models.cjs`) |
| `footer-contact.cjs` | Footer contact: a `mailto:hello@siswaspecs.com` link showing the address, used in the report line; visible, at least 13px and no sideways scroll at 1280px and 360px |
| `shop-map.cjs` | Kedai map tiles: OpenStreetMap refuses tile requests with no Referer, so the tiles alone send the site origin (not the page path) and all load; the site still sends no Referer elsewhere; OSM credit shown; no CSP violations |
| `seo-basics.cjs` | SEO basics: `robots.txt` (everyone allowed, names the sitemap), `sitemap.xml` (the home page only, since every view is a hash route), one Schema.org block (WebSite and Organization with the logo and hello@siswaspecs.com), canonical on the bare origin, no CSP errors |
| `web-analytics.cjs` | Cloudflare Web Analytics (ADR 0015): one deferred beacon with the site token, the only outside script; under the real CSP it runs and its report is allowed, no violations; with the beacon blocked the page works the same |
| `hero-wave.cjs` | Headline wave: one span per letter of "Meh tanya.", at rest at first, no wave at 2 s; the ripple starts about 3 s after opening once fonts have loaded, letters one after another, never hidden, resting in place after it; Headline text unchanged, screen readers get the whole sentence (aria-label), one line at 1280px and 390px, no CSP violations; reduced motion never starts it |
