// node --test .github/scripts/shopee-prices.test.mjs
// The daily Shopee job (docs/specs/shopee-picks.md, Whole feed). It streams
// the Involve Asia feed once, keeps every laptop the feed rules list
// (shopee-feed.mjs), makes an invl.me tracking link for each one that has
// none yet (kept in data/shopee-links.json), and writes every listed laptop
// that has a link as a Shopee row in data/models.json. Lazada rows are kept.
// Nothing is written when the feed looks broken.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Readable } from 'node:stream';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { findLaptopRows, addLinks, applyFeed, linkBudget, linkOrder, safetyCheck, summary, run, photoFrom } from './shopee-prices.mjs';

const NOW = '2026-12-12T00:17:00.000Z';
const listing = (o = {}) => ({ key: '1:10', shopId: '1', itemId: '10', title: 'Acer Aspire Lite 15 i5 16GB 512GB', shopName: 'Acer Store',
    official: true, fromRm: 2299, priceFrom: true, used: false, photo: 'my-feed-photo-1', ...o });
const OLD = {
    generated_at: '2026-12-09T07:10:39.193Z', shopee_generated_at: '2026-12-11T00:17:00.000Z',
    lazada_generated_at: '2026-12-09T07:10:39.193Z', source: 'old', image_base: 'https://down-my.img.susercontent.com/file/',
    shopee_picks: { checkedAt: 'x', priced: [], linkOnly: [], missing: [] },
    counts: { total: 2, shopee: 1, lazada: 1 },
    models: [
        { id: 'lz-1', shop: 'lazada', name: 'Lazada row', priceRm: 3000, url: 'https://s.lazada.com.my/x' },
        { id: 'm-1:10', shop: 'shopee', pickId: 'sp-1-10-100', name: 'Acer Aspire Lite 15 8GB, 512GB', priceRm: 2299, priceCheckedAt: '2026-12-11T00:17:00.000Z', url: 'https://invl.me/a' },
    ],
};

test('findLaptopRows keeps only the laptop rows of the feed', async () => {
    const csv = 'shopid,itemid,title,description,global_category1,global_category2,global_category3,sale_price\n'
        + '1,10,Acer,"line one\nline two",Computers & Accessories,Laptops,,2299\n'
        + '2,20,Bag,x,Men Bags,Laptop Bags,Laptop Backpacks,99\n'
        + '3,30,Asus,y,Computers & Accessories,Laptops,,3000\n'
        + '4,40,Mouse,z,Computers & Accessories,Peripherals,Mice,50\n';
    const res = { body: Readable.toWeb(Readable.from([Buffer.from(csv)])) };
    const { rows, laptops } = await findLaptopRows(res);
    assert.equal(rows, 4);
    assert.deepEqual(laptops.map(r => r.title), ['Acer', 'Asus']);
});

test('addLinks makes an invl.me link for each listing without one, up to the limit', async () => {
    const links = { links: { '1:10': 'https://invl.me/kept' } };
    const asked = [];
    const make = async (l) => { asked.push(l.key); return l.key === '3:30' ? 'https://evil.test/x' : `https://invl.me/${l.shopId}${l.itemId}`; };
    const r = await addLinks([listing(), listing({ key: '2:20', shopId: '2', itemId: '20' }), listing({ key: '3:30', shopId: '3', itemId: '30' }),
        listing({ key: '4:40', shopId: '4', itemId: '40' })], links, make, { limit: 2 });
    assert.deepEqual(asked, ['2:20', '3:30'], 'the kept link is not remade; the limit counts tries');
    assert.deepEqual(r, { made: 1, failed: [{ key: '3:30', why: 'link is not on invl.me' }], skipped: 1, rateLimited: false });
    assert.deepEqual(links.links, { '1:10': 'https://invl.me/kept', '2:20': 'https://invl.me/220' });
});

