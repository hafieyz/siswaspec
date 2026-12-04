// Lazada Open Platform client for the Lazada Affiliate API (the future source of
// data/models.json, replacing the old Shopee refresh job).
//
// Signing follows Lazada's "Signature algorithm" doc (open.lazada.com docId
// 108068): sort every parameter except `sign` by name (ASCII), concatenate
// name+value pairs (skipping empty ones), put the API path in front, HMAC-SHA256
// the UTF-8 string with the App Secret, and send the digest as uppercase hex.
//
// Secrets come only from the environment (GitHub Actions secrets):
//   LAZADA_APP_KEY, LAZADA_APP_SECRET, LAZADA_USER_TOKEN
// Nothing here ever prints them; probe output goes through mask() first.
//
//   node .github/scripts/lazada.mjs probe --path /some/api [--params '{"k":"v"}']
//        [--token-param userToken] [--method GET|POST]
//   node .github/scripts/lazada.mjs scan [--params '{"offerType":1}'] [--pages 10]
//        (pages through /marketing/product/feed and shows where laptops are)
//   node .github/scripts/lazada.mjs laptops [--out lazada-laptops.csv]
//        (every "laptop"/"notebook" product in categoryL1 54, as CSV)
import { createHmac } from 'node:crypto';
import { appendFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Malaysia production gateway (docId 108065, "API endpoint URLs").
export const GATEWAY_MY = 'https://api.lazada.com.my/rest';
const TIMEOUT_MS = 30_000;

export function signRequest(apiPath, params, secret) {
    let text = apiPath;
    for (const key of Object.keys(params).filter(k => k !== 'sign').sort()) {
        const value = params[key];
        if (key && value !== undefined && value !== null && String(value) !== '') text += key + String(value);
    }
    return createHmac('sha256', secret).update(text, 'utf8').digest('hex').toUpperCase();
}

// Everything a call needs, as a URL plus the parameters it carries. `now` is
// injectable so tests are deterministic.
export function buildRequest({ apiPath, params = {}, appKey, secret, gateway = GATEWAY_MY, now = Date.now() }) {
    if (!apiPath || !apiPath.startsWith('/')) throw new Error('apiPath must start with "/"');
    if (!appKey || !secret) throw new Error('LAZADA_APP_KEY and LAZADA_APP_SECRET are required');
    const all = {};
    for (const [k, v] of Object.entries(params)) {
        all[k] = typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v);
    }
    Object.assign(all, { app_key: appKey, timestamp: String(now), sign_method: 'sha256' });
    all.sign = signRequest(apiPath, all, secret);
    return { url: gateway + apiPath, params: all };
}

