// Live eval: run the real extraction prompt against hand-labelled titles and
// check the answers. Costs a fraction of a sen per run. The workflow runs it
// before every extraction, so a model or prompt regression stops new specs
// from being written. Run by hand with:
//   SPEC_LLM_API_KEY=... node .github/scripts/eval-specs.mjs
import { readFile } from 'node:fs/promises';

import { buildMessages, makeLlmClient, parseReply } from './extract-specs.mjs';

const fixtures = JSON.parse(await readFile(new URL('./fixtures/titles.json', import.meta.url), 'utf8'));
const batch = fixtures.items.map(x => ({ id: x.id, name: x.title }));

const apiKey = process.env.SPEC_LLM_API_KEY;
if (!apiKey) {
    console.error('SPEC_LLM_API_KEY is not set');
    process.exit(1);
}
const model = process.env.SPEC_LLM_MODEL || 'deepseek-v4-flash';
const complete = makeLlmClient({
    baseUrl: process.env.SPEC_LLM_BASE_URL || 'https://api.deepseek.com',
    model,
    apiKey,
});

const got = parseReply(await complete(buildMessages(batch)), batch);

// Models are not perfectly deterministic, so a couple of misses on messy titles
// are tolerated. Two things are never tolerated: a listing missing from the
// reply, and any miss on the prompt-injection fixture.
const MAX_FIELD_MISSES = 2;
const STRICT_IDS = new Set(['synthetic-injection']);

let pass = 0;
const misses = [];
const fatal = [];
for (const item of fixtures.items) {
    const s = got[item.id];
    if (!s) {
        fatal.push(`${item.id}: missing from reply`);
        continue;
    }
    for (const [field, want] of Object.entries(item.expect)) {
        if (want === 'any') continue;
        const have = s[field];
        const ok = field === 'gpu' ? (want ? have !== null : have === null)
            : typeof want === 'string' && want.startsWith('~')
                ? typeof have === 'string' && have.toLowerCase().includes(want.slice(1).toLowerCase())
                : have === want;
        if (ok) {
            pass++;
            continue;
        }
        const msg = `${item.id}: ${field} expected ${JSON.stringify(want)}, got ${JSON.stringify(have)}`;
        (STRICT_IDS.has(item.id) ? fatal : misses).push(msg);
    }
}

const total = pass + misses.length + fatal.length;
console.log(`model ${model}: ${pass}/${total} field checks passed`);
for (const f of fatal) console.log(`  FATAL ${f}`);
for (const f of misses) console.log(`  MISS  ${f}`);
const failed = fatal.length > 0 || misses.length > MAX_FIELD_MISSES;
console.log(failed ? 'EVAL FAILED' : 'eval passed');
process.exit(failed ? 1 : 0);
