# SiswaSpecs

A Malaysian site that helps students choose a laptop for their course: an AI
advisor, graduate reviews, and shop listings from Shopee and Lazada.

## Content

**Review**:
A real graduate's account of the laptop they used for their course, sent through Kongsi.
_Avoid_: Submission (in user-facing talk), ulasan contoh

**Seed row**:
A sample **Review** or Q&A thread written by the team, kept in the database but never shown.
_Avoid_: Dummy data, demo row

**Listing**:
A laptop for sale on Shopee or Lazada, with its price and specs as of the last fetch.
_Avoid_: Product, model

## Dashboard

**Leaderboard page**:
The page with the review stats, the university leaderboard and the new-student tips, reached from "Leaderboard" in the header and the bottom bar.
_Avoid_: Stats page, ranking page

**Hero**:
All of Utama (the Dashboard): the **Headline**, the **Ask box**, the **Example chips** and the **Floaters**. The stats, the university leaderboard and the tips are on the **Leaderboard page**.
_Avoid_: Banner, landing section

**Headline**:
The short two-colour line at the top of the **Hero**.
_Avoid_: Title, tagline

**Ask box**:
The one place a visitor types a question to the advisor.
_Avoid_: Composer, prompt box, chat input, hero input

**Example chip**:
A one-tap example question under the **Ask box**.
_Avoid_: Suggestion, prompt chip

**Floater**:
A laptop-themed piece (a laptop, a RAM or GPU chip, a price tag, a course icon) drifting around the **Ask box** as the **Hero**'s eye-catcher.
_Avoid_: Blob, particle, decoration

**Compact hero**:
The **Hero** after the first question: the same box, with the **Ask box** at its top and the **Answer** right under it inside the box, without the **Headline**, chips and **Floaters**.
_Avoid_: Chat mode, collapsed hero

**Answer**:
The advisor's latest reply under the **Ask box**, with up to three laptop cards.
_Avoid_: Response, result
