// The daily Shopee job (docs/specs/shopee-picks.md, Whole feed).
// Streams the official Shopee MY - CPS data feed (Involve Asia) once, keeps
// every laptop the feed rules list (shopee-feed.mjs), makes an invl.me
// tracking link for the ones that have none yet, within the link budget (kept
// in .github/data/shopee-links.json), and writes every listed laptop that has a link as
// a Shopee row in data/models.json, with priceCheckedAt; the site and Tanya
// hide a price 48 hours after its check. Lazada rows are kept as they are.
// No scraping: the feed is the only source.
//
// Writes nothing to models.json when the feed is empty or unreadable, or the
// list shrinks under half of last time. Links made are kept either way, so
// they are not made twice. Ranking never uses commission, and no commission
// field is written. Approved photos (photoHash in shopee-picks.json) win over
// the feed photo.
//
// Env: INVOLVE_SHOPEE_FEED_URL (never printed); INVOLVE_API_KEY and
// INVOLVE_API_SECRET for new links (without them, new laptops wait); optional
// PICKS_FILE, MODELS_FILE, LINKS_FILE.
import { readFile, writeFile, appendFile } from 'node:fs/promises';

import { checkModels } from './check-models.mjs';
import { authenticate, csvRecords, findShopeeOffer, isLaptopCategory, makeDeeplink, textStream } from './involve.mjs';
import { feedMarkdown, photoFrom, PHOTO_BASE, tallyFeed } from './shopee-feed.mjs';

export { photoFrom, PHOTO_BASE };

const LINK_HOST = 'invl.me';
// Involve Asia allows 1,000 new links per account in any 30 days. The job
// stops at 950 (hand-made pick links use the rest) and spreads them out.
const LINKS_PER_30_DAYS = 950;
const LINKS_PER_DAY = 30;
const DAY_MS = 86400000;
// Yesterday's rows stay; two-day-old ones would hide on the site anyway (48h).
const KEEP_HOURS = 40;
const key = (shopId, itemId) => `${String(shopId).trim()}:${String(itemId).trim()}`;
const rm = n => 'RM ' + Math.round(n).toLocaleString('en-MY');
const onLinkHost = (link) => { try { const u = new URL(String(link)); return u.protocol === 'https:' && u.hostname === LINK_HOST; } catch { return false; } };
const isShopee = m => m && m.shop !== 'lazada';

// Streams the whole feed once and keeps its laptop rows.
export async function findLaptopRows(res) {
    const laptops = [];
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
        if (!isLaptopCategory([rec[idx.global_category1], rec[idx.global_category2], rec[idx.global_category3]])) continue;
        laptops.push(Object.fromEntries(columns.map((c, i) => [c, rec[i]])));
    }
    return { rows, laptops };
}

const made30 = (made, now) => {
    const since = new Date(Date.parse(now) - 30 * DAY_MS).toISOString().slice(0, 10);
    return Object.entries(made || {}).reduce((n, [day, c]) => (day >= since ? n + c : n), 0);
};

// How many new links this run may make. made: { 'YYYY-MM-DD' (UTC): count }.
export function linkBudget(made, now) {
    const today = (made || {})[now.slice(0, 10)] || 0;
    return Math.max(0, Math.min(LINKS_PER_DAY - today, LINKS_PER_30_DAYS - made30(made, now)));
}

// Who gets the few new links first: laptops a student is likely to want, not
// marked used, RM 2,000 to RM 4,000, whose title names the RAM (so the card
// can show specs). Never commission.
export function linkOrder(listings) {
    const rank = (l) => {
        if (l.used) return 3;
        const ram = /\b(?:8|12|16|18|24|32|36|48|64)\s?GB?\b|\b(?:8|16|24|32)GD\d/i.test(l.title);
        if (l.fromRm < 2000 || l.fromRm > 4000) return 2;
        return ram ? 0 : 1;
    };
    return [...listings].sort((a, b) => rank(a) - rank(b));
}

