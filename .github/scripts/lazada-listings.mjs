// Which Lazada feed rows become site listings, and the row shape models.json gets.
// Spec: docs/specs/lazada-listings.md
import { laptopRows, rowPrice } from './lazada.mjs';

export const PRICE_MIN = 800;
export const PRICE_MAX = 12000;
// Image hosts seen in the feed. The site CSP (_headers) and the advisor list the same two.
export const LAZADA_IMAGE_HOSTS = ['my-live-01.slatic.net', 'filebroker-cdn.lazada.com.my'];
// Hosts a Lazada tracking link may point at. The site and the advisor list the same ones.
export const LAZADA_LINK_HOSTS = ['c.lazada.com.my', 's.lazada.com.my', 'www.lazada.com.my'];

// True when raw is an https URL on one of hosts.
export function onHost(raw, hosts) {
    try {
        const u = new URL(raw);
        return u.protocol === 'https:' && hosts.includes(u.hostname);
    } catch {
        return false;
    }
}

// Accessory words; "battery life" is a laptop selling point, not a battery.
const ACCESSORY = /\b(bags?|backpacks?|sleeves?|cases?|covers?|stands?|holders?|chargers?|adapters?|cables?|skins?|stickers?|protectors?|keyboard\s(cover|skin|protector)|cooling\s?pad|cooler|mouse|ram\s|ssd\s|battery(?!\s+life)|batteries|hub|docking|dock\b|tables?|desks?|lock)\b/i;
// A name that names a processor is a laptop, whatever else it mentions (free bag, 32GB RAM, 1TB SSD).
const PROCESSOR = /\b(i[3579]\b|core\s(i\d|ultra)|ryzen|m[1-4]\b|celeron|pentium|snapdragon|mediatek|athlon)/i;
const USED = /\b(used|refurbish(ed)?|second[\s-]?hand|ex[\s-]?demo|pre[\s-]?owned)\b|\bcondition\s*\d+\s*\/\s*10/i;

const str = (v) => (typeof v === 'string' ? v : '');

export function isAccessory(name) {
    const s = str(name);
    return ACCESSORY.test(s) && !PROCESSOR.test(s);
}

export function isUsed(name) {
    return USED.test(str(name));
}

// feedRows: raw feed rows (repeats allowed). Returns the rows the site lists,
// highest sales7d first, one per (name, price).
export function selectListings(feedRows) {
    const seen = new Set();
    const out = [];
    for (const r of laptopRows(feedRows)) {
        const name = str(r.productName);
        const price = rowPrice(r);
        if (price === null || price < PRICE_MIN || price > PRICE_MAX) continue;
        if (isAccessory(name) || isUsed(name)) continue;
        const key = `${name.trim().toLowerCase()}|${price}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(r);
    }
    return out;
}

const lazadaImage = (raw) => (onHost(raw, LAZADA_IMAGE_HOSTS) ? new URL(raw).href : null);

export function toModelRow(feedRow, url) {
    const rate = Number(feedRow.totalCommissionRate);
    const pic = Array.isArray(feedRow.pictures) ? feedRow.pictures[0] : null;
    return {
        id: `lz-${feedRow.productId}`,
        shop: 'lazada',
        name: str(feedRow.productName).trim(),
        priceRm: rowPrice(feedRow),
        commRate: Number.isFinite(rate) ? Math.round(rate * 1000) / 10 : null,
        url,
        imageUrl: lazadaImage(pic),
        shopName: str(feedRow.sellerName).trim() || null,
        brand: str(feedRow.brandName).trim() || null,
    };
}
