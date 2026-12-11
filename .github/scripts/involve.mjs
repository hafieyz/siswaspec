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
import { createWriteStream } from 'node:fs';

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

export async function makeDeeplink({ token, offerId, url, fetchImpl, subIds = { aff_sub: 'siswaspec-probe' } }) {
    const body = await post('/deeplink/generate', { offer_id: String(offerId), url, ...subIds }, { token, fetchImpl });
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

// The response body as text, unzipped when it is gzip (checked by its first
// bytes, since the feed is served as binary/octet-stream).
export async function textStream(body) {
    const iter = toNodeStream(body)[Symbol.asyncIterator]();
    const first = await iter.next();
    const head = first.done ? Buffer.alloc(0) : Buffer.from(first.value);
    const gzip = head[0] === 0x1f && head[1] === 0x8b;
    async function* rest() { if (head.length) yield head; for (let n = await iter.next(); !n.done; n = await iter.next()) yield n.value; }
    let stream = Readable.from(rest());
    if (gzip) stream = stream.pipe(createGunzip());
    stream.setEncoding('utf8');
    return { stream, gzip };
}

// CSV records from a stream, with quoted fields that may hold separators,
// doubled quotes and line breaks (Shopee descriptions span several lines).
export async function* csvRecords(stream, sep = ',') {
    if (typeof stream.setEncoding === 'function' && !stream.readableEncoding) stream.setEncoding('utf8');
    let rec = [], field = '', q = false, qs = false, any = false;
    for await (const chunk of stream) {
        const s = typeof chunk === 'string' ? chunk : chunk.toString('utf8');
        let i = 0, start = 0;
        while (i < s.length) {
            if (qs) {
                qs = false;
                if (s[i] === '"') { field += '"'; i++; start = i; q = true; continue; }
                start = i;
            }
            if (q) {
                const j = s.indexOf('"', i);
                if (j < 0) { field += s.slice(i); i = s.length; start = i; break; }
                field += s.slice(i, j); i = j + 1; start = i; q = false; qs = true; continue;
            }
            const c = s[i];
            if (c === '"' && i === start && field === '') { q = true; any = true; i++; start = i; continue; }
            if (c === sep) { field += s.slice(start, i); rec.push(field); field = ''; any = true; i++; start = i; continue; }
            if (c === '\n') {
                field += s.slice(start, i);
                if (field.endsWith('\r')) field = field.slice(0, -1);
                rec.push(field); field = ''; i++; start = i;
                yield rec; rec = []; any = false;
                continue;
            }
            any = true; i++;
        }
        if (!q) field += s.slice(start);
    }
    if (field.endsWith('\r')) field = field.slice(0, -1);
    if (any || field !== '' || rec.length) { rec.push(field); yield rec; }
}

// Reads at most maxRows rows (or maxJsonBytes of a JSON/XML feed), then stops
// the download. truncated says whether more rows were left unread.
export async function readFeedSample(res, { maxRows = 100000, maxJsonBytes = 60e6 } = {}) {
    const header = n => (res.headers && typeof res.headers.get === 'function' ? res.headers.get(n) : null) || null;
    const { stream, gzip } = await textStream(res.body);
    const iter = stream[Symbol.asyncIterator]();
    const first = await iter.next();
    const head = first.done ? '' : String(first.value);
    async function* again() { if (head) yield head; for (let n = await iter.next(); !n.done; n = await iter.next()) yield n.value; }
    const t = head.replace(/^﻿/, '').trimStart();
    const type = (header('content-type') || '').toLowerCase();
    const format = !t ? 'empty' : (type.includes('json') || t.startsWith('[') || t.startsWith('{')) ? 'json'
        : (type.includes('xml') || t.startsWith('<')) ? 'xml' : (t.split('\n')[0].includes('\t') ? 'tsv' : 'csv');

    if (format === 'json' || format === 'xml') {
        let raw = '', truncated = false;
        for await (const c of again()) { raw += c; if (raw.length > maxJsonBytes) { truncated = true; break; } }
        stream.destroy();
        if (format === 'json') {
            let data = null;
            try { data = JSON.parse(raw); } catch { /* cut off or not JSON */ }
            const arr = Array.isArray(data) ? data : data && Object.values(data).find(Array.isArray);
            const list = Array.isArray(arr) ? arr.slice(0, maxRows) : [];
            const columns = list.length && typeof list[0] === 'object' ? Object.keys(list[0]) : [];
            return { format, gzip, columns, rows: list, truncated: truncated || (Array.isArray(arr) && arr.length > maxRows), preview: list.length ? null : raw.slice(0, 600) };
        }
        const tags = [...new Set([...raw.slice(0, 20000).matchAll(/<([a-zA-Z_][\w:.-]*)[\s>]/g)].map(m => m[1]))].slice(0, 40);
        return { format, gzip, columns: tags, rows: [], truncated, preview: raw.slice(0, 600).replace(/https?:\/\/\S+/g, '(url)') };
    }
    if (format === 'empty') return { format, gzip, columns: [], rows: [], truncated: false };

    const rows = [];
    let columns = null, truncated = false;
    for await (const rec of csvRecords(Readable.from(again()), format === 'tsv' ? '\t' : ',')) {
        if (!columns) { columns = rec.map((c, i) => (i === 0 ? c.replace(/^﻿/, '') : c).trim()); continue; }
        if (rec.length === 1 && rec[0] === '') continue;
        if (rows.length >= maxRows) { truncated = true; break; }
        rows.push(Object.fromEntries(columns.map((c, i) => [c, rec[i] ?? ''])));
    }
    stream.destroy();
    return { format, gzip, columns: columns || [], rows, truncated };
}

// ---- laptops by Shopee's own category ----

const LAPTOP_CAT = /\blaptops?\b|\bnotebooks?\b/i;
const NOT_LAPTOP_CAT = /accessor|bag|pack|sleeve|paper|notepad|part|cool|stand|keyboard|mouse|mice|charg|adapt|batter|screen|skin|case|cover|protect|cable|dock|hub|memory|ram\b|storage|component/i;

// path: [global_category1, 2, 3]. Decided by the most specific one given.
// Only under a computers top category: "Stationery > Notebooks & Notepads"
// and "Men Bags > Laptop Bags > Laptop Backpacks" are not laptops.
export function isLaptopCategory(path) {
    const parts = path.map(c => String(c || '').trim()).filter(Boolean);
    const last = parts[parts.length - 1] || '';
    return /computer/i.test(parts[0] || '') && LAPTOP_CAT.test(last) && !NOT_LAPTOP_CAT.test(last);
}

const num = v => { const n = Number(String(v ?? '').replace(/,/g, '').trim()); return Number.isFinite(n) && String(v ?? '').trim() !== '' ? n : null; };
const split = v => String(v ?? '').trim() === '' ? [] : String(v).split('|');

export function variantCheck(r) {
    const ids = split(r.model_ids), names = split(r.model_names), prices = split(r.model_prices).map(num);
    const count = Math.max(ids.length, names.length, prices.length);
    const aligned = ids.length === names.length && names.length === prices.length;
    const ok = prices.filter(p => p !== null);
    const min = ok.length ? Math.min(...ok) : null, max = ok.length ? Math.max(...ok) : null;
    const sale = num(r.sale_price);
    const saleInRange = min === null || sale === null ? null : (sale >= min - 0.01 && sale <= max + 0.01);
    return { count, aligned, min, max, saleInRange };
}

export const LAPTOP_CSV_FIELDS = ['shopid', 'itemid', 'title', 'global_brand', 'shop_name', 'is_official_shop', 'is_preferred_shop',
    'global_category1', 'global_category2', 'global_category3', 'price', 'sale_price', 'discount_percentage', 'model_ids', 'model_names', 'model_prices'];
const csvCell = v => { const t = String(v ?? '').replace(/\r?\n/g, ' '); return /[",]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
export function laptopCsvRow(r) { return LAPTOP_CSV_FIELDS.map(f => csvCell(r[f])).join(','); }

const BUCKETS = [[0, 1500, '<1500'], [1500, 2000, '1500-1999'], [2000, 2500, '2000-2499'], [2500, 3000, '2500-2999'], [3000, 3500, '3000-3499'], [3500, 5000, '3500-4999'], [5000, Infinity, '5000+']];
// The feed says "Official shop" / "Non-Official shop" (and the same for Preferred).
const yes = v => /^(yes|true|1|official shop|preferred shop)$/i.test(String(v ?? '').trim());
const top = (m, n) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);

// Streams the whole feed once. onLaptop gets each laptop row (as an object).
export async function scanLaptops(res, { onLaptop = () => {}, onProgress = () => {} } = {}) {
    const { stream } = await textStream(res.body);
    const r = { rows: 0, laptops: 0, official: 0, preferred: 0, variantMismatch: 0, saleOutOfRange: 0, noPrice: 0, inPilotRange: 0, inPilotRangeOfficial: 0,
        buckets: Object.fromEntries(BUCKETS.map(b => [b[2], 0])), laptopPaths: [], otherLaptopPaths: [], brands: [], maxVariants: 0, badRows: 0 };
    const paths = new Map(), others = new Map(), brands = new Map();
    let columns = null, idx = {};
    for await (const rec of csvRecords(stream, ',')) {
        if (!columns) { columns = rec.map((c, i) => (i === 0 ? c.replace(/^﻿/, '') : c).trim()); columns.forEach((c, i) => { idx[c] = i; }); continue; }
        if (rec.length === 1 && rec[0] === '') continue;
        r.rows++;
        if (r.rows % 500000 === 0) onProgress(r.rows);
        if (rec.length !== columns.length) { r.badRows++; continue; }
        const path = [rec[idx.global_category1], rec[idx.global_category2], rec[idx.global_category3]];
        const pathText = path.filter(Boolean).join(' > ');
        if (!isLaptopCategory(path)) {
            if (LAPTOP_CAT.test(pathText)) others.set(pathText, (others.get(pathText) || 0) + 1);
            continue;
        }
        const row = Object.fromEntries(columns.map((c, i) => [c, rec[i]]));
        r.laptops++;
        paths.set(pathText, (paths.get(pathText) || 0) + 1);
        const brand = String(row.global_brand || '').trim() || '(none)';
        brands.set(brand, (brands.get(brand) || 0) + 1);
        const official = yes(row.is_official_shop);
        if (official) r.official++;
        if (yes(row.is_preferred_shop)) r.preferred++;
        const v = variantCheck(row);
        if (!v.aligned) r.variantMismatch++;
        if (v.saleInRange === false) r.saleOutOfRange++;
        r.maxVariants = Math.max(r.maxVariants, v.count);
        const sale = num(row.sale_price) ?? num(row.price);
        if (sale === null) r.noPrice++;
        else {
            const b = BUCKETS.find(([lo, hi]) => sale >= lo && sale < hi);
            r.buckets[b[2]]++;
            if (sale >= 2000 && sale <= 3500) { r.inPilotRange++; if (official) r.inPilotRangeOfficial++; }
        }
        onLaptop(row);
    }
    r.laptopPaths = top(paths, 15);
    r.otherLaptopPaths = top(others, 15);
    r.brands = top(brands, 15);
    return r;
}

const rm = n => 'RM ' + n.toLocaleString('en-MY');
export function scanMarkdown(r, { seconds = null } = {}) {
    const L = ['## Laptops in the Shopee MY - CPS feed (whole file)', ''];
    L.push(`Laptops: **${r.laptops}** of ${r.rows} rows${seconds !== null ? ` (read in ${seconds}s)` : ''}. Rows with the wrong number of columns, skipped: ${r.badRows}.`);
    L.push(`- official shop: ${r.official}; preferred shop: ${r.preferred}`);
    L.push(`- ${rm(2000)} to 3,500: **${r.inPilotRange}** (official shop: ${r.inPilotRangeOfficial})`);
    L.push(`- variant ids, names and prices not lining up: ${r.variantMismatch}; sale_price outside its variants' prices: ${r.saleOutOfRange}; no price: ${r.noPrice}; most variants on one listing: ${r.maxVariants}`);
    L.push('', '| Price (sale_price) | Laptops |', '|---|---|');
    for (const [k, v] of Object.entries(r.buckets)) L.push(`| ${k} | ${v} |`);
    L.push('', '| Category counted as laptops | Rows |', '|---|---|');
    for (const [p, n] of r.laptopPaths) L.push(`| ${cell(p)} | ${n} |`);
    L.push('', '| Other categories that mention laptops (not counted) | Rows |', '|---|---|');
    for (const [p, n] of r.otherLaptopPaths) L.push(`| ${cell(p)} | ${n} |`);
    L.push('', '| Brand | Laptops |', '|---|---|');
    for (const [b, n] of r.brands) L.push(`| ${cell(b)} | ${n} |`);
    return L.join('\n');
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
    const hasCats = s.columns.includes('global_category1');
    const laptops = s.rows.filter(r => hasCats
        ? isLaptopCategory([r.global_category1, r.global_category2, r.global_category3])
        : looksLikeLaptop(String(nameOf(r))));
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
    const say = (...lines) => { for (const s of lines.length ? lines : ['']) { out.push(s); console.log(s); } };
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
    if (env.MODE === 'laptops') {
        if (!secrets.INVOLVE_SHOPEE_FEED_URL) { say('', 'Laptops: skipped, the feed URL secret is missing.'); }
        else {
            const t0 = Date.now();
            try {
                const res = await fetch(env.INVOLVE_SHOPEE_FEED_URL, { headers: { 'Accept-Encoding': 'gzip' } });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const file = createWriteStream(env.OUT || 'shopee-laptops.csv');
                file.write(LAPTOP_CSV_FIELDS.join(',') + '\n');
                const r = await scanLaptops(res, {
                    onLaptop: row => file.write(laptopCsvRow(row) + '\n'),
                    onProgress: n => console.log(`... ${n} rows read`),
                });
                await new Promise(ok => file.end(ok));
                say('', scanMarkdown(r, { seconds: Math.round((Date.now() - t0) / 1000) }));
                say('', `The full laptop list is in the run's artifact **shopee-laptops** (CSV, kept 14 days; ids, names, brand, shop, prices and variants, no links).`);
            } catch (e) { say('', `Laptops: **failed**: ${String(e && e.message || e).replace(env.INVOLVE_SHOPEE_FEED_URL, '(feed URL)')}`); failed = true; }
        }
        if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, out.join('\n') + '\n');
        if (failed) process.exitCode = 1;
        return;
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
