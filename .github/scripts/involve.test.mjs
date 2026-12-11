// node --test .github/scripts/involve.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { gzipSync } from 'node:zlib';

import { authenticate, columnReport, findShopeeOffer, maskFeedUrl, parseCsvLine, probeFeed, readFeedSample, secretsReport, shopeeIds } from './involve.mjs';

const json = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body) });

test('secretsReport says which secrets are set, never their values', () => {
    const r = secretsReport({ INVOLVE_API_KEY: 'k-123', INVOLVE_API_SECRET: '', INVOLVE_SHOPEE_FEED_URL: 'https://x/y?token=abc' });
    assert.deepEqual(r, { INVOLVE_API_KEY: true, INVOLVE_API_SECRET: false, INVOLVE_SHOPEE_FEED_URL: true });
    assert.ok(!JSON.stringify(r).includes('k-123'));
});

test('maskFeedUrl keeps only the host', () => {
    assert.equal(maskFeedUrl('https://feeds.example.com/a/b?token=SECRET&x=1'), 'https://feeds.example.com/…');
    assert.equal(maskFeedUrl('not a url'), '(not a URL)');
});

test('authenticate posts key and secret form-encoded and returns the token', async () => {
    let seen;
    const fetchImpl = async (url, init) => { seen = { url, init }; return json(200, { status: 'success', data: { token: 'T0K' } }); };
    const token = await authenticate({ key: 'a+b', secret: 's/=', fetchImpl });
    assert.equal(token, 'T0K');
    assert.equal(seen.url, 'https://api.involve.asia/api/authenticate');
    assert.equal(seen.init.method, 'POST');
    assert.equal(String(seen.init.body), 'secret=s%2F%3D&key=a%2Bb');
});

test('authenticate fails clearly on bad credentials, without echoing them', async () => {
    const fetchImpl = async () => json(401, { status: 'error', message: 'Invalid Credentials', data: [] });
    await assert.rejects(authenticate({ key: 'KEY1', secret: 'SEC1', fetchImpl }), (e) => {
        assert.match(e.message, /Invalid Credentials/);
        assert.ok(!e.message.includes('KEY1') && !e.message.includes('SEC1'));
        return true;
    });
});

test('findShopeeOffer picks Shopee MY - CPS and reports its application status', async () => {
    let body;
    const fetchImpl = async (url, init) => {
        body = String(init.body);
        return json(200, { status: 'success', data: { page: 1, limit: 100, count: 2, data: [
            { offer_id: 9, offer_name: 'Lazada MY', application_status: 'Approved' },
            { offer_id: 5126, offer_name: 'Shopee MY - CPS', application_status: 'Approved', offer_status: 'Active' },
        ] } });
    };
    const offer = await findShopeeOffer({ token: 'T', fetchImpl });
    assert.equal(offer.offer_id, 5126);
    assert.equal(offer.application_status, 'Approved');
    assert.equal(new URLSearchParams(body).get("filters[offer_name]"), "Shopee MY");
});

test('findShopeeOffer returns null when the offer is not in the account', async () => {
    const fetchImpl = async () => json(200, { status: 'success', data: { page: 1, limit: 100, count: 0, data: [] } });
    assert.equal(await findShopeeOffer({ token: 'T', fetchImpl }), null);
});

test('parseCsvLine handles quotes, commas inside quotes and escaped quotes', () => {
    assert.deepEqual(parseCsvLine('a,"b, c","say ""hi""",,d'), ['a', 'b, c', 'say "hi"', '', 'd']);
    assert.deepEqual(parseCsvLine('x\ty\tz', '\t'), ['x', 'y', 'z']);
});

test('shopeeIds reads shop and item ids from both Shopee URL shapes', () => {
    assert.deepEqual(shopeeIds('https://shopee.com.my/Acer-Aspire-i.123456.7890123'), { shopId: '123456', itemId: '7890123' });
    assert.deepEqual(shopeeIds('https://shopee.com.my/product/157405/14608336567?x=1'), { shopId: '157405', itemId: '14608336567' });
    assert.equal(shopeeIds('https://example.com/x'), null);
});

