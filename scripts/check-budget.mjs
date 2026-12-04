// Fails when the islands' compressed JS is over budget (docs/adr/0010). Counts
// every .js file Vite built into dist/islands/, lazy chunks included, so it
// is the most a page can load from islands.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

export const gzipBytes = (buf) => gzipSync(buf, { level: 9 }).length;

export function budgetVerdict(files, maxBytes) {
  const total = files.reduce((a, f) => a + f.gzip, 0);
  return { ok: total <= maxBytes, total, maxBytes };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { islandsJsGzipMaxBytes } = JSON.parse(readFileSync('budgets.json', 'utf8'));
  const dir = 'dist/islands';
  const files = readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.js'))
    .map((f) => ({ file: f, gzip: gzipBytes(readFileSync(join(dir, f))) })).sort((a, b) => b.gzip - a.gzip);
  const kb = (n) => (n / 1024).toFixed(1) + ' KB';
  for (const f of files) console.log(`${kb(f.gzip).padStart(9)}  ${f.file}`);
  const v = budgetVerdict(files, islandsJsGzipMaxBytes);
  console.log(`${v.ok ? 'ok' : 'OVER BUDGET'}: islands JS ${kb(v.total)} gzip of ${kb(v.maxBytes)} allowed`);
  process.exit(v.ok ? 0 : 1);
}
