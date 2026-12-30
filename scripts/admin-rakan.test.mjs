// The Rakan tab's rules that need no page (admin-rakan.js): opening hours,
// map positions, the shop already in our list, room near a campus, messages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const sandbox = { window: {}, URL, Intl, Date };
vm.runInNewContext(read('shop-info.js'), sandbox);
vm.runInNewContext(read('rakan-common.js'), sandbox);
vm.runInNewContext(read('admin-ssm.js'), sandbox);
vm.runInNewContext(read('admin-rakan.js'), sandbox);
const R = sandbox.window.RakanAdmin;
const S = sandbox.window.RakanSsmAdmin;
const C = sandbox.window.RakanCommon;
const plain = (v) => JSON.parse(JSON.stringify(v));
const { campuses } = JSON.parse(read('data/campuses.json'));

test('opening hours go to the week form and back unchanged', () => {
  for (const raw of ['Mo-Sa 10:00-19:00; Su off', 'Mo-Su 11:00-21:00', 'Mo-Fr 09:00-18:00; Sa 10:00-14:00; Su off', 'Mo off; Tu-Su 10:00-20:00', 'Mo 10:00-18:00; Tu off; We-Su 10:00-18:00']) {
    assert.equal(R.hoursFrom(R.week(raw)), raw);
    assert.ok(sandbox.window.ShopInfo.hoursText(raw, 'ms'), raw + ' is readable on the student page');
  }
  assert.equal(R.hoursFrom(R.week('We-Mo 11:00-20:00')), 'Mo 11:00-20:00; Tu off; We-Su 11:00-20:00');
});

test('a login link opens with its code, however WhatsApp ends it', () => {
  for (const code of ['a'.repeat(30) + '-', 'b'.repeat(30) + '_', 'c'.repeat(43)]) {
    const url = new URL(C.loginLink(code));
    assert.equal(url.pathname, '/rakan');
    assert.equal(url.search, '', 'the code never reaches a server log');
    assert.match(url.href, /[a-z]$/, 'nothing at the end that WhatsApp leaves out');
    assert.equal(C.codeFrom(url.hash), code);
    assert.equal(C.codeFrom('#' + code), code);
  }
  for (const other of ['', '#', '#english', '#<script>', '#' + 'a'.repeat(200)]) assert.equal(C.codeFrom(other), null, other);
});

test('a week with no open day has no hours', () => {
  assert.equal(R.week(null).filter((d) => d.open).length, 0);
  assert.equal(R.hoursFrom(R.week(null)), null);
});

test('a map position is read from numbers and full Google Maps links', () => {
  const at = { lat: 3.1276, lon: 101.7374 };
  for (const text of ['3.1276, 101.7374', '(3.1276,101.7374)', 'https://www.google.com/maps/place/X/@3.1,101.7,17z/data=!3d3.1276!4d101.7374', 'https://www.google.com/maps/@3.1276,101.7374,17z', 'https://maps.google.com/?q=3.1276,101.7374']) assert.deepEqual(plain(R.position(text)), at, text);
  for (const text of ['', '12, Jalan Contoh', 'https://maps.app.goo.gl/abc', '101.7374, 3.1276', '51.5, -0.12']) assert.equal(R.position(text), null, text);
});

test('what is wrong with a position is said, and swapped numbers can be put right', () => {
  assert.equal(R.wrongSpot('3.1276, 101.7374'), null);
  assert.equal(R.wrongSpot('').text, 'Choose the position on the map, or paste the two numbers.');
  assert.match(R.wrongSpot('8.426036, 14.312378').text, /outside Malaysia/);
  assert.equal(R.wrongSpot('8.426036, 14.312378').swap, undefined);
  assert.equal(R.wrongSpot('100.5349, 5.5185').swap, '5.5185, 100.5349');
  assert.match(R.wrongSpot('https://maps.app.goo.gl/abc').text, /short link/);
  assert.match(R.wrongSpot('Jalan Contoh').text, /No position found/);
});

test('shops already listed near a new one: the same name first, then the nearest, within 1 km', () => {
  const at = { lat: 3.1276, lon: 101.7374 };
  const near = (id, name, up) => ({ id, name, lat: at.lat + up / 111.2, lon: at.lon });
  const shops = [near('a', 'Klinik PC', 0.2), near('b', 'Bintang Komputer', 0.9), near('c', 'Jauh', 1.2), near('d', 'Diambil', 0.1)];
  assert.equal(R.nearby('Kedai Bintang', at, shops, ['d']).map(s => s.shop.id).join(), 'b,a');
  assert.equal(R.nearby('Kedai Bintang', null, shops, []).length, 0);
});

