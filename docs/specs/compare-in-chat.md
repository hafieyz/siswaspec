# Comparing laptops in the chat

Status: approved by the owner, 2026-12-25 (grilling Q1 to Q18, then the mockup).
Repos: siswaspec-advisor (finds the laptops, picks one), siswaspec (the card).

## Behaviour

1. "Banding X dengan Y", or the "Bandingkan N ini" chip, answers in the chat with
   one card for 2 or 3 laptops. The chip asks Tanya, so it uses one message.
2. Rows: price, RAM, storage, CPU, GPU. Every value comes from our list
   (`show_comparison`), never from the AI's text.
3. The site marks the best value in a row (Termurah, Terbesar, Lebih laju, Lebih
   kuat). No mark when all are equal or one is unknown; a tie marks each of them.
   CPU and GPU use the advisor's levels (`levels`).
4. "Pilihan AI" tints one column, only once the course is known. Without a course
   the card has no pick, and the course chips show below it.
5. A name with many versions: the one that suits the course and budget, else the
   cheapest with full specs. A laptop we don't list: Tanya says so, and a similar
   one from the list is marked "Cadangan setara".
6. A laptop over the student's budget says so under its price.
7. "Buka di Bandingkan" replaces the Bandingkan list, photos and shop included,
   with "Batal" when it held others.
8. The reply comes first, then the card. It animates once, never under reduced
   motion, and never again when the student comes back to the page.

## Between the two repos

- The site sends `forwardedProps.shownIds`: the ids on the latest cards or
  comparison, so "3 laptop ini" means those.
- `show_comparison` carries `{listings, pick, category, budgetRm, pricesAsOf,
  pricesAsOfByShop}`; each listing is a normal card plus `levels: {cpu, gpu}` and
  `substituteFor`. The site checks all of it and shows nothing for fewer than two
  usable laptops. An older site ignores the tool, so the site goes live first.
