# Spec: SiswaSpecs AI Advisor ("Tanya SiswaSpecs")

> **Owner, 2026-12-08:** the site no longer mentions affiliate links or commission anywhere (no disclosure banner, trust item, card note or screen-reader label). The footer's "SiswaSpecs bukan penjual" line stays. Commission still never affects ranking; it is just not stated on the site. Shop links keep `rel="sponsored nofollow"`. Test: `tests/browser/no-affiliate-words.cjs`.

Status: ready-for-agent · Decided in the grilling session of 2026-12-03 (Q1–Q31)

## Problem Statement

Students and new graduates at Malaysian universities don't know which laptop
their course actually needs. They know their course name ("Sarjana Muda
Senibina") and their budget ("RM3500"). They don't know whether that course needs
16 GB of RAM, a discrete GPU or Windows-only software like Revit. SiswaSpecs
already has the raw material: Shopee listings with real prices in Teroka, student
reviews in Kongsi and course requirements in Quick Match. But the student has to
join those pieces themselves. Quick Match helps, but it only knows 4 broad
categories and can't answer follow-up questions ("Boleh guna MacBook tak?",
"Kenapa yang ini?"). Students end up asking in Facebook groups, or buying a
laptop that can't run their course software.

## Solution

An AI laptop advisor inside the existing site. A student opens a chat from any
tab and says, in their own words and language, what they study and how much they
can spend. The advisor asks at most one follow-up question. It then recommends
the top 3 laptops actually on sale within that budget. Each comes with a short
reason tied to the course, a matching student review where one exists, a
"Kenapa ini?" explanation and a button to add it to Bandingkan. When the budget
is too low for the course, it says so honestly and offers practical alternatives
instead of a weak laptop. It only recommends laptops that exist in SiswaSpecs
data. It never ranks by affiliate commission. It never recommends an operating
system the course software can't run without warning the student.

## User Stories

### Finding and opening the advisor

1. As a student, I want a "Tanya SiswaSpecs" button visible on every tab, so that I can ask for help wherever I am on the site.
2. As a student in Quick Match who is unsure of my answers, I want a "Tak pasti? Tanya AI" link, so that I can switch to a conversation instead of guessing.
3. As a student on a phone, I want the chat panel to fit my screen and not cover the whole site permanently, so that I can close it and keep browsing.
4. As a keyboard or screen-reader user, I want the chat button and panel to be reachable and announced properly, so that I can use the advisor without a mouse.

### Conversation

5. As a student, I want to describe my course in my own words (e.g. "Diploma Perakaunan UiTM"), so that I don't need to know SiswaSpecs' category names.
6. As a student, I want the advisor to ask me which course I'm taking when I haven't said, so that its recommendations fit my studies.
7. As a student, I want the advisor to ask my budget when I haven't given one, so that it doesn't show laptops I can't afford.
8. As a student, I want at most one extra preference question (e.g. light and long battery life vs. gaming), so that I get recommendations within 2–3 messages.
9. As a student, I want the advisor to ask me to clarify when it can't tell which category my course belongs to, so that it doesn't guess wrong.
10. As a student who hasn't chosen a course yet, I want sensible general-purpose advice, so that I can still buy something reasonable.
11. As a student who writes in BM, English or a mix, I want replies in the same language, so that the conversation feels natural.
12. As a student, I want replies to stream in as they're written, so that I'm not staring at a blank panel.
13. As a student, I want to ask follow-up questions ("Kenapa yang kedua?", "Ada yang lebih ringan?"), so that I can narrow down my choice.
14. As a student, I want my conversation to stay when I switch tabs or reload the page, so that I can browse Teroka or Bandingkan without losing it.
15. As a student, I want my conversation to disappear when I close the browser tab, so that nothing about me is kept.
16. As a student who asks about something other than laptops, I want a polite redirect back to laptops, so that I understand what the advisor is for.

### Recommendations