// make(listing) returns a link, or make is null (no API key). Each link must
// be https on invl.me. limit counts tries; the rest wait for the next run.
// Involve Asia's rate limit (HTTP 429) stops the tries: every laptop left
// waits for the next run instead of failing one by one.
export async function addLinks(listings, linksDoc, make, { limit = LINKS_PER_DAY } = {}) {
    const links = linksDoc.links || (linksDoc.links = {});
    let made = 0, skipped = 0, tries = 0, rateLimited = false;
    const failed = [];
    for (const l of listings) {
        if (links[l.key]) continue;
        if (!make || tries >= limit || rateLimited) { skipped++; continue; }
        tries++;
        try {
            const link = await make(l);
            if (!onLinkHost(link)) { failed.push({ key: l.key, why: `link is not on ${LINK_HOST}` }); continue; }
            links[l.key] = link;
            made++;
        } catch (err) {
            if (/HTTP 429\b/.test(String(err.message))) { rateLimited = true; skipped++; continue; }
            failed.push({ key: l.key, why: String(err.message).replace(/https?:\/\/\S+/g, '<url>') });
        }
    }
    return { made, failed, skipped, rateLimited };
}

// The new models.json: Lazada rows kept; every Shopee row replaced by the
// listed laptops that have a link, plus yesterday's rows that are not in
// today's feed, with their own check time (most of the feed changes daily).
// seen: every laptop key in today's feed; one that is there but no longer
// listed is gone. Does not change oldDoc.
export function applyFeed(oldDoc, listings, links, picks, { now, seen = new Set() }) {
    const { shopee_picks: _pilot, ...kept } = oldDoc;
    const lazada = (oldDoc.models || []).filter(m => !isShopee(m));
    const pickBy = new Map((picks || []).map(p => [key(p.shopId, p.itemId), p]));
    const shopee = listings.filter(l => links[l.key]).map(l => {
        const pick = pickBy.get(l.key);
        const photo = (pick && typeof pick.photoHash === 'string' && pick.photoHash) || l.photo;
        return {
            id: `m-${l.shopId}:${l.itemId}`, shop: 'shopee', name: l.title, priceRm: l.fromRm,
            ...(l.priceFrom ? { priceFrom: true } : {}),
            priceCheckedAt: now, url: links[l.key], shopName: l.shopName || null,
            ...(photo ? { imageHash: photo } : {}),
            ...(l.used ? { used: true } : {}),
            ...(pick ? { pickId: pick.id } : {}),
        };
    });
    const same = (m) => `${m.shopName || ''}|${m.name || ''}`.toLowerCase().replace(/\s+/g, ' ');
    const ids = new Set(shopee.map(m => m.id)), names = new Set(shopee.map(same));
    const kept48 = (oldDoc.models || []).filter(m => isShopee(m) && onLinkHost(m.url)
        && Date.parse(now) - Date.parse(m.priceCheckedAt) <= KEEP_HOURS * 3600000
        && !ids.has(m.id) && !seen.has(String(m.id).replace(/^m-/, '')) && !names.has(same(m)));
    shopee.push(...kept48);
    // generated_at is the one date quoted for every price: the older shop's.
    const lz = oldDoc.lazada_generated_at;
    const generatedAt = lazada.length && lz && Date.parse(lz) < Date.parse(now) ? lz : now;
    return {
        ...kept,
        generated_at: generatedAt,
        source: 'Shopee MY data feed (Involve Asia)',
        shopee_generated_at: now,
        counts: { ...(oldDoc.counts || {}), total: lazada.length + shopee.length, shopee: shopee.length, lazada: lazada.length },
        models: [...lazada, ...shopee],
    };
}

