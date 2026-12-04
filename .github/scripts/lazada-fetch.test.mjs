// node --test .github/scripts/lazada-fetch.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeModels, guard } from './lazada-fetch.mjs';

const shopeeA = { id: 'm-1:2', name: 'ASUS Vivobook 14', priceRm: 2499, url: 'https://shopee.com.my/x', ratingStar: 4.8 };
const shopeeB = { id: 'm-3:4', shop: 'shopee', name: 'Acer Aspire 5', priceRm: 2199, url: 'https://shopee.com.my/y' };
const oldLz = [1, 2, 3].map(n => ({ id: `lz-${n}`, shop: 'lazada', name: `Old ${n} Laptop`, priceRm: 2000, url: 'https://c.lazada.com.my/t/o' }));
const newLz = [7, 8].map(n => ({ id: `lz-${n}`, shop: 'lazada', name: `New ${n} Laptop`, priceRm: 3000, url: 'https://c.lazada.com.my/t/n' }));
const previous = {
    generated_at: '2026-07-30T00:00:00+00:00', source: 'shopee', counts: { total: 5 }, image_base: 'https://down-my.img.susercontent.com/file/',
    models: [shopeeA, oldLz[0], shopeeB, oldLz[1], oldLz[2]],
};

test('mergeModels keeps Shopee rows and replaces the Lazada rows', () => {
    const before = structuredClone(previous);
    const out = mergeModels(previous, newLz, new Date('2026-12-20T01:00:00Z'));
    assert.deepEqual(out.models.map(m => m.id), ['m-1:2', 'm-3:4', 'lz-7', 'lz-8']);
    assert.deepEqual(out.models[0], shopeeA);
    assert.deepEqual(out.models[1], shopeeB);
    assert.equal(out.counts.lazada, 2);
    assert.equal(out.generated_at, '2026-12-20T01:00:00.000Z');
    assert.equal(out.lazada_generated_at, '2026-12-20T01:00:00.000Z');
    assert.equal(out.source, 'shopee');
    assert.equal(out.image_base, previous.image_base);
    assert.deepEqual(previous, before, 'previous is not mutated');
});

test('guard never blocks when there were no Lazada rows before', () => {
    assert.equal(guard(0, 0), null);
    assert.equal(guard(0, 5), null);
});

test('guard stops when the new count is under half the previous', () => {
    assert.match(guard(100, 49), /49.*100/);
    assert.equal(guard(100, 50), null);
});