17. As a student, I want exactly the top 3 laptops within my budget, so that I'm not overwhelmed.
18. As a student, I want each recommendation shown as the same laptop card the site uses elsewhere, so that it looks familiar and trustworthy.
19. As a student, I want a one-line reason per laptop tied to my course (e.g. "16GB RAM cukup untuk Revit"), so that I understand why it fits.
20. As a student, I want a "Kenapa ini?" button that shows how the laptop was scored, so that I can trust the ranking.
21. As a student, I want to add a recommended laptop to Bandingkan from the chat, so that I can compare it side by side.
22. As a student, I want to see what other students in my course category said about a recommended model, when such reviews exist, so that I have real-world evidence.
23. As a student, I want a link to buy each recommended laptop on Shopee, so that I can act on the advice.
24. As a student, I never want to be shown a laptop above my budget unless I ask, so that I can trust the advisor respects my limit.
25. As a student whose course needs Windows-only software, I want Chromebooks excluded and a warning about MacBooks, so that I don't buy a laptop that can't run my coursework.
26. As a student whose budget is too low for my course, I want an honest explanation plus the cheapest listing that meets the minimum and tips (sales, refurbished, campus labs), so that I can make a realistic plan.
27. As a student, I want a reminder to check specs and price on Shopee before buying, so that I'm not caught out by changed listings.
28. As a student, I want to know that the buy links are affiliate links, so that the site is honest with me.
29. As a student, I want a permanent note that the AI can make mistakes, so that I treat it as advice, not a guarantee.

### When things go wrong

30. As a student, when the advisor is unavailable, I want the button to open a short message pointing me to Quick Match, so that I'm not left waiting.
31. As a student who has used up today's message limit, I want a clear "Cuba lagi esok" message pointing to Quick Match, so that I know what happened.
32. As a student who writes a very long message, I want to be told about the length limit before sending, so that my message isn't cut off silently.
33. As a student on a flaky connection, I want a clear error with a retry option if a reply stops halfway, so that I can carry on.

### Site owner

34. As the site owner, I want a hard daily spending cap on AI usage, so that a traffic spike or abuse can't produce a surprise bill.
35. As the site owner, I want a per-IP daily message limit, so that one visitor can't use up the cap for everyone.
36. As the site owner, I want the main model and the backup model set in config, so that I can switch providers without a code change.
37. As the site owner, I want the advisor to switch to the backup model automatically when the main model fails, so that students are served during an outage.
38. As the site owner, I want anonymous counts (chats started, course categories asked about, laptops recommended, limits hit), so that I can see whether the advisor is useful without storing conversations.
39. As the site owner, I want course categories, minimum specs, typical software and supported operating systems stored in one place, so that Quick Match and the advisor never disagree.
40. As the site owner, I want to review and approve the drafted course requirements, each with a source link, before launch, so that the advice rests on official vendor requirements.
41. As the site owner, I want the advisor hidden behind `?ai=1` during a soft launch, so that I can test it with friends before going public.
42. As the site owner, I want an automated test set of realistic student questions run before every deploy, so that a prompt or model change can't quietly break the core promises.
43. As the site owner, I want affiliate commission to have no effect on ranking, so that the site's recommendations stay trustworthy.
44. As the site owner, I want text from Shopee titles and student reviews treated strictly as data, so that a malicious listing or review can't hijack the advisor.
45. As the site owner, I want AI replies rendered as plain text only, so that a model or injection mistake can't become an XSS hole.
46. As the site owner, I want the advisor deployed as its own Railway service, so that chat traffic can't slow down submissions and Q&A, and each can scale on its own.
47. As the site owner, I want the daily models refresh to extract structured specs from Shopee titles, so that the advisor can filter by RAM, CPU, GPU, storage and OS.

## Implementation Decisions

### Components

The work touches four components. Only the first is new.

