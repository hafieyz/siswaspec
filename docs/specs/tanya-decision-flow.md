# Tanya decision flow: over-budget answers and the Review prompt

Status: approved by the owner, 2026-12-12 (grilling session on the AG-UI
chat brief, Q1 to Q16). Goal: improve the AG-UI chat.
Repos: siswaspec-advisor (show_peers, prompt), siswaspec (chat UI).
Changes part of `peer-summary.md`: the strip now sits below the cards.

## Problem

A student types "Saya pelajar Kejuruteraan, bajet RM3000." and nothing in
the catalog meets the Engineering minimum for RM3,000. Today's answer:

- repeats the budget gap in the intro, the card and several paragraphs;
- shows a narrow card with "Skor padanan 34/100" and no explanation of the
  number, which is a ranking score, not a course-fit grade;
- puts the peer line above the reply, where it is easy to skip;
- offers only "Yang lebih ringan?" as the next step.

The student should be able to decide: keep the budget, raise it, or learn
what else to try; and know whether anyone from their course has written a
**Review**, and how to write one.

## Behaviour

### The reply text (advisor)
1. When cards are shown, the reply is one or two sentences: what was found
   and, if nothing fits, how far the cheapest option is over budget. The
   gap is said once. Longer reasoning goes in the card's reason ("Kenapa
   ini?"), not the reply. When this is also the turn that first knows the
   course, the peer summary (`peer-summary.md`) follows those sentences.
1a. Reply first (owner, 2026-12-12). Each **Answer** shows, top to bottom:
   the student's question, Tanya's reply text, the cards, the Review
   prompt, then the chips, whatever order the advisor streamed them in.
   Earlier Answers in the Chat thread use the same order. The cards (and
   the Review prompt with them) wait, unseen, until the reply that follows
   them has finished; if the run ends without one, or fails, they show
   then. While they wait, the step signal ("Mencari laptop…") stays.
1b. When the student's course in their own words is the category's own
   name ("Sains Komputer" in the Sains Komputer category), Tanya treats the
   category as their course: no "Belum ada pelajar …" line; it just says
   whose laptops these are, e.g. "Seorang pelajar Information Systems
   (kategori Sains Komputer) guna Acer Nitro 5…".
2. The over-budget laptop is described as the cheapest that meets the
   course minimum, never as the "closest" or "best" pick.

### The card (site)
3. An **Answer** with one card shows it at the full width of the assistant
   column: photo beside the details on wide screens, stacked on narrow
   ones. Two or three cards keep today's grid. At 360px nothing overflows,
   clips or overlaps.
4. When the card is over budget, a label above the name reads
   "Termurah yang memenuhi minimum {category}", and a badge beside the price
   reads "Lebih RM{gap} daripada bajet". The gap is the card's price minus
   the search budget, from the payload, never from the AI's text.
5. The score bar ("Skor padanan N/100") is removed from Tanya cards. The
   course checks stay. "Kenapa ini?" keeps its name and shows which
   minimums the laptop meets plus the advisor's reason, with no number.
   The Leaderboard formula is unchanged.
6. Unchanged: "Kongsi" with the WhatsApp logo, "Bandingkan", the shop line,
   the price line, "Mula semula" and the "Tanya susulan…" placeholder.

### The Review prompt (site + advisor)
7. The peer line (glossary: **Review prompt**) sits directly below the
   cards of its **Answer**, in body text, always visible. In an Answer with
   no cards it sits after the text. It still appears once per chat.
8. Nobody in the category has written a Review (advisor scope `none`):
   > **Pengalaman pelajar Kejuruteraan**
   > Belum ada pelajar Kejuruteraan yang berkongsi pengalaman laptop di sini.
   > Anda boleh jadi yang pertama!
   > [Tulis pengalaman anda]
9. Some have: a plain count that opens those Reviews, plus the button
   (owner, 2026-12-12; it no longer repeats Tanya's "Belum ada pelajar
   {course}, tapi …", which the reply already says):
   > Lihat 12 ulasan pelajar kategori Kejuruteraan  (scope `category`)
   > Lihat 3 ulasan pelajar Culinary Arts Management  (scope `course`)
10. (Removed 2026-12-12: the "Belum ada pelajar {course}, tapi …" button.)
11. "Zero" is shown only when the advisor reports it. No separate loading
    or retry state: the count arrives in the same stream as the Answer.
12. "Tulis pengalaman anda" opens Kongsi (the Review form). The WhatsApp
    button never says "pengalaman" and the Review button never shows the
    WhatsApp logo.

### Next steps (site + advisor)
13. When every card in an Answer is over budget, the chips are:
    - **Kekalkan RM{budget}**, sending "Saya nak kekalkan bajet RM{budget}."
    - **Naikkan bajet ke RM{price}**, sending "Bajet saya RM{price}."
    where budget is the search budget and price the cheapest card's price.
    No refurbished chip: there are no refurbished listings to search.
14. On "Kekalkan", the advisor does not run the same search again. It asks
    one question that could lower a minimum: the software the student uses,
    or which part of the course (e.g. Mekanikal, Elektrik). The budget stays
    until the student changes it. It may still mention refurbished, sales or
    campus labs as advice.
15. In-budget Answers keep today's chips ("Yang lebih ringan?" and others).

## Data

- `show_peers` takes an optional `student_course`: the course as the
  student typed it, used only when no course group matched. The advisor
  cuts it to 40 characters; the site renders it as text only, never HTML.
  The payload carries it as `studentCourse` on scope `category`.
- Since 2026-12-12 the site ignores `studentCourse` (rule 9 is a plain
  count). The advisor does not send it when the course is the category's
  own name (rule 1b).

## English

| Malay | English |
|---|---|
| Tulis pengalaman anda | Write about your laptop |
| Pengalaman pelajar {category} | {category} students' laptops |
| Belum ada pelajar {category} yang berkongsi pengalaman laptop di sini. Anda boleh jadi yang pertama! | No {category} student has shared their laptop here yet. You could be the first! |
| Lihat {n} ulasan pelajar kategori {category} | See {n} review(s) from {category} students |
| Lihat {n} ulasan pelajar {course} | See {n} review(s) from {course} students |
| Termurah yang memenuhi minimum {category} | Cheapest that meets the {category} minimum |
| Lebih RM{gap} daripada bajet | RM{gap} over budget |
| Kekalkan RM{budget} | Keep RM{budget} |
| Naikkan bajet ke RM{price} | Raise budget to RM{price} |

## Out of scope

Refurbished listings, new course categories, the Leaderboard score, the
Bandingkan page's share button, and rewording what already works.

## Tests

- Advisor: unit tests for `student_course` (trimmed, only on scope
  `category`); eval cases that a reply with cards stays short and that
  "Kekalkan" asks a question instead of repeating the search.
- Site: browser tests at 360px and 1280px for the full-width card, the
  over-budget label and badge, no score bar, the three Review prompt
  states below the cards, and the two chips with amounts from the payload.
