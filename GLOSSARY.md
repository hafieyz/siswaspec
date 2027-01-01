# SiswaSpecs

A Malaysian site that helps students choose a laptop for their course: an AI
advisor, graduate reviews, and shop listings from Shopee and Lazada.

## Content

**Senior**:
A current or graduated student who has used a laptop for their course for a while, and can write a **Review** of it.
_Avoid_: Alumni, graduate (when current students are meant too)

**Review**:
A **Senior**'s real account of the laptop they used for their course, sent through Kongsi.
_Avoid_: Submission (in user-facing talk), ulasan contoh

**Seed row**:
A sample **Review** or Q&A thread written by the team, kept in the database but never shown.
_Avoid_: Dummy data, demo row

**Listing**:
A laptop for sale on Shopee or Lazada, with its price and specs as of the last fetch.
_Avoid_: Product, model

**Shopee pick**:
One exact Shopee listing and variant (e.g. 16GB / 512GB) that the team chose for the courses it suits, on fit alone and never on commission.
_Avoid_: Recommended product, featured listing, sponsored item

**Deeplink**:
The tracking link to a **Shopee pick**, made through Involve Asia. Kept apart from the pick's price.
_Avoid_: Affiliate URL (in user-facing talk), short link

**Price check**:
The moment a **Shopee pick**'s price was last confirmed from the official feed, for its exact variant. A price with no check in the last 48 hours is not shown.
_Avoid_: Last update, fetch date

**Listing share**:
Showing one **Listing** to a **friend** ("Laptop ni ok tak?") or a **seller** ("Ada laptop ini?") as a picture and a message. Its button says "Kongsi" with a share icon. Bandingkan's "Kongsi di WhatsApp" sends the comparison straight to WhatsApp instead.
_Avoid_: WhatsApp share, Kongsi cadangan

**Match share**:
Showing a Quick Match result to a **friend** (the matches) or a **seller** (what the student needs) as a picture, a message and a link. The link carries the answers, never a person.
_Avoid_: Export, referral

**Review prompt**:
The line in an **Answer** saying how many students in the course have written a **Review**, or that none have yet, with a "Tulis pengalaman anda" button that opens Kongsi.
_Avoid_: Community message, peer strip (in user-facing talk), Kongsi laptop anda

**Laptop aid**:
A laptop, a laptop voucher or money specifically for a laptop, given to students in higher education by a government, foundation, zakat body or university. "Bantuan laptop" on the site.
_Avoid_: Scholarship, loan, sponsorship

**Home state**:
The state a student comes from, which decides the **Laptop aid** they may apply for. Not the state of their campus, and known only to their own browser.
_Avoid_: Location, campus state

## Dashboard

**Leaderboard page**:
The page with the review stats and the university leaderboard, reached from "Leaderboard" in the header and the bottom bar.
_Avoid_: Stats page, ranking page

**Hero**:
All of Utama (the Dashboard): the **Review invite**, the **Headline**, the **Ask box**, the **Example chips** and the **Floaters**. The stats and the university leaderboard are on the **Leaderboard page**.
_Avoid_: Banner, landing section

**Headline**:
The short two-colour line at the top of the **Hero**.
_Avoid_: Title, tagline

**Review invite**:
The small pill above the **Headline** asking **Seniors** to write a **Review**; it opens Kongsi.
_Avoid_: Badge, banner, announcement

**Review strip**:
A slowly moving row of short **Review** cards under the **Example chips**, shown once there are enough real **Reviews**.
_Avoid_: Marquee, testimonials, carousel

**Ask box**:
The one place a visitor types a question to the advisor.
_Avoid_: Composer, prompt box, chat input, hero input

**Example chip**:
A one-tap example question under the **Ask box**.
_Avoid_: Suggestion, prompt chip

**Floater**:
A laptop-themed piece (a laptop, a RAM or GPU chip, a price tag, a course icon) drifting around the **Ask box** as the **Hero**'s eye-catcher; during a **Festive theme**, the theme's pictures.
_Avoid_: Blob, particle, decoration

**Festive theme**:
What the mascot on Utama wears, says first and has around it for a festival or event, by date. Atmosphere only.
_Avoid_: Campaign, seasonal skin

**Compact hero**:
The **Hero** after the first question: the same box, with the **Chat thread** in a centred column and the **Ask box** at the bottom, without the **Review invite**, **Headline**, chips and **Floaters**.
_Avoid_: Chat mode, collapsed hero

**Answer**:
The advisor's reply to one question, with up to three laptop cards.
_Avoid_: Response, result

**Chat thread**:
The whole conversation in the **Compact hero**, oldest first: each question as a bubble on the right, followed by its **Answer**.
_Avoid_: Sebelum ini, history, log
