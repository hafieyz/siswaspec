// Runs every tests/browser/*.cjs against the built site in dist/ (ADR 0009).
// Usage: npm run test:browser [-- name.cjs ...]
// Every test runs with scripts/hermetic.cjs preloaded: outside requests the
// test does not mock itself are aborted, so results don't depend on the internet.
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const PORT = 8765;
const FILE_TIMEOUT_MS = 5 * 60 * 1000;
const only = process.argv.slice(2);
const files = readdirSync('tests/browser').filter((f) => f.endsWith('.cjs') && (!only.length || only.includes(f))).sort();
const server = await serve('dist', PORT);
const env = { ...process.env, SITE: `http://127.0.0.1:${PORT}`, AXE: process.env.AXE || createRequire(import.meta.url).resolve('axe-core/axe.min.js') };

// Async, so this process's own static server keeps answering while a test runs.
const run = (f) => new Promise((resolve) => {
  const child = spawn(process.execPath, ['--require', './scripts/hermetic.cjs', `tests/browser/${f}`], { env });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  // A hung test is killed and reported instead of stalling CI silently.
  const timer = setTimeout(() => { out += `\nFAIL ${f} timed out after ${FILE_TIMEOUT_MS / 1000}s\n`; child.kill('SIGKILL'); }, FILE_TIMEOUT_MS);
  child.on('close', (code) => { clearTimeout(timer); resolve({ ok: code === 0, out }); });
});

// A file that fails is run once more. Passing on the retry counts as a pass but
// is flagged FLAKY (a GitHub warning in CI) so it gets fixed; failing twice fails.
const show = (out) => {
  const lines = out.trimEnd().split('\n');
  const fails = lines.filter((l) => /^(FAIL |SLOW |CONSOLE |PENDING|DIAG )|Error/.test(l))
    .sort((a, b) => b.startsWith('FAIL ') - a.startsWith('FAIL ')).slice(0, 60); // what failed comes first
  return [...fails, '    …', ...lines.slice(-8)].map((l) => '    ' + l).join('\n');
};
const failed = [];
const flaky = [];
for (const f of files) {
  let { ok, out } = await run(f);
  if (!ok) {
    console.log(`RETRY ${f}\n${show(out)}`);
    ({ ok, out } = await run(f));
    if (ok) flaky.push(f);
  }
  console.log(`${ok ? (flaky.includes(f) ? 'FLAKY' : 'PASS') : 'FAIL'} ${f}`);
  if (!ok) { failed.push(f); console.log(show(out)); }
  if (flaky.includes(f) && process.env.GITHUB_ACTIONS) console.log(`::warning title=Flaky browser test::${f} failed once and passed on retry`);
}
server.close();
console.log(`\n${files.length - failed.length}/${files.length} browser test files passed${flaky.length ? ` (flaky, passed on retry: ${flaky.join(', ')})` : ''}`);
process.exit(failed.length ? 1 : 0);