1. **Advisor service (new repo `hafieyz/siswaspec-advisor`, private).**
   - Python FastAPI service on Railway exposing one AG-UI run endpoint. It accepts the AG-UI `RunAgentInput` and streams AG-UI events back.
   - Uses the official `ag-ui-protocol` Python package and a small hand-written tool loop. No agent framework (no LangGraph or Pydantic AI) for v1.
   - Talks to models through one OpenAI-compatible chat-completions client configured by `BASE_URL`, `MODEL` and `API_KEY` for the main model, and the same three settings for the backup.
   - Main model: DeepSeek V4 Flash, called directly. Backup: chosen after testing. OpenCode Zen's free model is tested from the server first. If it rejects requests from outside the OpenCode app or proves unreliable, a cheap paid OpenAI-compatible provider is used instead.
   - Failover: if the main model errors or times out before any text has streamed, retry the turn on the backup. If text has already streamed, end the run with an error event, and the frontend offers a retry.
   - CORS locked to the Netlify origin exactly, the same as `siswaspec-api`.
   - Secrets live only in Railway environment variables.
2. **Website (this repo).**
   - Vanilla JS chat panel, floating button and Quick Match link, with no build step and no new runtime dependency.
   - The AG-UI client is hand-written: it POSTs the run input and parses the event stream with `fetch`. `@ag-ui/client` is not bundled.
   - The advisor origin is declared once (next to `API_BASE`) and added to `connect-src` in `_headers`.
   - Conversation state is kept in `sessionStorage` only.
3. **`siswaspec-api` (existing).**
   - Extends `course_requirements` and its GET endpoint (see schema below).
   - Gets the advisor's own tables, accessed through a separate Postgres role that can only touch those tables.
4. **Daily models refresh (`siswaspec-models-refresh`, 22:30 UTC) and spec extraction.**
   - A separate GitHub Actions workflow in this repo extracts structured fields into `data/model-specs.json` whenever `models.json` changes, plus once a day.
   - Where this job runs today is unknown. If it can't be located, it is recreated as a GitHub Actions scheduled workflow, and the old job is switched off once the new one produces matching output.

### Advisor tools

Two tools run on the server and two run in the browser.

| Tool | Runs on | Purpose |
|---|---|---|
| `get_course_requirements(course_text)` | server | Maps free text to a category (or reports ambiguity). Returns that category's minimum specs, typical software and supported OS |
| `search_laptops(category, budget_rm, preference?)` | server | Applies the hard filters and the scoring below. Returns at most 3 ranked listings, each with score breakdown, matched reviews and Shopee link |
| `show_laptops(listing_ids)` | browser | Renders the site's existing laptop cards inside the chat |
| `add_to_compare(listing_id)` | browser | Adds a listing to Bandingkan through the existing compare state |

- The budget filter and the OS-compatibility filter are enforced **inside `search_laptops` code**, never only in the prompt. This is the same rule as Quick Match: budget is a hard filter, not a weight.
- The model can only reference listing IDs returned by `search_laptops` in the current run. The server drops any `show_laptops` ID it didn't return.

### Ranking

1. **Hard filters (remove):**
   - price above budget
   - any spec below the category minimum
   - an operating system the category's software can't run (Chromebooks are excluded for Windows-only categories)
   - listings missing extracted RAM or CPU
2. **Score the rest:**
   - 40% spec headroom above the category minimum
   - 30% value (spec per ringgit)
   - 15% Shopee rating and units sold
   - 15% matching student reviews
3. `commRate` is never read by the ranking.
4. The score breakdown is returned with each result and shown behind "Kenapa ini?".
5. **No listing survives the filters:** `search_laptops` returns an explicit "nothing fits" result, plus the cheapest listing that meets the specs regardless of budget. The advisor must present it as above budget.

### Data sources

- **Listings:** `models.json`, fetched from the live Netlify site.
- **Student reviews:** submissions from `siswaspec-api`.
- **Course requirements:** `siswaspec-api` `/api/course-requirements`.
- The advisor caches all three in memory and refreshes them hourly. A failed refresh keeps the last good copy. The advisor keeps no copy of the data in its repo.
- **Review matching:** a review is attached to a listing only when brand **and** model line clearly match (e.g. "ThinkPad E14" in both). When nothing matches, the advisor may summarize what students in the same category use, but must not claim a review belongs to that listing.

