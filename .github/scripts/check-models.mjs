// Check that data/models.json matches the contract in data/README.md before
// anything downstream uses it. Exits 1 with a readable list of problems, so a
// broken refresh fails loudly in Actions instead of feeding the advisor junk.
//   node .github/scripts/check-models.mjs [path]
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { LAZADA_IMAGE_HOSTS, LAZADA_LINK_HOSTS, onHost } from './lazada-listings.mjs';

const MAX_REPORTED = 20;
export const PICK_LINK_HOSTS = ['invl.me'];

// Returns a list of problem strings; empty means valid.
export function checkModels(doc) {
    const problems = [];
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
        return ['top level must be a JSON object'];
    }
    if (typeof doc.generated_at !== 'string' || Number.isNaN(Date.parse(doc.generated_at))) {
        problems.push('generated_at must be an ISO 8601 timestamp string');
    }
    if (!Array.isArray(doc.models)) {
        problems.push('models must be an array');
        return problems;
    }
    if (doc.models.length === 0) problems.push('models is empty');

    const seen = new Set();
    doc.models.forEach((m, i) => {
        const where = `models[${i}]`;
        if (!m || typeof m !== 'object') {
            problems.push(`${where} is not an object`);
            return;
        }
        if (typeof m.id !== 'string' || !m.id.trim()) problems.push(`${where}.id must be a non-empty string`);
        else if (seen.has(m.id)) problems.push(`${where}.id "${m.id}" is a duplicate`);
        else seen.add(m.id);
        if (typeof m.name !== 'string' || !m.name.trim()) problems.push(`${where}.name must be a non-empty string`);
        if (!Number.isFinite(m.priceRm) || m.priceRm <= 0) problems.push(`${where}.priceRm must be a positive number`);
        if (m.url != null && (typeof m.url !== 'string' || !m.url.startsWith('https://'))) {
            problems.push(`${where}.url must be an https:// string when present`);
        }
        if (m.shop != null && m.shop !== 'shopee' && m.shop !== 'lazada') {
            problems.push(`${where}.shop must be "shopee" or "lazada" when present`);
        }
        if (m.shop === 'lazada' && !onHost(m.url, LAZADA_LINK_HOSTS)) {
            problems.push(`${where}.url must be a Lazada tracking link (${LAZADA_LINK_HOSTS.join(', ')})`);
        }
        // Shopee rows (docs/specs/shopee-picks.md, Whole feed): every laptop
        // in the Involve Asia feed, written by the daily price job, linked
        // through invl.me, hidden 48h after the check. A row with no shop is
        // read as Shopee, so the same rules apply (the old July import broke
        // them: plain shopee.com.my links, no check time). pickId is optional.
        if (m.shop !== 'lazada') {
            if (!onHost(m.url, PICK_LINK_HOSTS)) problems.push(`${where}.url must be an Involve Asia tracking link (${PICK_LINK_HOSTS.join(', ')})`);
            if (typeof m.priceCheckedAt !== 'string' || Number.isNaN(Date.parse(m.priceCheckedAt))) {
                problems.push(`${where}.priceCheckedAt must be an ISO 8601 timestamp string`);
            }
            if ('commRate' in m) problems.push(`${where} must not carry a commission field (commRate)`);
            if (m.pickId != null && (typeof m.pickId !== 'string' || !m.pickId)) problems.push(`${where}.pickId must be a non-empty string when present`);
        }
        if (m.priceFrom != null && typeof m.priceFrom !== 'boolean') problems.push(`${where}.priceFrom must be true or false when present`);
        if (m.used != null && typeof m.used !== 'boolean') problems.push(`${where}.used must be true or false when present`);
        if (m.imageUrl != null && !onHost(m.imageUrl, LAZADA_IMAGE_HOSTS)) {
            problems.push(`${where}.imageUrl must be on ${LAZADA_IMAGE_HOSTS.join(' or ')} when present`);
        }
    });
    return problems;
}

async function main() {
    const path = process.argv[2]
        || fileURLToPath(new URL('../../data/models.json', import.meta.url));
    let doc;
    try {
        doc = JSON.parse(await readFile(path, 'utf8'));
    } catch (err) {
        console.error(`models.json unreadable: ${err.message}`);
        process.exit(1);
    }
    const problems = checkModels(doc);
    if (problems.length) {
        console.error(`models.json fails the contract (${problems.length} problem(s)):`);
        for (const p of problems.slice(0, MAX_REPORTED)) console.error(`  - ${p}`);
        if (problems.length > MAX_REPORTED) console.error(`  ... and ${problems.length - MAX_REPORTED} more`);
        process.exit(1);
    }
    console.log(`models.json OK: ${doc.models.length} listings, generated_at ${doc.generated_at}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
