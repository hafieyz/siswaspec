// Renders the PNG brand images from the logo mark (assets/brand/logo-mark.svg)
// with Playwright's Chromium. Run after changing the mark or the share card:
//   node scripts/make-brand-images.mjs
// Writes assets/apple-touch-icon.png (180x180, opaque: iOS ignores SVG and
// fills transparency with black). The share card (assets/og-card-mascot.jpg) is the
// owner's own artwork since 2026-12-10 and is not generated here.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('..', import.meta.url));
const mark = readFileSync(root + 'assets/brand/logo-mark.svg', 'utf8').replace(/ role="img" aria-label="SiswaSpecs"/, ' aria-hidden="true"');
const font = (file) => 'file://' + root + 'vendor/fonts/' + file;
const CHARCOAL = '#1B2028', CREAM = '#F3EEE4', GOLD = '#C6A16A';

const base = `
  @font-face { font-family: 'Bricolage Grotesque'; src: url('${font('bricolage-grotesque-latin-opsz-normal.woff2')}') format('woff2'); font-weight: 200 800; }
  @font-face { font-family: 'Geist'; src: url('${font('geist-latin-wght-normal.woff2')}') format('woff2'); font-weight: 100 900; }
  * { margin: 0; box-sizing: border-box; }
  svg { display: block; }`;

// The home-screen icon: the mark on charcoal, full bleed (the phone rounds
// the corners itself).
const icon = `<style>${base}
  body { width: 180px; height: 180px; background: ${CHARCOAL}; display: grid; place-items: center; }
  svg { width: 124px; height: auto; }
</style>${mark}`;

const browser = await chromium.launch();
for (const [html, w, h, out] of [[icon, 180, 180, 'assets/apple-touch-icon.png']]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  // Loaded from a file, not setContent, so the file:// fonts are allowed.
  const file = mkdtempSync(tmpdir() + '/brand-') + '/page.html';
  writeFileSync(file, '<!doctype html><meta charset="utf-8">' + html);
  await page.goto('file://' + file);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: root + out });
  await page.close();
  console.log('wrote ' + out);
}
await browser.close();
