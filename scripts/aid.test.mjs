// What the laptop aid page says and in which order (aid.js, docs/specs/laptop-aid.md):
// the parts that need no page. The browser test is tests/browser/aid.cjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const window = {};
const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const box = vm.createContext({ window, Intl, Date, URL });
for (const name of ['aid-shapes.js', 'aid-icons.js', 'aid.js']) vm.runInContext(read(name), box);
const { WORDS, today, usable, facts } = window.LaptopAid;
const plain = value => JSON.parse(JSON.stringify(value));

const TODAY = '2027-01-01';
const ID = n => 'aid-' + String(n).padStart(12, '0');
const one = (n, place, more) => ({
  id: ID(n), place, uni: '', name: { ms: 'Laptop ' + n, en: 'Laptop aid ' + n }, giver: 'Yayasan Contoh', gives: 'voucher', amount: 3000, who: ['b40'],
  note: { ms: '', en: '' }, opens: '2026-12-20', closes: '2027-01-20', url: `https://contoh.gov.my/${n}`, checked: TODAY, linkBad: false, ...more
});
const on = (list, lang = 'ms', day = TODAY) => facts(list, { lang, day });
const ids = list => list.map(a => Number(a.id.slice(4)));

test('the day is the one in Malaysia', () => {
  assert.equal(today(new Date('2027-01-01T15:59:59Z')), '2027-01-01');
  assert.equal(today(new Date('2027-01-01T16:00:00Z')), '2027-01-02');
});

test('open, soon or shut comes from the dates; the first and the last day are open', () => {
  const state = (opens, closes) => on([]).state(one(1, 'Sabah', { opens, closes }));
  assert.equal(state('2027-01-02', null), 'soon');
  assert.equal(state('2027-01-01', null), 'open');
  assert.equal(state('2026-12-01', '2027-01-01'), 'open');
  assert.equal(state('2026-12-01', '2026-12-31'), 'shut');
  assert.equal(state(null, '2027-01-01'), 'open');
  assert.equal(state(null, '2026-12-31'), 'shut');
  assert.equal(state('2027-01-01', '2027-01-01'), 'open');
});

test('only aid the page can show safely is used', () => {
  const bad = [
    null, 'x', {}, one('1', 'Sabah', { id: '../admin' }), one(2, 'Atlantis'), one(3, 'Sabah', { url: 'http://contoh.gov.my' }), one(4, 'Sabah', { url: 'javascript:alert(1)' }),
    one(5, 'Sabah', { name: { en: 'No Malay' } }), one(6, 'Sabah', { opens: null, closes: null }), one(7, 'Sabah', { closes: 'esok' }), one(8, 'uni'), one(9, 'Sabah', { gives: 'loan' }), one(10, 'constructor'), one(11, 'Sabah', { url: 'https://' })
  ];
  assert.deepEqual(plain(usable([...bad, one(20, 'Sabah'), one(21, 'all', { opens: null }), one(22, 'uni', { uni: 'Universiti Contoh' })]).map(a => a.place)), ['Sabah', 'all', 'uni']);
  for (const list of [null, {}, 'x']) assert.deepEqual(plain(usable(list)), []);
  // A condition this page does not know yet is left out, not the whole aid.
  assert.deepEqual(plain(on([]).who(usable([one(30, 'Sabah', { who: ['native', 'new one', 'b40'] })])[0])), ['Anak negeri Sabah', 'Keluarga B40']);
});

const MANY = [
  one(1, 'Johor', { closes: null }), one(2, 'Sarawak', { closes: '2027-01-30' }), one(3, 'all', { closes: '2027-01-05' }), one(4, 'uni', { uni: 'Universiti Contoh', closes: '2027-01-10' }),
  one(5, 'Sabah', { opens: '2027-03-01', closes: null }), one(6, 'Sarawak', { opens: '2027-02-01', closes: '2027-02-20' }),
  one(7, 'Perak', { opens: '2026-01-01', closes: '2026-02-01' }), one(8, 'Sarawak', { opens: null, closes: '2026-11-01' })
];
const parts = home => { const p = on(MANY).parts(home); return plain([ids(p.open), ids(p.soon), ids(p.shut)]); };

test('before choosing: all aid, the one that closes first on top, no closing date last', () => {
  assert.deepEqual(parts(''), [[3, 4, 2, 1], [6, 5], [8, 7]]);
});

test('after choosing: that state first, then the whole country and the universities, no other state', () => {
  assert.deepEqual(parts('Sarawak'), [[2, 3, 4], [6], [8]]);
  assert.deepEqual(parts('Perlis'), [[3, 4], [], []]);
});