export async function callApi(opts, { method = 'GET', fetchImpl = fetch } = {}) {
    const { url, params } = buildRequest(opts);
    const body = new URLSearchParams(params);
    const res = method === 'POST'
        ? await fetchImpl(url, { method, body, signal: AbortSignal.timeout(TIMEOUT_MS) })
        : await fetchImpl(`${url}?${body}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch { throw new Error(`HTTP ${res.status}: response is not JSON`); }
    // Lazada answers HTTP 200 with code "0" on success and a code + message otherwise.
    if (json.code !== undefined && String(json.code) !== '0') {
        const err = new Error(`Lazada error ${json.code}: ${json.message || json.msg || 'no message'}`);
        err.response = json;
        throw err;
    }
    return json;
}

// ---- Masking for anything a probe writes to logs or the job summary ----
const SECRET_KEY = /token|secret|app_?key|sign|password|cookie|session/i;
const SECRET_QUERY = /^(sub_?aff_?id|aff_?id|affiliate_?id|member_?id|user_?id|token|.*token.*|sign|laz_trackid|mkttid|exlaz|utm_source)$/i;

export function maskUrl(value) {
    try {
        const u = new URL(value);
        for (const key of [...u.searchParams.keys()]) {
            if (SECRET_QUERY.test(key)) u.searchParams.set(key, 'XXX');
        }
        return u.toString();
    } catch {
        return value;
    }
}

export function mask(value, key = '') {
    if (SECRET_KEY.test(key) && value !== null && typeof value !== 'object') return 'XXX';
    if (Array.isArray(value)) return value.map(v => mask(v));
    if (value && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, mask(v, k)]));
    }
    if (typeof value === 'string' && /^https?:\/\//.test(value)) return maskUrl(value);
    return value;
}

// The shape of a response, so a probe can show field names without dumping
// hundreds of rows: the first array of objects found, its length, its field
// names and the first few rows.
export function summarize(json, sample = 3) {
    const found = [];
    (function walk(v, path) {
        if (Array.isArray(v)) {
            if (v.length && v.every(x => x && typeof x === 'object' && !Array.isArray(x))) found.push({ path, rows: v });
            v.forEach((x, i) => i < 1 && walk(x, `${path}[0]`));
        } else if (v && typeof v === 'object') {
            for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k);
        }
    })(json, '');
    const list = found.sort((a, b) => b.rows.length - a.rows.length)[0];
    const top = Object.fromEntries(Object.entries(json).filter(([, v]) => v === null || typeof v !== 'object'));
    if (!list) return { top: mask(top), list: null };
    const fields = [...new Set(list.rows.flatMap(r => Object.keys(r)))];
    return { top: mask(top), list: { path: list.path, count: list.rows.length, fields, sample: mask(list.rows.slice(0, sample)) } };
}

// ---- scan: page through the product feed and show where laptops are ----
export const FEED_PATH = '/marketing/product/feed';
export const SCAN_MAX_PAGES = 20;
const SCAN_LIMIT = 50;
// Lazada puts 9999999999 in discountPrice when a row carries no real price.
const PRICE_PLACEHOLDER = 9_999_999_999;

const LAPTOP_WORDS = /\b(laptops?|notebook\s?pc|macbook|vivobook|zenbook|rog\s|tuf\s|thinkpad|thinkbook|ideapad|yoga\s|legion|loq\b|aspire|swift\s|nitro|predator|pavilion|envy\s|victus|omen\s|elitebook|probook|inspiron|latitude|vostro|xps\s|alienware|galaxy\s?book|surface\s?laptop|msi\s|thin\s?gf|modern\s1[45]|chromebook|matebook|magicbook|redmibook|infinix\s?inbook)/i;
// Accessories that mention laptops; a name with one of these is not a laptop.
const ACCESSORY_WORDS = /\b(bags?|backpacks?|sleeves?|cases?|covers?|stands?|holders?|chargers?|adapters?|cables?|skins?|stickers?|protectors?|keyboard\s(cover|skin|protector)|cooling\s?pad|cooler|mouse|ram\s|ssd\s|battery|batteries|screen\sprotector|hub|docking|dock\b|tables?|desks?|lock)\b/i;

export function looksLikeLaptop(name) {
    if (typeof name !== 'string' || !name.trim()) return false;
    if (!LAPTOP_WORDS.test(name + ' ')) return false;
    return !ACCESSORY_WORDS.test(name);
}

export function rowPrice(row) {
    const raw = row && row.discountPrice;
    const n = typeof raw === 'string' ? Number(raw.replace(/,/g, '')) : Number(raw);
    if (!Number.isFinite(n) || n <= 0 || n >= PRICE_PLACEHOLDER) return null;
    return n;
}

// rows: every row seen across pages (repeats allowed). Counts each product once.
export function scanReport(rows) {
    const seen = new Map();
    for (const r of rows) if (r && r.productId !== undefined && !seen.has(r.productId)) seen.set(r.productId, r);
    const unique = [...seen.values()];
    const cats = new Map();
    const laptops = [];
    for (const r of unique) {
        const key = r.categoryL1 ?? 'none';
        const c = cats.get(key) || { categoryL1: key, rows: 0, laptops: 0, examples: [] };
        const isLaptop = looksLikeLaptop(r.productName);
        c.rows++;
        if (isLaptop) c.laptops++;
        if (c.examples.length < 3) c.examples.push(String(r.productName || '').slice(0, 80));
        cats.set(key, c);
        if (isLaptop) {
            laptops.push({
                productId: r.productId, name: String(r.productName || '').slice(0, 100), brand: r.brandName || '',
                categoryL1: key, price: rowPrice(r), stock: r.stock ?? null, outOfStock: !!r.outOfStock,
                commissionRate: typeof r.cpsCommissionRate === 'number' ? r.cpsCommissionRate : null,
            });
        }
    }
    const categories = [...cats.values()].sort((a, b) => b.laptops - a.laptops || b.rows - a.rows);
    return {
        rows: unique.length, withPrice: unique.filter(r => rowPrice(r) !== null).length,
        categories, laptops, laptopsWithPrice: laptops.filter(l => l.price !== null).length,
    };
}

const cell = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ');
const rm = (n) => n === null ? 'no price' : 'RM' + n.toLocaleString('en-MY', { maximumFractionDigits: 2 });
const pct = (n) => n === null ? '' : Math.round(n * 1000) / 10 + '%';

export function scanMarkdown(report, { offerType, pages, stoppedEarly, error = null }) {
    const lines = [
        `## Lazada scan: offerType ${offerType}`, '',
        `${report.rows} products over ${pages} page(s)${stoppedEarly ? ' (the feed ended)' : ''}; ${report.withPrice} with a real price.`,
        `Laptop-looking: **${report.laptops.length}**, of which ${report.laptopsWithPrice} with a real price.`,
    ];
    if (error) lines.push('', `Stopped early: ${cell(error)}`);
    lines.push('', '### By category', '', '| categoryL1 | products | laptop-looking | examples |', '|---|---|---|---|');
    for (const c of report.categories.slice(0, 40)) lines.push(`| ${cell(c.categoryL1)} | ${c.rows} | ${c.laptops} | ${c.examples.map(cell).join(' · ')} |`);
    if (report.categories.length > 40) lines.push(`| … | ${report.categories.length - 40} more categories | | |`);
    lines.push('', '### Laptop-looking products', '');
    if (!report.laptops.length) lines.push('None found.');
    else {
        lines.push('| productId | name | brand | categoryL1 | price | stock | commission |', '|---|---|---|---|---|---|---|');
        for (const l of report.laptops.slice(0, 150)) {
            lines.push(`| ${l.productId} | ${cell(l.name)} | ${cell(l.brand)} | ${cell(l.categoryL1)} | ${rm(l.price)} | ${l.outOfStock ? 'out' : cell(l.stock)} | ${pct(l.commissionRate)} |`);
        }
        if (report.laptops.length > 150) lines.push(`| … | ${report.laptops.length - 150} more | | | | | |`);
    }
    return lines.join('\n') + '\n';
}

