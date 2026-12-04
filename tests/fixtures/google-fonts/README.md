# Saved Google Fonts (tests only)

The exact stylesheet and font files `index.html` loads from Google Fonts
(Bricolage Grotesque, Geist), served to the browser tests by
`scripts/hermetic.cjs` so the tests never fetch them live. Both fonts are
under the SIL Open Font License 1.1, which allows redistribution. Not part of
the site build.

If the `<link>` to fonts.googleapis.com in `index.html` changes, refresh this
copy: the stylesheet URL must match the manifest exactly, or the tests run
with fallback fonts.
