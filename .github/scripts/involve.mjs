// Involve Asia probe for the Shopee picks pilot (docs/specs/shopee-picks.md,
// Delivery step 1). Manual only: Actions → Shopee probe → Run.
//
// It checks the three secrets are set, logs in to the Involve Asia Publisher
// API, finds the Shopee MY - CPS offer, makes one test deeplink, and reads the
// start of the Shopee MY - CPS data feed to report what it carries. Results go
// to the job summary. No secret, token or feed URL is ever printed; the feed is
// shown by host only. Nothing in the repo is written.
//
// API docs: https://api.involve.asia/docs/ (v2; token lasts 2 hours,
// 60 requests a minute, 1,000 new deeplinks per rolling 30 days).
import { appendFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { createGunzip } from 'node:zlib';
import { createInterface } from 'node:readline';

import { looksLikeLaptop } from './lazada.mjs';

export const API_BASE = 'https://api.involve.asia/api';
const SECRET_NAMES = ['INVOLVE_API_KEY', 'INVOLVE_API_SECRET', 'INVOLVE_SHOPEE_FEED_URL'];

export function secretsReport(env) {
    return Object.fromEntries(SECRET_NAMES.map(n => [n, typeof env[n] === 'string' && env[n].trim() !== '']));
}

export function maskFeedUrl(value) {
    try { return `${new URL(value).origin}/…`; } catch { return '(not a URL)'; }
}

async function post(path, params, { token, fetchImpl = fetch } = {}) {
    const headers = { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetchImpl(`${API_BASE}${path}`, { method: 'POST', headers, body: new URLSearchParams(params) });
    const text = await res.text();
    let body = null;
    try { body = JSON.parse(text); } catch { /* not JSON */ }
    if (!res.ok || !body || (body.status && body.status !== 'success')) {
        const why = (body && body.message) || text.slice(0, 120) || 'no body';
        throw new Error(`${path}: HTTP ${res.status}, ${why}`);
    }
    return body;
}

export async function authenticate({ key, secret, fetchImpl }) {
    const body = await post('/authenticate', { secret, key }, { fetchImpl });
    const token = body.data && body.data.token;
    if (!token) throw new Error('/authenticate: no token in the response');
    return token;
}

export async function findShopeeOffer({ token, fetchImpl }) {
    const body = await post('/offers/all', { page: '1', limit: '100', 'filters[offer_name]': 'Shopee MY' }, { token, fetchImpl });
    const rows = (body.data && body.data.data) || [];
    const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    return rows.find(o => norm(o.offer_name) === 'shopee my cps')
        || rows.find(o => /shopee my/.test(norm(o.offer_name)) && /cps/.test(norm(o.offer_name)))
        || null;
}

export async function makeDeeplink({ token, offerId, url, fetchImpl }) {
    const body = await post('/deeplink/generate', { offer_id: String(offerId), url, aff_sub: 'siswaspec-probe' }, { token, fetchImpl });
    return body.data && body.data.tracking_link;
}

// ---- feed ----

export function parseCsvLine(line, sep = ',') {
    const out = [];
    let cur = '', quoted = false;
    for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (quoted) {
            if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
            else if (c === '"') quoted = false;
            else cur += c;
        } else if (c === '"') quoted = true;
        else if (c === sep) { out.push(cur); cur = ''; }
        else cur += c;
    }
    out.push(cur);
    return out;
}

export function shopeeIds(url) {
    if (typeof url !== 'string') return null;
    let m = url.match(/shopee\.com\.my\/.*?-i\.(\d+)\.(\d+)/) || url.match(/shopee\.com\.my\/product\/(\d+)\/(\d+)/);
    if (!m) {
        try { m = decodeURIComponent(url).match(/shopee\.com\.my\/.*?-i\.(\d+)\.(\d+)/); } catch { m = null; }
    }
    return m ? { shopId: m[1], itemId: m[2] } : null;
}

const COLUMN_HINTS = {
    name: /^(product_?)?(name|title)$|product_?name|^title/i,
    price: /price/i,
    currency: /currency/i,
    url: /(link|url)$/i,
    shopId: /^shop_?id$/i,
    itemId: /^(item_?id|product_?id)$/i,
    variant: /model|variant|sku|variation/i,
    stock: /stock|availab|inventory/i,
    updated: /updat|modif|timestamp|date/i,
};

export function columnReport(columns) {
    const out = {};
    for (const [k, re] of Object.entries(COLUMN_HINTS)) {
        out[k] = columns.filter(c => re.test(c) && !(k === 'url' && /image|img|thumb/i.test(c)));
    }
    return out;
}

function toNodeStream(body) {
    if (Buffer.isBuffer(body) || body instanceof Uint8Array) return Readable.from([Buffer.from(body)]);
    if (body && typeof body.getReader === 'function') return Readable.fromWeb(body);
    return Readable.from(body);
}

// Reads at most maxRows rows (or maxJsonBytes of a JSON/XML feed), then stops
// the download. truncated says whether more rows were left unread.
export async function readFeedSample(res, { maxRows = 100000, maxJsonBytes = 60e6 } = {}) {
    const headers = res.headers;
    const header = n => (headers && typeof headers.get === 'function' ? headers.get(n) : null) || null;
    let stream = toNodeStream(res.body);
    const iter = stream[Symbol.asyncIterator]();
    const first = await iter.next();
    const head = first.done ? Buffer.alloc(0) : Buffer.from(first.value);
    const gzip = head[0] === 0x1f && head[1] === 0x8b;
    async function* rest() { if (head.length) yield head; for (let n = await iter.next(); !n.done; n = await iter.next()) yield n.value; }
    stream = Readable.from(rest());
    if (gzip) stream = stream.pipe(createGunzip());

    const sniffType = (header('content-type') || '').toLowerCase();
    const lines = createInterface({ input: stream, crlfDelay: Infinity });
    const rows = [];
    let columns = null, format = null, sep = ',', truncated = false, raw = '';
    for await (const line of lines) {
        if (format === null) {
            const t = line.trimStart();
            if (sniffType.includes('json') || t.startsWith('[') || t.startsWith('{')) format = 'json';
            else if (sniffType.includes('xml') || t.startsWith('<')) format = 'xml';
            else { format = line.includes('\t') ? 'tsv' : 'csv'; sep = format === 'tsv' ? '\t' : ','; }
        }
        if (format === 'json' || format === 'xml') {
            raw += line + '\n';
            if (raw.length > maxJsonBytes) { truncated = true; break; }
            continue;
        }
        if (!line.trim()) continue;
        if (!columns) { columns = parseCsvLine(line.replace(/^﻿/, ''), sep).map(c => c.trim()); continue; }
        if (rows.length >= maxRows) { truncated = true; break; }
        const cells = parseCsvLine(line, sep);
        rows.push(Object.fromEntries(columns.map((c, i) => [c, cells[i] ?? ''])));
    }
    lines.close();
    stream.destroy();
    if (format === 'json') {
        let data = null;
        try { data = JSON.parse(raw); } catch { /* cut off or not JSON */ }
        const arr = Array.isArray(data) ? data : data && Object.values(data).find(Array.isArray);
        const list = Array.isArray(arr) ? arr.slice(0, maxRows) : [];
        columns = list.length && typeof list[0] === 'object' ? Object.keys(list[0]) : [];
        return { format, gzip, columns, rows: list, truncated: truncated || (Array.isArray(arr) && arr.length > maxRows), preview: list.length ? null : raw.slice(0, 600) };
    }
    if (format === 'xml') {
        const tags = [...new Set([...raw.slice(0, 20000).matchAll(/<([a-zA-Z_][\w:.-]*)[\s>]/g)].map(m => m[1]))].slice(0, 40);
        return { format, gzip, columns: tags, rows: [], truncated, preview: raw.slice(0, 600).replace(/https?:\/\/\S+/g, '(url)') };
    }
    return { format: format || 'empty', gzip, columns: columns || [], rows, truncated };
}

const cell = s => String(s ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').slice(0, 90);

export async function probeFeed(opts) {
    return (await probeFeedDetailed(opts)).markdown;
}

// Also returns the first laptop's Shopee link, for the test deeplink.
export async function probeFeedDetailed({ feedUrl, fetchImpl = fetch, maxRows = 100000 }) {
    let laptopUrl = null;
    const done = (arr) => ({ markdown: arr.join('\n'), laptopUrl });
    const lines = ['## Shopee MY - CPS data feed', '', `Source: ${maskFeedUrl(feedUrl)}`];
    let res;
    try { res = await fetchImpl(feedUrl, { headers: { 'Accept-Encoding': 'gzip' } }); }
    catch (e) { return done(lines.concat(`Could not download: ${String(e && e.message || e).replace(feedUrl, '(feed URL)')}`)); }
    const header = n => (res.headers && typeof res.headers.get === 'function' ? res.headers.get(n) : null);
    lines.push(`HTTP ${res.status}; Content-Type: ${header('content-type') || '-'}; Content-Length: ${header('content-length') || '-'}; Last-Modified: ${header('last-modified') || '-'}`);
    if (!res.ok) return done(lines.concat('', 'The feed did not download, so nothing below could be checked.'));

    const s = await readFeedSample(res, { maxRows });
    const cols = columnReport(s.columns);
    lines.push(`Format: **${s.format}**${s.gzip ? ' (gzip)' : ''}; rows read: ${s.rows.length}${s.truncated ? ' (stopped there; the feed has more)' : ' (whole feed)'}`);
    lines.push('', `Columns (${s.columns.length}): ${s.columns.map(c => '`' + c + '`').join(', ') || '-'}`, '');
    lines.push('| Looked for | Columns that match |', '|---|---|');
    for (const [k, v] of Object.entries(cols)) lines.push(`| ${k} | ${v.join(', ') || '**none**'} |`);
    if (s.preview) lines.push('', 'Start of the file (URLs removed):', '```', s.preview, '```');
    if (!s.rows.length) return done(lines);

    const nameOf = r => cols.name.map(c => r[c]).find(Boolean) || '';
    const urlOf = r => cols.url.map(c => r[c]).find(v => typeof v === 'string' && v.includes('shopee')) || cols.url.map(c => r[c]).find(Boolean) || '';
    const laptops = s.rows.filter(r => looksLikeLaptop(String(nameOf(r))));
    const ids = r => (cols.shopId.length && cols.itemId.length && r[cols.shopId[0]] && r[cols.itemId[0]]) ? true : !!shopeeIds(String(urlOf(r)));
    const withVariant = laptops.filter(r => cols.variant.some(c => String(r[c] ?? '').trim() !== ''));
    const currencies = [...new Set(s.rows.slice(0, 5000).flatMap(r => cols.currency.map(c => r[c])).filter(Boolean))].slice(0, 5);
    lines.push('', `Laptop rows in sample: **${laptops.length}** of ${s.rows.length}`);
    lines.push(`- with a Shopee shop and item id: ${laptops.filter(ids).length}`);
    lines.push(`- with a variant value (${cols.variant.join(', ') || 'no variant column'}): ${withVariant.length}`);
    lines.push(`- currencies seen: ${currencies.join(', ') || 'no currency column'}`);
    const firstWithIds = laptops.find(r => shopeeIds(String(urlOf(r))));
    if (firstWithIds) laptopUrl = String(urlOf(firstWithIds));
    const show = [...cols.price, ...cols.variant, ...cols.stock, ...cols.updated].slice(0, 6);
    if (laptops.length) {
        lines.push('', `First ${Math.min(5, laptops.length)} laptop rows (name, then ${show.join(', ') || 'no price/variant columns'}; links left out):`, '');
        lines.push(`| name | ${show.join(' | ')} | ids from link |`, `|---|${show.map(() => '---|').join('')}---|`);
        for (const r of laptops.slice(0, 5)) {
            const id = shopeeIds(String(urlOf(r)));
            lines.push(`| ${cell(nameOf(r))} | ${show.map(c => cell(r[c])).join(' | ')} | ${id ? `${id.shopId}.${id.itemId}` : '-'} |`);
        }
    }
    return done(lines);
}

// ---- CLI ----

async function main() {
    const out = [];
    const say = (s = '') => { out.push(s); console.log(s); };
    const env = process.env;
    say('# Shopee probe (Involve Asia)', );
    say('');
    const secrets = secretsReport(env);
    say('## Secrets');
    for (const [k, v] of Object.entries(secrets)) say(`- ${k}: ${v ? 'set' : '**missing**'}`);
    let failed = Object.values(secrets).some(v => !v);

    let token = null, offer = null;
    if (secrets.INVOLVE_API_KEY && secrets.INVOLVE_API_SECRET) {
        say('', '## API');
        try {
            token = await authenticate({ key: env.INVOLVE_API_KEY, secret: env.INVOLVE_API_SECRET });
            say('- Login: ok (token received, not shown)');
        } catch (e) { say(`- Login: **failed**: ${e.message}`); failed = true; }
    }
    if (token) {
        try {
            offer = await findShopeeOffer({ token });
            say(offer
                ? `- Offer: ${offer.offer_name} (id ${offer.offer_id}), application ${offer.application_status || '?'}, status ${offer.offer_status || '?'}`
                : '- Offer: **Shopee MY - CPS not found in this account**');
            if (!offer) failed = true;
        } catch (e) { say(`- Offer lookup: **failed**: ${e.message}`); failed = true; }
    }
    let feedMd = null, laptopUrl = null;
    if (secrets.INVOLVE_SHOPEE_FEED_URL) {
        try {
            ({ markdown: feedMd, laptopUrl } = await probeFeedDetailed({ feedUrl: env.INVOLVE_SHOPEE_FEED_URL, maxRows: Number(env.MAX_ROWS) || 100000 }));
        } catch (e) { feedMd = `## Shopee MY - CPS data feed\n\nFeed: **failed**: ${String(e && e.message || e).replace(env.INVOLVE_SHOPEE_FEED_URL, '(feed URL)')}`; failed = true; }
    }
    const testUrl = env.TEST_URL || laptopUrl;
    if (offer && testUrl) {
        try {
            const link = await makeDeeplink({ token, offerId: offer.offer_id, url: testUrl });
            let host = '-';
            try { host = new URL(link).host; } catch { /* keep - */ }
            say(link ? `- Test deeplink: ok, on ${host} (this counts as 1 of the 1,000 links per 30 days)` : '- Test deeplink: **no link in the response**');
        } catch (e) { say(`- Test deeplink: **failed**: ${e.message}`); failed = true; }
    } else if (offer) {
        say('- Test deeplink: skipped (no test URL given and no laptop link found in the feed)');
    }

    if (feedMd) { say(''); say(feedMd); }
    if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, out.join('\n') + '\n');
    if (failed) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) main();
