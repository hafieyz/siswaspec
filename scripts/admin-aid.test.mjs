// The rules of the laptop aid form in admin (admin-aid.js). The API has the same
// ones (aid_rules.py): here they only say sooner what is wrong, and beside its box.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const window = {};
vm.runInNewContext(readFileSync(new URL('../admin-aid.js', import.meta.url), 'utf8'), { window, Intl, Date, URL });
const { official, wrong, payload, changed } = window.AdminAid;
const plain = value => JSON.parse(JSON.stringify(value));

const TODAY = '2027-01-01';
const GOOD = { place: 'Sabah', uni: '', ms: 'Laptop Siswa', en: 'Student laptop', giver: 'Yayasan Contoh', gives: 'voucher', amount: '3,000', who: ['native', 'b40'], nms: 'Satu sekeluarga', nen: 'One per family', opens: '2027-01-05', closes: '2027-02-28', url: 'https://contoh.gov.my/laptop' };
const faults = more => plain(wrong({ ...GOOD, ...more }, TODAY));

test('official: only a .gov.my or .edu.my address', () => {
  for (const url of ['https://contoh.gov.my/a', 'https://www.contoh.edu.my', 'https://a.b.GOV.MY/x?y']) assert.equal(official(url), true, url);
  for (const url of ['https://contoh.com.my', 'https://gov.my.contoh.com/a', 'https://contohgov.my', 'https://contoh.com/gov.my', 'https://contoh.com?x=.gov.my', 'contoh.gov.my', '']) assert.equal(official(url), false, url);
});

test('a full form is right, and so is one with only what is needed', () => {
  assert.deepEqual(faults(), {});
  assert.deepEqual(faults({ en: '', amount: '', who: [], nms: '', nen: '', opens: '' }), {});
  assert.deepEqual(faults({ closes: '' }), {});
});

test('each box says what is missing', () => {
  assert.deepEqual(Object.keys(faults({ place: '', ms: '', giver: '', url: '' })).sort(), ['giver', 'ms', 'place', 'url']);
  assert.ok(faults({ place: 'uni' }).uni);
  assert.ok(faults({ nms: '' }).nms);
});

test('dates: at least one, in order, and a likely year', () => {
  assert.ok(faults({ opens: '', closes: '' }).opens);
  assert.ok(faults({ closes: '2027-01-04' }).closes);
  assert.deepEqual(faults({ closes: '2027-01-05' }), {});
  assert.ok(faults({ closes: '2072-02-28' }).closes);
  assert.ok(faults({ opens: '0027-01-05' }).opens);
});

test('the amount is whole ringgit', () => {
  for (const amount of ['3000', 'RM3,000', 'rm 3 000', '1', '50000']) assert.deepEqual(faults({ amount }), {}, amount);
  for (const amount of ['3000.50', '0', '50001', 'RM', 'tiga ribu', '-5']) assert.ok(faults({ amount }).amount, amount);
});

test('the address starts with https://', () => {
  for (const url of ['http://contoh.gov.my', 'contoh.gov.my', 'https://contoh', 'https://contoh.gov.my/a b', 'javascript:alert(1)']) assert.ok(faults({ url }).url, url);
});

test('what is sent', () => {
  assert.deepEqual(plain(payload(GOOD)), { place: 'Sabah', uni: '', name: { ms: 'Laptop Siswa', en: 'Student laptop' }, giver: 'Yayasan Contoh', gives: 'voucher', amount: 3000, who: ['native', 'b40'], note: { ms: 'Satu sekeluarga', en: 'One per family' }, opens: '2027-01-05', closes: '2027-02-28', url: 'https://contoh.gov.my/laptop' });
  // A condition that needs a state does not go with the whole country, and a university only with "One university".
  const all = plain(payload({ ...GOOD, place: 'all', uni: 'Left over', amount: '', opens: '' }));
  assert.deepEqual([all.uni, all.who, all.amount, all.opens], ['', ['b40'], null, null]);
  assert.equal(payload({ ...GOOD, place: 'uni', uni: 'Universiti Contoh' }).uni, 'Universiti Contoh');
});

test('a change in a few words', () => {
  assert.equal(changed({ closes: '2027-03-01' }), 'New closing date');
  assert.equal(changed({ opens: '2027-03-01' }), 'New opening date');
  assert.equal(changed({ opens: '2027-03-01', closes: null }), 'New dates');
  assert.equal(changed({ amount: 2000 }), 'New amount');
  assert.equal(changed({ url: 'https://a.gov.my' }), 'New address');
  assert.equal(changed({ amount: 2000, closes: null, who: [] }), '3 things changed');
});