test('columnReport finds id, price, variant, stock and date columns by name', () => {
    const r = columnReport(['product_name', 'sale_price', 'price', 'currency', 'product_link', 'shopid', 'itemid', 'model_id', 'stock', 'last_updated', 'image_link']);
    assert.deepEqual(r.price, ['sale_price', 'price']);
    assert.deepEqual(r.shopId, ['shopid']);
    assert.deepEqual(r.itemId, ['itemid']);
    assert.deepEqual(r.variant, ['model_id']);
    assert.deepEqual(r.stock, ['stock']);
    assert.deepEqual(r.updated, ['last_updated']);
    assert.deepEqual(r.url, ['product_link']);
    assert.deepEqual(r.name, ['product_name']);
});

test('readFeedSample reads CSV rows up to the limit and counts the rest', async () => {
    const csv = 'title,price,link\n' + Array.from({ length: 50 }, (_, i) => `Laptop ${i},${1000 + i},https://shopee.com.my/x-i.1.${i}`).join('\n') + '\n';
    const res = { ok: true, status: 200, headers: new Map([['content-type', 'text/csv']]), body: Buffer.from(csv) };
    const s = await readFeedSample(res, { maxRows: 10 });
    assert.equal(s.format, 'csv');
    assert.deepEqual(s.columns, ['title', 'price', 'link']);
    assert.equal(s.rows.length, 10);
    assert.equal(s.rows[0].price, '1000');
    assert.equal(s.truncated, true);
});

test('readFeedSample unzips gzip and reads tab-separated feeds', async () => {
    const tsv = 'title\tprice\nASUS Vivobook 14 Laptop\t2199.00\n';
    const res = { ok: true, status: 200, headers: new Map(), body: gzipSync(Buffer.from(tsv)) };
    const s = await readFeedSample(res, { maxRows: 10 });
    assert.equal(s.format, 'tsv');
    assert.equal(s.gzip, true);
    assert.equal(s.rows[0].title, 'ASUS Vivobook 14 Laptop');
    assert.equal(s.truncated, false);
});

test('readFeedSample reads a JSON array feed', async () => {
    const res = { ok: true, status: 200, headers: new Map([['content-type', 'application/json']]),
        body: Buffer.from(JSON.stringify([{ name: 'Lenovo IdeaPad Slim 3 Laptop', price: 2399 }])) };
    const s = await readFeedSample(res, { maxRows: 10 });
    assert.equal(s.format, 'json');
    assert.deepEqual(s.columns, ['name', 'price']);
});

test('probeFeed reports laptops, ids, variants and price shape without the feed URL', async () => {
    const csv = [
        'product_name,sale_price,currency,product_link,model_id',
        'ASUS Vivobook 14 Laptop i5 16GB 512GB,2199.00,MYR,https://shopee.com.my/Asus-i.111.222,333',
        'Lenovo IdeaPad Slim 3 Laptop 8GB/16GB,"1,899.00",MYR,https://shopee.com.my/Len-i.444.555,',
        'Phone case for iPhone,9.90,MYR,https://shopee.com.my/Case-i.7.8,',
    ].join('\n');
    const fetchImpl = async () => ({ ok: true, status: 200, headers: new Map([['content-type', 'text/csv'], ['last-modified', 'Thu, 10 Dec 2026 01:00:00 GMT']]), body: Buffer.from(csv) });
    const md = await probeFeed({ feedUrl: 'https://feed.example.com/f?token=SECRET', fetchImpl });
    assert.ok(!md.includes('SECRET'));
    assert.match(md, /feed\.example\.com/);
    assert.match(md, /Laptop rows in sample: \*\*2\*\*/);
    assert.match(md, /with a Shopee shop and item id: 2/);
    assert.match(md, /model_id/);
    assert.match(md, /MYR/);
    assert.match(md, /Last-Modified/);
});

test('probeFeed explains an HTTP error without the URL', async () => {
    const fetchImpl = async () => ({ ok: false, status: 403, headers: new Map(), body: Buffer.from('denied') });
    const md = await probeFeed({ feedUrl: 'https://feed.example.com/f?token=SECRET', fetchImpl });
    assert.match(md, /HTTP 403/);
    assert.ok(!md.includes('SECRET'));
});