// stop: why nothing may be written (or null). moves: prices that moved more
// than 15% since the last check, for a hand check.
// listed: how many laptops the feed listed today. A broken feed is judged by
// that count, not by the rows that got a link: when the link limit leaves
// laptops waiting, the rows that have one are still fresher than last run's
// (nearly every listing changes from one day's feed to the next).
export function safetyCheck(oldDoc, rows, { laptops, listed = rows.length }) {
    if (!laptops) return { stop: 'the feed is empty or has no laptops', moves: [] };
    const before = new Map((oldDoc.models || []).filter(m => isShopee(m) && Number(m.priceRm) > 0).map(m => [m.id, m.priceRm]));
    // The 8-pick pilot is too small to judge a collapse by.
    if (before.size >= 20 && listed < before.size / 2) {
        return { stop: `only ${listed} Shopee laptops listed, under half of the ${before.size} last time`, moves: [] };
    }
    const moves = rows.filter(r => before.has(r.id) && Math.abs(r.priceRm - before.get(r.id)) / before.get(r.id) > 0.15)
        .map(r => ({ id: r.id, name: r.name, from: before.get(r.id), to: r.priceRm }));
    return { stop: null, moves };
}

// The list was written, but far fewer laptops than last run got onto the site
// (on 21 Dec 2026 it fell from 342 to 69 and the job still looked fine).
// Counts only rows checked in each run, not the ones kept from the day before.
export function dropAlert(oldDoc, doc) {
    const fresh = (d) => (d.models || []).filter(m => isShopee(m) && m.priceCheckedAt === d.shopee_generated_at).length;
    const before = fresh(oldDoc), after = fresh(doc);
    return before >= 20 && after < before / 2 ? `${after} Shopee laptops from today's feed reached the site, under half of the ${before} last time` : null;
}

const plain = (s, n) => String(s || '').replace(/https?:\/\/\S+/gi, '').replace(/[<>[\]()|`*_\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

export function summary({ rows, seconds = null, wrote, stop = null, written = 0, links, moves = [], feed = null, alert = null, kept = 0, inWindow = null }) {
    const L = ['## Shopee prices', ''];
    L.push(`Feed rows read: ${rows}${seconds !== null ? ` (in ${seconds}s)` : ''}.`);
    L.push(wrote ? `Shopee rows written: **${written}**. data/models.json updated.` : `Nothing written to data/models.json${stop ? `: ${stop}` : ''}.`);
    if (kept) L.push(`Kept from yesterday: ${kept}.`);
    if (alert) L.push('', `**Check this:** ${alert}.`);
    if (links) {
        L.push('', `- Tracking links made: ${links.made}`, `- Failed: ${links.failed.length}`, `- Waiting for the next run (limit or no API key): ${links.skipped}`);
        if (inWindow !== null) L.push(`- ${inWindow} of ${LINKS_PER_30_DAYS} made in the last 30 days`);
        if (links.rateLimited) L.push("- Involve Asia's rate limit (HTTP 429) was reached: no more links this run, the rest wait for the next run.");
        for (const f of links.failed.slice(0, 10)) L.push(`  - ${f.key}: ${plain(f.why, 120)}`);
    }
    if (moves.length) {
        L.push('', `### ${moves.length} prices moved more than 15% since the last check`, '');
        for (const m of moves.slice(0, 15)) L.push(`- ${plain(m.name, 80)}: ${rm(m.from)} → ${rm(m.to)}`);
    }
    return L.join('\n') + '\n' + (feed ? '\n' + feedMarkdown(feed) : '');
}

