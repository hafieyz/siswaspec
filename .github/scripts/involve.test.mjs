// node --test .github/scripts/involve.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { gzipSync } from 'node:zlib';

import { Readable } from 'node:stream';

import { authenticate, columnReport, csvRecords, findShopeeOffer, isLaptopCategory, LAPTOP_CSV_FIELDS, laptopCsvRow, maskFeedUrl, parseCsvLine, probeFeed, readFeedSample, scanLaptops, scanMarkdown, secretsReport, shopeeIds, variantCheck } from './involve.mjs';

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

// ---- probe v2 ----

const collect = async (chunks, sep) => { const out = []; for await (const r of csvRecords(Readable.from(chunks), sep)) out.push(r); return out; };

test('csvRecords keeps line breaks inside quoted fields as one record', async () => {
    const rows = await collect(['a,b,c\n1,"two\nlines, here",3\n4,5,6\n']);
    assert.deepEqual(rows, [['a', 'b', 'c'], ['1', 'two\nlines, here', '3'], ['4', '5', '6']]);
});

test('csvRecords handles quotes, escaped quotes and CRLF split across chunks', async () => {
    const rows = await collect(['x,"say ""h', 'i""",y\r', '\nlast,"q"', '"","end"']);
    assert.deepEqual(rows, [['x', 'say "hi"', 'y'], ['last', 'q"', 'end']]);
});

test('csvRecords reads multi-byte text split across chunks', async () => {
    const buf = Buffer.from('n\nKomputer riba \u2014 baharu\n');
    const rows = await collect([buf.subarray(0, 20), buf.subarray(20)]);
    assert.deepEqual(rows, [['n'], ['Komputer riba \u2014 baharu']]);
});

test('isLaptopCategory uses the most specific category, not the title', () => {
    assert.equal(isLaptopCategory(['Computers & Accessories', 'Laptops', '']), true);
    assert.equal(isLaptopCategory(['Computers & Accessories', 'Laptops & Notebooks', 'Gaming Laptops']), true);
    assert.equal(isLaptopCategory(['Computers & Accessories', 'Laptop Accessories', 'Laptop Bags']), false);
    assert.equal(isLaptopCategory(['Computers & Accessories', 'Keyboards & Mice', 'Keyboards']), false);
    assert.equal(isLaptopCategory(['Sports & Outdoors', 'Yoga', 'Yoga Mats']), false);
});

test('variantCheck lines up variant ids, names and prices', () => {
    assert.deepEqual(variantCheck({ model_ids: '1|2', model_names: '8GB|16GB', model_prices: '2199|2499', sale_price: '2199' }),
        { count: 2, aligned: true, min: 2199, max: 2499, saleInRange: true });
    assert.equal(variantCheck({ model_ids: '1|2|3', model_names: '8GB|16GB', model_prices: '2199|2499', sale_price: '2199' }).aligned, false);
    assert.equal(variantCheck({ model_ids: '1', model_names: 'Default', model_prices: '64.78', sale_price: '64.57' }).saleInRange, false);
    assert.deepEqual(variantCheck({ model_ids: '', model_names: '', model_prices: '', sale_price: '999' }),
        { count: 0, aligned: true, min: null, max: null, saleInRange: null });
});

const FEED_HEAD = 'shopid,itemid,title,description,global_category1,global_category2,global_category3,price,sale_price,model_ids,model_names,model_prices,is_official_shop,is_preferred_shop,global_brand,shop_name,product_link';
const feedRow = (o) => [o.shop ?? '1', o.item ?? '2', o.title ?? 'X', o.desc ?? '', o.c1 ?? 'Computers & Accessories', o.c2 ?? 'Laptops', o.c3 ?? '',
    o.price ?? '2199', o.sale ?? '2199', o.ids ?? '11|12', o.names ?? '8GB|16GB', o.prices ?? '2199|2499', o.official ?? 'Yes', o.preferred ?? 'No', o.brand ?? 'ASUS', o.shopName ?? 'ASUS Official', 'https://shopee.com.my/x-i.1.2']
    .map(v => /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v).join(',');

