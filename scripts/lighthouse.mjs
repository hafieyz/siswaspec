// Lighthouse mobile performance, median of N runs, against a built site
// (docs/adr/0010). Usage:
//   node scripts/lighthouse.mjs [dir=dist] [--report]
// Without --report it fails when the median is more than maxDrop points below
// the baseline in budgets.json. Chrome comes from Playwright.
import { readFileSync } from 'node:fs';
import { serve } from './serve.mjs';

export function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function lighthouseVerdict(score, { baseline, maxDrop }) {
  if (baseline == null) return { ok: false, message: `no baseline recorded in budgets.json (median now ${score})` };
  const floor = baseline - maxDrop;
  return score >= floor
    ? { ok: true, message: `ok: median ${score}, baseline ${baseline}, floor ${floor}` }
    : { ok: false, message: `TOO SLOW: median ${score} is below ${floor} (baseline ${baseline} minus ${maxDrop})` };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const dir = args.find((a) => !a.startsWith('--')) || 'dist';
  const reportOnly = args.includes('--report');
  const cfg = JSON.parse(readFileSync('budgets.json', 'utf8')).lighthouseMobilePerformance;
  const { default: lighthouse } = await import('lighthouse');
  const chromeLauncher = await import('chrome-launcher');
  const { createRequire } = await import('node:module');
  const { chromiumExecutable } = createRequire(import.meta.url)('./chromium.cjs');
  const { chromium } = await import('playwright');
  const PORT = 8790;
  const server = await serve(dir, PORT);
  const scores = [];
  for (let i = 0; i < cfg.runs; i++) {
    const chrome = await chromeLauncher.launch({ chromePath: chromiumExecutable() || chromium.executablePath(), chromeFlags: ['--headless=new', '--no-sandbox'] });
    try {
      const r = await lighthouse(`http://127.0.0.1:${PORT}/index.html`, { port: chrome.port, onlyCategories: ['performance'], logLevel: 'error' });
      const s = Math.round(r.lhr.categories.performance.score * 100);
      scores.push(s);
      console.log(`run ${i + 1}: ${s}  (LCP ${Math.round(r.lhr.audits['largest-contentful-paint'].numericValue)}ms, TBT ${Math.round(r.lhr.audits['total-blocking-time'].numericValue)}ms, CLS ${r.lhr.audits['cumulative-layout-shift'].numericValue.toFixed(3)})`);
      // Any layout shift: name what moved and why, so a CI-only shift can be
      // traced from the log (CI reaches the live API and advisor; local
      // runs do not).
      for (const it of r.lhr.audits['layout-shifts']?.details?.items || []) {
        const why = (it.subItems?.items || []).map((x) => x.cause).filter(Boolean).join('; ');
        console.log(`  shift ${it.score.toFixed(3)} ${it.node?.selector || it.node?.nodeLabel || '?'}${why ? ` (${why})` : ''}`);
      }
    } finally {
      await chrome.kill();
    }
  }
  server.close();
  const score = median(scores);
  if (reportOnly) { console.log(`median ${score} (${dir}, report only)`); process.exit(0); }
  const v = lighthouseVerdict(score, cfg);
  console.log(v.message);
  process.exit(v.ok ? 0 : 1);
}