// The product rows in one feed response: result.data (seen in the first
// probe), or result.data.list should Lazada wrap it.
function feedRows(json) {
    const data = json && json.result && json.result.data;
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.list)) return data.list;
    return [];
}

export async function scanFeed({ offerType = 1, pages = 10, limit = SCAN_LIMIT, extra = {}, userToken, appKey, secret, gateway = GATEWAY_MY, fetchImpl = fetch }) {
    const rows = [];
    let page = 0, stoppedEarly = false, error = null;
    const max = Math.min(Math.max(1, Number(pages) || 1), SCAN_MAX_PAGES);
    while (page < max) {
        page++;
        const params = { ...extra, offerType, page, limit };
        if (userToken) params.userToken = userToken;
        let got;
        try {
            got = feedRows(await callApi({ apiPath: FEED_PATH, params, appKey, secret, gateway }, { fetchImpl }));
        } catch (e) {
            error = `page ${page}: ${e.message}`;
            page--;
            break;
        }
        rows.push(...got);
        if (got.length < limit) { stoppedEarly = true; break; }
    }
    return { rows, pages: page, stoppedEarly, error };
}

async function scan(opts) {
    const extra = JSON.parse(opts.params || '{}');
    const offerType = extra.offerType ?? 1;
    delete extra.offerType; delete extra.page; delete extra.limit;
    const out = await scanFeed({
        offerType, pages: opts.pages || 10, extra,
        userToken: process.env.LAZADA_USER_TOKEN,
        appKey: process.env.LAZADA_APP_KEY, secret: process.env.LAZADA_APP_SECRET,
        gateway: opts.gateway || GATEWAY_MY,
    });
    const md = scanMarkdown(scanReport(out.rows), { offerType, pages: out.pages, stoppedEarly: out.stoppedEarly, error: out.error });
    console.log(md);
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, md);
    return out.rows.length > 0;
}

