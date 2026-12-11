// node --test .github/scripts/shopee-picks.test.mjs
// Checks data/shopee-picks.json, the hand-chosen Shopee picks
// (docs/specs/shopee-picks.md). Picks are chosen on fit, never on commission.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../../', import.meta.url);
const doc = JSON.parse(readFileSync(new URL('data/shopee-picks.json', root), 'utf8'));
const seed = readFileSync(new URL('seedData.js', root), 'utf8');
const COURSES = new Set([...seed.matchAll(/^\s*'([A-Za-z-]+)': \{ minRamGb:/gm)].map(m => m[1]));
const picks = doc.picks;

test('the file says how picks are chosen', () => {
    assert.match(doc.note, /fit/i);
    assert.match(doc.note, /never.*commission/i);
});

test('there are 1 to 50 picks with unique ids', () => {
    assert.ok(Array.isArray(picks) && picks.length >= 1 && picks.length <= 50);
    assert.equal(new Set(picks.map(p => p.id)).size, picks.length);
});

test('every pick names one exact Shopee listing and variant', () => {
    for (const p of picks) {
        for (const k of ['shopId', 'itemId', 'modelId']) assert.match(String(p[k]), /^\d+$/, `${p.id} ${k}`);
        assert.equal(p.id, `sp-${p.shopId}-${p.itemId}-${p.modelId}`);
        assert.ok(typeof p.name === 'string' && p.name.length > 0 && p.name.length <= 60, `${p.id} name`);
        assert.ok(typeof p.variant === 'string' && p.variant.length > 0, `${p.id} variant`);
        assert.equal(p.url, `https://shopee.com.my/product/${p.shopId}/${p.itemId}`);
    }
});

test('every pick suits at least one known course group', () => {
    assert.ok(COURSES.size >= 8, 'course groups read from seedData.js');
    for (const p of picks) {
        assert.ok(Array.isArray(p.courses) && p.courses.length > 0, `${p.id} courses`);
        for (const c of p.courses) assert.ok(COURSES.has(c), `${p.id}: unknown course group ${c}`);
    }
});

test('deeplinks are empty until made, then on invl.me', () => {
    for (const p of picks) {
        if (p.deeplink === null) continue;
        const u = new URL(p.deeplink);
        assert.equal(u.protocol, 'https:');
        assert.equal(u.hostname, 'invl.me', `${p.id} deeplink host`);
    }
});

test('no pick carries commission or ranking fields', () => {
    for (const p of picks) {
        for (const k of Object.keys(p)) assert.doesNotMatch(k, /comm|rank|score|payout/i, `${p.id} ${k}`);
    }
});

test('every pick says why in English and Malay, with no price in it', () => {
    for (const p of picks) {
        for (const k of ['why', 'whyMs']) {
            assert.ok(typeof p[k] === 'string' && p[k].length > 0 && p[k].length <= 160, `${p.id} ${k}`);
            // Phase 1 shows no price, and a price in the why would go stale unchecked.
            assert.doesNotMatch(p[k], /RM\s?\d/i, `${p.id} ${k} names a price`);
            assert.doesNotMatch(p[k], /[–—]/, `${p.id} ${k} has a dash`);
        }
    }
});

test('an approved photo is a Shopee photo hash, or none yet', () => {
    // photoHash: the exact feed photo the owner checked (shopee-prices.mjs
    // shows a pick's photo only while the feed still has that one).
    for (const p of picks) {
        if (p.photoHash === undefined || p.photoHash === '') continue;
        assert.match(String(p.photoHash), /^[A-Za-z0-9._-]{8,80}$/, `${p.id} photoHash`);
    }
});
