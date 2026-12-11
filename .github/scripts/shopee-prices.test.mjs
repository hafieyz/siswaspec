// node --test .github/scripts/shopee-prices.test.mjs
// The daily Shopee price check for the picks (docs/specs/shopee-picks.md,
// Prices). A pick gets a price only when its exact variant's price and the
// listing's sale_price agree within RM 1. Never a blank price, never a
// "dari RM…" price, never a write when the feed looks broken.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Readable } from 'node:stream';

import { priceForPick, findPickRows, applyPrices, safetyCheck, summary, photoFrom, photoStatus } from './shopee-prices.mjs';

const pick = (o = {}) => ({ id: 'sp-1-10-100', name: 'Acer Aspire Lite 15', variant: '8GB, 512GB', shopId: '1', itemId: '10',
    modelId: '100', shopName: 'Acer Store', courses: ['CS'], url: 'https://shopee.com.my/product/1/10', deeplink: 'https://invl.me/a', ...o });
const row = (o = {}) => ({ shopid: '1', itemid: '10', sale_price: '2299.00', price: '2599.00',
    model_ids: '99|100', model_names: '4GB|8GB', model_prices: '1999.00|2299.00', ...o });

test('a variant whose price agrees with sale_price within RM 1 is priced', () => {
    assert.deepEqual(priceForPick(pick(), row()), { status: 'priced', priceRm: 2299 });
    assert.equal(priceForPick(pick(), row({ sale_price: '2299.90' })).status, 'priced');
});

test('a disagreement over RM 1 is link only, whichever column is right', () => {
    const r = priceForPick(pick(), row({ sale_price: '1999.00' }));
    assert.equal(r.status, 'link-only');
    assert.match(r.why, /2,299.*1,999/);
});

test('missing listing or variant hides the pick', () => {
    assert.equal(priceForPick(pick(), undefined).status, 'missing');
    assert.equal(priceForPick(pick({ modelId: '555' }), row()).status, 'missing');
});

test('variant lists that do not line up, or no price, are link only', () => {
    assert.equal(priceForPick(pick(), row({ model_prices: '2299.00' })).status, 'link-only');
    assert.equal(priceForPick(pick(), row({ model_prices: '1999|' })).status, 'link-only');
    assert.equal(priceForPick(pick(), row({ sale_price: '' })).status, 'link-only');
    assert.equal(priceForPick(pick(), row({ model_prices: '1999|0' })).status, 'link-only');
});

test('a pick without a deeplink is skipped, not priced', () => {
    assert.equal(priceForPick(pick({ deeplink: null }), row()).status, 'no-link');
});

test('findPickRows streams the feed and keeps only the picks\' rows', async () => {
    const csv = 'shopid,itemid,title,description,sale_price,model_ids,model_prices\n'
        + '1,10,Acer,"line one\nline two",2299,100,2299\n'
        + '2,20,Other,x,999,1,999\n'
        + '3,30,Asus,y,3000,7,3000\n';
    const res = { body: Readable.toWeb(Readable.from([Buffer.from(csv)])) };
    const { rows, found } = await findPickRows(res, [pick(), pick({ id: 'sp-3-30-7', shopId: '3', itemId: '30', modelId: '7' })]);
    assert.equal(rows, 3);
    assert.deepEqual([...found.keys()].sort(), ['1:10', '3:30']);
    assert.equal(found.get('1:10').title, 'Acer');
});

const NOW = '2026-12-12T00:17:00.000Z';
const OLD = {
    generated_at: '2026-07-30T22:31:23+00:00', shopee_generated_at: '2026-07-30T22:31:23+00:00',
    lazada_generated_at: '2026-12-09T07:10:39.193Z', source: 'old', note: 'n', image_base: 'https://down-my.img.susercontent.com/file/',
    counts: { total: 3, lazada: 1 },
    models: [
        { id: 'm-9:9', name: 'Old July row', priceRm: 800, commRate: 10, url: 'https://shopee.com.my/product/9/9' },
        { id: 'lz-1', shop: 'lazada', name: 'Lazada row', priceRm: 3000, url: 'https://s.lazada.com.my/x' },
        { id: 'm-1:10', shop: 'shopee', pickId: 'sp-1-10-100', name: 'Acer Aspire Lite 15 8GB, 512GB', priceRm: 2299, priceCheckedAt: '2026-12-11T00:17:00.000Z', url: 'https://invl.me/a' },
    ],
};

