// node --test .github/scripts/lazada.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import { buildRequest, callApi, mask, maskUrl, signRequest, summarize } from './lazada.mjs';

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
