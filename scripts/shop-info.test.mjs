// Kedai berdekatan (rakan shops, step 1): plain opening hours, call and
// directions links, and the data behind them. shop-info.js is run the way the
// browser loads it (a classic script on a window).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const sandbox = { window: {} };
vm.runInNewContext(read('shop-info.js'), sandbox);
const S = sandbox.window.ShopInfo;
const { shops } = JSON.parse(read('data/shops.json'));
const { campuses } = JSON.parse(read('data/campuses.json'));

test('opening hours read as plain Malay and English', () => {
  const cases = [
    ['Mo-Su 11:00-21:00', 'Setiap hari, 11:00 pagi hingga 9:00 malam', 'Every day, 11:00 am to 9:00 pm'],
    ['We-Mo 11:00-20:00', 'Rabu hingga Isnin, 11:00 pagi hingga 8:00 malam', 'Wednesday to Monday, 11:00 am to 8:00 pm'],
    ['Mo-Sa 12:00-18:30', 'Isnin hingga Sabtu, 12:00 tengah hari hingga 6:30 petang', 'Monday to Saturday, 12:00 pm to 6:30 pm'],
    ['Mo-Fr 09:00-18:00; Sa 09:00-13:00; Su off; PH off',
      'Isnin hingga Jumaat, 9:00 pagi hingga 6:00 petang. Sabtu, 9:00 pagi hingga 1:00 petang. Tutup Ahad dan cuti umum.',
      'Monday to Friday, 9:00 am to 6:00 pm. Saturday, 9:00 am to 1:00 pm. Closed Sunday and public holidays.'],
    ['Mo-Fr 08:30-20:00; Sa,Su 08:00-15:00; PH off',
      'Isnin hingga Jumaat, 8:30 pagi hingga 8:00 malam. Sabtu dan Ahad, 8:00 pagi hingga 3:00 petang. Tutup cuti umum.',
      'Monday to Friday, 8:30 am to 8:00 pm. Saturday and Sunday, 8:00 am to 3:00 pm. Closed public holidays.'],
  ];
  for (const [raw, ms, en] of cases) {
    assert.equal(S.hoursText(raw, 'ms'), ms);
    assert.equal(S.hoursText(raw, 'en'), en);
  }
});

test('hours that make no sense are left out, never guessed', () => {
  for (const raw of [null, undefined, '', 'Sa-Th 10:00-06:30', '24/7', 'Mo-Xx 10:00-12:00', 'Mo 25:00-26:00', 'Mo-Fr', 'by appointment', 'Mo-Fr 09:00-18:00; ask'])
    assert.equal(S.hoursText(raw, 'ms'), '', String(raw));
});

test('no raw day code from the shop list reaches the page', () => {
  const shown = shops.filter((s) => s.hours).map((s) => S.hoursText(s.hours, 'en'));
  assert.equal(shown.filter(Boolean).length, shown.length - 1); // one shop's hours are wrong
  for (const t of shown) assert.doesNotMatch(t, /\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b|;/);
});