test('the map: the best there is in each state, and how long is left in the last week', () => {
  const f = on([...MANY, one(9, 'Kedah', { closes: '2027-01-08' }), one(10, 'Melaka', { closes: '2027-01-09' }), one(11, 'Selangor', { closes: TODAY }), one(12, 'Pahang', { closes: '2027-01-02' })]);
  assert.deepEqual(['Sarawak', 'Sabah', 'Perak', 'Perlis', 'Johor'].map(f.best), ['open', 'soon', 'shut', 'none', 'open']);
  assert.deepEqual(['Kedah', 'Melaka', 'Selangor', 'Pahang', 'Johor', 'Perlis'].map(f.soonest), ['7 hari lagi', '', 'Hari ini', 'Esok', '', '']);
});

test('dates in words', () => {
  const ms = on([]), en = on([], 'en'), a = more => one(1, 'Sabah', more);
  assert.equal(ms.end(a()), 'Tutup 20 Januari 2027');
  assert.equal(en.end(a()), 'Closes 20 January 2027');
  assert.equal(ms.end(a({ closes: TODAY })), 'Tutup hari ini');
  assert.equal(en.end(a({ closes: '2027-01-02' })), 'Closes tomorrow');
  assert.equal(ms.end(a({ closes: null })), 'Tarikh tutup belum diumumkan');
  // The tag on the card: days left, or days until it opens.
  assert.equal(ms.left(a()), '19 hari lagi');
  assert.equal(ms.left(a({ closes: null })), '');
  assert.equal(ms.left(a({ closes: '2027-01-02' })), ''); // the date beside it says so already
  assert.equal(en.left(a({ opens: '2027-01-02' })), 'Opens tomorrow');
  assert.equal(en.left(a({ opens: '2027-01-05' })), 'Opens in 4 days');
  // Closed ones; the opening day is not always known.
  assert.equal(ms.last(a({ opens: '2026-01-05', closes: '2026-02-01' })), 'Kali terakhir dibuka 5 Januari 2026 hingga 1 Februari 2026');
  assert.equal(en.last(a({ opens: null, closes: '2026-02-01' })), 'Closed 1 February 2026');
});

test('how far along: between the opening and the closing day', () => {
  const f = on([]), bar = (opens, closes) => f.passed(one(1, 'Sabah', { opens, closes }));
  assert.equal(bar('2026-12-22', '2027-01-11'), 0.5);
  assert.equal(bar(TODAY, TODAY), 1);
  assert.equal(bar('2026-12-01', TODAY), 1);
  assert.equal(bar(null, '2027-01-11'), null);
  assert.equal(bar('2026-12-22', null), null);
});

test('not checked for more than 14 days, and still open', () => {
  const f = on([]), stale = more => f.stale(one(1, 'Sabah', more));
  assert.equal(stale({ checked: '2026-12-18' }), false);
  assert.equal(stale({ checked: '2026-12-17' }), true);
  assert.equal(stale({ checked: '2026-12-01', opens: '2027-02-01', closes: null }), false);
  assert.equal(stale({ checked: '2026-12-01', closes: '2026-12-30' }), false);
});

test('what is given and for whom', () => {
  const ms = on([]), en = on([], 'en');
  assert.equal(ms.gives(one(1, 'Sabah', { gives: 'laptop', amount: 2000 })), 'Laptop bernilai RM2,000');
  assert.equal(ms.gives(one(1, 'Sabah')), 'Baucar RM3,000');
  assert.equal(en.gives(one(1, 'Sabah', { gives: 'laptop', amount: null })), 'A laptop');
  assert.equal(en.gives(one(1, 'Sabah', { gives: 'money' })), 'RM3,000 for a laptop');
  assert.equal(en.gives(one(1, 'Sabah', { gives: 'money', amount: null })), 'Money for a laptop');
  assert.equal(ms.where(one(1, 'all')), 'Seluruh Malaysia');
  assert.equal(ms.where(one(1, 'uni', { uni: 'Universiti Contoh' })), 'Pelajar Universiti Contoh sahaja');
  assert.deepEqual(plain(en.who(one(1, 'Sabah', { who: ['native', 'year1'] }))), ['From Sabah', 'First year']);
});

