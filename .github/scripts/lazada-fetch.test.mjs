// node --test .github/scripts/lazada-fetch.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeModels, guard } from './lazada-fetch.mjs';

// Shopee rows are Involve Asia picks (one without a shop field, read as Shopee).
const shopeeA = { id: 'm-1:2', pickId: 'sp-1-2-0', name: 'ASUS Vivobook 14', priceRm: 2499, priceCheckedAt: '2026-12-19T00:17:00.000Z', url: 'https://invl.me/x' };
const shopeeB = { id: 'm-3:4', shop: 'shopee', pickId: 'sp-3-4-0', name: 'Acer Aspire 5', priceRm: 2199, priceCheckedAt: '2026-12-19T00:17:00.000Z', url: 'https://invl.me/y' };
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
    assert.equal(out.lazada_generated_at, '2026-12-20T01:00:00.000Z');
    assert.equal(out.source, 'shopee');
    assert.equal(out.image_base, previous.image_base);
    assert.deepEqual(previous, before, 'previous is not mutated');
});

test('generated_at stays the older Shopee date while Shopee rows remain', () => {
    // The site shows generated_at as "Harga dikemas kini"; a Lazada run must not
    // make July's Shopee prices look fresh.
    const out = mergeModels(previous, newLz, new Date('2026-12-20T01:00:00Z'));
    assert.equal(out.generated_at, '2026-07-30T00:00:00+00:00');
    assert.equal(out.shopee_generated_at, '2026-07-30T00:00:00+00:00');
    const again = mergeModels(out, newLz, new Date('2026-12-21T01:00:00Z'));
    assert.equal(again.generated_at, '2026-07-30T00:00:00+00:00');
    assert.equal(again.lazada_generated_at, '2026-12-21T01:00:00.000Z');
});

test('generated_at is the Lazada date when there are no Shopee rows', () => {
    const out = mergeModels({ generated_at: '2026-07-30T00:00:00+00:00', models: oldLz }, newLz, new Date('2026-12-20T01:00:00Z'));
    assert.equal(out.generated_at, '2026-12-20T01:00:00.000Z');
    assert.equal('shopee_generated_at' in out, false);
});

test('guard never blocks when there were no Lazada rows before', () => {
    assert.equal(guard(0, 0), null);
    assert.equal(guard(0, 5), null);
});

test('guard stops when the new count is under half the previous', () => {
    assert.match(guard(100, 49), /49.*100/);
    assert.equal(guard(100, 50), null);
});

// ---- refresh(): the whole run against a fake Lazada API ----
import { refresh, reportMarkdown } from './lazada-fetch.mjs';

const laptop = (id, o = {}) => ({ productId: id, productName: `ASUS Vivobook ${id} Laptop i5`, brandName: 'ASUS', discountPrice: 2499,
    sales7d: 1, totalCommissionRate: 0.02, sellerName: 'ASUS Official', pictures: ['https://my-live-01.slatic.net/p/a.jpg'], ...o });

function fakeLazada({ feed = [], noLinkFor = [], feedFails = false } = {}) {
    return async (url) => {
        const u = new URL(url);
        const q = u.searchParams;
        let body;
        if (u.pathname.endsWith('/marketing/product/feed')) {
            body = feedFails ? { code: 'ServiceError', message: 'down' }
                : { code: '0', result: { data: q.get('page') === '1' ? feed : [] } };
        } else {
            const ids = q.get('inputValue').split(',').filter(id => !noLinkFor.includes(id));
            body = { code: '0', result: { data: { productBatchGetLinkInfoList: ids.map(id => ({ productId: id, regularPromotionLink: `https://s.lazada.com.my/s.${id}` })) } } };
        }
        return { status: 200, text: async () => JSON.stringify(body) };
    };
}
const run = (prev, fake) => refresh(prev, { userToken: 't', appKey: 'k', secret: 's', fetchImpl: fake, now: new Date('2026-12-20T01:00:00Z') });
const shopeeOnly = { generated_at: '2026-07-30T00:00:00+00:00', models: [shopeeA, shopeeB] };

test('refresh writes only linked, kept Lazada rows and keeps Shopee rows', async () => {
    const feed = [laptop(1), laptop(2), laptop(3, { productName: 'Laptop Bag 15.6', discountPrice: 900 }), laptop(4, { discountPrice: 500 })];
    const out = await run(shopeeOnly, fakeLazada({ feed, noLinkFor: ['2'] }));
    assert.equal(out.stop, null);
    assert.deepEqual(out.doc.models.map(m => m.id), ['m-1:2', 'm-3:4', 'lz-1']);
    assert.equal(out.doc.models[2].url, 'https://s.lazada.com.my/s.1');
    assert.equal(out.report.linked, 1);
    assert.equal(out.report.noLink, 1);
});

test('refresh stops on a feed failure and on a bad day', async () => {
    const failed = await run(shopeeOnly, fakeLazada({ feedFails: true }));
    assert.equal(failed.doc, null);
    assert.match(failed.stop, /failed/);
    const bad = await run(previous, fakeLazada({ feed: [laptop(1)] }));
    assert.equal(bad.doc, null);
    assert.match(bad.stop, /under half/);
});

test('refresh reports unchanged when the Lazada rows are the same', async () => {
    const first = await run(shopeeOnly, fakeLazada({ feed: [laptop(1)] }));
    const again = await run(first.doc, fakeLazada({ feed: [laptop(1)] }));
    assert.equal(again.stop, null);
    assert.equal(again.doc, null);
    assert.equal(again.unchanged, true);
});

// Some Lazada rows reach the site with no photo (2026-12-06: 68 of 222). The
// report says how many, and which picture hosts were turned away, so the
// allowlist can be widened on evidence instead of a guess.
test('refresh reports photos left out, by picture host', async () => {
    const feed = [
        laptop(1),
        laptop(2, { productName: 'ASUS Vivobook 2 Laptop i7', pictures: ['https://img.lazcdn.com/g/p/b.jpg'] }),
        laptop(3, { productName: 'ASUS Vivobook 3 Laptop i3', pictures: ['https://img.lazcdn.com/g/p/c.jpg'] }),
        laptop(4, { productName: 'ASUS Vivobook 4 Laptop R5', pictures: [] }),
    ];
    const out = await run(shopeeOnly, fakeLazada({ feed }));
    assert.equal(out.report.noImage, 3);
    assert.deepEqual(out.report.imageHostsLeftOut, { 'img.lazcdn.com': 2, '(no picture)': 1 });
    assert.match(reportMarkdown(out), /Photos left out: 3 \(img\.lazcdn\.com 2, \(no picture\) 1\)/);
});
