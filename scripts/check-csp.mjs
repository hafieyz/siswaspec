// Fails when the Content-Security-Policy in _headers changes without a new ADR
// added in the same change (docs/adr/0008). Compares against BASE_REF
// (default origin/main).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

export function cspLine(headersText) {
  const m = headersText.match(/^\s*Content-Security-Policy:\s*(.+?)\s*$/m);
  return m ? m[1] : null;
}

/** nameStatus: lines of `git diff --name-status`, e.g. "A\tdocs/adr/0013-x.md". */
export function cspVerdict(baseHeaders, headHeaders, nameStatus) {
  const before = cspLine(baseHeaders);
  const after = cspLine(headHeaders);
  if (before === after) return { ok: true, message: 'CSP unchanged' };
  const newAdr = nameStatus.some((l) => /^A\s+docs\/adr\/\d{4}-[^/]+\.md$/.test(l));
  return newAdr
    ? { ok: true, message: 'CSP changed, with a new ADR in this change' }
    : { ok: false, message: `CSP in _headers changed without a new ADR in docs/adr/ (ADR 0008).\n  before: ${before}\n  after:  ${after}` };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const base = process.env.BASE_REF || 'origin/main';
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8' });
  const v = cspVerdict(git('show', `${base}:_headers`), readFileSync('_headers', 'utf8'), git('diff', '--name-status', `${base}...HEAD`).split('\n'));
  console.log(v.message);
  process.exit(v.ok ? 0 : 1);
}
