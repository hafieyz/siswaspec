# Spec: SiswaSpecs UI/UX Redesign ("AI first")

Status: ready-for-agent · Decided in the design critique and grilling session of 2026-12-03 (Q1–Q23)

## Problem Statement

The backend is solid: the AI advisor, the API and the data pipeline all work and
are live. The interface hasn't kept up.

- **The AI advisor is the site's main differentiator, but it reads as an add-on.**
  It lives only in a floating "Tanya SiswaSpecs" button. The hero doesn't mention
  it, and neither does the nav.
- **The floating button covers content:** prices on Teroka, scores on the
  Leaderboard and form fields on Kongsi. On phones it's about 60px tall.
- **Phone layouts are an afterthought.** On Teroka the filter panel fills the
  whole first screen, Kongsi is one very long form, and the stats grid leaves an
  empty cell.
- **Quick Match and the advisor disagree.** Quick Match offers 4 course
  categories while the advisor knows 8. Architecture, Multimedia-Film,
  Health-Medicine and Data-Science-AI students can't use Quick Match at all.
- **The Leaderboard ranks universities on 1–2 reviews each,** which overstates
  what the ranking means on a site that otherwise prides itself on sample-size
  honesty.
- **Chat cards are hard to scan:** 80+ character raw Shopee titles, a long
  cramped score breakdown, and frequent missing images.
- **The automated accessibility scan (axe) fails every page:**
  - the floating button's text is 1.89:1 in dark mode
  - footer links can't be told apart from the surrounding text (1.01–1.41:1) and
    have no underline
  - some views have no h1, and some headings skip levels
- **Nothing measures whether students actually start a chat,** so we can't tell
  whether any change helps.

## Solution

An "AI first" refinement of the existing site. It keeps the warm brand and stays
plain HTML/CSS/JS, delivered in four phases.

1. **Fixes:**
   - the accessibility failures and the floating button overlap
   - a smaller theme toggle
   - a 3-column stats strip on phone
2. **AI first:**
   - The homepage hero becomes a chat-style prompt with example chips that open
     the existing chat panel and send the message.
   - The floating button stays hidden while the hero is visible.
   - On desktop, a 3D laptop built in code sits beside the prompt. Its screen
     shows the AI's top pick.
   - The nav gains a permanent "Tanya AI" item and groups the community pages
     under "Komuniti".
   - A few key events are counted, without cookies or personal data.
3. **Chat polish:**
   - clean model names
   - one score bar with up to 3 check chips, with the full breakdown behind
     "Kenapa ini?"
   - image placeholders
   - a text box that grows
4. **Page by page:**
   - Quick Match with all 8 categories, using spec-based ranking where reviews
     are missing, and labels saying where each result comes from
   - 8 categories in the Teroka filter and the Kongsi form
   - a filter bottom sheet on phone Teroka
   - Kongsi split into 3 steps
   - a Leaderboard that only ranks universities with enough data

Delivery order: Phase 1 → Phase 2 → chat polish → page by page.

## User Stories

### Finding the AI

1. As a first-time visitor, I want the homepage to tell me straight away that I can ask an AI which laptop suits my course, so that I know what makes SiswaSpecs different.
2. As a visitor, I want to type my question directly into the hero, so that I can start without hunting for a button.
3. As a visitor who doesn't know what to ask, I want 3–4 example prompts I can tap, so that I can start with one tap.
4. As a visitor, I want tapping an example or submitting the hero box to open the same chat panel the rest of the site uses, with my message already sent, so that the conversation continues wherever I go.
5. As a visitor, I want a "Tanya AI" item in the nav on every page, so that I can always get back to the advisor.
6. As a visitor on the homepage, I want only one AI entry point visible at a time, so that the page doesn't feel repetitive.
7. As a visitor who prefers a guided form, I want Quick Match available as the second action in the hero, so that I can choose that instead of chatting.

### Not being blocked by the floating button

8. As a phone user, I want the chat button to be a small round icon, so that it doesn't cover what I'm reading.
9. As any user, I want to be able to scroll every piece of content clear of the chat button, so that no price, score or form field is ever hidden behind it.
10. As a dark-mode user, I want the chat button's label to be readable, so that I can see what it does.

### 3D hero (desktop)

