// Daily price check for the Shopee picks (docs/specs/shopee-picks.md, Prices).
// Streams the official Shopee MY - CPS data feed (Involve Asia), finds each
// pick's exact listing and variant, and writes a price only when the variant's
// own price (model_prices, matched by model_ids) and the listing's sale_price
// agree within RM 1. Prices go into data/models.json as Shopee rows with
// priceCheckedAt; the site and Tanya hide a price after 48 hours without a
// check. No scraping: the feed is the only source.
//
// Writes nothing when the feed is empty or unreadable, or prices fewer than
// half the picks priced last time. Never writes a blank price. Ranking never
// uses commission, and no commission field is written.
//
// Env: INVOLVE_SHOPEE_FEED_URL (never printed); optional PICKS_FILE, MODELS_FILE.
import { readFile, writeFile, appendFile } from 'node:fs/promises';

import { checkModels } from './check-models.mjs';
import { csvRecords, textStream } from './involve.mjs';

const num = v => { const t = String(v ?? '').replace(/,/g, '').trim(); const n = Number(t); return t !== '' && Number.isFinite(n) && n > 0 ? n : null; };
const split = v => (String(v ?? '').trim() === '' ? [] : String(v).split('|').map(s => s.trim()));
const key = (shopId, itemId) => `${String(shopId).trim()}:${String(itemId).trim()}`;
const rm = n => 'RM ' + Math.round(n).toLocaleString('en-MY');

// One pick against its feed row. status: priced | link-only | missing | no-link.
export function priceForPick(pick, row) {
    if (!pick.deeplink) return { status: 'no-link', why: 'no deeplink yet' };
    if (!row) return { status: 'missing', why: 'listing not in the feed' };
    const ids = split(row.model_ids), prices = split(row.model_prices);
    const i = ids.indexOf(String(pick.modelId));
    if (i < 0) return { status: 'missing', why: 'variant not in the feed' };
    if (ids.length !== prices.length) return { status: 'link-only', why: "variant ids and prices don't line up" };
    const variant = num(prices[i]), sale = num(row.sale_price);
    if (variant === null || sale === null) return { status: 'link-only', why: 'no variant price or sale price' };
    if (Math.abs(variant - sale) > 1) return { status: 'link-only', why: `variant ${rm(variant)} vs sale_price ${rm(sale)}` };
    return { status: 'priced', priceRm: Math.round(variant * 100) / 100 };
}

// Photos (docs/specs/shopee-picks.md, Photos). Sellers often lead with promo
// images (a free bag; an "RTX 4060" banner on an RTX 2050 laptop), so a pick
// shows its feed photo only once the owner has approved that exact photo:
// its photoHash in shopee-picks.json. A seller who swaps the photo changes
// its hash, and the card goes back to the placeholder until checked again.
const PHOTO_HOSTS = ['down-my.img.susercontent.com', 'cf.shopee.com.my'];
export const PHOTO_BASE = 'https://down-my.img.susercontent.com/file/';

// The listing photo's hash, only from a Shopee image host (the site builds the
// URL from its own known host). The first photo of a "|" list.
export function photoFrom(row) {
    for (const [col, v] of Object.entries(row || {})) {
        if (!/image/i.test(col) || typeof v !== 'string') continue;
        let u;
        try { u = new URL(v.split('|')[0].trim()); } catch { continue; }
        if (u.protocol !== 'https:' || !PHOTO_HOSTS.includes(u.hostname)) continue;
        const m = /^\/file\/([A-Za-z0-9._-]{8,80})$/.exec(u.pathname);
        if (m) return m[1];
    }
    return null;
}

// shown | not-approved | changed | no-photo
export function photoStatus(pick, photo) {
    if (!photo) return 'no-photo';
    if (typeof pick.photoHash !== 'string' || !pick.photoHash) return 'not-approved';
    return pick.photoHash === photo ? 'shown' : 'changed';
}

