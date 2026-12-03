// node --test .github/scripts/check-models.test.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { checkModels } from './check-models.mjs';

const ok = {
    generated_at: '2026-12-03T22:30:00+00:00',
    models: [{ id: 'm-1:2', name: 'ASUS Vivobook 14 i5 16GB 512GB', priceRm: 2499, url: 'https://shopee.com.my/x' }],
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
            { id: '', name: 'x', priceRm: 1 },                    // empty id
            { id: 'a', name: '  ', priceRm: 1 },                  // blank name
            { id: 'b', name: 'x', priceRm: 0 },                   // zero price
            { id: 'c', name: 'x', priceRm: '2499' },              // price as string
            { id: 'd', name: 'x', priceRm: 1, url: 'http://x' },  // not https
            'not an object',
        ],
    };
    const p = checkModels(bad);
    assert.equal(p.length, 7, p.join('\n'));
    assert.ok(p.some(x => x.includes('duplicate')));
});
