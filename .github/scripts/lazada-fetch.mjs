// Refresh the Lazada rows in data/models.json from the Lazada Affiliate API.
// Shopee rows are kept as they are. Spec: docs/specs/lazada-listings.md
//   node .github/scripts/lazada-fetch.mjs [--models data/models.json]
// Needs LAZADA_APP_KEY, LAZADA_APP_SECRET, LAZADA_USER_TOKEN. Exits 1, leaving
// the file untouched, when the fetch fails or the guard stops the run.
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath } from 'node:url';

import { checkModels } from './check-models.mjs';
import { fetchAllFeed, rowPrice } from './lazada.mjs';
import { isAccessory, isUsed, makeTrackingLinks, PRICE_MAX, PRICE_MIN, selectListings, toModelRow } from './lazada-listings.mjs';

const isLazada = (m) => m && m.shop === 'lazada';

// previous: the current models.json. lazadaRows: the new ModelRows (all linked).
export function mergeModels(previous, lazadaRows, now) {
    const stamp = now.toISOString();
    const shopee = (previous.models || []).filter(m => !isLazada(m));
    const { shopee_generated_at: _drop, ...rest } = previous;
    const doc = { ...rest, lazada_generated_at: stamp, counts: { ...(previous.counts || {}), lazada: lazadaRows.length } };
    // generated_at is the date the site shows for every price ("Harga dikemas
    // kini") and the advisor's "Harga pada". While Shopee rows remain it stays
    // their (older) snapshot date, so a Lazada run never makes them look fresh.
    if (shopee.length) {
        const shopeeAt = previous.shopee_generated_at || previous.generated_at;
        doc.shopee_generated_at = shopeeAt;
        doc.generated_at = Date.parse(shopeeAt) < now.getTime() ? shopeeAt : stamp;
    } else {
        doc.generated_at = stamp;
    }
    doc.models = [...shopee, ...lazadaRows];
    return doc;
}

// The reason to stop, or null. A previous count of 0 never blocks.
export function guard(previousLazadaCount, newLazadaCount) {
    if (previousLazadaCount > 0 && newLazadaCount < previousLazadaCount / 2) {
        return `only ${newLazadaCount} Lazada listings, under half of the previous ${previousLazadaCount}`;
    }
    return null;
}

export const lazadaCount = (doc) => (doc.models || []).filter(isLazada).length;

// One run: returns { doc (to write, or null), stop (reason, or null), unchanged, report }.
export async function refresh(previous, { userToken, appKey, secret, gateway, fetchImpl = fetch, now = new Date() }) {
    const keys = { userToken, appKey, secret, fetchImpl, ...(gateway ? { gateway } : {}) };
    const feed = await fetchAllFeed(keys);
    const report = { pages: feed.pages, stopReason: feed.stopReason, scanned: feed.rows.length };
    const fail = (stop) => ({ doc: null, stop, unchanged: false, report });
    if (/failed/.test(feed.stopReason)) return fail(`feed ${feed.stopReason}`);

    const named = feed.rows.filter(r => r && typeof r.productName === 'string' && /laptop|notebook/i.test(r.productName));
    const price = (r) => rowPrice(r);
    Object.assign(report, {
        named: named.length,
        accessory: named.filter(r => isAccessory(r.productName)).length,
        used: named.filter(r => isUsed(r.productName)).length,
        outOfBand: named.filter(r => price(r) === null || price(r) < PRICE_MIN || price(r) > PRICE_MAX).length,
    });
    const kept = selectListings(feed.rows);
    report.kept = kept.length;
    const links = await makeTrackingLinks(kept.map(r => r.productId), keys);
    const rows = kept.filter(r => links.has(String(r.productId))).map(r => toModelRow(r, links.get(String(r.productId))));
    report.linked = rows.length;
    report.noLink = kept.length - rows.length;
    // Photos left out: how many, by the host of the first picture (only host
    // names, never paths), so the image allowlist can be widened on evidence.
    const linked = kept.filter(r => links.has(String(r.productId)));
    report.noImage = rows.filter(r => !r.imageUrl).length;
    report.imageHostsLeftOut = {};
    linked.forEach((r, i) => {
        if (rows[i].imageUrl) return;
        const pic = Array.isArray(r.pictures) ? r.pictures[0] : null;
        let host = '(no picture)';
        if (typeof pic === 'string' && pic) { try { host = new URL(pic).hostname || '(bad url)'; } catch (e) { host = '(bad url)'; } }
        report.imageHostsLeftOut[host] = (report.imageHostsLeftOut[host] || 0) + 1;
    });

    const before = (previous.models || []).filter(m => m && m.shop === 'lazada');
    report.previous = before.length;
    const stop = guard(before.length, rows.length);
    if (stop) return fail(stop);
    if (isDeepStrictEqual(before, rows)) return { doc: null, stop: null, unchanged: true, report };

    const doc = mergeModels(previous, rows, now);
    const problems = checkModels(doc);
    if (problems.length) return fail(`contract: ${problems.slice(0, 5).join('; ')}`);
    return { doc, stop: null, unchanged: false, report };
}

export function reportMarkdown({ stop, unchanged, report }) {
    const r = report;
    const lines = ['## Lazada fetch', ''];
    lines.push(stop ? `**Stopped, models.json not changed:** ${stop}` : unchanged ? 'Lazada listings unchanged; models.json not written.' : `models.json written with **${r.linked}** Lazada listings (previously ${r.previous}).`);
    lines.push('', `- Feed: ${r.scanned} products over ${r.pages} page(s); ${r.stopReason}`);
    if (r.named !== undefined) {
        lines.push(`- Named laptop/notebook: ${r.named}; dropped as accessory ${r.accessory}, used ${r.used}, outside RM${PRICE_MIN}-${PRICE_MAX} ${r.outOfBand} (a row can hit several); kept after dedupe ${r.kept}`);
    }
    if (r.linked !== undefined) lines.push(`- Tracking links made: ${r.linked}; left out for no link: ${r.noLink}`);
    if (r.noImage) {
        const hosts = Object.entries(r.imageHostsLeftOut || {}).sort((a, b) => b[1] - a[1]).map(([h, n]) => `${h} ${n}`).join(', ');
        lines.push(`- Photos left out: ${r.noImage} (${hosts})`);
    }
    return lines.join('\n') + '\n';
}

async function main() {
    const argv = process.argv.slice(2);
    const at = argv.indexOf('--models');
    const path = at >= 0 ? argv[at + 1] : fileURLToPath(new URL('../../data/models.json', import.meta.url));
    const { LAZADA_APP_KEY: appKey, LAZADA_APP_SECRET: secret, LAZADA_USER_TOKEN: userToken } = process.env;
    const out = async (md) => {
        console.log(md);
        if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, md);
    };
    if (!appKey || !secret || !userToken) {
        await out('## Lazada fetch\n\n**Stopped, models.json not changed:** LAZADA_APP_KEY, LAZADA_APP_SECRET and LAZADA_USER_TOKEN are required.\n');
        process.exit(1);
    }
    const previous = JSON.parse(await readFile(path, 'utf8'));
    const result = await refresh(previous, { appKey, secret, userToken });
    await out(reportMarkdown(result));
    if (result.stop) process.exit(1);
    if (result.doc) await writeFile(path, JSON.stringify(result.doc, null, 2) + '\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch(async (e) => {
    console.error(`Lazada fetch failed: ${e.message}`);
    process.exit(1);
});
