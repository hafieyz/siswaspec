// The whole Shopee feed (docs/specs/shopee-picks.md, Whole feed).
// Step 1, report only: the daily price job hands every laptop row of the
// Involve Asia feed to tallyFeed, and its summary says what the site would
// show. Nothing here writes to the site's data yet.
//
// A laptop is shown unless it has no usable price, a bait price (under
// RM 500 or over RM 20,000) or repeats a title its shop already listed. The
// price is "Dari RM X": the cheapest variant when the variant lists line up,
// else sale_price, else price. The feed has no stock column; a listing that
// drops out of the feed is gone the same day.
//
// Seller text is untrusted: the report strips links, markup, pipes and new
// lines, and never prints a URL (only a link's host).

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

// "Dari RM X": the cheapest variant, else sale_price, else price; null if none.
export function fromPrice(row) {
    const ids = split(row.model_ids), prices = split(row.model_prices).map(num);
    if (prices.length && ids.length === prices.length && prices.every(p => p !== null)) return Math.min(...prices);
    return num(row.sale_price) ?? num(row.price);
}

function hostOf(raw) {
    try { const u = new URL(String(raw || '').trim()); return u.protocol === 'https:' ? u.hostname.toLowerCase() : null; } catch { return null; }
}

export function feedListing(row) {
    const fromRm = fromPrice(row);
    if (fromRm === null) return { ok: false, why: 'no-price' };
    if (fromRm < MIN_RM || fromRm > MAX_RM) return { ok: false, why: 'bait-price' };
    return { ok: true, listing: {
        key: `${String(row.shopid).trim()}:${String(row.itemid).trim()}`,
        title: String(row.title || '').trim(), shopName: String(row.shop_name || '').trim(),
        official: yes(row.is_official_shop), fromRm: Math.round(fromRm * 100) / 100,
        photo: photoFrom(row), linkHost: hostOf(row['product_short link']),
    } };
}

const sameTitle = (row) => `${String(row.shopid).trim()}|${String(row.title || '').toLowerCase().replace(/\s+/g, ' ').trim()}`;

// rows: the feed's laptop rows. shown: what the site would list.
export function tallyFeed(rows) {
    const removed = { 'no-price': 0, 'bait-price': 0, duplicate: 0 };
    const seen = new Set(), shown = [], linkHosts = {};
    let withPhoto = 0;
    for (const row of rows) {
        const r = feedListing(row);
        if (!r.ok) { removed[r.why]++; continue; }
        const k = sameTitle(row);
        if (seen.has(k)) { removed.duplicate++; continue; }
        seen.add(k);
        shown.push(r.listing);
        const h = r.listing.linkHost || 'none';
        linkHosts[h] = (linkHosts[h] || 0) + 1;
        if (r.listing.photo) withPhoto++;
    }
    return { laptops: rows.length, shown, removed, linkHosts, withPhoto };
}

const plain = (s, n) => String(s || '').replace(/https?:\/\/\S+/gi, '').replace(/<[^>]*>/g, '').replace(/[[\]()|`*_\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ').trim().slice(0, n) || '-';
const rm = n => 'RM ' + Math.round(n).toLocaleString('en-MY');

export function feedMarkdown(t) {
    const L = ['## Whole Shopee feed (report only)', ''];
    L.push(`Would show: **${t.shown.length}** of ${t.laptops} laptops in the feed.`, '');
    L.push(`- Removed, no usable price: ${t.removed['no-price']}`);
    L.push(`- Removed, price under ${rm(MIN_RM)} or over ${rm(MAX_RM)}: ${t.removed['bait-price']}`);
    L.push(`- Removed, same title twice from one shop: ${t.removed.duplicate}`);
    L.push(`- With a Shopee photo: ${t.withPhoto}`);
    const hosts = Object.entries(t.linkHosts).sort((a, b) => b[1] - a[1]).map(([h, n]) => `${h}: ${n}`).join(', ');
    L.push(`- Short link host (\`product_short link\`): ${hosts || '-'}`);
    const sorted = [...t.shown].sort((a, b) => a.fromRm - b.fromRm);
    const n = Math.min(SAMPLES, sorted.length);
    const picks = n <= 1 ? sorted.slice(0, n) : Array.from({ length: n }, (_, i) => sorted[Math.round(i * (sorted.length - 1) / (n - 1))]);
    if (picks.length) {
        L.push('', `### ${picks.length} samples, cheapest to dearest`, '', '| Laptop | Price | Shop | Official |', '|---|---|---|---|');
        for (const l of picks) L.push(`| ${plain(l.title, 80)} | Dari ${rm(l.fromRm)} | ${plain(l.shopName, 40)} | ${l.official ? 'yes' : 'no'} |`);
    }
    L.push('', 'Nothing changes on the site yet. Once these numbers look right, a second change switches the whole feed on.');
    return L.join('\n') + '\n';
}