test('applyPrices replaces the Shopee rows with priced picks and keeps Lazada', () => {
    const results = [
        { pick: pick(), status: 'priced', priceRm: 2399 },
        { pick: pick({ id: 'sp-2-20-200', shopId: '2', itemId: '20' }), status: 'link-only', why: 'x' },
        { pick: pick({ id: 'sp-3-30-300', shopId: '3', itemId: '30' }), status: 'missing', why: 'y' },
    ];
    const doc = applyPrices(OLD, results, { now: NOW });
    assert.deepEqual(doc.models.map(m => m.id), ['lz-1', 'm-1:10']);
    const m = doc.models[1];
    assert.deepEqual(m, { id: 'm-1:10', shop: 'shopee', pickId: 'sp-1-10-100', name: 'Acer Aspire Lite 15 8GB, 512GB', variant: '8GB, 512GB',
        priceRm: 2399, priceCheckedAt: NOW, url: 'https://invl.me/a', shopName: 'Acer Store' });
    assert.ok(!('commRate' in m));
    assert.equal(doc.shopee_generated_at, NOW);
    assert.equal(doc.lazada_generated_at, OLD.lazada_generated_at);
    assert.deepEqual(doc.shopee_picks, { checkedAt: NOW, priced: ['sp-1-10-100'], linkOnly: ['sp-2-20-200'], missing: ['sp-3-30-300'] });
    assert.equal(doc.counts.total, 2);
    assert.equal(OLD.models.length, 3, 'the old document is not changed');
});

test('applyPrices drops what the July import left at the top level', () => {
    // affiliate_id was the old direct Shopee affiliate id; with_link and
    // with_image counted the 345 July rows. Shopee is Involve Asia picks now.
    const july = { ...OLD, affiliate_id: '12329840024', counts: { total: 273, with_link: 345, with_image: 345, lazada: 1, shopee: 8 } };
    const doc = applyPrices(july, [{ pick: pick(), status: 'priced', priceRm: 2399 }], { now: NOW });
    assert.ok(!('affiliate_id' in doc), 'no affiliate_id');
    assert.deepEqual(doc.counts, { total: 2, shopee: 1, lazada: 1 });
    assert.equal(doc.image_base, OLD.image_base, 'image_base stays');
});

test('safety: nothing is written when the feed is empty or prices collapse', () => {
    const priced = (n) => Array.from({ length: n }, (_, i) => ({ pick: pick({ id: 'p' + i }), status: 'priced', priceRm: 2000 }));
    assert.match(safetyCheck(OLD, [], { rows: 0 }).stop, /empty/);
    const many = { ...OLD, models: Array.from({ length: 6 }, (_, i) => ({ id: 'x' + i, shop: 'shopee', pickId: 'p' + i, priceRm: 2000 })) };
    assert.match(safetyCheck(many, priced(2), { rows: 1000 }).stop, /half/);
    assert.equal(safetyCheck(many, priced(3), { rows: 1000 }).stop, null);
    const first = { ...OLD, models: OLD.models.filter(m => !m.pickId) };
    assert.equal(safetyCheck(first, [], { rows: 1000 }).stop, null, 'first run with nothing priced before is fine');
});

test('safety: a move over 15% in a day is flagged for a hand check', () => {
    const r = safetyCheck(OLD, [{ pick: pick(), status: 'priced', priceRm: 2700 }], { rows: 1000 });
    assert.deepEqual(r.moves, [{ id: 'sp-1-10-100', name: 'Acer Aspire Lite 15', from: 2299, to: 2700 }]);
    assert.deepEqual(safetyCheck(OLD, [{ pick: pick(), status: 'priced', priceRm: 2400 }], { rows: 1000 }).moves, []);
});