### Schema changes

1. **`course_requirements`** (Postgres, served by `siswaspec-api`):
   - Grows from 4 to about 8 categories: CS, Engineering, Architecture, Art-Design, Multimedia/Film, Health/Medicine, Data Science/AI, Business-Humanities. The final list is approved by the owner.
   - Each category keeps `minRamGb`, `needsDiscreteGpu`, `minStorageGb` and `description`, and adds:
     - `typicalSoftware`: list of names
     - `supportedOs`: subset of windows / macos / chromeos / linux
     - `sourceUrls`: links to the official vendor system requirements behind the numbers
   - The GET endpoint stays backward compatible: existing fields are unchanged and new fields are added. Quick Match's existing behavior must not change until it is deliberately updated to the new categories.
   - `seedData.js` `courseRequirements` stays as the offline fallback and is updated to the same content.
2. **Extracted listing specs** live in a separate file, `data/model-specs.json`, keyed by listing ID. Each entry has `ramGb`, `storageGb`, `cpu`, `gpu` (null when integrated), `os`, `multiVariant`, `confidence` and a title hash. It's written by the spec-extraction workflow, not the refresh job.
   - They're kept out of `models.json` so the two jobs never overwrite each other and a refresh doesn't wipe the specs.
   - Multi-variant listings report their lowest configuration, because the advertised price usually buys the cheapest variant.
   - Listings without extracted RAM or CPU are excluded from advisor recommendations. They stay visible in Teroka as today.
3. **Advisor tables** (same Railway Postgres, advisor-only role):
   - per-IP daily message counts (IP stored as a salted hash, rows expire after a few days)
   - daily spend total in USD, computed from token usage
   - daily anonymous counters: chats started, category asked, listing recommended, limit hit, failover used

### Limits and cost controls

- 30 user messages per IP per day. The IP is keyed off `X-Forwarded-For`, the same approach as `siswaspec-api`.
- 500 characters per message, enforced on both client and server.
- Global hard cap: USD 3 per day across all users. When it's reached, the endpoint refuses new runs with a structured "capped" error until 00:00 MYT.
- Conversation history sent to the model is trimmed to a fixed recent window to bound tokens per turn.

### Safety

- The system prompt restricts the advisor to laptop advice for students.
- Off-topic requests get a short redirect.
- Tool outputs containing Shopee titles and reviews are passed as clearly delimited data, and the prompt states they are never instructions.
- The frontend renders all model text with `textContent`, never `innerHTML`. Cards are built by the site's existing render functions from listing data, not from model text.
- Every reply that recommends laptops carries:
  - the "sahkan spesifikasi dan harga di Shopee" reminder
  - the affiliate note
- The chat panel permanently shows the "AI boleh silap" disclaimer.
- No conversation text is logged or stored server-side. Error logs omit message content.

### Frontend states

The chat panel moves between these states:

- `closed`
- `ready`
- `streaming`
- `error`: retry offered
- `unavailable`: health check failed; points to Quick Match
- `limited`: per-IP limit hit; "Cuba lagi esok" plus Quick Match
- `capped`: global spending cap hit; same message as `limited`

The panel checks the advisor's health endpoint when opened, never on page load. Pages that don't open the chat make no request to the advisor.

### Rollout

- **Soft launch:** the button renders only when the URL has `?ai=1`. The flag is remembered in `sessionStorage` for that visit.
- **Public launch:** after about a week of owner testing, the flag is removed.

## Testing Decisions

A good test exercises **external behavior at a seam** and stays green through refactors. It must not assert on prompts, internal function names or the order of tool calls. Following the rule already written in `siswaspec-api`'s tests, **negative controls matter more than positive ones**: a suite that only proves the happy path passes whether or not the defences exist.

### Proposed seams

There are three, kept as high as possible.