test('addLinks stops at the rate limit and leaves the rest waiting', async () => {
    const links = { links: {} };
    const asked = [];
    const make = async (l) => {
        asked.push(l.key);
        if (l.key === '3:30') throw new Error('/deeplink/generate: HTTP 429, You have exceeded your rate limit.');
        return `https://invl.me/${l.shopId}${l.itemId}`;
    };
    const r = await addLinks(['2:20', '3:30', '4:40', '5:50'].map(k => listing({ key: k, shopId: k[0], itemId: k.slice(2) })), links, make, { limit: 10 });
    assert.deepEqual(asked, ['2:20', '3:30'], 'no more tries after the 429');
    assert.deepEqual(r, { made: 1, failed: [], skipped: 3, rateLimited: true });
    assert.match(summary({ rows: 1, wrote: true, written: 1, links: r }), /rate limit \(HTTP 429\) was reached/);
});

test('addLinks without a maker leaves every new listing waiting', async () => {
    const r = await addLinks([listing({ key: '2:20' })], { links: {} }, null, { limit: 10 });
    assert.deepEqual(r, { made: 0, failed: [], skipped: 1, rateLimited: false });
});

test('applyFeed writes every listed laptop with a link as a Shopee row and keeps Lazada', () => {
    const links = { '1:10': 'https://invl.me/a', '5:50': 'https://invl.me/b' };
    const picks = [{ id: 'sp-1-10-100', shopId: '1', itemId: '10', photoHash: 'approved-photo-1' }];
    const doc = applyFeed(OLD, [listing(), listing({ key: '5:50', shopId: '5', itemId: '50', title: 'USED Dell', fromRm: 1500, priceFrom: false, used: true, photo: null }),
        listing({ key: '6:60', shopId: '6', itemId: '60' })], links, picks, { now: NOW });
    assert.deepEqual(doc.models, [
        OLD.models[0],
        { id: 'm-1:10', shop: 'shopee', name: 'Acer Aspire Lite 15 i5 16GB 512GB', priceRm: 2299, priceFrom: true, priceCheckedAt: NOW,
            url: 'https://invl.me/a', shopName: 'Acer Store', imageHash: 'approved-photo-1', pickId: 'sp-1-10-100' },
        { id: 'm-5:50', shop: 'shopee', name: 'USED Dell', priceRm: 1500, priceCheckedAt: NOW, url: 'https://invl.me/b', shopName: 'Acer Store', used: true },
    ], 'no link, no row; the approved photo wins over the feed photo');
    assert.equal(doc.shopee_generated_at, NOW);
    assert.equal(doc.generated_at, OLD.lazada_generated_at, 'the older shop date');
    assert.deepEqual(doc.counts, { total: 3, shopee: 2, lazada: 1 });
    assert.equal('shopee_picks' in doc, false, 'the pick pilot report is gone');
    assert.equal(doc.source, 'Shopee MY data feed (Involve Asia)');
});

test('applyFeed uses the feed photo when no photo is approved', () => {
    const doc = applyFeed(OLD, [listing()], { '1:10': 'https://invl.me/a' }, [], { now: NOW });
    assert.equal(doc.models[1].imageHash, 'my-feed-photo-1');
});

test('safety: nothing is written when the feed is empty or the list collapses', () => {
    const rows = n => Array.from({ length: n }, (_, i) => ({ id: `m-1:${i}`, shop: 'shopee', priceRm: 2000 }));
    const old = n => ({ models: [OLD.models[0], ...rows(n)] });
    assert.match(safetyCheck(old(100), rows(100), { laptops: 0 }).stop, /empty/);
    assert.match(safetyCheck(old(100), rows(49), { laptops: 400 }).stop, /49.*under half.*100/);
    assert.equal(safetyCheck(old(100), rows(30), { laptops: 400, listed: 95 }).stop, null,
        'rows waiting for a link do not count as a broken feed');
    assert.match(safetyCheck(old(100), rows(30), { laptops: 400, listed: 49 }).stop, /49 Shopee laptops listed, under half.*100/);
    assert.equal(safetyCheck(old(100), rows(50), { laptops: 400 }).stop, null);
    assert.equal(safetyCheck(old(8), rows(0), { laptops: 400 }).stop, null, 'the 8-pick pilot is too small to judge');
});

