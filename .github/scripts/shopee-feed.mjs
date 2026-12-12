// The whole Shopee feed (docs/specs/shopee-picks.md, Whole feed).
// The daily price job hands every laptop row of the Involve Asia feed to
// tallyFeed; the listings it keeps become Shopee rows in data/models.json.
//
// A laptop is listed unless it has no usable price, a bait price (nothing
// from RM 500 to RM 20,000), repeats a title its shop already listed, or is
// an instalment listing (prices padded for monthly plans). The price is the
// lower of sale_price and the cheapest variant at RM 500 or more (variant
// prices can be from before a discount; variants under RM 500 are add-ons
// such as a bag). "Dari RM X" when the listing has several prices. Used
// laptops are kept and flagged. The feed has no stock column; a listing that
// drops out of the feed is gone the same day.
//
// Seller text is untrusted: the report strips links, markup, pipes and new
// lines, and never prints a URL.

const num = v => { const t = String(v ?? '').replace(/,/g, '').trim(); const n = Number(t); return t !== '' && Number.isFinite(n) && n > 0 ? n : null; };
const split = v => (String(v ?? '').trim() === '' ? [] : String(v).split('|').map(s => s.trim()));
const yes = v => /^(yes|true|1|official shop|preferred shop)$/i.test(String(v ?? '').trim());

export const MIN_RM = 500;
export const MAX_RM = 20000;
const SAMPLES = 20;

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

function variantPrices(row) {
    const ids = split(row.model_ids), prices = split(row.model_prices).map(num);
    return prices.length && ids.length === prices.length && prices.every(p => p !== null) ? prices : [];
}

// The lower of sale_price and the cheapest variant at RM 500 or more, else
// price; null if none. Below RM 500 everywhere: the lowest price, so the
// listing reads as a bait price.
export function fromPrice(row) {
    const cands = [...variantPrices(row), num(row.sale_price)].filter(p => p !== null);
    const inRange = cands.filter(p => p >= MIN_RM);
    if (inRange.length) return Math.min(...inRange);
    const p = num(row.price);
    if (p !== null && p >= MIN_RM) return p;
    return cands.length ? Math.min(...cands) : p;
}

const INSTALMENT = /ansuran|instal{1,2}ments?|aeon\s*credit/i;
const USED = /\b(used|terpakai|second[\s-]?hand|2nd[\s-]?hand|refurb(?:ished)?|recond(?:ition(?:ed)?)?|pre[\s-]?owned|original use|like[\s-]+new)\b/i;
// "for daily use", "user friendly" are not used laptops: "used" must stand alone
// and not follow "daily"/"for"/"easy to".
const NOT_USED = /\b(?:daily|for|easy to|ready to|easy|everyday)\s+use\b/i;

export function feedListing(row) {
    const title = String(row.title || '').trim(), shopName = String(row.shop_name || '').trim();
    if (INSTALMENT.test(title) || INSTALMENT.test(shopName)) return { ok: false, why: 'instalment' };
    const fromRm = fromPrice(row);
    if (fromRm === null) return { ok: false, why: 'no-price' };
    if (fromRm < MIN_RM || fromRm > MAX_RM) return { ok: false, why: 'bait-price' };
    const shopId = String(row.shopid).trim(), itemId = String(row.itemid).trim();
    const prices = new Set([...variantPrices(row), num(row.sale_price)].filter(p => p !== null && p >= MIN_RM));
    return { ok: true, listing: {
        key: `${shopId}:${itemId}`, shopId, itemId, title, shopName,
        official: yes(row.is_official_shop), fromRm: Math.round(fromRm * 100) / 100, priceFrom: prices.size > 1,
        used: USED.test(title.replace(NOT_USED, '')), photo: photoFrom(row),
    } };
}

const sameTitle = (row) => `${String(row.shopid).trim()}|${String(row.title || '').toLowerCase().replace(/\s+/g, ' ').trim()}`;

// rows: the feed's laptop rows. shown: what the site would list.
export function tallyFeed(rows) {
    const removed = { 'no-price': 0, 'bait-price': 0, duplicate: 0, instalment: 0 };
    const seen = new Set(), shown = [];
    let withPhoto = 0, used = 0;
    for (const row of rows) {
        const r = feedListing(row);
        if (!r.ok) { removed[r.why]++; continue; }
        const k = sameTitle(row);
        if (seen.has(k)) { removed.duplicate++; continue; }
        seen.add(k);
        shown.push(r.listing);
        if (r.listing.photo) withPhoto++;
        if (r.listing.used) used++;
    }
    return { laptops: rows.length, shown, removed, withPhoto, used };
}

const plain = (s, n) => String(s || '').replace(/https?:\/\/\S+/gi, '').replace(/<[^>]*>/g, '').replace(/[[\]()|`*_\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ').trim().slice(0, n) || '-';
const rm = n => 'RM ' + Math.round(n).toLocaleString('en-MY');

export function feedMarkdown(t) {
    const L = ['## Whole Shopee feed', ''];
    L.push(`Listed: **${t.shown.length}** of ${t.laptops} laptops in the feed.`, '');
    L.push(`- Removed, no usable price: ${t.removed['no-price']}`);
    L.push(`- Removed, no price from ${rm(MIN_RM)} to ${rm(MAX_RM)}: ${t.removed['bait-price']}`);
    L.push(`- Removed, same title twice from one shop: ${t.removed.duplicate}`);
    L.push(`- Removed, instalment listing: ${t.removed.instalment}`);
    L.push(`- Used (shown with "Terpakai"): ${t.used}`);
    L.push(`- With a Shopee photo: ${t.withPhoto}`);
    const sorted = [...t.shown].sort((a, b) => a.fromRm - b.fromRm);
    const n = Math.min(SAMPLES, sorted.length);
    const picks = n <= 1 ? sorted.slice(0, n) : Array.from({ length: n }, (_, i) => sorted[Math.round(i * (sorted.length - 1) / (n - 1))]);
    if (picks.length) {
        L.push('', `### ${picks.length} samples, cheapest to dearest`, '', '| Laptop | Price | Shop | Used |', '|---|---|---|---|');
        for (const l of picks) L.push(`| ${plain(l.title, 80)} | ${l.priceFrom ? 'Dari ' : ''}${rm(l.fromRm)} | ${plain(l.shopName, 40)} | ${l.used ? 'yes' : 'no'} |`);
    }
    return L.join('\n') + '\n';
}
