// Makes the Involve Asia tracking link (deeplink) for each Shopee pick that has none yet,
// and writes it into data/shopee-picks.json. Links only: no prices, no ranking.
// Run by .github/workflows/shopee-deeplinks.yml, which opens the change as a PR branch.
//
// Env: INVOLVE_API_KEY, INVOLVE_API_SECRET; optional PICKS_FILE, REDO=1, LIMIT.
import { readFile, writeFile, appendFile } from 'node:fs/promises';

import { authenticate, findShopeeOffer, makeDeeplink } from './involve.mjs';

const LINK_HOST = 'invl.me';

function hostOf(link) {
    try { return new URL(link).hostname; } catch { return ''; }
}

// make(pick) returns a link. Each link is checked to be https on invl.me before it is kept.
export async function addDeeplinks(doc, make, { redo = false, limit = 50 } = {}) {
    const made = [];
    const failed = [];
    let skipped = 0;
    for (const pick of doc.picks || []) {
        if (pick.deeplink && !redo) continue;
        if (made.length + failed.length >= limit) { skipped++; continue; }
        try {
            const link = await make(pick);
            if (!/^https:\/\//.test(String(link)) || hostOf(link) !== LINK_HOST) {
                failed.push({ id: pick.id, why: `link is not on ${LINK_HOST}` });
                continue;
            }
            pick.deeplink = link;
            made.push(pick.id);
        } catch (err) {
            failed.push({ id: pick.id, why: err.message });
        }
    }
    return { made, failed, skipped };
}

export async function run({ file = 'data/shopee-picks.json', key, secret, fetchImpl = fetch, redo = false, limit = 50 }) {
    const doc = JSON.parse(await readFile(file, 'utf8'));
    const todo = (doc.picks || []).filter(p => redo || !p.deeplink);
    if (!todo.length) return { made: [], failed: [], skipped: 0 };

    const token = await authenticate({ key, secret, fetchImpl });
    const offer = await findShopeeOffer({ token, fetchImpl });
    if (!offer) throw new Error('Shopee MY - CPS offer not found');

    const result = await addDeeplinks(doc, pick => makeDeeplink({
        token, offerId: offer.offer_id, url: pick.url, fetchImpl,
        subIds: { aff_sub: 'siswaspec', aff_sub2: pick.id },
    }), { redo, limit });

    if (result.made.length) await writeFile(file, JSON.stringify(doc, null, 2) + '\n');
    return result;
}

export function summary({ made, failed, skipped }) {
    const lines = ['## Shopee deeplinks', '', `- Made: ${made.length}`, `- Failed: ${failed.length}`];
    if (skipped) lines.push(`- Left for the next run (limit): ${skipped}`);
    for (const f of failed) lines.push(`  - ${f.id}: ${f.why}`);
    return lines.join('\n') + '\n';
}

async function main() {
    const env = process.env;
    if (!env.INVOLVE_API_KEY || !env.INVOLVE_API_SECRET) {
        console.error('INVOLVE_API_KEY and INVOLVE_API_SECRET are required.');
        process.exitCode = 1;
        return;
    }
    let text;
    try {
        const result = await run({
            file: env.PICKS_FILE || 'data/shopee-picks.json',
            key: env.INVOLVE_API_KEY,
            secret: env.INVOLVE_API_SECRET,
            redo: env.REDO === '1',
            limit: Number(env.LIMIT) || 50,
        });
        text = summary(result);
        if (result.failed.length) process.exitCode = 1;
    } catch (err) {
        text = `## Shopee deeplinks\n\nStopped: ${err.message}\n`;
        process.exitCode = 1;
    }
    console.log(text);
    if (env.GITHUB_STEP_SUMMARY) await appendFile(env.GITHUB_STEP_SUMMARY, text);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
