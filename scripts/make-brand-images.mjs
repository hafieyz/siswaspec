// Renders the PNG brand images from the logo mark (assets/brand/logo-mark.svg)
// with Playwright's Chromium. Run after changing the mark or the share card:
//   node scripts/make-brand-images.mjs
// Writes assets/apple-touch-icon.png (180x180, opaque: iOS ignores SVG and
// fills transparency with black) and assets/og-image.png (1200x630 share card).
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

// The share card: the site's headline on paper, the badge (mark and name on a
// charcoal circle) on the right.
const og = `<style>${base}
  body { width: 1200px; height: 630px; display: grid; grid-template-columns: 1fr 470px; background: #FBF6EF; color: #271F16; font-family: 'Geist', sans-serif; }
  .copy { padding: 96px 0 72px 80px; display: flex; flex-direction: column; }
  h1 { font-family: 'Bricolage Grotesque', sans-serif; font-weight: 700; font-size: 68px; line-height: 1.06; letter-spacing: -0.02em; }
  h1 span { color: #A0520A; white-space: nowrap; }
  p { margin-top: 28px; font-size: 30px; color: #5C5348; }
  .url { margin-top: auto; font-size: 26px; color: #5C5348; }
  .side { background: #FDEFD4; display: grid; place-items: center; border-left: 1px solid #EADFCF; }
  .badge { width: 360px; height: 360px; border-radius: 50%; background: ${CHARCOAL}; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px; }
  .badge svg { width: 190px; height: auto; }
  .name { font-family: 'Bricolage Grotesque', sans-serif; font-weight: 700; font-size: 46px; letter-spacing: -0.02em; color: ${CREAM}; }
  .name span { color: ${GOLD}; }
</style>
<div class="copy">
  <h1>Laptop yang ngam dengan course anda. <span>Meh tanya.</span></h1>
  <p>Ulasan sebenar graduan universiti Malaysia.</p>
  <div class="url">siswaspecs.com</div>
</div>
<div class="side"><div class="badge">${mark}<div class="name">Siswa<span>Specs</span></div></div></div>`;

const browser = await chromium.launch();
for (const [html, w, h, out] of [[icon, 180, 180, 'assets/apple-touch-icon.png'], [og, 1200, 630, 'assets/og-image.png']]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  // Loaded from a file, not setContent, so the file:// fonts are allowed.
  const file = mkdtempSync(tmpdir() + '/brand-') + '/page.html';
  writeFileSync(file, '<!doctype html><meta charset="utf-8">' + html);
  await page.goto('file://' + file);
  await page.evaluate(() => document.fonts.ready);
  const fonts = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').length);
  if (out.includes('og') && fonts < 2) throw new Error('fonts did not load for ' + out);
  await page.screenshot({ path: root + out });
  await page.close();
  console.log('wrote ' + out);
}
await browser.close();