export async function run({ feedUrl, picksFile, modelsFile, linksFile, make = null, fetchImpl = fetch,
    now = () => new Date().toISOString() }) {
    const started = Date.now();
    const picks = JSON.parse(await readFile(picksFile, 'utf8')).picks || [];
    const oldDoc = JSON.parse(await readFile(modelsFile, 'utf8'));
    let linksDoc;
    try { linksDoc = JSON.parse(await readFile(linksFile, 'utf8')); } catch { linksDoc = { links: {} }; }
    const res = await fetchImpl(feedUrl);
    if (!res.ok || !res.body) throw new Error(`feed: HTTP ${res.status}`);
    const { rows, laptops } = await findLaptopRows(res);
    const feed = tallyFeed(laptops);

    // A pick's deeplink is a link already made: reuse it.
    linksDoc.links = linksDoc.links || {};
    for (const p of picks) {
        const k = key(p.shopId, p.itemId);
        if (!linksDoc.links[k] && onLinkHost(p.deeplink)) linksDoc.links[k] = p.deeplink;
    }
    const nowIso = now();
    linksDoc.made = linksDoc.made || {};
    const links = await addLinks(linkOrder(feed.shown), linksDoc, make, { limit: linkBudget(linksDoc.made, nowIso) });
    // Every link is kept: a laptop that returns to the feed reuses its own.
    if (links.made) linksDoc.made[nowIso.slice(0, 10)] = (linksDoc.made[nowIso.slice(0, 10)] || 0) + links.made;
    if (laptops.length) {
        linksDoc.links = Object.fromEntries(Object.entries(linksDoc.links).sort());
        await writeFile(linksFile, JSON.stringify(linksDoc, null, 1) + '\n');
    }

    const seen = new Set(laptops.map(r => key(r.shopid, r.itemid)));
    const doc = applyFeed(oldDoc, feed.shown, linksDoc.links, picks, { now: nowIso, seen });
    const shopeeRows = doc.models.filter(isShopee);
    let { stop, moves } = safetyCheck(oldDoc, shopeeRows, { laptops: laptops.length, listed: feed.shown.length });
    if (!stop) {
        const problems = checkModels(doc);
        if (problems.length) stop = `the new models.json fails the contract: ${problems.slice(0, 3).join('; ')}`;
        else await writeFile(modelsFile, JSON.stringify(doc, null, 2) + '\n');
    }
    const seconds = Math.round((Date.now() - started) / 1000);
    return { rows, seconds, wrote: !stop, stop, written: stop ? 0 : shopeeRows.length, links, moves, feed,
        kept: stop ? 0 : shopeeRows.filter(m => m.priceCheckedAt !== nowIso).length,
        alert: stop ? null : dropAlert(oldDoc, doc), inWindow: made30(linksDoc.made, nowIso) };
}

// The Involve Asia deeplink maker, or null without an API key.
async function linkMaker({ key: apiKey, secret, fetchImpl = fetch }) {
    if (!apiKey || !secret) return null;
    const token = await authenticate({ key: apiKey, secret, fetchImpl });
    const offer = await findShopeeOffer({ token, fetchImpl });
    if (!offer) throw new Error('Shopee MY - CPS offer not found');
    return (l) => makeDeeplink({
        token, offerId: offer.offer_id, url: `https://shopee.com.my/product/${l.shopId}/${l.itemId}`, fetchImpl,
        subIds: { aff_sub: 'siswaspec', aff_sub2: `${l.shopId}-${l.itemId}` },
    });
}

async function main() {
    const env = process.env;
    let text;
    if (!env.INVOLVE_SHOPEE_FEED_URL) {
        text = '## Shopee prices\n\nINVOLVE_SHOPEE_FEED_URL is not set.\n';
        process.exitCode = 1;
    } else {
        try {
            const make = await linkMaker({ key: env.INVOLVE_API_KEY, secret: env.INVOLVE_API_SECRET });
            const r = await run({ feedUrl: env.INVOLVE_SHOPEE_FEED_URL, make,
                picksFile: env.PICKS_FILE || 'data/shopee-picks.json', modelsFile: env.MODELS_FILE || 'data/models.json',
                linksFile: env.LINKS_FILE || '.github/data/shopee-links.json' });
            text = summary(r);
            // An alert still saves the list; the failed run is what gets noticed.
            if (r.stop || r.alert) process.exitCode = 1;
        } catch (err) {
            // The message never carries the feed URL: fetch errors name only the cause.
            text = `## Shopee prices\n\nStopped, nothing written: ${String(err.message).replace(/https?:\/\/\S+/g, '<url>')}\n`;
            process.exitCode = 1;
        }
    }
    console.log(text);
    if (env.GITHUB_STEP_SUMMARY) await appendFile(env.GITHUB_STEP_SUMMARY, text);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
