// scripts/hermetic.cjs keeps browser tests off the internet. Context routes
// miss the first load of a noopener popup (a shop or WhatsApp link opened in
// a new tab), so the browser itself resolves no host but the local server
// (audit 2026-12-18: tests reached wa.me, invl.me and s.lazada.com.my).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

test('hermetic browsers resolve only the local test server, with no proxy', () => {
  const { HERMETIC_ARGS } = require('./hermetic.cjs');
  assert.ok(HERMETIC_ARGS.includes('--no-proxy-server'));
  const rules = HERMETIC_ARGS.find((a) => a.startsWith('--host-resolver-rules='));
  assert.ok(rules, 'a host resolver rule');
  assert.match(rules, /MAP \* ~NOTFOUND/);
  assert.match(rules, /EXCLUDE localhost/);
  assert.match(rules, /EXCLUDE 127\.0\.0\.1/);
});