test('open or closed now, in Malaysian time, and what comes next', () => {
  // 2026-12-28 is a Monday. Times are Malaysian.
  const at = (day, time) => Date.parse(`2026-12-${day}T${time}:00+08:00`);
  const DAILY = 'Mo-Su 10:00-21:30', WEEK = 'Mo-Fr 09:00-18:00; Sa 09:00-13:00; Su off; PH off', BREAK = 'Fr 09:00-12:30; Fr 14:30-18:00';
  const cases = [
    [DAILY, at(28, '09:59'), 'Tutup sekarang, buka 10:00 pagi', 'Closed now, opens 10:00 am'],
    [DAILY, at(28, '10:00'), 'Buka sekarang, tutup 9:30 malam', 'Open now, closes 9:30 pm'],
    [DAILY, at(28, '21:29'), 'Buka sekarang, tutup 9:30 malam', 'Open now, closes 9:30 pm'],
    [DAILY, at(28, '21:30'), 'Tutup sekarang, buka esok 10:00 pagi', 'Closed now, opens tomorrow 10:00 am'],
    [DAILY, at(29, '00:10'), 'Tutup sekarang, buka 10:00 pagi', 'Closed now, opens 10:00 am'],
    [WEEK, at(26, '13:00'), 'Tutup sekarang, buka Isnin 9:00 pagi', 'Closed now, opens Monday 9:00 am'],
    [WEEK, at(27, '12:00'), 'Tutup sekarang, buka esok 9:00 pagi', 'Closed now, opens tomorrow 9:00 am'],
    ['We-Mo 11:00-20:00', at(28, '12:00'), 'Buka sekarang, tutup 8:00 malam', 'Open now, closes 8:00 pm'],
    ['We-Mo 11:00-20:00', at(29, '12:00'), 'Tutup sekarang, buka esok 11:00 pagi', 'Closed now, opens tomorrow 11:00 am'],
    ['Sa,Su 08:00-15:00', at(28, '12:00'), 'Tutup sekarang, buka Sabtu 8:00 pagi', 'Closed now, opens Saturday 8:00 am'],
    ['Mo 08:00-15:00', at(28, '16:00'), 'Tutup sekarang, buka Isnin 8:00 pagi', 'Closed now, opens Monday 8:00 am'],
    [BREAK, at(25, '13:00'), 'Tutup sekarang, buka 2:30 petang', 'Closed now, opens 2:30 pm'],
  ];
  for (const [raw, when, ms, en] of cases) {
    for (const [lang, want] of [['ms', ms], ['en', en]]) {
      const got = S.nowText(raw, lang, when);
      assert.equal(`${got.lead}, ${got.rest}`, want, raw);
      assert.equal(got.open, /^(Buka|Open)/.test(want));
    }
  }
  const no = (when, lang) => { const t = S.nowText(DAILY, lang, when, true); return `${t.lead}, ${t.rest}`; };
  assert.equal(no(at(28, '12:00'), 'ms'), 'Ada servis sekarang, hingga 9:30 malam');
  assert.equal(no(at(28, '22:00'), 'ms'), 'Tiada servis sekarang, mula esok 10:00 pagi');
  assert.equal(no(at(28, '12:00'), 'en'), 'Available now, until 9:30 pm');
  assert.equal(no(at(28, '22:00'), 'en'), 'Not available now, back tomorrow 10:00 am');
  for (const raw of [null, '', '24/7', 'Mo-Fr 09:00-18:00; ask', 'Sa-Th 10:00-06:30', 'Su off', 'PH 09:00-12:00'])
    assert.equal(S.nowText(raw, 'ms', at(28, '12:00')), null, String(raw));
});

test('phone links hold digits and one leading plus only', () => {
  assert.equal(S.telHref('+60 19 313 1562'), 'tel:+60193131562');
  assert.equal(S.telHref('07-2277340'), 'tel:072277340');
  for (const bad of [null, '', '12345', 'call us', '012 345 6789;ext=1', '+60+123456789']) assert.equal(S.telHref(bad), null, String(bad));
  for (const s of shops.filter((x) => x.phone)) assert.match(S.telHref(s.phone) || '', /^tel:\+?\d{8,13}$/, s.phone);
});

test('directions name the shop only', () => {
  assert.equal(S.directionsUrl({ lat: 3.1, lon: 101.7 }), 'https://www.google.com/maps/dir/?api=1&destination=3.1,101.7');
});

