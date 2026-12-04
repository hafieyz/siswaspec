// node --test .github/scripts/lazada.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import { buildRequest, callApi, looksLikeLaptop, mask, maskUrl, rowPrice, scanFeed, scanMarkdown, scanReport, signRequest, summarize } from './lazada.mjs';

// Expected digests were computed outside this code, with Python's hmac module.
test('signs the example string from Lazada\'s signature doc', () => {
    // Doc: sorted bar=2, foo=1, foo_bar=3, foobar=4 under "/test/api"
    // gives "/test/apibar2foo1foo_bar3foobar4", then HMAC-SHA256, uppercase hex.
    const sign = signRequest('/test/api', { foo: '1', bar: '2', foo_bar: '3', foobar: '4' }, 'helloworld');
    assert.equal(sign, 'BD011266EC150C787B2201495AA2D6F326BB6910DE77E84EA28F5215DCD7FA5E');
});

test('skips empty values and the sign parameter itself', () => {
    const a = signRequest('/test/api', { foo: '1', bar: '2', foo_bar: '3', foobar: '4', empty: '', sign: 'OLD' }, 'helloworld');
    assert.equal(a, 'BD011266EC150C787B2201495AA2D6F326BB6910DE77E84EA28F5215DCD7FA5E');
});

test('buildRequest adds the system parameters and signs everything', () => {
    const { url, params } = buildRequest({
        apiPath: '/marketing/x', params: { userToken: 'UT', q: { a: 1 } },
        appKey: 'k1', secret: 'sekret', now: 1700000000000,
    });
    assert.equal(url, 'https://api.lazada.com.my/rest/marketing/x');
    assert.deepEqual(Object.keys(params).sort(), ['app_key', 'q', 'sign', 'sign_method', 'timestamp', 'userToken']);
    assert.equal(params.q, '{"a":1}');
    assert.equal(params.sign_method, 'sha256');
    assert.equal(params.sign, '246DC0A18D0BCC225AC92E30DF9834226E44D9DEB509039EA17869D928B0C4E5');
});

test('buildRequest refuses to run without credentials or a path', () => {
    assert.throws(() => buildRequest({ apiPath: '/x', appKey: '', secret: 's' }), /LAZADA_APP_KEY/);
    assert.throws(() => buildRequest({ apiPath: 'x', appKey: 'k', secret: 's' }), /apiPath/);
});

test('callApi returns data on code "0" and throws Lazada\'s message otherwise', async () => {
    const fake = (body) => async () => ({ status: 200, text: async () => JSON.stringify(body) });
    const opts = { apiPath: '/x', appKey: 'k', secret: 's' };
    assert.deepEqual(await callApi(opts, { fetchImpl: fake({ code: '0', data: [1] }) }), { code: '0', data: [1] });
    await assert.rejects(callApi(opts, { fetchImpl: fake({ code: 'IncompleteSignature', message: 'bad sign' }) }), /IncompleteSignature: bad sign/);
    await assert.rejects(callApi(opts, { fetchImpl: async () => ({ status: 502, text: async () => '<html>' }) }), /not JSON/);
});

test('callApi sends GET parameters in the query string and POST ones in the body', async () => {
    const seen = [];
    const fetchImpl = async (url, init = {}) => { seen.push({ url, body: init.body && String(init.body) }); return { status: 200, text: async () => '{"code":"0"}' }; };
    await callApi({ apiPath: '/x', params: { a: '1' }, appKey: 'k', secret: 's' }, { fetchImpl });
    await callApi({ apiPath: '/x', params: { a: '1' }, appKey: 'k', secret: 's' }, { method: 'POST', fetchImpl });
    assert.match(seen[0].url, /\/rest\/x\?.*a=1.*sign=/);
    assert.equal(seen[1].url, 'https://api.lazada.com.my/rest/x');
    assert.match(seen[1].body, /a=1/);
});

test('mask hides credentials and tracking IDs, keeps the shape', () => {
    const out = mask({
        userToken: 'UT', app_key: 'k', data: [{ name: 'ASUS Vivobook 15', price: 2499,
            promotionLink: 'https://c.lazada.com.my/t/c.XYZ?sub_aff_id=me&laz_trackid=123&url=https%3A%2F%2Fwww.lazada.com.my%2Fproducts%2Fi1.html' }],
    });
    assert.equal(out.userToken, 'XXX');
    assert.equal(out.app_key, 'XXX');
    assert.equal(out.data[0].name, 'ASUS Vivobook 15');
    assert.equal(out.data[0].price, 2499);
    assert.match(out.data[0].promotionLink, /sub_aff_id=XXX/);
    assert.match(out.data[0].promotionLink, /laz_trackid=XXX/);
    assert.equal(maskUrl('not a url'), 'not a url');
});

test('summarize finds the product list and reports its fields', () => {
    const s = summarize({ code: '0', request_id: 'r1', result: { data: { items: [
        { itemId: 1, name: 'A', price: '10' }, { itemId: 2, name: 'B', price: '20', image: 'https://img/x.jpg' },
    ] } } });
    assert.deepEqual(s.top, { code: '0', request_id: 'r1' });
    assert.equal(s.list.path, 'result.data.items');
    assert.equal(s.list.count, 2);
    assert.deepEqual(s.list.fields, ['itemId', 'name', 'price', 'image']);
    assert.equal(summarize({ code: '0' }).list, null);
});