11. As a desktop visitor, I want a tasteful 3D laptop beside the hero prompt, so that the site feels polished and memorable.
12. As a desktop visitor, I want the 3D laptop's screen to show the AI's top recommendation after I ask, so that the visual is connected to what I'm doing.
13. As a visitor who has "reduce motion" turned on, I want a still image instead of animation, so that the site respects my setting.
14. As a phone user on mobile data, I want a lightweight still image instead of a 3D scene, so that the page loads fast and doesn't drain my battery.
15. As any visitor, I want the hero text and prompt to be usable before the 3D scene loads, so that the 3D never slows me down.
16. As a visitor whose browser can't run WebGL, I want the still image, so that nothing looks broken.

### Navigation

17. As a visitor, I want a shorter nav (Dashboard · Teroka · Quick Match · Bandingkan · Tanya AI · Komuniti), so that it's easier to scan.
18. As a contributor, I want Kongsi, Q&A and Leaderboard grouped under "Komuniti", so that I can find the community features together.
19. As a keyboard or screen-reader user, I want the Komuniti menu to open, close and be announced properly, so that I can reach its pages without a mouse.
20. As a visitor, I want nav items styled consistently (no emoji on just one item), so that the nav looks deliberate.
21. As a visitor, I want a theme toggle that doesn't compete with the logo, so that the header feels calm.

### Accessibility and structure

22. As a user with low vision, I want footer links underlined, so that I can tell them apart from the surrounding text.
23. As a screen-reader user, I want every view to have exactly one h1 and headings in order, so that I can navigate by headings.
24. As a phone user, I want the stats shown in one row of 3, so that there's no awkward empty cell.

### Chat cards

25. As a student, I want each laptop card in the chat to show a clean model name (e.g. "ASUS Vivobook 15 X1504VA"), so that I can tell the laptops apart at a glance.
26. As a student, I want to see the full Shopee title on hover and on the Shopee page, so that I can still check the exact listing.
27. As a student, I want the fit score shown as one bar plus up to 3 short checks (e.g. "RAM 16GB ✓", "GPU ✓", "Bawah bajet ✓"), so that I understand the fit in a second.
28. As a curious student, I want the full score breakdown behind "Kenapa ini?", so that the detail is there when I want it.
29. As a student, I want a neat placeholder when a laptop photo fails to load, so that cards don't look broken.
30. As a student, I want the chat text box to start at one line and grow as I type, so that it doesn't take up half the panel.

### Quick Match

31. As an Architecture, Multimedia-Film, Health-Medicine or Data-Science-AI student, I want to find my category in Quick Match, so that I can use it like everyone else.
32. As a student whose category has few or no graduate reviews, I want Quick Match to rank laptops on sale against my course's requirements, so that I still get useful results.
33. As a student, I want each result labelled "Berdasarkan ulasan graduan" or "Berdasarkan spesifikasi", so that I know how much real-world experience backs it.
34. As a student, I want a step indicator in Quick Match (1 · 2 · 3), so that I know how far along I am.
35. As a phone user, I want large tappable option cards in Quick Match, so that it's easy to use with my thumb.
36. As a student, I want Quick Match and the AI advisor to give consistent recommendations for the same course and budget, so that I trust both.
37. As a student, I want Quick Match to still work if the advisor service is down, so that I'm never left with nothing.

### Teroka on phone

38. As a phone user, I want laptops visible on the first screen of Teroka, with filters behind a "Tapis" button, so that I can start browsing immediately.
39. As a phone user, I want the "Tapis" button to show how many filters are active, so that I know results are filtered.
40. As a phone user, I want filters in a bottom sheet that I can open, adjust and close, so that filtering feels native to my phone.
41. As a phone user, I want active filters shown as removable chips above the results, so that I can undo one filter with one tap.
42. As a desktop user, I want the existing side filter panel unchanged, so that nothing I'm used to breaks.
43. As a student in any of the 8 categories, I want to filter Teroka reviews by my category, so that I see relevant experiences.

### Kongsi

44. As a first-time contributor, I want the review form split into 3 steps (About you → Laptop → Experience) with a progress bar, so that it doesn't feel overwhelming.
45. As a contributor, I want everything I've typed kept when I go back a step, so that I don't lose work.
46. As a contributor, I want each step checked before I move on, with clear messages, so that I fix mistakes as I go rather than at the end.
47. As a graduate of a course in any of the 8 categories, I want to pick my category in Kongsi, so that my review fills the gaps for future students.
48. As a phone user, I want the chat button never to cover a form field, so that I can fill in the form.