// ---- laptops: every "laptop"/"notebook" product in categoryL1 54 ----
// From Lazada's notes for this account: laptops are categoryL1 54, the feed
// has no keyword search, pages of 100, and later pages repeat earlier
// products, so paging stops at the first page with nothing new (max 60).
export const LAPTOP_CATEGORY = 54;
const FEED_LIMIT = 100;
const FEED_MAX_PAGES = 60;

export async function fetchAllFeed({ offerType = 1, categoryL1 = LAPTOP_CATEGORY, limit = FEED_LIMIT, maxPages = FEED_MAX_PAGES,
    userToken, appKey, secret, gateway = GATEWAY_MY, fetchImpl = fetch }) {
    const seen = new Set();
    const rows = [];
    let pages = 0;
    let stopReason = `reached the ${maxPages}-page limit`;
    for (let page = 1; page <= maxPages; page++) {
        const params = { offerType, categoryL1, page, limit };
        if (userToken) params.userToken = userToken;
        let got;
        try {
            got = feedRows(await callApi({ apiPath: FEED_PATH, params, appKey, secret, gateway }, { fetchImpl }));
        } catch (e) {
            stopReason = `page ${page} failed: ${e.message}`;
            break;
        }
        pages = page;
        let fresh = 0;
        for (const r of got) {
            if (!r || r.productId === undefined || seen.has(r.productId)) continue;
            seen.add(r.productId);
            rows.push(r);
            fresh++;
        }
        if (!fresh) { stopReason = `page ${page} brought no new products`; break; }
    }
    return { rows, pages, stopReason };
}

export function laptopRows(rows, { notebook = true } = {}) {
    const words = notebook ? /laptop|notebook/i : /laptop/i;
    const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    return rows
        .filter(r => r && typeof r.productName === 'string' && words.test(r.productName))
        .map((r, i) => ({ r, i }))
        .sort((a, b) => num(b.r.sales7d) - num(a.r.sales7d)
            || num(b.r.totalCommissionRate) - num(a.r.totalCommissionRate) || a.i - b.i)
        .map(x => x.r);
}

const looksLikeAccessory = (name) => typeof name === 'string' && ACCESSORY_WORDS.test(name);

export const CSV_FIELDS = ['productId', 'productName', 'brandName', 'discountPrice', 'currency', 'sales7d', 'totalCommissionRate',
    'totalCommissionAmount', 'sellerName', 'outOfStock', 'categoryL1', 'looksLikeAccessory'];

const csvCell = (v) => {
    if (v === undefined || v === null) return '';
    const t = String(v);
    return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
};

// One row per laptop. A placeholder price (9999999999) blanks the price and
// the commission amount Lazada computes from it, so nobody reads a made-up
// RM400 million commission as real.
export function laptopsCsv(rows) {
    const lines = [CSV_FIELDS.join(',')];
    for (const r of rows) {
        const priced = rowPrice(r) !== null;
        const v = {
            ...r,
            discountPrice: priced ? rowPrice(r) : null,
            totalCommissionAmount: priced ? r.totalCommissionAmount : null,
            outOfStock: typeof r.outOfStock === 'boolean' ? r.outOfStock : null,
            looksLikeAccessory: looksLikeAccessory(r.productName),
        };
        lines.push(CSV_FIELDS.map(f => csvCell(v[f])).join(','));
    }
    return lines.join('\n') + '\n';
}