// ---- scan: page through the feed and show where laptops are ----
test('looksLikeLaptop spots laptop names and ignores accessories', () => {
    for (const n of ['ASUS Vivobook 15 X1504VA i5-1335U 16GB 512GB', 'Lenovo IdeaPad Slim 3 Laptop', 'Apple MacBook Air M2',
        'HP Pavilion 14 Notebook', 'Acer Aspire Lite 15', 'Lenovo ThinkPad E14 Gen 5', 'MSI Thin GF63 Gaming Laptop']) {
        assert.equal(looksLikeLaptop(n), true, n);
    }
    for (const n of ['Laptop Bag 15.6 inch', 'Laptop Stand Aluminium', 'Plastic Bottle', 'Keyboard Cover for MacBook Air',
        'USB-C Charger for Laptop 65W', 'Notebook A5 Ruled 80 pages', '', null]) {
        assert.equal(looksLikeLaptop(n), false, String(n));
    }
});

test('rowPrice treats Lazada\'s 9999999999 placeholder as no price', () => {
    assert.equal(rowPrice({ discountPrice: 2499 }), 2499);
    assert.equal(rowPrice({ discountPrice: '2,499.00' }), 2499);
    assert.equal(rowPrice({ discountPrice: 9999999999 }), null);
    assert.equal(rowPrice({}), null);
});

test('scanReport groups rows by category and lists the laptop-looking ones', () => {
    const rows = [
        { productId: 1, productName: 'Plastic Bottle', categoryL1: 100, discountPrice: 9999999999, stock: 1, cpsCommissionRate: 0.04 },
        { productId: 2, productName: 'ASUS Vivobook 15 Laptop', categoryL1: 200, discountPrice: 2499, stock: 5, cpsCommissionRate: 0.03, brandName: 'ASUS' },
        { productId: 3, productName: 'Laptop Bag 15.6', categoryL1: 300, discountPrice: 39, stock: 9 },
        { productId: 4, productName: 'Lenovo IdeaPad Slim 3', categoryL1: 200, discountPrice: 9999999999, stock: 2 },
        { productId: 2, productName: 'ASUS Vivobook 15 Laptop', categoryL1: 200, discountPrice: 2499, stock: 5 }, // repeated on a later page
    ];
    const r = scanReport(rows);
    assert.equal(r.rows, 4, 'duplicates counted once');
    assert.deepEqual(r.categories.map(c => [c.categoryL1, c.rows, c.laptops]), [[200, 2, 2], [100, 1, 0], [300, 1, 0]]);
    assert.deepEqual(r.categories[0].examples, ['ASUS Vivobook 15 Laptop', 'Lenovo IdeaPad Slim 3']);
    assert.deepEqual(r.laptops.map(l => [l.productId, l.price]), [[2, 2499], [4, null]]);
    assert.equal(r.laptopsWithPrice, 1);
    assert.equal(r.withPrice, 2);
});

test('scanMarkdown writes a readable summary', () => {
    const md = scanMarkdown(scanReport([
        { productId: 2, productName: 'ASUS Vivobook 15 | Laptop', categoryL1: 200, discountPrice: 2499, stock: 5, cpsCommissionRate: 0.03, brandName: 'ASUS' },
    ]), { offerType: 1, pages: 1, stoppedEarly: true });
    assert.match(md, /## Lazada scan: offerType 1/);
    assert.match(md, /\| 200 \| 1 \| 1 \|/);
    assert.match(md, /ASUS Vivobook 15 \\\| Laptop/, 'pipes in names are escaped');
    assert.match(md, /RM2,499/);
    assert.match(md, /3%/);
});

test('scan pages until a short page and passes offerType, page and limit', async () => {
    const calls = [];
    const page = (n, count) => ({ code: '0', result: { data: Array.from({ length: count }, (_, i) => ({ productId: n * 100 + i, productName: 'Item', categoryL1: 1 })) } });
    const fetchImpl = async (url) => {
        const q = new URL(url).searchParams;
        calls.push({ offerType: q.get('offerType'), page: q.get('page'), limit: q.get('limit'), token: q.get('userToken') });
        return { status: 200, text: async () => JSON.stringify(page(Number(q.get('page')), q.get('page') === '3' ? 1 : 2)) };
    };
    const out = await scanFeed({ offerType: 2, pages: 10, limit: 2, userToken: 'UT', appKey: 'k', secret: 's', fetchImpl });
    assert.deepEqual(calls.map(c => c.page), ['1', '2', '3']);
    assert.ok(calls.every(c => c.offerType === '2' && c.limit === '2' && c.token === 'UT'));
    assert.equal(out.rows.length, 5);
    assert.equal(out.stoppedEarly, true);
    assert.equal(out.error, null);
});

test('scan keeps what it has when a later page fails', async () => {
    let n = 0;
    const fetchImpl = async () => {
        n++;
        const body = n === 1 ? { code: '0', result: { data: [{ productId: 1, productName: 'A', categoryL1: 1 }, { productId: 2, productName: 'B', categoryL1: 1 }] } }
            : { code: 'ApiCallLimit', message: 'too fast' };
        return { status: 200, text: async () => JSON.stringify(body) };
    };
    const out = await scanFeed({ offerType: 1, pages: 5, limit: 2, appKey: 'k', secret: 's', fetchImpl });
    assert.equal(out.rows.length, 2);
    assert.match(out.error, /page 2: Lazada error ApiCallLimit/);
});