test('a shop without premises: the area is not an address, and the ways in one sentence', () => {
  assert.equal(S.around('Cheras, Kuala Lumpur', 'ms'), 'Sekitar Cheras, Kuala Lumpur');
  assert.equal(S.around('Cheras, Kuala Lumpur', 'en'), 'Around Cheras, Kuala Lumpur');
  const cases = [
    [['visit'], 'Datang ke tempat pelajar', 'Comes to you'],
    [['campus'], 'Jumpa di kampus', 'Meets on campus'],
    [['campus', 'visit'], 'Datang ke tempat pelajar atau jumpa di kampus', 'Comes to you or meets on campus'],
    [['visit', 'campus', 'post'], 'Datang ke tempat pelajar, jumpa di kampus atau terima laptop melalui pos', 'Comes to you, meets on campus or takes laptops by post'],
    [['visit', 'odd'], 'Datang ke tempat pelajar', 'Comes to you'],
  ];
  for (const [ways, ms, en] of cases) {
    assert.equal(S.waysText(ways, 'ms'), ms);
    assert.equal(S.waysText(ways, 'en'), en);
  }
});

test('the place is not said twice', () => {
  assert.equal(S.place({ city: 'Cheras', state: 'Kuala Lumpur' }), 'Cheras, Kuala Lumpur');
  assert.equal(S.place({ city: 'Kuala Lumpur', state: 'Kuala Lumpur' }), 'Kuala Lumpur');
  assert.equal(S.place({ city: null, state: 'Johor' }), 'Johor');
});

test('campuses: UPTM first, 21 of them, each inside Malaysia', () => {
  assert.equal(campuses[0].name, 'UPTM');
  assert.equal(campuses.length, 21);
  assert.equal(new Set(campuses.map((c) => c.id)).size, 21);
  const names = new Set(JSON.parse(read('data/universities.json')).universities.map((u) => u.short));
  for (const c of campuses) {
    assert.ok(names.has(c.name), c.name);
    assert.ok(c.label.startsWith(c.name + ', '), c.label);
    assert.ok(c.lat > 0.8 && c.lat < 7.4 && c.lon > 99.6 && c.lon < 119.3, c.name);
  }
});

test('shops checked against the state borders keep the right state', () => {
  const by = Object.fromEntries(shops.map((s) => [s.id, s.state]));
  const KL = ['o-n7099587385', 'o-n11363944998', 'o-n10186079825', 'o-n11968724691', 'o-n12724694209', 'o-n9457163699', 'o-n13011384364', 'o-n5269922664'];
  const PG = ['o-n6229039597', 'o-n12438047094', 'o-n6180580486', 'o-n9111141177', 'o-n6603111049', 'o-n6183208966', 'o-n6629373929', 'o-n10311491880', 'o-n13955485174', 'o-n6393449287', 'o-n7728491315'];
  for (const id of KL) assert.equal(by[id], 'Kuala Lumpur', id);
  for (const id of PG) assert.equal(by[id], 'Pulau Pinang', id);
  assert.equal(shops.length, 84);
});

test('every shop id fits the API route that counts its taps', () => {
  for (const s of shops) assert.match(s.id, /^[a-z0-9][a-z0-9-]{1,59}$/);
});

test("a partner's place is an area and a state in one line", () => {
  const split = (t) => ({ ...S.splitPlace(t) });
  assert.equal(S.STATES.length, 16);
  assert.deepEqual(split('Padang Serai, Kedah'), { area: 'Padang Serai', state: 'Kedah' });
  assert.deepEqual(split('Taman Contoh, Cheras , kuala lumpur'), { area: 'Taman Contoh, Cheras', state: 'Kuala Lumpur' });
  assert.deepEqual(split('Padang Serai'), { area: 'Padang Serai', state: '' });
  assert.deepEqual(split('Melaka'), { area: 'Melaka', state: 'Melaka' });
  assert.deepEqual(split(null), { area: '', state: '' });
  assert.equal(S.joinPlace('Cheras', 'Selangor'), 'Cheras, Selangor');
  assert.equal(S.joinPlace('Cheras, Kuala Lumpur', 'Selangor'), 'Cheras, Selangor');
  assert.equal(S.joinPlace('Melaka', 'Melaka'), 'Melaka');
  for (const s of shops) assert.ok(!s.state || S.STATES.includes(s.state), s.state);
});