test('only Google Maps links are opened as given; anything else is searched for', () => {
  assert.equal(R.mapUrl('https://maps.app.goo.gl/abc'), 'https://maps.app.goo.gl/abc');
  assert.equal(R.mapUrl('https://www.google.com/maps/place/X'), 'https://www.google.com/maps/place/X');
  for (const bad of ['javascript:alert(1)', 'https://evil.example/maps', 'https://www.google.com.evil.example/maps', 'https://www.google.com/url?q=https://evil.example', 'http://maps.app.goo.gl/abc', '12, Jalan A & B']) {
    assert.equal(R.mapUrl(bad), 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(bad));
  }
});

test('a shop already in our list is suggested by name and distance', () => {
  const shops = [
    { id: 'a', name: 'Bintang Komputer', lat: 3.1277, lon: 101.7375 }, { id: 'b', name: 'Laptop Jaya', lat: 3.1300, lon: 101.7374 },
    { id: 'c', name: 'Bintang Laptop Centre', lat: 1.5, lon: 103.7 }, { id: 'd', name: 'Next Door IT', lat: 3.12765, lon: 101.7374 }];
  const at = { lat: 3.1276, lon: 101.7374 };
  assert.deepEqual(plain(R.similar('Kedai Komputer Bintang', at, shops, []).map((s) => [s.shop.id, s.same])), [['a', true], ['d', false]]);
  assert.deepEqual(plain(R.similar('Kedai Komputer Bintang', null, shops, []).map((s) => s.shop.id)), ['a', 'c']);
  assert.deepEqual(plain(R.similar('Kedai Komputer Bintang', at, shops, ['a']).map((s) => s.shop.id)), ['d'], 'a listing another partner has is left out');
  assert.deepEqual(plain(R.similar('Kedai Komputer', null, shops, [])), [], 'words every shop uses match nothing');
});

test('room near a campus: five drafts or live partners fill it', () => {
  const at = { lat: 3.1276, lon: 101.7374 };
  const p = (state, id) => ({ id, state, lat: 3.13, lon: 101.74 });
  const four = ['draft', 'live', 'live', 'draft'].map((s, i) => p(s, 'p' + i));
  const some = R.room(at, [...four, p('ended', 'x'), p('stopped', 'y')], campuses);
  assert.equal(some.nearest.id, 'uptm');
  assert.equal(some.used, 4);
  assert.equal(some.full, null);
  assert.equal(R.room(at, [...four, p('live', 'z')], campuses).full.id !== undefined, true);
  const far = R.room({ lat: 5.9, lon: 116.1 }, four, campuses.filter((c) => c.id === 'uptm'));
  assert.ok(far.km > 10 && far.full === null);
});

test('a shop without premises holds a place at the campuses it goes to, not near its area', () => {
  const at = { lat: 3.1276, lon: 101.7374 };
  const shop = (id, state = 'live') => ({ id, state, lat: 3.13, lon: 101.74 });
  const goes = (id, ...ids) => ({ id, state: 'live', lat: null, lon: null, reach: { ways: ['visit'], campuses: ids } });
  const partners = [shop('a'), shop('b'), shop('c', 'ended'), goes('d', 'uptm', 'ukm'), goes('e', 'usm')];
  assert.equal(R.room(at, partners, campuses).used, 3);
  const seats = plain(R.seats(['ukm', 'uptm'], partners, campuses).map((s) => [s.campus.id, s.used, s.full]));
  assert.deepEqual(seats, [['ukm', 1, false], ['uptm', 3, false]]);
  assert.deepEqual(plain(R.seats(['uptm'], partners, campuses, 'd').map((s) => s.used)), [2], 'the shop itself is not counted');
  assert.equal(R.seats(['uptm'], [...partners, shop('f'), shop('g')], campuses)[0].full, true);
  assert.deepEqual(plain(R.seats(['gone'], partners, campuses)), [], 'a campus we do not have is left out');
});

test('messages for a shop without premises name no shop address', () => {
  const app = { shopName: 'Servis A & B', contactPhone: '60123456789', reach: { ways: ['visit'], campuses: ['uptm'], other: null } };
  assert.match(R.message('address', app), /alamat SSM/);
  assert.doesNotMatch(R.message('address', app), /alamat kedai/);
  assert.match(R.message('waitlist', app), /kampus anda sudah penuh/);
  assert.match(R.message('waitlist', { ...app, reach: { ways: ['visit'], campuses: [], other: 'Kampus X' } }), /belum ada dalam senarai kami/);
  for (const kind of ['approved', 'link', 'number', 'published', 'changed', 'refused', 'info', 'waitlist', 'area', 'ssm', 'address', 'details'])
    assert.ok(!/undefined|\u2014|\u00b7/.test(R.message(kind, { ...app, link: 'x', reason: 'y' })), kind);
});