test('the summary lists each pick\'s outcome and flags, never the feed URL', () => {
    const md = summary({
        results: [{ pick: pick(), status: 'priced', priceRm: 2299 }, { pick: pick({ id: 'sp-x', name: 'Gone' }), status: 'missing', why: 'listing not in the feed' }],
        rows: 12345, moves: [{ id: 'sp-1-10-100', name: 'Acer Aspire Lite 15', from: 2000, to: 2400 }], wrote: true, seconds: 61,
    });
    assert.match(md, /Priced: 1/);
    assert.match(md, /Missing.*1/);
    assert.match(md, /Gone/);
    assert.match(md, /RM 2,299/);
    assert.match(md, /check by hand/i);
    assert.doesNotMatch(md, /https?:\/\/(?!invl)/);
});

test('run() reads the feed, writes priced picks, and leaves the file alone when it must stop', async () => {
    const { run } = await import('./shopee-prices.mjs');
    const fs = await import('node:fs/promises');
    const os = await import('node:os');
    const path = await import('node:path');
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'spp-'));
    const picksFile = path.join(dir, 'picks.json'), modelsFile = path.join(dir, 'models.json');
    await fs.writeFile(picksFile, JSON.stringify({ picks: [pick(), pick({ id: 'sp-2-20-200', shopId: '2', itemId: '20', modelId: '200' })] }));
    const first = { ...OLD, models: OLD.models.filter(m => !m.pickId) };
    await fs.writeFile(modelsFile, JSON.stringify(first));
    const csv = 'shopid,itemid,sale_price,model_ids,model_prices,image_link\n1,10,2299,99|100,1999|2299,https://down-my.img.susercontent.com/file/abcdef123456\n';
    const feed = (body) => async () => new Response(body);
    const r = await run({ feedUrl: 'https://feed.test/x', picksFile, modelsFile, fetchImpl: feed(csv), now: () => NOW });
    assert.equal(r.wrote, true);
    const doc = JSON.parse(await fs.readFile(modelsFile, 'utf8'));
    // No feed photo: sellers lead with promo images.
    assert.deepEqual(doc.models.filter(m => m.shop === 'shopee').map(m => [m.pickId, m.priceRm, 'imageHash' in m]), [['sp-1-10-100', 2299, false]]);
    assert.deepEqual(doc.shopee_picks.missing, ['sp-2-20-200']);

    const before = await fs.readFile(modelsFile, 'utf8');
    const empty = await run({ feedUrl: 'https://feed.test/x', picksFile, modelsFile, fetchImpl: feed('shopid,itemid\n'), now: () => NOW });
    assert.equal(empty.wrote, false);
    assert.match(empty.stop, /empty/);
    assert.equal(await fs.readFile(modelsFile, 'utf8'), before);

    await assert.rejects(run({ feedUrl: 'https://feed.test/x', picksFile, modelsFile, fetchImpl: async () => new Response('no', { status: 403 }) }), /HTTP 403/);
    assert.equal(await fs.readFile(modelsFile, 'utf8'), before);
});

test('generated_at stays the older of the two shops\' dates', () => {
    const results = [{ pick: pick(), status: 'priced', priceRm: 2299 }];
    assert.equal(applyPrices(OLD, results, { now: NOW }).generated_at, OLD.lazada_generated_at);
    const noLazada = { ...OLD, models: OLD.models.filter(m => m.shop !== 'lazada') };
    assert.equal(applyPrices(noLazada, results, { now: NOW }).generated_at, NOW);
});

test('run() refuses to write a file that fails the models.json contract', async () => {
    const { run } = await import('./shopee-prices.mjs');
    const fs = await import('node:fs/promises');
    const os = await import('node:os');
    const path = await import('node:path');
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'spp-'));
    const picksFile = path.join(dir, 'picks.json'), modelsFile = path.join(dir, 'models.json');
    // A deeplink off invl.me would make a row the contract rejects.
    await fs.writeFile(picksFile, JSON.stringify({ picks: [pick({ deeplink: 'https://evil.test/a' })] }));
    const text = JSON.stringify({ ...OLD, models: OLD.models.filter(m => !m.pickId) });
    await fs.writeFile(modelsFile, text);
    const csv = 'shopid,itemid,sale_price,model_ids,model_prices\n1,10,2299,99|100,1999|2299\n';
    const r = await run({ feedUrl: 'https://feed.test/x', picksFile, modelsFile, fetchImpl: async () => new Response(csv), now: () => NOW });
    assert.equal(r.wrote, false);
    assert.match(r.stop, /contract/);
    assert.equal(await fs.readFile(modelsFile, 'utf8'), text);
});

