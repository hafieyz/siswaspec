// Runs every tests/browser/*.cjs against the built site in dist/ (ADR 0009).
// Usage: npm run test:browser [-- name.cjs ...]
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const PORT = 8765;
const only = process.argv.slice(2);
const files = readdirSync('tests/browser').filter((f) => f.endsWith('.cjs') && (!only.length || only.includes(f))).sort();
const server = await serve('dist', PORT);
const env = { ...process.env, SITE: `http://127.0.0.1:${PORT}`, AXE: process.env.AXE || createRequire(import.meta.url).resolve('axe-core/axe.min.js') };

// Async, so this process's own static server keeps answering while a test runs.
const run = (f) => new Promise((resolve) => {
  const child = spawn(process.execPath, [`tests/browser/${f}`], { env });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  child.on('close', (code) => resolve({ ok: code === 0, out }));
});

const failed = [];
for (const f of files) {
  const { ok, out } = await run(f);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${f}`);
  if (!ok) { failed.push(f); console.log(out.split('\n').filter((l) => /FAIL|Error/.test(l)).slice(0, 20).join('\n')); }
}
server.close();
console.log(`\n${files.length - failed.length}/${files.length} browser test files passed`);
process.exit(failed.length ? 1 : 0);
