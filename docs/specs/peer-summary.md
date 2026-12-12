# Peer summary in the Tanya chat

Status: approved by the owner, 2026-12-10 (grilling session, Q1 to Q16).
Repos: siswaspec-advisor (data, prompt, ranking), siswaspec (chat UI).
Placement updated by `tanya-decision-flow.md` (2026-12-12): the strip now
sits below the cards, with a "Tulis pengalaman anda" button.

## Problem

A student types their course, and the advisor goes straight to "Berapa
bajet anda?" and then to shop cards. Students who took the same course
may already have shared their laptops, but the chat never says so. The
site's promise is "laptop ikut kursus": what seniors in your course
actually use should come before what a shop sells.

## Solution

As soon as the course is known, the chat shows how many students in that
course have shared a laptop, and the AI sums up what they use and say.
Shop cards still follow, but laptops that classmates use rank a little
higher and carry a badge.

## Behaviour

### When it appears
1. In the same reply that names the course, before the budget question.
2. If course and budget come in one message, in the same reply, right
   above the cards.

### Who counts as a peer
3. Only approved, non-seed reviews (what `GET /api/submissions` already
   returns).
4. Course names are cleaned in code first: lowercase, extra spaces
   removed, and these dropped: "sarjana muda", "ijazah sarjana muda",
   "bachelor of", "bachelor", "diploma", "diploma in", "science in",
   "sains", "(hons)", "dengan kepujian". The builder may extend the list.
5. The advisor gets the cleaned course names in the student's category,
   each with its count. The AI calls a group "the same course" only when
   it clearly is ("culinary arts management" = "science in culinary arts
   management"; "hospitality management" is not). When in doubt, it is
   not.
6. No same-course reviews: fall back to the whole category, and say so
   ("Belum ada pelajar Culinary Arts, tapi 6 pelajar Business-Humanities
   dah kongsi…").

### The strip (site)
7. Above the AI's reply, one line built from the data, never from AI
   text: `👥 3 pelajar Culinary Arts dah kongsi laptop`, or for the
   fallback `👥 6 pelajar Business-Humanities dah kongsi laptop`.
   English: `👥 3 Culinary Arts students have shared their laptops`.
8. Tapping it opens Teroka showing those reviews: a course match fills
   the search with the course name; the fallback sets the category
   filter. Going back to Utama keeps the chat as it was.
9. The search must find every review in the matched group. Today Teroka
   matches the raw course with `includes`, so differently written names
   can be missed. The builder picks the fix (search the cleaned name too,
   or pass the group another way). Test it.

### The AI's summary
10. Up to 3 laptops the peers use, each with its rating and price.
11. 2 or more peers: the average rating and one line of common themes.
12. 1 peer: "Seorang pelajar Culinary Arts guna Acer Aspire ES-14 (★3)".
    No "purata", no "biasa disebut".
13. Themes come only from the review text. Nothing invented. With 2
    peers: "seorang kata…, seorang lagi kata…", never "ramai kata…".
14. No direct quotes, no nicknames. Universities may be named
    ("pelajar UiTM").
15. The site's copy rules still apply (no dashes, prices as RM3,999).

### Nobody has shared yet
16. One short line saying so, then the budget question as usual.
17. A "Kongsi laptop anda" button in the chat opens the existing review
    form. Once per chat. No strip in this case.

### Cards
18. Shop cards stay.
19. A card gets a badge when peer reviews match its brand and model line
    (the existing review-matching rule in ai-advisor.md). Wording follows
    the group: "2 pelajar Culinary Arts guna", or
    "3 pelajar Business-Humanities guna".
20. Ranking: the reviews part (weight 15) now also grows with the number
    of matching reviews, up to 3, so one 5★ review does not beat three
    4★ reviews. Other weights unchanged.

### Freshness and language
21. Reviews reach the chat within an hour (the advisor's existing hourly
    refresh). Teroka is immediate; that gap is accepted.
22. Works in BM and EN, following the chat's language rules.

## Implementation notes

- Advisor: keep the `course` field when loading submissions (it is
  dropped today). Extend the existing `category_snapshot` /
  `studentsInCategory` output with the course groups, or add a field; the
  numbers for the strip and the badge go to the site as structured data,
  not inside AI text.
- The summary needs the review texts of the peer group, as today (cut to
  400 characters).
- Site: strip, badge and button render from that structured data, through
  `tr()` keys in i18n/en.json.
- Quick Match is unchanged.

## Tests

Advisor (endpoint tests with the fake model, plus evals):
- Course cleaning: the name variants above group together; unrelated
  courses do not.
- Same-course vs fallback: correct group and count reach the payload.
- 1 review: no average, no themes line.
- Themes: an eval where the reviews mention only "lag" and "battery";
  the answer must not mention anything else.
- Nobody yet: the invite flag is set, no count.
- Ranking: three 4★ reviews outrank one 5★ review; badge only on brand
  and model match.

Site (browser tests):
- The strip shows the payload's number and group, in BM and EN.
- Tapping it opens Teroka with every review in the group visible, and
  Utama still has the chat on return.
- Card badge text; "Kongsi laptop anda" shows once and opens the form.
- 44px tap targets on phones; no sideways scroll at 320px.

## Delivery

1. Advisor PR (data, prompt, ranking, tests, evals).
2. Site PR (strip, badge, button, Teroka link, tests).
Each is a draft PR; merges wait for the owner's "merge N".

## Out of scope

- Quick Match.
- Exact matching with a course list or database of course names.
- Faster than hourly review refresh.