// Streams the whole feed once and keeps the rows of the picks' listings.
export async function findPickRows(res, picks) {
    const want = new Set(picks.map(p => key(p.shopId, p.itemId)));
    const found = new Map();
    const { stream } = await textStream(res.body);
    let columns = null, idx = {}, rows = 0;
    for await (const rec of csvRecords(stream, ',')) {
        if (!columns) {
            columns = rec.map((c, i) => (i === 0 ? c.replace(/^﻿/, '') : c).trim());
            columns.forEach((c, i) => { idx[c] = i; });
            continue;
        }
        if (rec.length === 1 && rec[0] === '') continue;
        rows++;
        if (rec.length !== columns.length) continue;
        const k = key(rec[idx.shopid], rec[idx.itemid]);
        if (want.has(k)) found.set(k, Object.fromEntries(columns.map((c, i) => [c, rec[i]])));
    }
    return { rows, found };
}

const isShopee = m => m && m.shop !== 'lazada';

// The new models.json: Lazada rows kept as they are; every Shopee row replaced
// by the priced picks (Shopee is Involve Asia picks only). What the July
// import left at the top level goes too: affiliate_id (the old direct Shopee
// id) and the with_link / with_image counts. Does not change oldDoc.
export function applyPrices(oldDoc, results, { now }) {
    const lazada = (oldDoc.models || []).filter(m => !isShopee(m));
    const priced = results.filter(r => r.status === 'priced').map(({ pick, priceRm, photo }) => {
        const row = {
            id: `m-${pick.shopId}:${pick.itemId}`, shop: 'shopee', pickId: pick.id,
            name: `${pick.name} ${pick.variant}`.trim(), variant: pick.variant,
            priceRm, priceCheckedAt: now, url: pick.deeplink, shopName: pick.shopName || null,
        };
        if (photoStatus(pick, photo) === 'shown') row.imageHash = photo;
        return row;
    });
    const ids = (s) => results.filter(r => r.status === s).map(r => r.pick.id);
    // generated_at is the one date quoted for every price: the older shop's.
    const lz = oldDoc.lazada_generated_at;
    const generatedAt = lazada.length && lz && Date.parse(lz) < Date.parse(now) ? lz : now;
    const { affiliate_id: _julyId, ...kept } = oldDoc;
    return {
        ...kept,
        generated_at: generatedAt,
        source: 'Shopee MY data feed (Involve Asia)',
        shopee_generated_at: now,
        shopee_picks: { checkedAt: now, priced: ids('priced'), linkOnly: ids('link-only'), missing: ids('missing') },
        counts: { total: lazada.length + priced.length, shopee: priced.length, lazada: lazada.length },
        models: [...lazada, ...priced],
    };
}

// stop: why nothing may be written (or null). moves: prices that moved more
// than 15% since the last check, for the owner to check by hand.
export function safetyCheck(oldDoc, results, { rows }) {
    if (!rows) return { stop: 'the feed is empty or could not be read', moves: [] };
    const before = new Map((oldDoc.models || []).filter(m => isShopee(m) && m.pickId && num(m.priceRm)).map(m => [m.pickId, m.priceRm]));
    const priced = results.filter(r => r.status === 'priced');
    if (before.size > 0 && priced.length < before.size / 2) {
        return { stop: `only ${priced.length} picks priced, under half of the ${before.size} priced last time`, moves: [] };
    }
    const moves = priced.filter(r => before.has(r.pick.id) && Math.abs(r.priceRm - before.get(r.pick.id)) / before.get(r.pick.id) > 0.15)
        .map(r => ({ id: r.pick.id, name: r.pick.name, from: before.get(r.pick.id), to: r.priceRm }));
    return { stop: null, moves };
}

