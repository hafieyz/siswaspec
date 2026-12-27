# New-student tips on Tanya Komuniti

Owner, 2026-12-27: move "Tip Pelajar Baharu" from Leaderboard to Tanya
Komuniti, with movement. Approved from a clickable mockup: style A, on top.

**Why.** Tanya Komuniti starts empty. Six ready answers show a new student
what to ask and help at once; Leaderboard keeps to the ranking.

## What it does

- A row of six short questions glides above the question list ("Soalan biasa
  pelajar baharu", "Tip daripada SiswaSpecs", so nobody takes them for
  students' posts). On phones it sits between the form and the list.
- One answer is always open, spoken by the mascot. Tapping a question stops
  the row and shows its answer; tapping the mascot goes to the next tip.
- The row pauses on hover, on keyboard focus, off screen and with its button.
  Stopped, it scrolls by hand. Reduced motion: still, one copy, no button.
- The answer box keeps the height of the longest answer, so nothing jumps.
- Without questions, the list shows its heading and text only: one mascot on
  the page, the one that answers.
- Leaderboard loses the tips, and with them the glow-card island.

## Words

All six tips are shorter. Two were wrong: MATLAB and AutoCAD do run on macOS,
and "2x" for a second monitor had no source.

## Approaches

- **A, moving questions (chosen).** Short enough to read while moving.
- **B, moving tip cards.** All text visible, but cut off at the edges on
  phones and hard to read in motion.
- **Below the list.** Buried once there are many questions.

## Not included

No tracking, no new API, no change to the form or the questions.