export function laptopsMarkdown({ scanned, pages, stopReason, error = null, laptops, top = 50 }) {
    const accessories = laptops.filter(r => looksLikeAccessory(r.productName)).length;
    const lines = [
        `## Lazada laptops: categoryL1 ${LAPTOP_CATEGORY}`, '',
        `${scanned} products over ${pages} page(s); stopped because ${cell(stopReason)}.`,
        `**${laptops.length}** match "laptop" or "notebook"; ${accessories} look like accessories (flagged in the CSV, not removed).`,
        `${laptops.filter(r => rowPrice(r) !== null).length} have a real price. Full list: the lazada-laptops artifact (CSV).`,
    ];
    if (error) lines.push('', `Error: ${cell(error)}`);
    if (laptops.length) {
        lines.push('', `### Top ${Math.min(top, laptops.length)} by 7-day sales, then commission`, '',
            '| # | name | brand | price | sales 7d | commission | accessory? |', '|---|---|---|---|---|---|---|');
        laptops.slice(0, top).forEach((r, i) => {
            lines.push(`| ${i + 1} | ${cell(String(r.productName).slice(0, 100))} | ${cell(r.brandName || '')} | ${rm(rowPrice(r))} | ${cell(r.sales7d ?? 0)} | ${pct(typeof r.totalCommissionRate === 'number' ? r.totalCommissionRate : null)} | ${looksLikeAccessory(r.productName) ? 'yes' : ''} |`);
        });
    }
    return lines.join('\n') + '\n';
}

async function laptops(opts) {
    const out = await fetchAllFeed({
        userToken: process.env.LAZADA_USER_TOKEN,
        appKey: process.env.LAZADA_APP_KEY, secret: process.env.LAZADA_APP_SECRET,
        gateway: opts.gateway || GATEWAY_MY,
    });
    const list = laptopRows(out.rows);
    await writeFile(opts.out || 'lazada-laptops.csv', laptopsCsv(list));
    const md = laptopsMarkdown({ scanned: out.rows.length, pages: out.pages, stopReason: out.stopReason, laptops: list });
    console.log(md);
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, md);
    return out.rows.length > 0;
}

function args(argv) {
    const out = {};
    for (let i = 0; i < argv.length; i++) {
        if (argv[i].startsWith('--')) out[argv[i].slice(2)] = argv[i + 1]?.startsWith('--') ? 'true' : argv[++i];
    }
    return out;
}

async function probe(opts) {
    const params = JSON.parse(opts.params || '{}');
    const tokenParam = opts['token-param'] || 'userToken';
    if (process.env.LAZADA_USER_TOKEN && tokenParam !== 'none') params[tokenParam] = process.env.LAZADA_USER_TOKEN;
    let report;
    try {
        const json = await callApi({
            apiPath: opts.path, params,
            appKey: process.env.LAZADA_APP_KEY, secret: process.env.LAZADA_APP_SECRET,
            gateway: opts.gateway || GATEWAY_MY,
        }, { method: (opts.method || 'GET').toUpperCase() });
        report = { ok: true, ...summarize(json) };
    } catch (e) {
        report = { ok: false, error: e.message, response: e.response ? mask(e.response) : undefined };
    }
    const shown = { ...mask(params), [tokenParam]: params[tokenParam] ? 'XXX' : undefined };
    const md = [
        `## Lazada probe: \`${opts.method || 'GET'} ${opts.path}\``,
        '', 'Parameters (masked):', '```json', JSON.stringify(shown, null, 2), '```',
        '', 'Result (masked):', '```json', JSON.stringify(report, null, 2), '```', '',
    ].join('\n');
    console.log(md);
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, md);
    return report.ok;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const [cmd, ...rest] = process.argv.slice(2);
    if (!['probe', 'scan', 'laptops'].includes(cmd)) {
        console.error('usage: node .github/scripts/lazada.mjs probe --path /api/path [--params JSON] [--token-param name|none] [--method GET|POST]\n'
            + '       node .github/scripts/lazada.mjs scan [--params JSON] [--pages N]\n'
            + '       node .github/scripts/lazada.mjs laptops [--out file.csv]');
        process.exit(2);
    }
    ({ scan, laptops, probe }[cmd])(args(rest)).then(ok => process.exit(ok ? 0 : 1), e => { console.error(e.message); process.exit(1); });
}