test('safety: moves over 15% are counted for a hand check', () => {
    const before = { models: [{ id: 'm-1:1', shop: 'shopee', name: 'A', priceRm: 2000 }, { id: 'm-1:2', shop: 'shopee', name: 'B', priceRm: 2000 }] };
    const { moves } = safetyCheck(before, [{ id: 'm-1:1', name: 'A', priceRm: 2400 }, { id: 'm-1:2', name: 'B', priceRm: 2200 }], { laptops: 2 });
    assert.deepEqual(moves, [{ id: 'm-1:1', name: 'A', from: 2000, to: 2400 }]);
});

test('the summary gives the counts, links and moves, never a URL', () => {
    const text = summary({ rows: 1000, seconds: 9, wrote: true, written: 455, links: { made: 450, failed: [{ key: '9:9', why: 'HTTP 500' }], skipped: 4 },
        moves: [{ id: 'm-1:1', name: 'A', from: 2000, to: 2400 }],
        feed: { laptops: 504, shown: [listing()], removed: { 'no-price': 0, 'bait-price': 3, duplicate: 0, instalment: 12 }, withPhoto: 1, used: 0 } });
    assert.match(text, /## Shopee prices/);
    assert.match(text, /Feed rows read: 1000 \(in 9s\)/);
    assert.match(text, /Shopee rows written: \*\*455\*\*/);
    assert.match(text, /Tracking links made: 450/);
    assert.match(text, /Failed: 1/);
    assert.match(text, /Waiting for the next run \(limit or no API key\): 4/);
    assert.match(text, /A: RM 2,000 → RM 2,400/);
    assert.match(text, /## Whole Shopee feed/);
    assert.doesNotMatch(text, /https?:\/\//);
});

async function files({ models = OLD, picks = [], links = { links: {} } } = {}) {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'spp-'));
    const f = { picksFile: path.join(dir, 'picks.json'), modelsFile: path.join(dir, 'models.json'), linksFile: path.join(dir, 'links.json') };
    await writeFile(f.picksFile, JSON.stringify({ picks }));
    await writeFile(f.modelsFile, JSON.stringify(models));
    await writeFile(f.linksFile, JSON.stringify(links));
    return f;
}
const CSV = 'shopid,itemid,title,shop_name,global_category1,global_category2,sale_price,model_ids,model_prices,image_link\n'
    + '1,10,Acer Aspire Lite 15,Acer Store,Computers & Accessories,Laptops,2299,99|100,1999|2299,https://down-my.img.susercontent.com/file/abcdef123456\n'
    + '5,50,Lenovo IdeaPad Slim 3,Lenovo,Computers & Accessories,Laptops,2599,,,\n'
    + '6,60,Laptop RM1 promo,Kedai,Computers & Accessories,Laptops,1,,,\n'
    + '7,70,HP 14 Ansuran,Kedai,Computers & Accessories,Laptops,1999,,,\n';

test('run() lists the feed, makes the missing links, and writes both files', async () => {
    const f = await files({ picks: [{ id: 'sp-1-10-100', shopId: '1', itemId: '10', deeplink: 'https://invl.me/pick' }] });
    const made = [];
    const make = async (l) => { made.push(l.key); return `https://invl.me/${l.shopId}x${l.itemId}`; };
    const r = await run({ feedUrl: 'https://feed.test/x', ...f, make, fetchImpl: async () => new Response(CSV), now: () => NOW });
    assert.equal(r.wrote, true, r.stop);
    assert.deepEqual(made, ['5:50'], 'the pick reuses its deeplink');
    const doc = JSON.parse(await readFile(f.modelsFile, 'utf8'));
    assert.deepEqual(doc.models.filter(m => m.shop === 'shopee').map(m => [m.id, m.priceRm, m.url]),
        [['m-1:10', 1999, 'https://invl.me/pick'], ['m-5:50', 2599, 'https://invl.me/5x50']]);
    const links = JSON.parse(await readFile(f.linksFile, 'utf8'));
    assert.deepEqual(links.links, { '1:10': 'https://invl.me/pick', '5:50': 'https://invl.me/5x50' });
    assert.match(summary(r), /Shopee rows written: \*\*2\*\*/);
});

test('run() leaves both files alone when the feed is empty or unreadable', async () => {
    const f = await files();
    const before = await readFile(f.modelsFile, 'utf8');
    const empty = await run({ feedUrl: 'https://feed.test/x', ...f, make: null, fetchImpl: async () => new Response('shopid,itemid\n'), now: () => NOW });
    assert.equal(empty.wrote, false);
    assert.match(empty.stop, /empty/);
    assert.equal(await readFile(f.modelsFile, 'utf8'), before);
    await assert.rejects(run({ feedUrl: 'https://feed.test/x', ...f, make: null, fetchImpl: async () => new Response('no', { status: 403 }) }), /HTTP 403/);
    assert.equal(await readFile(f.modelsFile, 'utf8'), before);
});

test('run() keeps links it made even when it must stop, so they are not remade', async () => {
    const big = { ...OLD, models: [OLD.models[0], ...Array.from({ length: 40 }, (_, i) => ({ id: `m-9:${i}`, shop: 'shopee', name: 'x', priceRm: 2000,
        priceCheckedAt: NOW, url: 'https://invl.me/z' }))] };
    const f = await files({ models: big });
    const r = await run({ feedUrl: 'https://feed.test/x', ...f, make: async (l) => `https://invl.me/${l.itemId}`, fetchImpl: async () => new Response(CSV), now: () => NOW });
    assert.equal(r.wrote, false);
    assert.match(r.stop, /under half/);
    assert.deepEqual(Object.keys(JSON.parse(await readFile(f.linksFile, 'utf8')).links).sort(), ['1:10', '5:50']);
});

test('run() still writes the rows that got a link when the rate limit cuts in', async () => {
    const big = { ...OLD, models: [OLD.models[0], ...Array.from({ length: 40 }, (_, i) => ({ id: `m-9:${i}`, shop: 'shopee', name: 'x', priceRm: 2000,
        priceCheckedAt: NOW, url: 'https://invl.me/z' }))] };
    big.models.slice(1).forEach(m => { m.priceCheckedAt = '2026-12-09T00:17:00.000Z'; }); // too old to be kept
    const f = await files({ models: big });
    const csv = 'shopid,itemid,title,shop_name,global_category1,global_category2,sale_price\n'
        + Array.from({ length: 30 }, (_, i) => `8,${i},Laptop model ${i},Kedai,Computers & Accessories,Laptops,2000\n`).join('');
    let n = 0;
    const make = async (l) => { if (++n > 5) throw new Error('/deeplink/generate: HTTP 429, You have exceeded your rate limit.'); return `https://invl.me/${l.itemId}`; };
    const r = await run({ feedUrl: 'https://feed.test/x', ...f, make, fetchImpl: async () => new Response(csv), now: () => NOW });
    assert.equal(r.wrote, true, r.stop);
    assert.deepEqual([r.links.made, r.links.skipped, r.links.failed.length, r.links.rateLimited], [5, 25, 0, true]);
    assert.equal(n, 6, 'no tries after the 429');
    const doc = JSON.parse(await readFile(f.modelsFile, 'utf8'));
    assert.equal(doc.models.filter(m => m.shop === 'shopee').length, 5, '30 listed is not a broken feed; the 25 without a link wait');
});

test('photoFrom takes the photo hash from a Shopee image column only', () => {
    assert.equal(photoFrom({ image_link: 'https://down-my.img.susercontent.com/file/abcdef123456' }), 'abcdef123456');
    assert.equal(photoFrom({ image_link: 'https://evil.test/file/abcdef123456' }), null);
});

// ---- Staying inside Involve Asia's 1,000 new links per 30 days
// (docs/specs/shopee-picks.md, Link budget).
test('linkBudget: 30 new links a day, and none once 950 were made in 30 days', () => {
    const now = '2027-01-20T06:00:00.000Z';
    assert.equal(linkBudget({}, now), 30);
    assert.equal(linkBudget(undefined, now), 30);
    assert.equal(linkBudget({ '2027-01-20': 12 }, now), 18, 'a second run the same day shares the 30');
    assert.equal(linkBudget({ '2027-01-05': 940 }, now), 10);
    assert.equal(linkBudget({ '2027-01-05': 3000 }, now), 0);
    assert.equal(linkBudget({ '2026-12-21': 950 }, now), 0, '30 days ago still counts');
    assert.equal(linkBudget({ '2026-12-20': 3000 }, now), 30, '31 days ago does not');
});

test('linkOrder: new links go first to unmarked RM2,000 to RM4,000 laptops whose title names the RAM', () => {
    const l = (key, o) => listing({ key, ...o });
    const got = linkOrder([
        l('used', { used: true, fromRm: 2500 }), l('dear', { fromRm: 9000 }), l('no-ram', { fromRm: 2500, title: 'HP 14 Laptop' }),
        l('best', { fromRm: 2000 }), l('best2', { fromRm: 4000 }),
    ]).map(x => x.key);
    assert.deepEqual(got, ['best', 'best2', 'no-ram', 'dear', 'used']);
});

const row = (n, at, o = {}) => ({ id: `m-9:${n}`, shop: 'shopee', name: `Laptop ${n}`, shopName: 'Kedai', priceRm: 2000, priceCheckedAt: at, url: `https://invl.me/${n}`, ...o });

test('applyFeed keeps yesterday\'s laptops with their own check time, never older ones', () => {
    const old = { ...OLD, models: [OLD.models[0], row(1, '2026-12-11T00:17:00.000Z'), row(2, '2026-12-10T00:17:00.000Z'),
        row(3, '2026-12-11T00:17:00.000Z'), row(4, '2026-12-11T00:17:00.000Z', { name: 'ACER  aspire Lite 15 i5 16GB 512GB', shopName: 'Acer Store' })] };
    const doc = applyFeed(old, [listing()], { '1:10': 'https://invl.me/a' }, [], { now: NOW, seen: new Set(['1:10', '9:3']) });
    assert.deepEqual(doc.models.filter(m => m.shop === 'shopee').map(m => [m.id, m.priceCheckedAt]),
        [['m-1:10', NOW], ['m-9:1', '2026-12-11T00:17:00.000Z']],
        'gone: two days old, in today\'s feed but no longer listed, and the same laptop from the same shop');
    assert.equal(doc.counts.shopee, 2);
});

test('run() keeps every link it has, counts new ones by day, and stops at the budget', async () => {
    const f = await files({ links: { links: { '3:30': 'https://invl.me/old' }, made: { '2026-12-01': 949 } } });
    const made = [];
    const r = await run({ feedUrl: 'https://feed.test/x', ...f, make: async (l) => { made.push(l.key); return `https://invl.me/${l.itemId}`; },
        fetchImpl: async () => new Response(CSV), now: () => NOW });
    assert.equal(made.length, 1, 'one link left in the 30 days');
    const doc = JSON.parse(await readFile(f.linksFile, 'utf8'));
    assert.equal(doc.links['3:30'], 'https://invl.me/old', 'a laptop out of the feed keeps its link for when it returns');
    assert.deepEqual(doc.made, { '2026-12-01': 949, '2026-12-12': 1 });
    assert.match(summary(r), /950 of 950 made in the last 30 days/);
});

test('run() writes the list but raises an alert when today\'s laptops on the site halve', async () => {
    const at = OLD.shopee_generated_at;
    const f = await files({ models: { ...OLD, models: [OLD.models[0], ...Array.from({ length: 21 }, (_, i) => row(i, at))] } });
    const csv = 'shopid,itemid,title,shop_name,global_category1,global_category2,sale_price\n'
        + Array.from({ length: 30 }, (_, i) => `8,${i},Laptop model ${i},Kedai,Computers & Accessories,Laptops,2000\n`).join('');
    const links = (n) => ({ links: Object.fromEntries(Array.from({ length: n }, (_, i) => [`8:${i}`, `https://invl.me/${i}`])) });
    const go = async (n) => { await writeFile(f.linksFile, JSON.stringify(links(n))); return run({ feedUrl: 'https://feed.test/x', ...f, make: null, fetchImpl: async () => new Response(csv), now: () => NOW }); };
    const models = await readFile(f.modelsFile, 'utf8');
    const bad = await go(10);
    assert.equal(bad.wrote, true);
    assert.match(bad.alert, /10 .*21/);
    assert.match(summary(bad), /Check this/);
    await writeFile(f.modelsFile, models);
    assert.equal((await go(11)).alert, null);
});
