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
import { createHmac } from 'node:crypto';
import { appendFile } from 'node:fs/promises';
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
    if (cmd !== 'probe') {
        console.error('usage: node .github/scripts/lazada.mjs probe --path /api/path [--params JSON] [--token-param name|none] [--method GET|POST]');
        process.exit(2);
    }
    probe(args(rest)).then(ok => process.exit(ok ? 0 : 1), e => { console.error(e.message); process.exit(1); });
}