test('scanLaptops counts laptops by category across the whole feed and keeps their rows', async () => {
    const csv = [FEED_HEAD,
        feedRow({ item: '1', title: 'ASUS Vivobook 14', desc: 'Great for\nstudents, laptops and more.', sale: '2199' }),
        feedRow({ item: '2', title: 'Lenovo IdeaPad Slim 3', sale: '3299', prices: '3299|3599', official: 'No', preferred: 'Yes', brand: 'Lenovo' }),
        feedRow({ item: '3', title: 'Yoga pants', c1: 'Sports', c2: 'Yoga', c3: 'Pants', sale: '30', prices: '30|30' }),
        feedRow({ item: '4', title: 'Laptop bag', c2: 'Laptop Accessories', c3: 'Laptop Bags', sale: '50', prices: '50|50' }),
        feedRow({ item: '5', title: 'Odd variants', ids: '1|2|3', sale: '5200', prices: '5200|5300' }),
    ].join('\n') + '\n';
    const kept = [];
    const r = await scanLaptops({ ok: true, status: 200, headers: new Map(), body: Buffer.from(csv) }, { onLaptop: row => kept.push(row) });
    assert.equal(r.rows, 5);
    assert.equal(r.laptops, 3);
    assert.deepEqual(kept.map(k => k.itemid), ['1', '2', '5']);
    assert.equal(r.official, 2);
    assert.equal(r.preferred, 1);
    assert.equal(r.variantMismatch, 1);
    assert.equal(r.buckets['2000-2499'], 1);
    assert.equal(r.buckets['3000-3499'], 1);
    assert.equal(r.buckets['5000+'], 1);
    assert.equal(r.inPilotRange, 2);
    assert.ok(r.laptopPaths.some(([p]) => p === 'Computers & Accessories > Laptops'));
    assert.ok(r.otherLaptopPaths.some(([p]) => p.includes('Laptop Bags')));
    const md = scanMarkdown(r);
    assert.match(md, /Laptops: \*\*3\*\* of 5 rows/);
    assert.match(md, /RM 2,000 to 3,500: \*\*2\*\*/);
});

test('laptopCsvRow writes ids and variants but no links or descriptions', () => {
    const row = { shopid: '1', itemid: '2', title: 'A, "B"', description: 'long', product_link: 'https://x', model_ids: '1|2', model_names: 'a|b', model_prices: '1|2', sale_price: '2199' };
    const line = laptopCsvRow(row);
    assert.ok(!LAPTOP_CSV_FIELDS.includes('product_link') && !LAPTOP_CSV_FIELDS.includes('description'));
    assert.ok(line.startsWith('1,2,"A, ""B"""'));
    assert.ok(!line.includes('https://x'));
});

test('probeFeed counts laptops by category when the feed has categories', async () => {
    const csv = [FEED_HEAD, feedRow({ item: '1' }), feedRow({ item: '3', title: 'Yoga pants laptop', c1: 'Sports', c2: 'Yoga', c3: 'Pants' })].join('\n');
    const fetchImpl = async () => ({ ok: true, status: 200, headers: new Map(), body: Buffer.from(csv) });
    const md = await probeFeed({ feedUrl: 'https://feed.example.com/f', fetchImpl });
    assert.match(md, /Laptop rows in sample: \*\*1\*\*/);
});

test('the command line prints every section of the laptops report', async () => {
    const { createServer } = await import('node:http');
    const { execFile } = await import('node:child_process');
    const { mkdtempSync, readFileSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const csv = [FEED_HEAD, feedRow({ item: '1' }), feedRow({ item: '2', c2: 'Women', c1: 'Fashion' })].join('\n') + '\n';
    const server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'binary/octet-stream' }); res.end(csv); });
    await new Promise(ok => server.listen(0, '127.0.0.1', ok));
    const dir = mkdtempSync(join(tmpdir(), 'probe-'));
    const env = { PATH: process.env.PATH, MODE: 'laptops', INVOLVE_SHOPEE_FEED_URL: `http://127.0.0.1:${server.address().port}/f?token=TOK3N-XYZ`,
        OUT: join(dir, 'l.csv'), GITHUB_STEP_SUMMARY: join(dir, 's.md') };
    const code = await new Promise(ok => execFile(process.execPath, [new URL('./involve.mjs', import.meta.url).pathname], { env }, (err) => ok(err ? err.code : 0)));
    server.close();
    const summary = readFileSync(env.GITHUB_STEP_SUMMARY, 'utf8');
    assert.equal(code, 1, 'missing API secrets fail the run');
    assert.match(summary, /## Laptops in the Shopee MY - CPS feed/);
    assert.match(summary, /Laptops: \*\*1\*\* of 2 rows/);
    assert.ok(!summary.includes('TOK3N-XYZ') && !summary.includes('127.0.0.1'));
    assert.equal(readFileSync(env.OUT, 'utf8').trim().split('\n').length, 2);
});

// From the first laptops run (2026-12-11): stationery notebooks and laptop
// backpacks were counted, and official shops read as "Official shop".
test('isLaptopCategory leaves out stationery notebooks and laptop backpacks', () => {
    assert.equal(isLaptopCategory(['Stationery', 'Notebooks & Papers', 'Notebooks & Notepads']), false);
    assert.equal(isLaptopCategory(['Men Bags', 'Laptop Bags', 'Laptop Backpacks']), false);
    assert.equal(isLaptopCategory(['Computers & Accessories', 'Laptops', '']), true);
});

test('scanLaptops reads "Official shop" and "Preferred shop", not their "Non-" forms', async () => {
    const csv = [FEED_HEAD,
        feedRow({ item: '1', official: 'Official shop', preferred: 'Non-Preferred shop' }),
        feedRow({ item: '2', official: 'Non-Official shop', preferred: 'Preferred shop' }),
        feedRow({ item: '3', official: 'Non-Official shop', preferred: 'Non-Preferred shop' }),
    ].join('\n') + '\n';
    const r = await scanLaptops({ ok: true, status: 200, headers: new Map(), body: Buffer.from(csv) });
    assert.equal(r.official, 1);
    assert.equal(r.preferred, 1);
});
