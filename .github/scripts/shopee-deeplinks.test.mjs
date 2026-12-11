// node --test .github/scripts/shopee-deeplinks.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import { addDeeplinks } from './shopee-deeplinks.mjs';

const pick = (id, deeplink = null) => ({ id, url: `https://shopee.com.my/product/1/${id}`, deeplink });

test('makes a link only for picks without one, tagged with the pick id', async () => {
    const doc = { note: 'n', picks: [pick('a'), pick('b', 'https://invl.me/old'), pick('c')] };
    const calls = [];
    const make = async (p) => { calls.push(p); return `https://invl.me/x-${p.id}`; };
    const r = await addDeeplinks(doc, make);
    assert.deepEqual(calls.map(p => p.id), ['a', 'c']);
    assert.deepEqual(r.made, ['a', 'c']);
    assert.equal(doc.picks[0].deeplink, 'https://invl.me/x-a');
    assert.equal(doc.picks[1].deeplink, 'https://invl.me/old');
});

test('a link on any other host is refused and the pick stays empty', async () => {
    const doc = { picks: [pick('a')] };
    const r = await addDeeplinks(doc, async () => 'https://evil.example/x');
    assert.equal(doc.picks[0].deeplink, null);
    assert.deepEqual(r.failed.map(f => f.id), ['a']);
    assert.match(r.failed[0].why, /invl\.me/);
});

test('one failure does not stop the rest', async () => {
    const doc = { picks: [pick('a'), pick('b')] };
    const r = await addDeeplinks(doc, async (p) => { if (p.id === 'a') throw new Error('HTTP 500'); return 'https://invl.me/b'; });
    assert.deepEqual(r.made, ['b']);
    assert.deepEqual(r.failed, [{ id: 'a', why: 'HTTP 500' }]);
});

test('redo replaces existing links too', async () => {
    const doc = { picks: [pick('a', 'https://invl.me/old')] };
    const r = await addDeeplinks(doc, async () => 'https://invl.me/new', { redo: true });
    assert.deepEqual(r.made, ['a']);
    assert.equal(doc.picks[0].deeplink, 'https://invl.me/new');
});

test('stops at the limit so a run never uses many of the 1,000 links a month', async () => {
    const doc = { picks: Array.from({ length: 60 }, (_, i) => pick(String(i))) };
    const r = await addDeeplinks(doc, async (p) => `https://invl.me/${p.id}`, { limit: 50 });
    assert.equal(r.made.length, 50);
    assert.equal(r.skipped, 10);
});

test('makeDeeplink sends the pick id as a sub id', async () => {
    const { makeDeeplink } = await import('./involve.mjs');
    let sent;
    const fetchImpl = async (url, init) => { sent = Object.fromEntries(init.body); return new Response(JSON.stringify({ status: 'success', data: { tracking_link: 'https://invl.me/z' } })); };
    const link = await makeDeeplink({ token: 't', offerId: 5032, url: 'https://shopee.com.my/product/1/2', fetchImpl, subIds: { aff_sub: 'siswaspec', aff_sub2: 'sp-1-2-3' } });
    assert.equal(link, 'https://invl.me/z');
    assert.equal(sent.aff_sub, 'siswaspec');
    assert.equal(sent.aff_sub2, 'sp-1-2-3');
    assert.equal(sent.offer_id, '5032');
});

test('run() reads the picks file, links the empty ones and writes it back', async () => {
    const { run } = await import('./shopee-deeplinks.mjs');
    const fs = await import('node:fs/promises');
    const os = await import('node:os');
    const path = await import('node:path');
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sp-'));
    const file = path.join(dir, 'picks.json');
    await fs.writeFile(file, JSON.stringify({ note: 'n', updated: '2026-12-11', picks: [pick('a'), pick('b', 'https://invl.me/b')] }, null, 2) + '\n');
    const fetchImpl = async (url, init) => {
        const p = Object.fromEntries(init.body);
        if (url.endsWith('/authenticate')) return new Response(JSON.stringify({ status: 'success', data: { token: 'T' } }));
        if (url.endsWith('/offers/all')) return new Response(JSON.stringify({ status: 'success', data: { data: [{ offer_id: 5032, offer_name: 'Shopee MY - CPS' }] } }));
        return new Response(JSON.stringify({ status: 'success', data: { tracking_link: `https://invl.me/${p.aff_sub2}` } }));
    };
    const r = await run({ file, key: 'k', secret: 's', fetchImpl });
    assert.deepEqual(r.made, ['a']);
    const saved = JSON.parse(await fs.readFile(file, 'utf8'));
    assert.equal(saved.picks[0].deeplink, 'https://invl.me/a');
    assert.equal(saved.picks[1].deeplink, 'https://invl.me/b');
    assert.equal(saved.updated, '2026-12-11');
});

test('run() does not log in or write when every pick has a link', async () => {
    const { run } = await import('./shopee-deeplinks.mjs');
    const fs = await import('node:fs/promises');
    const os = await import('node:os');
    const path = await import('node:path');
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'sp-'));
    const file = path.join(dir, 'picks.json');
    const text = JSON.stringify({ picks: [pick('a', 'https://invl.me/a')] }, null, 4);
    await fs.writeFile(file, text);
    let calls = 0;
    const r = await run({ file, key: 'k', secret: 's', fetchImpl: async () => { calls++; throw new Error('no'); } });
    assert.equal(calls, 0);
    assert.deepEqual(r.made, []);
    assert.equal(await fs.readFile(file, 'utf8'), text);
});