// Approved photos (docs/specs/shopee-picks.md, Photos). Sellers often lead
// with promo images, so a pick shows its feed photo only once the owner has
// approved that exact photo (photoHash in shopee-picks.json).
const HASH = 'my-11134207-7r98o-abcdefgh';
const IMG = 'https://down-my.img.susercontent.com/file/';

test('photoFrom takes the photo hash from a Shopee image column only', () => {
    assert.equal(photoFrom(row({ image_link: IMG + HASH })), HASH);
    assert.equal(photoFrom(row({ image_link: IMG + HASH + '|' + IMG + 'other-hash-1234' })), HASH, 'the first of a list');
    assert.equal(photoFrom(row({ image_link: 'https://evil.test/file/' + HASH })), null, 'another host');
    assert.equal(photoFrom(row({ image_link: 'http://down-my.img.susercontent.com/file/' + HASH })), null, 'not https');
    assert.equal(photoFrom(row({ title: IMG + HASH })), null, 'not an image column');
    assert.equal(photoFrom(row()), null);
    assert.equal(photoFrom(undefined), null);
});

test('photoStatus: shown only when the feed photo is the approved one', () => {
    assert.equal(photoStatus(pick({ photoHash: HASH }), HASH), 'shown');
    assert.equal(photoStatus(pick(), HASH), 'not-approved');
    assert.equal(photoStatus(pick({ photoHash: '' }), HASH), 'not-approved');
    assert.equal(photoStatus(pick({ photoHash: 'my-11134207-old-photo1' }), HASH), 'changed');
    assert.equal(photoStatus(pick({ photoHash: HASH }), null), 'no-photo');
});

test('applyPrices writes a pick\'s photo only when it is the approved one', () => {
    const results = [
        { pick: pick({ photoHash: HASH }), status: 'priced', priceRm: 2299, photo: HASH },
        { pick: pick({ id: 'sp-2-20-200', shopId: '2', itemId: '20' }), status: 'priced', priceRm: 2599, photo: HASH },
        { pick: pick({ id: 'sp-3-30-300', shopId: '3', itemId: '30', photoHash: 'my-11134207-old-photo1' }), status: 'priced', priceRm: 2999, photo: HASH },
    ];
    const rows = applyPrices(OLD, results, { now: NOW }).models.filter(m => m.pickId);
    assert.deepEqual(rows.map(m => [m.pickId, m.imageHash ?? null]), [
        ['sp-1-10-100', HASH],          // approved: shown
        ['sp-2-20-200', null],          // nothing approved yet: placeholder
        ['sp-3-30-300', null],          // the seller changed it: placeholder until checked again
    ]);
});