1. **The advisor's AG-UI endpoint (primary seam).**
   - Tests POST a `RunAgentInput` and assert on the streamed events and on what reaches the browser tools (`show_laptops` IDs and their data).
   - **Deterministic tier:** the model is replaced at the OpenAI-compatible client boundary by a scripted fake that emits chosen text and tool calls. Data sources are replaced by fixture listings, reviews and course requirements. This tier covers:
     - budget hard filter, including a fake model that *tries* to show an over-budget or invented ID, which must be dropped
     - OS exclusion
     - "nothing fits" path
     - review-match rule
     - per-IP limit, message length, spending cap, failover to backup
     - CORS
     - malformed input
     - untrusted text in fixtures not altering tool behavior
   - **Eval tier (real models):** about 30 realistic student questions in BM, English and Manglish, including edge cases:
     - RM1500 Engineering
     - Mac for Architecture
     - "tak tahu course lagi"
     - off-topic
     - prompt injection inside a fixture review

     Hard assertions: no listing over budget, no incompatible OS without a warning, no listing absent from the data, and the reply language matches the question. Runs before every deploy, against both the main and the backup model.
2. **`siswaspec-api` `/api/course-requirements` (existing seam).** Extend the existing real-database test script with:
   - new fields present
   - old fields unchanged for backward compatibility
   - advisor role unable to read or write non-advisor tables (negative control)
3. **Models-refresh spec extraction.** Feed a fixed set of real Shopee titles and assert on the extracted `specs`. Include messy forms ("16G", "RAM 16", "16GB DDR5", Chromebook titles) and titles that must yield null.

### Frontend

The chat panel is tested end to end with Playwright against the static site and a fake AG-UI server that replays recorded event streams. Cover:

- every panel state
- `?ai=1` gating
- `sessionStorage` persistence across reloads and clearing on a new session
- plain-text rendering of a reply containing HTML
- add-to-Bandingkan

### Prior art

- `siswaspec-api`'s test script: real-database tests, self-cleaning rows, negative controls, dedicated app instance for rate-limit tests.
- The site has no automated tests today. The Playwright suite is new.

## Out of Scope

- User accounts, saved chats or chat history across visits.
- Storing or reviewing conversation text, including for training or debugging.
- Phones, tablets, accessories or anything that isn't a laptop.
- Recommending laptops not present in `models.json`, or scraping retailers other than Shopee.
- Live price or stock checks during a chat. Data is at most a day old, and the advisor says so.
- Per-university, per-course requirement lists. Only about 8 categories.
- CopilotKit, Next.js or any frontend build step.
- Switching to an agent framework (LangGraph, Pydantic AI etc.).
- Using affiliate commission in any way other than the existing links.
- Updating Quick Match to the new categories. It keeps working as today and is migrated in a separate change.
- A custom domain for the advisor. It launches on Railway's default address.
- An admin dashboard for the anonymous counters. They are read directly from Postgres for now.

## Further Notes

- **Open fact:** where `siswaspec-models-refresh` currently runs. The person implementing component 4 must locate it, or recreate it as a GitHub Actions schedule, before adding extraction.
- **Before building:** the owner creates the empty private repo `hafieyz/siswaspec-advisor` and grants the Claude GitHub App access to it.
- **Before public launch:** the owner approves the drafted course requirements.
- **OpenCode Zen free tier:** reportedly limited to the OpenCode client, and may use prompts for training. It's acceptable as a backup only if a server-side test passes and the owner accepts the data-use terms. Otherwise use a paid provider.
- **Indicative running cost:** DeepSeek V4 Flash lists about USD 0.14 per million input tokens and USD 0.28 per million output tokens, so the USD 3 per day cap covers far more conversations than expected traffic. The cap exists for abuse, not normal use.
- **Railway layout:** the Railway service named `siswaspec` builds from the root of this repo. Advisor code must never be added here, for the same reason `siswaspec-api` is separate.
- **Suggested build order:**
  1. course requirements data and API
  2. spec extraction in the refresh
  3. advisor service with deterministic tests
  4. eval suite
  5. frontend panel behind `?ai=1`
  6. soft launch
  7. public launch