### Leaderboard

49. As a visitor, I want universities ranked only once they have at least 3 submissions, so that the ranking isn't based on one person's opinion.
50. As a visitor, I want a clear "Data belum mencukupi" note when there isn't enough data, so that I understand why there's no ranking yet.
51. As a graduate, I want a button from that note to Kongsi, so that I can help my university reach the threshold.
52. As a visitor, I want the podium cards aligned even when university names wrap, so that the top 3 look tidy.

### Measuring success (site owner)

53. As the site owner, I want to know how many visitors use the hero prompt, start a chat, click a recommended laptop through to Shopee and complete Quick Match, so that I can tell whether the redesign works.
54. As a visitor, I want that counting to involve no cookies, no tracking IDs and no personal data, so that my privacy is respected and there's no cookie banner.
55. As the site owner, I want the counts to be daily totals per event that I can query, so that I can compare before and after each phase.

### Quality of each change

56. As the site owner, I want every UI change reviewed with before/after screenshots on desktop and phone, in light and dark mode, so that I can approve visual changes confidently.
57. As the site owner, I want every UI change to pass the accessibility scan, so that we don't add new failures.
58. As the site owner, I want the chat checked end to end on every UI change, so that the main feature never breaks unnoticed.

## Implementation Decisions

### Principles

- **The AI chat is the main action.** Solid accent yellow is reserved for the
  single main action on each screen. Shopee click-throughs follow from the AI's
  recommendations, and Kongsi is a secondary action.
- **Keep the brand and refine it:** the current warm palette, fonts and logo
  stay, with no rebrand.
- **Plain HTML/CSS/JS with no build step.** 21st.dev components (React/Tailwind)
  are used only as design references and adapted by hand. A React migration is
  out of scope.
- **The UI stays BM-only.** The advisor keeps replying in the student's own
  language.
- All colors stay as tokens and are defined for both themes. New UI must work in
  light and dark mode.

### Phase 1: Fixes (one PR, goes straight to a PR)

- **Floating chat button:**
  - Dark-mode label contrast must be at least 4.5:1, so change the text color
    rather than the yellow.
  - Below the phone breakpoint it becomes a round icon button, about 56px, with
    an accessible label "Tanya SiswaSpecs".
  - On desktop it keeps its label at a reduced size.
- **Clearance:** the page's main content gets bottom padding at least the
  button's height plus its offset, so every element can scroll clear of it.
- **Footer links:** underlined in the body text, in both themes.
- **Headings:**
  - Every view has exactly one h1. Where the visual design shows a smaller
    title, style the h1 with a class.
  - Heading levels never skip: tip cards and review-card user names become the
    correct level, or non-heading elements, styled by class.
- **Theme toggle:** about a 36px ghost icon button with no heavy circular
  border, and a touch target of at least 44px.
- **Stats strip on phone:** 3 columns, or a single horizontal row.

### Phase 2: AI first (prototype → screenshots → owner approval → PR)

**Prototype first.** Build a throwaway prototype outside the repo. Send desktop
and phone screenshots in both themes to the owner, and get approval before the
PR.

#### Hero prompt

- A chat-style input with a send button, and 3–4 example chips written in BM,
  e.g. "Saya pelajar Kejuruteraan, bajet RM3000".
- Submitting the input, or tapping a chip, calls the existing chat module's
  public entry point to open the panel and send the text as the first message.
  This is the same code path as typing in the panel. There's no second chat
  implementation.
- An empty submit focuses the input instead of opening an empty chat.
- **Actions:** the hero's main action is the prompt. Quick Match ("Mula Quick
  Match") is the secondary, outline-style button.

#### Floating button on the homepage

- An `IntersectionObserver` on the hero hides the button while the hero prompt
  is in view, and shows it once the hero leaves the viewport.
- On every other view, the button shows as normal.
- While the chat panel is open, the button behaves as it does today.

#### 3D laptop (three.js)

- **Loading:**
  - three.js loads as an ES module from an allowed CDN, pinned to an exact
    version and loaded with a dynamic `import()`.
  - It only loads after the page has finished loading, and only when all of
    these hold: the viewport is desktop width, `prefers-reduced-motion` is not
    set, and WebGL is available.
  - The CSP in `_headers` must allow that CDN origin for scripts.