test('the summary lists every pick\'s current photo link and whether it shows', () => {
    const results = [
        { pick: pick({ photoHash: HASH }), status: 'priced', priceRm: 2299, photo: HASH },
        { pick: pick({ id: 'sp-2-20-200', name: 'Asus Vivobook', variant: '' }), status: 'link-only', why: 'x', photo: 'my-11134207-new-photo22' },
        { pick: pick({ id: 'sp-3-30-300', name: 'HP 14', variant: '' }), status: 'missing', why: 'y', photo: null },
    ];
    const text = summary({ results, rows: 10, wrote: true });
    assert.match(text, /### Photos/);
    assert.ok(text.includes(IMG + HASH), 'the approved photo link');
    assert.ok(text.includes(IMG + 'my-11134207-new-photo22'), 'an unapproved photo link, to look at');
    assert.match(text, /Acer Aspire Lite 15.*shown/);
    assert.match(text, /Asus Vivobook.*not approved yet/);
    assert.match(text, /HP 14.*no photo in the feed/);
});

test('run() writes the approved photo from the feed into models.json', async () => {
    const { run } = await import('./shopee-prices.mjs');
    const fs = await import('node:fs/promises');
    const os = await import('node:os');
    const path = await import('node:path');
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'spp-'));
    const picksFile = path.join(dir, 'picks.json'), modelsFile = path.join(dir, 'models.json');
    await fs.writeFile(picksFile, JSON.stringify({ picks: [pick({ photoHash: HASH })] }));
    await fs.writeFile(modelsFile, JSON.stringify({ ...OLD, models: OLD.models.filter(m => !m.pickId && m.shop === 'lazada') }));
    const csv = `shopid,itemid,sale_price,model_ids,model_prices,image_link\n1,10,2299,99|100,1999|2299,${IMG}${HASH}\n`;
    const r = await run({ feedUrl: 'https://feed.test/x', picksFile, modelsFile, fetchImpl: async () => new Response(csv), now: () => NOW });
    assert.equal(r.wrote, true, r.stop);
    assert.equal(r.results[0].photo, HASH);
    const doc = JSON.parse(await fs.readFile(modelsFile, 'utf8'));
    assert.equal(doc.models.find(m => m.pickId).imageHash, HASH);
});

// Whole feed, step 1 (docs/specs/shopee-picks.md, Whole feed): the same pass
// over the feed keeps every laptop row, and the summary reports what would
// show. models.json is written exactly as before: picks only.
test('findPickRows also keeps every laptop row of the feed', async () => {
    const csv = 'shopid,itemid,title,global_category1,global_category2,global_category3,sale_price\n'
        + '1,10,Acer,Computers & Accessories,Laptops,,2299\n'
        + '2,20,Bag,Men Bags,Laptop Bags,Laptop Backpacks,99\n'
        + '3,30,Asus,Computers & Accessories,Laptops,,3000\n'
        + '4,40,Mouse,Computers & Accessories,Peripherals,Mice,50\n';
    const res = { body: Readable.toWeb(Readable.from([Buffer.from(csv)])) };
    const { laptops } = await findPickRows(res, [pick()]);
    assert.deepEqual(laptops.map(r => r.title), ['Acer', 'Asus']);
});

test('run() adds the whole-feed report to its summary and writes only picks', async () => {
    const { run } = await import('./shopee-prices.mjs');
    const fs = await import('node:fs/promises');
    const os = await import('node:os');
    const path = await import('node:path');
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'spp-'));
    const picksFile = path.join(dir, 'picks.json'), modelsFile = path.join(dir, 'models.json');
    await fs.writeFile(picksFile, JSON.stringify({ picks: [pick()] }));
    await fs.writeFile(modelsFile, JSON.stringify({ ...OLD, models: OLD.models.filter(m => !m.pickId) }));
    const csv = 'shopid,itemid,title,shop_name,global_category1,global_category2,sale_price,model_ids,model_prices\n'
        + '1,10,Acer Aspire Lite 15,Acer Store,Computers & Accessories,Laptops,2299,99|100,1999|2299\n'
        + '5,50,Lenovo IdeaPad Slim 3,Lenovo,Computers & Accessories,Laptops,2599,,\n'
        + '6,60,Laptop RM1 promo,Kedai,Computers & Accessories,Laptops,1,,\n';
    const r = await run({ feedUrl: 'https://feed.test/x', picksFile, modelsFile, fetchImpl: async () => new Response(csv), now: () => NOW });
    assert.equal(r.wrote, true);
    assert.equal(r.feed.shown.length, 2);
    const doc = JSON.parse(await fs.readFile(modelsFile, 'utf8'));
    assert.deepEqual(doc.models.filter(m => m.shop === 'shopee').map(m => m.pickId), ['sp-1-10-100'], 'still picks only');
    const text = summary(r);
    assert.match(text, /## Shopee pick prices/);
    assert.match(text, /## Whole Shopee feed \(report only\)[\s\S]*Would show: \*\*2\*\* of 3 laptops/);
    assert.match(text, /Lenovo IdeaPad Slim 3 \| Dari RM 2,599/);
});