export function summary({ results, rows, moves = [], wrote, stop = null, seconds = null }) {
    const n = s => results.filter(r => r.status === s).length;
    const L = ['## Shopee pick prices', ''];
    L.push(`Feed rows read: ${rows}${seconds !== null ? ` (in ${seconds}s)` : ''}.`);
    L.push(`- Priced: ${n('priced')}`, `- Link only: ${n('link-only')}`, `- Missing from the feed (hidden, replace these): ${n('missing')}`);
    if (n('no-link')) L.push(`- No deeplink yet (skipped): ${n('no-link')}`);
    L.push('', wrote ? 'data/models.json updated.' : `Nothing written${stop ? `: ${stop}` : ''}.`);
    if (moves.length) {
        L.push('', '### Moved more than 15% since the last check: please check by hand in the Shopee app', '');
        for (const m of moves) L.push(`- ${m.name}: ${rm(m.from)} → ${rm(m.to)}`);
    }
    L.push('', '| Pick | Result |', '|---|---|');
    for (const r of results) {
        const what = r.status === 'priced' ? rm(r.priceRm) : `${r.status}${r.why ? ` (${r.why})` : ''}`;
        L.push(`| ${r.pick.name} ${r.pick.variant || ''} | ${what} |`);
    }
    const said = { 'shown': 'shown', 'not-approved': 'not approved yet', 'changed': 'changed since it was approved (placeholder)', 'no-photo': 'no photo in the feed' };
    L.push('', '### Photos', '', 'A photo shows only once it is approved: its hash goes in that pick\'s photoHash in data/shopee-picks.json.', '',
        '| Pick | Photo | Status |', '|---|---|---|');
    for (const r of results) {
        const st = photoStatus(r.pick, r.photo);
        L.push(`| ${r.pick.name} ${r.pick.variant || ''} | ${r.photo ? `${PHOTO_BASE}${r.photo}` : '-'} | ${said[st]} |`);
    }
    return L.join('\n') + '\n';
}

export async function run({ feedUrl, picksFile, modelsFile, fetchImpl = fetch, now = () => new Date().toISOString() }) {
    const started = Date.now();
    const picks = JSON.parse(await readFile(picksFile, 'utf8')).picks || [];
    const oldDoc = JSON.parse(await readFile(modelsFile, 'utf8'));
    const res = await fetchImpl(feedUrl);
    if (!res.ok || !res.body) throw new Error(`feed: HTTP ${res.status}`);
    const { rows, found } = await findPickRows(res, picks);
    const results = picks.map(pick => {
        const row = found.get(key(pick.shopId, pick.itemId));
        const r = priceForPick(pick, row);
        return { pick, ...r, photo: photoFrom(row) };
    });
    let { stop, moves } = safetyCheck(oldDoc, results, { rows });
    if (!stop) {
        const doc = applyPrices(oldDoc, results, { now: now() });
        const problems = checkModels(doc);
        if (problems.length) stop = `the new models.json fails the contract: ${problems.slice(0, 3).join('; ')}`;
        else await writeFile(modelsFile, JSON.stringify(doc, null, 2) + '\n');
    }
    const seconds = Math.round((Date.now() - started) / 1000);
    return { results, rows, moves, stop, wrote: !stop, seconds };
}

async function main() {
    const env = process.env;
    let text;
    if (!env.INVOLVE_SHOPEE_FEED_URL) {
        text = '## Shopee pick prices\n\nINVOLVE_SHOPEE_FEED_URL is not set.\n';
        process.exitCode = 1;
    } else {
        try {
            const r = await run({ feedUrl: env.INVOLVE_SHOPEE_FEED_URL, picksFile: env.PICKS_FILE || 'data/shopee-picks.json',
                modelsFile: env.MODELS_FILE || 'data/models.json' });
            text = summary(r);
            if (r.stop) process.exitCode = 1;
        } catch (err) {
            // The message never carries the feed URL: fetch errors name only the cause.
            text = `## Shopee pick prices\n\nStopped, nothing written: ${String(err.message).replace(/https?:\/\/\S+/g, '<feed>')}\n`;
            process.exitCode = 1;
        }
    }
    console.log(text);
    if (env.GITHUB_STEP_SUMMARY) await appendFile(env.GITHUB_STEP_SUMMARY, text);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