- **The model:** a low-poly laptop built from primitives (rounded body, hinged
  lid, keyboard inset, screen plane), using palette colors and soft lighting.
  There's no model file to download and no brand marks.
- **Motion:** the lid opens once on load, then the laptop idles with a slow,
  subtle rotation. Rendering stops when the hero is off screen or the tab is
  hidden.
- **Fallback:** a still image rendered from the same scene, committed as a
  static asset (WebP, under about 60KB). It's shown on phones, with reduced
  motion, without WebGL, and until the 3D scene is ready. Swapping it for the
  live canvas must not shift the layout.
- **Screen texture:**
  - It shows a branded idle screen by default.
  - When the chat produces a recommendation (the existing `show_laptops` tool
    result in the chat module) and the hero is in view, the screen redraws to
    show the top pick's clean name and price.
  - The chat module exposes a small event, e.g. a DOM `CustomEvent` like
    `siswaspecs:recommendation` with `{name, priceRm}`, that the 3D scene listens
    for. The chat module must not depend on the 3D scene.
- **Budget:** the 3D code should be under about 30KB of our own JS on top of
  three.js. The hero is fully interactive before any 3D code loads.

#### Navigation

- New items: Dashboard · Teroka · Quick Match · Bandingkan · **Tanya AI** ·
  **Komuniti ▾**, with Kongsi, Q&A and Leaderboard inside Komuniti.
