# Computer shops near a campus, in the chat

Status: approved by the owner, 2026-12-25 (grilling Q1 to Q18, then the mockup).
Repos: siswaspec-advisor (says which campus), siswaspec (finds and draws the shops).

## Behaviour

1. "Kedai komputer dekat UiTM?" answers in the chat with one card: up to 3 shops
   within 10 km, nearest first, each with its distance, Arah and, when we have a
   number, Telefon. Opening hours only when we have them.
2. None within 10 km: the nearest within 50 km, and the card says so. None within
   50 km: the card says so and has only "Lihat semua di peta".
3. One partner shop at most. Within 10 km it goes first, with its badge and a line
   saying partners are shown at the top (and pay for it, once they do). Further
   away it keeps its place by distance.
4. Campus not named: the card is a list of our campuses. Choosing one is answered by
   the site itself and uses no message, and so is the "Kampus lain" chip. The chat
   never asks for the student's location.
5. A place that isn't one of our campuses: a button to Kedai berdekatan with that
   town searched, or that state chosen. If neither finds a shop, the button opens
   the page without a search rather than on an empty list.
6. Repair prices: Tanya has none, says so, and tells the student to phone first.
7. Shops show only when the student asks about a shop or a repair.
8. Arah and Telefon count in the same shop totals as on Kedai berdekatan.
9. The reply comes first, then the card. It animates once, never under reduced
   motion, and never again when the student comes back to the page.

## Between the two repos

- `show_shops` carries `{campus}` (an id from `data/campuses.json`), `{town}`, or
  `{}`. The AI never sees the shops, so it can't invent a name or a distance.
- A campus id the site doesn't know shows the list of campuses. A new campus must be
  added here and to `CAMPUSES` in the advisor.
- An older site ignores the tool, so the site goes live first.
