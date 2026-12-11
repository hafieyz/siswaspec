// node --test .github/scripts/check-models.test.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { checkModels } from './check-models.mjs';

const LZ = { shop: 'lazada', url: 'https://c.lazada.com.my/t/abc' };
const ok = {
    generated_at: '2026-12-03T22:30:00+00:00',
    models: [{ id: 'lz-2', ...LZ, name: 'ASUS Vivobook 14 i5 16GB 512GB', priceRm: 2499 }],
};

test('the committed models.json passes', async () => {
    const doc = JSON.parse(await readFile(new URL('../../data/models.json', import.meta.url), 'utf8'));
    assert.deepEqual(checkModels(doc), []);
});

test('a minimal valid document passes', () => {
    assert.deepEqual(checkModels(ok), []);
});

test('rejects broken documents', () => {
    assert.deepEqual(checkModels(null), ['top level must be a JSON object']);
    assert.deepEqual(checkModels([]), ['top level must be a JSON object']);
    assert.ok(checkModels({ ...ok, generated_at: 'yesterday' }).some(p => p.includes('generated_at')));
    assert.ok(checkModels({ ...ok, models: 'nope' }).includes('models must be an array'));
    assert.ok(checkModels({ ...ok, models: [] }).includes('models is empty'));
});

test('rejects bad listings', () => {
    const bad = {
        ...ok,
        models: [
            ok.models[0],
            { ...ok.models[0] },                                  // duplicate id
            { ...LZ, id: '', name: 'x', priceRm: 1 },                    // empty id
            { ...LZ, id: 'a', name: '  ', priceRm: 1 },                  // blank name
            { ...LZ, id: 'b', name: 'x', priceRm: 0 },                   // zero price
            { ...LZ, id: 'c', name: 'x', priceRm: '2499' },              // price as string
            { ...LZ, id: 'd', name: 'x', priceRm: 1, url: 'http://x' },  // not https, not Lazada
            'not an object',
        ],
    };
    const p = checkModels(bad);
    assert.equal(p.length, 8, p.join('\n'));
    assert.ok(p.some(x => x.includes('duplicate')));
});

test('shop must be shopee or lazada when present', () => {
    const m = ok.models[0];
    assert.deepEqual(checkModels({ ...ok, models: [{ ...m, shop: 'lazada' }] }), []);
    assert.ok(checkModels({ ...ok, models: [{ ...m, shop: 'amazon' }] }).some(p => p.includes('shop')));
});

test('Shopee means the Involve Asia feed: a Shopee row needs invl.me and a check time, pick or not', () => {
    // The July import's kind: Shopee (or no shop, which the site reads as
    // Shopee), a plain shopee.com.my link, no check time.
    const july = { id: 'm-9:9', name: 'ASUS Vivobook 14 i5 16GB 512GB', priceRm: 1500, url: 'https://shopee.com.my/product/9/9' };
    assert.ok(checkModels({ ...ok, models: [{ ...july, shop: 'shopee' }] }).some(p => p.includes('invl.me')));
    assert.ok(checkModels({ ...ok, models: [july] }).some(p => p.includes('priceCheckedAt')));
    // A whole-feed row: no pickId, an invl.me link, a check time.
    const feed = { id: 'm-9:10', shop: 'shopee', name: 'Lenovo IdeaPad Slim 3', priceRm: 2599, priceFrom: true, used: true,
        priceCheckedAt: '2026-12-12T00:17:00.000Z', url: 'https://invl.me/xyz' };
    assert.deepEqual(checkModels({ ...ok, models: [feed] }), []);
    assert.ok(checkModels({ ...ok, models: [{ ...feed, priceFrom: 'yes' }] }).some(p => p.includes('priceFrom')));
    assert.ok(checkModels({ ...ok, models: [{ ...feed, used: 1 }] }).some(p => p.includes('used')));
});

test('a Lazada row needs a tracking link on a Lazada link host', () => {
    const lz = { id: 'lz-1', shop: 'lazada', name: 'ASUS Vivobook 15 Laptop', priceRm: 2499, url: 'https://c.lazada.com.my/t/abc' };
    assert.deepEqual(checkModels({ ...ok, models: [lz] }), []);
    assert.ok(checkModels({ ...ok, models: [{ ...lz, url: 'https://evil.example/t/abc' }] }).some(p => p.includes('url')));
    assert.ok(checkModels({ ...ok, models: [{ ...lz, url: undefined }] }).some(p => p.includes('url')));
});

test('imageUrl must be on a Lazada image host when present', () => {
    const lz = { id: 'lz-1', shop: 'lazada', name: 'ASUS Vivobook 15 Laptop', priceRm: 2499, url: 'https://c.lazada.com.my/t/abc' };
    assert.deepEqual(checkModels({ ...ok, models: [{ ...lz, imageUrl: 'https://my-live-01.slatic.net/p/a.jpg' }] }), []);
    assert.deepEqual(checkModels({ ...ok, models: [{ ...lz, imageUrl: null }] }), []);
    assert.ok(checkModels({ ...ok, models: [{ ...lz, imageUrl: 'https://evil.example/a.jpg' }] }).some(p => p.includes('imageUrl')));
});

test('a Shopee row links to invl.me and says when its price was checked', () => {
    const sp = { id: 'm-1:10', shop: 'shopee', pickId: 'sp-1-10-100', name: 'Acer Aspire Lite 15 8GB', priceRm: 2299,
        priceCheckedAt: '2026-12-12T00:17:00.000Z', url: 'https://invl.me/abc' };
    assert.deepEqual(checkModels({ ...ok, models: [sp] }), []);
    assert.ok(checkModels({ ...ok, models: [{ ...sp, url: 'https://shopee.com.my/product/1/10' }] }).some(p => p.includes('invl.me')));
    assert.ok(checkModels({ ...ok, models: [{ ...sp, priceCheckedAt: undefined }] }).some(p => p.includes('priceCheckedAt')));
    assert.ok(checkModels({ ...ok, models: [{ ...sp, priceCheckedAt: 'yesterday' }] }).some(p => p.includes('priceCheckedAt')));
    assert.ok(checkModels({ ...ok, models: [{ ...sp, commRate: 10 }] }).some(p => p.includes('commission')));
});