- No emoji on any item.
- "Tanya AI" opens the chat panel (it isn't a route) and has a subtle accent
  treatment.
- **Komuniti:**
  - It's a disclosure button with `aria-expanded` that opens and closes with
    click or Enter/Space and closes on Escape or an outside click.
  - It shows as active when one of its pages is the current view.
- The phone hamburger menu lists the same items, with Komuniti's three pages
  shown inline under a group label.
- Existing deep links and routes to Kongsi, Q&A and Leaderboard keep working.

#### Measurement (cookieless)

- **Advisor endpoint:** the advisor service gains a small endpoint that accepts
  an event name from a fixed allowlist:
  - `hero_prompt`
  - `chat_started`
  - `card_shopee_click`
  - `quickmatch_completed`
- **Storage:** each event increments a daily counter (date, event name, count)
  in Postgres, so a migration is needed.
- **No personal data:**
  - Nothing else is stored: no IP, user agent, session or user ID.
  - Unknown event names are rejected.
  - The endpoint has the same CORS origin restriction as the chat endpoint and a
    light per-IP rate limit held in memory only.
- **Client:**
  - The site sends events with `navigator.sendBeacon` and never waits on the
    response.
  - A failed send is silently ignored.
  - `chat_started` fires once per chat session, on the first message, whether it
    came from the hero, a chip, the panel or "Tanya AI".
- **Reporting:** counts are read directly in the database for now; there's no
  dashboard UI. Netlify's own server-side analytics can be used alongside for
  page views.

### Phase 4: Chat polish (one PR)

- **Clean model name.** Today the extracted specs don't include a model name
  (they hold RAM, storage, CPU, GPU, OS and confidence). So:
  - Spec extraction gains a `displayName` field (brand plus model line plus
    model code, e.g. "ASUS Vivobook 15 X1504VA"), produced by the same
    extraction run. Re-running the extraction is part of this phase.
  - The advisor includes `displayName` in each `show_laptops` card.
  - When there's no `displayName`, the card falls back to the Shopee title
    shortened at a word boundary (about 50 characters) with an ellipsis.
  - The full title is kept in the card's `title` attribute and on the Shopee
    link.
- **Score display:**
  - One horizontal bar for the overall fit, then up to 3 check chips drawn from
    the ranking's existing checks: RAM meets the requirement, GPU meets the
    requirement, storage meets the requirement, within budget, OS supported.
  - A failed check shows as a muted "✗" chip only when it matters (e.g. an OS
    warning).
  - The existing full breakdown moves behind a "Kenapa ini?" toggle using
    `<details>`/`<summary>`.
- **Image placeholder:** on a missing image, or an image `error` event, show a
  neutral laptop glyph on a tinted background at the same size, so the layout
  doesn't move.
- **Text box:** starts at one line and grows with its content up to about
  5 lines, then scrolls. Enter sends and Shift+Enter adds a new line, as today.

### Phase 3: Page by page (four PRs)

#### 3a. Quick Match

- **Categories:** all 8, labelled in BM, as large tappable option cards with a
  step indicator (1 · 2 · 3).
- **Two sources of results:**
  - **Graduate reviews:** the existing review-based scoring, used when the
    chosen category has enough reviews (3 or more within budget).
  - **Specs:** used otherwise. Results come from a new deterministic
    (no LLM) match endpoint on the advisor that reuses the advisor's existing
    ranking and search for the category, budget and priority. That gives one
    source of truth, so Quick Match and the AI agree (story 36).
- **Labels:** each result shows a "Berdasarkan ulasan graduan" or
  "Berdasarkan spesifikasi" label.
- **Shopee cards:** spec-based results use the same Shopee listing cards and
  add-to-Bandingkan behavior as Teroka.
- **Fallback:** if the match endpoint is unreachable or slow (over about 5
  seconds), Quick Match falls back to review-based results where there are any.
  Otherwise it shows an empty state that links to Teroka and Tanya AI. It never
  shows an error and stops there.
- **`connect-src`:** the CSP already allows the advisor origin; confirm it still
  does.

#### 3b. 8 categories in Teroka and Kongsi

- The Teroka category filter and the Kongsi category select list all 8
  categories, in the same order and with the same BM labels as Quick Match.
- One shared list of categories feeds all three, so they can't drift apart. The
  site's `courseRequirements` fallback already defines all 8.
- The API already accepts these categories. Confirm that review submission
  validation accepts all 8.
- **Lain-lain (owner 2026-12-18):** Kongsi, the Teroka filter and the Q&A tag
  end with a 9th option, "Lain-lain" ("Other" on the English page), stored as
  `Other`, for a course that fits none of the 8. There is no extra text box: the
  course name already says what it is. Other has no laptop needs, so it is not
  a Quick Match card, has no `courseRequirements` entry, and the advisor never
  counts these reviews as peers for any of the 8. The API accepts it from
  siswaspec-api PR 13 plus its migration; the site change ships after that.

#### 3c. Teroka on phone

- Below the phone breakpoint:
  - The filter panel is replaced by a "Tapis" button, labelled "Tapis (n)" when
    n filters are active.
  - The button opens a bottom sheet holding the same filter controls, with
    "Tetapkan semula" (reset) and "Tunjuk hasil" (show results) actions.
- **Sheet behavior:**
  - It's a modal dialog: focus is trapped while open and returns to the "Tapis"
    button on close.
  - It closes on Escape, a backdrop tap or a downward swipe on its handle.
  - Body scrolling is locked while it's open.
- **Filter chips:** active filters show as removable chips above the results.
  Removing a chip updates the results straight away.
- **Desktop:** unchanged.

#### 3d. Kongsi in steps

- **Steps:** About you (name, university, course name, category) → Laptop
  (brand, model, specs) → Experience (rating, review text, anything else). A
  progress bar and step labels sit at the top.
- **State:**
  - Fields are kept in memory across steps.
  - Back never clears anything.
  - An optional draft can be saved in `sessionStorage` (in a try/catch). It's
    cleared on a successful submit.
- **Validation:** each step validates before "Seterusnya" (next). Errors are
  shown inline and announced to screen readers. Final submission uses the
  existing submit path unchanged.
- This applies on all screen sizes.

#### 3e. Leaderboard

- The podium and ranking table only include universities with at least
  **3** submissions.
- When fewer than 3 universities qualify, the podium is replaced by a
  "Data belum mencukupi" note explaining the threshold, with a button to Kongsi.
- Universities below the threshold may be listed separately as "Belum
  disenaraikan" (not yet listed) with their submission count, but they're never
  ranked.
- Podium cards are equal height and aligned regardless of name wrapping.
- The threshold is one constant, shown in the "Bagaimana skor ini dikira" (how
  the score is calculated) explainer.

### Delivery

- **Order:**
  1. Phase 1 (one PR)
  2. Phase 2 (prototype, approval, then one PR; the measurement endpoint may be
     its own advisor PR)
  3. Phase 4 (one PR; plus the spec-extraction and advisor change for
     `displayName`)
  4. Phase 3 (four PRs: 3a with its advisor match endpoint, 3b, 3c, 3d + 3e or
     3d and 3e separately)
- **Every UI PR includes:**
  - before/after screenshots: desktop and phone, light and dark, for the views
    it touches
  - a clean accessibility (axe) scan of all views
  - an end-to-end chat check: open the chat, send a prompt, get cards, add to
    Bandingkan

## Testing Decisions

- **What a good test looks like:** it tests behavior a user or caller can
  observe (what's shown, what's sent, what's returned), not internal structure
  or CSS class names. Visual quality is judged from screenshots by the owner, not
  by pixel-diff tests.
- **Accessibility:** axe-core run with Playwright over every view, at desktop and
  phone sizes, in both themes (the same harness used for the critique). A PR must
  not add violations. After Phase 1, the target is zero serious or critical
  violations.
- **Layout regression for the floating button:** a Playwright check at phone and
  desktop sizes that scrolls each view to the bottom and asserts that no
  interactive element or price sits under the button's bounding box.
- **Hero → chat:** a Playwright test that submits the hero prompt and taps a
  chip, then asserts that the chat panel opens with that message sent. The
  advisor is stubbed at the network layer. It also checks that the floating
  button is hidden while the hero is in view and visible after scrolling.
- **3D gating:** a Playwright check that a phone viewport and a reduced-motion
  context never request the three.js module and show the still image, and that
  desktop shows the canvas without layout shift.
- **Nav:** keyboard test of the Komuniti menu (open, move, Escape closes, focus
  returns), and deep links to Kongsi, Q&A and Leaderboard still resolve.
- **Advisor (Python, pytest, following the existing deterministic endpoint
  tests with a fake model):**
  - the match endpoint returns the same ranked listings as the agent's search
    for the same inputs, handles a budget too low, and rejects unknown
    categories
  - the event endpoint increments the daily counter for allowlisted names,
    rejects unknown names, stores no request metadata and respects
    rate limiting
- **Spec extraction:** `displayName` is covered by the existing extraction
  tests and evals with representative Shopee titles. When it's missing, the
  card falls back to the shortened title.
- **Quick Match:** a test per source of results. A category with enough
  reviews shows the review label; a category with none shows the spec label and
  calls the match endpoint (stubbed). A stubbed timeout falls back to the empty
  state without an error.
- **Teroka sheet:** at phone size, results are visible on load, the "Tapis"
  count updates, the sheet traps and returns focus, and removing a chip updates
  the results.
- **Kongsi steps:** values persist across Back and Next, invalid steps block Next
  with announced errors, and a full submit still posts the same payload as
  before.
- **Leaderboard:** with fixture data, universities below 3 submissions are never
  ranked, and the "not enough data" state appears when fewer than 3 qualify.

## Out of Scope

- A React (or any framework) migration, a build step, or installing 21st.dev
  packages.
- A visual rebrand: a new logo, palette or fonts.
- An English UI or a language toggle.
- 3D anywhere other than the desktop homepage hero, or 3D on phones.
- A second chat implementation inside the hero.
- An analytics dashboard UI, third-party analytics scripts, cookies or any
  per-user tracking.
- Changes to the advisor's recommendation logic or ranking weights. The match
  endpoint reuses the existing ranking as it is.
- Fixing the stale Shopee `models.json` refresh job (tracked separately).
- New review moderation or account features.

## Further Notes

- **Where this came from:**
  - a design critique of the live site: 28 screenshots across 7 views (desktop
    and phone, light and dark), an axe scan of 30 views, and the chat panel with
    cards
  - followed by a 3-round grilling session (Q1–Q23), all answered "yes" to the
    recommended option
- **Facts found during the session that shaped decisions:**
  - Quick Match currently ranks graduate reviews, and reviews exist only for CS,
    Engineering, Art-Design and Business-Humanities (3–4 each). This is why the
    new categories need spec-based ranking.
  - The extracted specs have no model name field, which is why `displayName` is
    added to extraction.
  - `courseRequirements` in the site's fallback data already covers all 8
    categories.
- **Data constraints to keep in mind:**
  - Many students browse on budget Android phones and limited mobile data. That
    drove the decision to gate 3D to desktop and keep the hero interactive
    before 3D loads.
  - The 3D laptop is an original, unbranded design built in code. Don't import
    third-party models or brand logos.
- **Visual tone:** keep it warm, calm and trustworthy. Motion should be slow and
  subtle. The aim is "considered", not "tech demo".
