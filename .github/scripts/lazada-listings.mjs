// Which Lazada feed rows become site listings, and the row shape models.json gets.
// Spec: docs/specs/lazada-listings.md
import { callApi, rowPrice } from './lazada.mjs';

export const PRICE_MIN = 800;
export const PRICE_MAX = 12000;
// Image hosts seen in the feed. The site CSP (_headers) and the advisor list the same two.
// sg-test-11.slatic.net: Lazada's Singapore image CDN; the fetch report of
// 2026-12-06 put all 87 photos left out there.
export const LAZADA_IMAGE_HOSTS = ['my-live-01.slatic.net', 'filebroker-cdn.lazada.com.my', 'sg-test-11.slatic.net'];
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
// Used or old stock: plain words, "like new" / "like 10/10", a bare condition
// score ("9/10", but not "8/10 core" or "8/10 threads"), and Intel 4th-8th Gen
// (2014-2018 chips, only sold used by now). Only Intel: "PCIe 4th Gen", Ryzen
// and Legion generations are current, and "3rd Gen Core AI" is Intel's new
// Core Ultra naming.
const USED = /\b(used|refurbish(ed)?|second[\s-]?hand|ex[\s-]?demo|pre[\s-]?owned|like[\s-]+new)\b|\bcondition\s*\d+\s*\/\s*10|(^|[^\d/])([5-9]|10)\s*\/\s*10\b(?!\s*-?\s*(cores?|threads?|c\b|t\b))/i;
const OLD_INTEL_GEN = /\b[4-8]th[\s-]*gen\b/i;
const NOT_INTEL = /\b(ryzen|amd|pcie|legion)\b/i;

const str = (v) => (typeof v === 'string' ? v : '');

export function isAccessory(name) {
    const s = str(name);
    return ACCESSORY.test(s) && !PROCESSOR.test(s);
}

export function isUsed(name) {
    const n = str(name);
    return USED.test(n) || (OLD_INTEL_GEN.test(n) && !NOT_INTEL.test(n));
}

// feedRows: raw feed rows (repeats allowed). Returns the rows the site lists,
// highest sales7d first, one per (name, price).
export function selectListings(feedRows) {
    const seen = new Set();
    const out = [];
    const sales = (r) => (Number.isFinite(Number(r.sales7d)) ? Number(r.sales7d) : 0);
    // Highest sales7d first; equal sales keep feed order. Commission never decides.
    const laptops = feedRows
        .filter(r => r && typeof r.productName === 'string' && /laptop|notebook/i.test(r.productName))
        .map((r, i) => ({ r, i }))
        .sort((a, b) => sales(b.r) - sales(a.r) || a.i - b.i)
        .map(x => x.r);
    for (const r of laptops) {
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

// ---- Tracking links: /marketing/getlink (found by probe, 2026-12-04) ----
// Answer: result.data.productBatchGetLinkInfoList[] of { productId, regularPromotionLink }.
export const LINK_PATH = '/marketing/getlink';
export const LINK_BATCH = 20;
export const TRACKING_TAG = 'siswaspec';

// productId -> tracking link on an allowed host. A failed batch or an off-host
// link is left out, never thrown: those products are simply not written.
export async function makeTrackingLinks(productIds, { userToken, appKey, secret, gateway, fetchImpl = fetch }) {
    const links = new Map();
    const ids = [...new Set(productIds.map(String))];
    for (let i = 0; i < ids.length; i += LINK_BATCH) {
        const batch = ids.slice(i, i + LINK_BATCH);
        const params = { inputType: 'productId', inputValue: batch.join(','), subIdObject: { subId1: TRACKING_TAG } };
        if (userToken) params.userToken = userToken;
        let json;
        try {
            json = await callApi({ apiPath: LINK_PATH, params, appKey, secret, ...(gateway ? { gateway } : {}) }, { fetchImpl });
        } catch {
            continue;
        }
        const list = json?.result?.data?.productBatchGetLinkInfoList;
        if (!Array.isArray(list)) continue;
        for (const item of list) {
            const id = String(item?.productId ?? '');
            if (batch.includes(id) && onHost(item.regularPromotionLink, LAZADA_LINK_HOSTS)) links.set(id, item.regularPromotionLink);
        }
    }
    return links;
}