test('which numbers go along with a new login number', () => {
  const [WAS, NEXT, OWN, DESK] = ['60100000000', '60123456789', '60160000000', '60300000000'];
  const says = (card, over) => { const g = R.goesWith({ contactPhone: WAS, draft: card, live: null, ...over }, NEXT); return [g.first, g.rest, g.chat]; };
  const card = (whatsapp, phone = null) => ({ whatsapp, phone });
  assert.deepEqual(says(card(WAS)), ['Login and card change.', '', true]);
  assert.deepEqual(says(card(WAS, WAS)), ['Login and card change.', 'WhatsApp and Call use the new number.', true]);
  assert.deepEqual(says(card(WAS, DESK)), ['Login and card change.', 'The Call button keeps 03-0000 0000.', true]);
  assert.deepEqual(says(card(OWN)), ['Only the login changes.', 'The card keeps 016-000 0000.', false]);
  assert.deepEqual(says(card(OWN, WAS)), ['Login and Call button change.', 'The card keeps 016-000 0000.', false]);
  assert.deepEqual(says(card(NEXT)), ['Only the login changes.', 'The card already shows this number.', false]);
  // A card that is not finished may have no WhatsApp number.
  assert.deepEqual(says(card(null)), ['Only the login changes.', 'The card has no WhatsApp number yet.', false]);
  // The live card is the one students see. The draft may have the next number.
  assert.deepEqual(says(card(OWN), { live: card(WAS) }), ['Login and card change.', '', true]);
});

test('the message about a new number says how to log in, and the card only when it changed', () => {
  const app = { shopName: 'Kedai A & B', contactPhone: '60123456789' };
  const text = 'Hai, nombor WhatsApp untuk Kedai A & B di SiswaSpecs sudah ditukar. Mulai sekarang, log masuk di siswaspecs.com/rakan dengan nombor ini. Kata laluan anda tetap sama.';
  assert.equal(R.message('number', app), text);
  assert.equal(R.message('number', { ...app, card: true }), text + ' Kad anda juga guna nombor ini.');
});

test('messages about the SSM certificate', () => {
  const shop = { name: 'Kedai A & B', expiresOn: '2026-12-24' };
  for (const kind of ['first', 'back', 'live', 'ask', 'late', 'no']) {
    const text = S.message(kind, { ...shop, reason: 'ic' });
    assert.ok(/^Hai/.test(text) && text.includes('Kedai A & B') && text.includes('siswaspecs.com/rakan') && !/undefined|—|·/.test(text), kind);
    if (kind !== 'late' && kind !== 'no') assert.match(text, /Hantar helaian sijil sahaja\./, kind);
  }
  assert.match(S.message('late', shop), /luput pada 24 Disember 2026\. Kad anda masih dipaparkan/);
  // The shop reads the same reason in the message and on its page.
  const page = read('rakan-ssm.js');
  for (const [key, [, words]] of Object.entries(S.WHY)) {
    assert.ok(page.includes(words), key);
    assert.ok(S.message('no', { ...shop, reason: key }).includes(words), key);
  }
});

test('which message fits', () => {
  const shop = (state, certificate, more) => ({ state, certificate: { state: certificate.due, reason: null, ...certificate }, ...more });
  const fits = (...args) => S.letter(shop(...args));
  assert.equal(fits('draft', { due: 'none' }), 'first');
  assert.equal(fits('draft', { due: 'expired' }, { startsOn: '2026-10-01' }), 'back', 'taken off the site before');
  assert.equal(fits('live', { due: 'none' }), 'live', 'a shop that was here before we asked');
  assert.equal(fits('live', { due: 'expired' }), 'late');
  assert.equal(fits('live', { due: 'asked' }), 'ask');
  assert.equal(fits('live', { due: 'soon' }), 'ask');
  assert.equal(fits('live', { due: 'valid', state: 'rejected', reason: 'blurry' }), 'no');
  assert.equal(fits('live', { due: 'none', state: 'rejected', reason: 'unchecked' }), 'live', 'we were late, so there is no reason to give');
});

