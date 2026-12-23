# 0020 Ko-fi button in the footer, picture served from this site

Status: Accepted (2026-12-23).

## Context
The owner asked for a Ko-fi "Buy me a coffee" button in the footer, and chose
Ko-fi's own picture over a site-styled button or a text link. Ko-fi's snippet
loads the picture from `storage.ko-fi.com`, which our CSP blocks.

## Decision
- Keep a copy of Ko-fi's picture (`kofi1.png?v=6`) at `assets/icons/kofi.png`.
  No CSP change, and Ko-fi is not contacted until someone taps the button.
- It sits beside the MakaKami badge (ADR 0019), in both of its places, and
  drops under it on very narrow phones. 143x36 in a 44px tap target.
- Opens `https://ko-fi.com/W5E72CZF6A` in a new tab with
  `noopener noreferrer`.
- The alt text is translated (`html.footer.kofi`) and starts with the words in
  the picture, which stay in English.

## Consequences
- If Ko-fi changes its picture, ours stays the same until replaced by hand.
- Utama has no footer, so the button does not show there.