test('what the mascot says', () => {
  const ms = on(MANY), en = on(MANY, 'en');
  assert.equal(ms.say(''), 'Anda dari negeri mana? 4 bantuan sedang dibuka.');
  assert.equal(on([MANY[1]], 'en').say(''), 'Where are you from? 1 is open now.');
  assert.equal(on([]).say(''), 'Anda dari negeri mana? Belum ada yang dibuka sekarang.');
  assert.equal(ms.say('Sarawak'), 'Sarawak ada 1 bantuan sekarang. Tinggal 29 hari!');
  assert.equal(ms.say('Johor'), 'Johor ada 1 bantuan sekarang.'); // no closing date
  assert.equal(ms.say('Sabah'), 'Bantuan Sabah dibuka dalam 59 hari.');
  assert.equal(ms.say('Perak'), 'Bantuan Perak sudah tutup. Kali terakhir dibuka Januari 2026.');
  assert.equal(ms.say('Perlis'), 'Belum jumpa bantuan di Perlis. Cuba bantuan seluruh Malaysia.');
  assert.equal(en.say('Perlis'), 'None found in Perlis yet. Try the ones for all of Malaysia.');
  // Nothing for the whole country either: he does not send anyone there.
  assert.equal(on([MANY[1]]).say('Perlis'), 'Belum jumpa bantuan di Perlis. Cuba lagi nanti.');
  const last = (closes, lang) => on([one(1, 'Kedah', { closes })], lang).say('Kedah');
  assert.equal(last(TODAY), 'Kedah ada 1 bantuan sekarang. Hari terakhir!');
  assert.equal(last('2027-01-02', 'en'), '1 open now in Kedah. Last day is tomorrow!');
  assert.equal(on([one(1, 'Kedah', { opens: '2027-01-02' })], 'en').say('Kedah'), 'Aid in Kedah opens tomorrow.');
  // Of two, the nearest one, whatever the order of the list.
  assert.equal(on([one(1, 'Kedah', { opens: '2027-04-01', closes: null }), one(2, 'Kedah', { opens: '2027-01-11', closes: null })]).say('Kedah'), 'Bantuan Kedah dibuka dalam 10 hari.');
  // The opening day of a closed one is not always known.
  assert.equal(on([one(1, 'Kedah', { opens: null, closes: '2026-02-01' }), one(2, 'Kedah', { opens: '2025-01-01', closes: '2025-02-01' })]).say('Kedah'), 'Bantuan Kedah sudah tutup. Kali terakhir dibuka Februari 2026.');
});

test('the WhatsApp text: the aid and our page, nothing about the one who shares', () => {
  const a = one(1, 'Sabah', { closes: '2027-01-20' });
  assert.equal(on([]).share(a), 'Laptop 1 (Sabah): Baucar RM3,000. Tutup 20 Januari 2027.\nMohon di laman rasmi: https://contoh.gov.my/1\nLagi bantuan laptop: https://siswaspecs.com/#/bantuan');
  assert.equal(on([], 'en').share({ ...a, opens: '2027-01-10' }), 'Laptop aid 1 (Sabah): Voucher RM3,000. Opens 10 January 2027.\nOfficial page: https://contoh.gov.my/1\nMore laptop aid: https://siswaspecs.com/en/#/bantuan');
  // "Closes tomorrow" would be wrong by the time it is read.
  assert.match(on([]).share({ ...a, closes: '2027-01-02' }), /Tutup 2 Januari 2027/);
  // An address that does not work is not passed on.
  assert.doesNotMatch(on([]).share({ ...a, linkBad: true }), /contoh\.gov\.my/);
});

test('both languages have the same words, and follow the writing rules', () => {
  const keys = (o, at = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [at + k] : keys(v, at + k + '.')));
  const at = (o, path) => path.split('.').reduce((x, k) => x[k], o);
  assert.deepEqual(keys(plain(WORDS.ms)).sort(), keys(plain(WORDS.en)).sort());
  for (const key of keys(plain(WORDS.ms))) {
    const [ms, en] = [at(WORDS.ms, key), at(WORDS.en, key)], holes = s => [...new Set(s.match(/\{\w+\}/g) || [])].sort().join();
    assert.equal(holes(ms), holes(en), key);
    for (const text of [ms, en]) assert.doesNotMatch(text, /[–—]| · |tiada bantuan/i, key);
  }
});

test('every state has a shape and its own picture', () => {
  const shops = { window: {} };
  vm.runInNewContext(read('shop-info.js'), { ...shops, Intl, Date });
  const states = plain(shops.window.ShopInfo.STATES);
  assert.equal(states.length, 16);
  assert.deepEqual(Object.keys(window.AidShapes).sort(), [...states].sort());
  assert.deepEqual(plain(window.AidIcon.names).sort(), [...states, 'all', 'uni'].sort());
});