test('every message is in Malay, names the shop and keeps passwords out', () => {
  const app = { shopName: 'Kedai A & B', contactPhone: '60123456789', link: C.loginLink('a'.repeat(30) + '-'), reason: 'Harga tersilap.' };
  for (const kind of ['approved', 'link', 'number', 'published', 'changed', 'refused', 'info', 'waitlist', 'area', 'ssm', 'address', 'details']) {
    const text = R.message(kind, app);
    assert.ok(text.includes('Kedai A & B') && /^Hai/.test(text), kind);
    assert.ok(!/undefined|—|·/.test(text), kind);
    assert.equal(text.includes('#'), kind === 'approved' || kind === 'link', kind);
    assert.equal(new URL(R.whatsapp(app.contactPhone, text)).searchParams.get('text'), text);
  }
  assert.equal(R.phone('60123456789'), '012-345 6789');
  assert.equal(R.phone('601123456789'), '011-2345 6789');
  assert.equal(R.phone('60391234567'), '03-9123 4567');
});

test('months are added without running past the end of a month', () => {
  assert.equal(R.addMonths('2027-01-31', 1), '2027-02-28');
  assert.equal(R.addMonths('2026-12-24', 1), '2027-01-24');
  assert.equal(R.addMonths('2028-02-29', 12), '2029-02-28');
  assert.equal(R.addMonths('2026-08-31', 4), '2026-12-31');
});

test('the bar shows how much of the period is left', () => {
  assert.equal(R.left('2026-12-01', '2027-03-01', '2026-12-24'), 74);
  assert.equal(R.left('2026-12-01', '2026-12-20', '2026-12-24'), 0);
  assert.equal(R.left('2027-01-01', '2027-02-01', '2026-12-24'), 100);
  assert.equal(R.left('2027-01-01', '2027-01-01', '2027-01-01'), 0);
});

// docs/specs/shop-branches.md: a shop takes one place at a campus, however many
// of its branches are near. The API counts the same way.
test('a branch takes a place only at a campus where its shop has none', () => {
  const uptm = { lat: 3.1276, lon: 101.7374 }, ukm = { lat: 2.9241, lon: 101.781 };
  const p = (id, at, ...branches) => ({ id, state: 'live', ...at, branches });
  const b = (id, at, live = true) => ({ id, live: live ? at : null, draft: at });
  const two = p('a', uptm, b('br-1', ukm));
  const others = ['b', 'c', 'd', 'e'].map((id) => p(id, ukm));
  assert.equal(R.room(ukm, [two], campuses).used, 1, 'its branch counts at the other campus');
  assert.equal(R.room(ukm, [p('a', uptm, b('br-1', ukm, false))], campuses).used, 0, 'not while it waits');
  assert.equal(R.room(uptm, [p('a', uptm, b('br-1', uptm))], campuses).used, 1, 'two places near one campus count once');
  const look = (shop, branch, all) => { const r = R.branchRoom(shop, branch, ukm, all, campuses); return [r.nearest.id, r.used, r.has, r.full && r.full.id]; };
  const one = p('a', uptm, b('br-1', ukm, false));
  assert.deepEqual(plain(look(one, one.branches[0], [one, ...others])), ['ukm', 4, false, null], 'the fifth place is free');
  assert.deepEqual(plain(look(one, one.branches[0], [one, ...others, p('f', uptm, b('br-9', ukm))])), ['ukm', 5, false, 'ukm'], 'the sixth is not');
  assert.deepEqual(plain(look(two, two.branches[0], [two, ...others])), ['ukm', 4, false, null], 'the branch itself is not counted twice');
  const three = p('a', uptm, b('br-1', ukm), b('br-2', ukm, false));
  assert.deepEqual(plain(look(three, three.branches[1], [three, ...others])), ['ukm', 5, true, null], 'a second one there takes no more');
});

test('the messages about branches', () => {
  const app = { shopName: 'Kedai Contoh', area: 'Kajang', reason: 'Foto kabur.', branchOf: 'Kedai Utama' };
  const say = (kind, over) => R.message(kind, { ...app, ...over });
  assert.match(say('branch'), /Nombor SSM ini sama dengan Kedai Utama, yang sudah menjadi rakan\. .* siswaspecs\.com\/rakan, kemudian tekan Tambah cawangan\.$/);
  assert.match(say('branchLive'), /cawangan Kajang untuk Kedai Contoh sudah kami semak dan kini dipaparkan/);
  assert.match(say('branchChanged'), /perubahan cawangan Kajang untuk Kedai Contoh .*sudah diluluskan/);
  assert.match(say('branchNo'), /cawangan Kajang untuk Kedai Contoh\. Ada perkara yang perlu dibetulkan: Foto kabur\./);
  for (const kind of ['branch', 'branchLive', 'branchChanged', 'branchNo']) assert.ok(!/undefined|null|—|·/.test(say(kind, { branchOf: null })), kind);
});
