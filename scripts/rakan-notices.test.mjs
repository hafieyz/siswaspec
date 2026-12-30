// The words of a partner shop's notices (rakan-notices.js), for every kind the
// API sends (rakan_notices.py in siswaspec-api).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const sandbox = { window: {}, Intl, Date };
vm.runInNewContext(read('shop-info.js'), sandbox); // splits "Kajang, Selangor"
vm.runInNewContext(read('rakan-notices.js'), sandbox);
const N = sandbox.window.RakanNotices;
const REASONS = { ms: { blurry: 'Gambar kabur.', other: 'Tidak dapat disahkan.' }, en: { blurry: 'The picture is blurry.', other: 'We could not check it.' } };
const say = (n, lang, kit = {}) => { const w = N.words(n, { lang, reasons: REASONS[lang], ...kit }); return [w.title, w.text, w.go]; };

const SAY = [
  [{ kind: 'live' }, ['Kad anda kini dipaparkan', 'Pelajar boleh melihatnya di Kedai Berdekatan.', 'card'], ['Your card is live', 'Students can see it in Nearby Shops.', 'card']],
  [{ kind: 'approved', parts: ['photos'] }, ['Perubahan anda diluluskan', 'Foto yang baharu kini dipaparkan kepada pelajar.', 'card'], ['Your changes are approved', 'Photos: students now see the new version.', 'card']],
  [{ kind: 'approved', parts: ['name', 'services', 'offer'] }, ['Perubahan anda diluluskan', 'Nama kedai, harga servis dan tawaran yang baharu kini dipaparkan kepada pelajar.', 'card'], ['Your changes are approved', 'Shop name, service prices and student offer: students now see the new version.', 'card']],
  [{ kind: 'changed' }, ['Kami kemas kini kad anda', 'Semak kad anda. Hubungi kami di WhatsApp jika ada yang salah.', 'card'], ['We updated your card', 'Check your card. WhatsApp us if anything is wrong.', 'card']],
  [{ kind: 'rejected', parts: ['photos'], reason: 'Foto kabur.', first: false }, ['Foto belum diluluskan', '“Foto kabur.” Betulkan, kemudian hantar semula.', 'photos'], ['Photos not approved yet', '“Foto kabur.” Fix it, then send it again.', 'photos']],
  [{ kind: 'rejected', parts: ['name'], reason: 'X', first: false }, ['Nama kedai belum diluluskan', '“X” Betulkan, kemudian hantar semula.', 'name'], ['Shop name not approved yet', '“X” Fix it, then send it again.', 'name']],
  [{ kind: 'rejected', parts: ['links'], reason: 'X', first: false }, ['Laman web dan media sosial belum diluluskan', '“X” Betulkan, kemudian hantar semula.', 'links'], ['Website and social media not approved yet', '“X” Fix it, then send it again.', 'links']],
  [{ kind: 'approved', parts: ['links'] }, ['Perubahan anda diluluskan', 'Laman web dan media sosial yang baharu kini dipaparkan kepada pelajar.', 'card'], ['Your changes are approved', 'Website and social media: students now see the new version.', 'card']],
  [{ kind: 'rejected', parts: ['photos', 'offer'], reason: 'X', first: false }, ['Perubahan belum diluluskan', '“X” Betulkan, kemudian hantar semula.', 'fix'], ['Changes not approved yet', '“X” Fix it, then send it again.', 'fix']],
  [{ kind: 'rejected', parts: [], reason: 'X', first: true }, ['Halaman anda belum diluluskan', '“X” Betulkan, kemudian hantar semula.', 'fix'], ['Your page is not approved yet', '“X” Fix it, then send it again.', 'fix']],
  [{ kind: 'hidden' }, ['Kad anda tidak dipaparkan sekarang', 'Pelajar tidak nampak kad anda buat masa ini. Tanya kami di WhatsApp.', null], ['Your card is not showing now', "Students can't see your card for now. Ask us on WhatsApp.", null]],
  [{ kind: 'address', reach: false, value: '5, Jalan Contoh' }, ['Alamat baharu diluluskan', '5, Jalan Contoh', 'card'], ['New address approved', '5, Jalan Contoh', 'card']],
  [{ kind: 'address', reach: true, value: 'Cheras' }, ['Kawasan servis baharu diluluskan', 'Cheras', 'card'], ['New service area approved', 'Cheras', 'card']],
  [{ kind: 'addressNo', reach: false }, ['Alamat tidak ditukar', 'Alamat lama kekal pada kad anda. Tanya kami di WhatsApp.', null], ['Address not changed', 'Your card keeps the old address. Ask us on WhatsApp.', null]],
  [{ kind: 'addressNo', reach: true }, ['Kawasan servis tidak ditukar', 'Kawasan lama kekal pada kad anda. Tanya kami di WhatsApp.', null], ['Service area not changed', 'Your card keeps the old area. Ask us on WhatsApp.', null]],
  [{ kind: 'number' }, ['Nombor WhatsApp ditukar', 'Log masuk dengan nombor baharu mulai sekarang.', null], ['WhatsApp number changed', 'Log in with the new number from now on.', null]],
  [{ kind: 'number', card: false }, ['Nombor WhatsApp ditukar', 'Log masuk dengan nombor baharu mulai sekarang.', null], ['WhatsApp number changed', 'Log in with the new number from now on.', null]],
  [{ kind: 'number', card: true }, ['Nombor WhatsApp ditukar', 'Log masuk dengan nombor baharu mulai sekarang. Kad anda juga guna nombor baharu.', null], ['WhatsApp number changed', 'Log in with the new number from now on. Your card uses the new number too.', null]],
  [{ kind: 'numberNo' }, ['Nombor WhatsApp tidak ditukar', 'Nombor lama kekal. Tanya kami di WhatsApp.', null], ['WhatsApp number not changed', 'The old number stays. Ask us on WhatsApp.', null]],
  [{ kind: 'continueNo' }, ['Permintaan sambung tempoh ditutup', 'Tanya kami di WhatsApp jika anda masih mahu teruskan.', null], ['Request to continue closed', 'Ask us on WhatsApp if you still want to continue.', null]],
  [{ kind: 'term', on: '2027-06-24', earlier: false }, ['Tempoh rakan disambung', 'Kad anda dipaparkan sehingga 24 Jun 2027.', null], ['Partnership extended', 'Your card stays up until 24 Jun 2027.', null]],
  [{ kind: 'term', on: '2027-01-24', earlier: true }, ['Tarikh akhir tempoh rakan ditukar', 'Kad anda dipaparkan sehingga 24 Jan 2027.', null], ['Partnership end date changed', 'Your card stays up until 24 Jan 2027.', null]],
  [{ kind: 'ending', on: '2027-01-24' }, ['Tempoh rakan tamat dalam 30 hari', 'Hari terakhir ialah 24 Jan 2027. Beritahu kami jika anda mahu teruskan.', 'next'], ['Partnership ends within 30 days', 'The last day is 24 Jan 2027. Tell us if you want to continue.', 'next']],
  [{ kind: 'cert', on: '2027-12-31' }, ['Sijil SSM diterima', 'Sah sehingga 31 Dis 2027.', null], ['SSM certificate accepted', 'Valid until 31 Dec 2027.', null]],
  [{ kind: 'cert', on: null }, ['Sijil SSM diterima', 'Sijil anda tiada tarikh tamat.', null], ['SSM certificate accepted', 'Your certificate has no end date.', null]],
  [{ kind: 'certNo', reason: 'blurry' }, ['Sijil SSM belum diterima', 'Gambar kabur.', 'certificate'], ['SSM certificate not accepted yet', 'The picture is blurry.', 'certificate']],
  [{ kind: 'certNo', reason: 'one we add later' }, ['Sijil SSM belum diterima', 'Tidak dapat disahkan.', 'certificate'], ['SSM certificate not accepted yet', 'We could not check it.', 'certificate']],
  [{ kind: 'certAsk' }, ['Hantar sijil SSM terkini', 'Kami perlu semak semula sijil anda. Kad anda kekal dipaparkan.', 'certificate'], ['Send your latest SSM certificate', 'We need to check it again. Your card stays up.', 'certificate']],
  [{ kind: 'certSoon', on: '2027-01-24' }, ['Sijil SSM tamat dalam 30 hari', 'Tarikh tamat 24 Jan 2027. Muat naik sijil baharu apabila sudah diperbaharui.', 'certificate'], ['SSM certificate ends within 30 days', 'It ends on 24 Jan 2027. Upload the new one once you have renewed it.', 'certificate']],
  [{ kind: 'branch', place: 'Kajang, Selangor' }, ['Cawangan Kajang kini dipaparkan', 'Pelajar berdekatan nampak cawangan itu dahulu.', 'branches'], ['The Kajang branch is live', 'Students nearby see that branch first.', 'branches']],
  [{ kind: 'branchChanged', place: 'Kajang, Selangor' }, ['Perubahan cawangan Kajang diluluskan', 'Butiran baharu kini dipaparkan kepada pelajar.', 'branches'], ['Your Kajang changes are approved', 'Students now see the new details.', 'branches']],
  [{ kind: 'branchNo', place: 'Kajang, Selangor', reason: 'X', first: true }, ['Cawangan Kajang belum diluluskan', '“X” Betulkan, kemudian hantar semula.', 'branches'], ['The Kajang branch is not approved yet', '“X” Fix it, then send it again.', 'branches']],
  [{ kind: 'branchNo', place: 'Kajang, Selangor', reason: 'X', first: false }, ['Perubahan cawangan Kajang belum diluluskan', '“X” Betulkan, kemudian hantar semula.', 'branches'], ['Your Kajang changes are not approved yet', '“X” Fix it, then send it again.', 'branches']],
  [{ kind: 'branchEdited', place: 'Kajang, Selangor', how: 'added' }, ['Kami tambah cawangan Kajang', 'Semak senarai cawangan anda. Hubungi kami di WhatsApp jika ada yang salah.', 'branches'], ['We added the Kajang branch', 'Check your list of branches. WhatsApp us if anything is wrong.', 'branches']],
  [{ kind: 'branchEdited', place: 'Kajang, Selangor', how: 'changed' }, ['Kami kemas kini cawangan Kajang', 'Semak senarai cawangan anda. Hubungi kami di WhatsApp jika ada yang salah.', 'branches'], ['We updated the Kajang branch', 'Check your list of branches. WhatsApp us if anything is wrong.', 'branches']],
  [{ kind: 'branchEdited', place: 'Kajang, Selangor', how: 'removed' }, ['Kami buang cawangan Kajang', 'Semak senarai cawangan anda. Hubungi kami di WhatsApp jika ada yang salah.', 'branches'], ['We removed the Kajang branch', 'Check your list of branches. WhatsApp us if anything is wrong.', 'branches']],
  [{ kind: 'message', ms: { title: 'Cuti', text: 'Pilih tarikh.' }, en: { title: 'Holiday', text: 'Choose dates.' }, go: 'closing' }, ['Cuti', 'Pilih tarikh.', 'closing'], ['Holiday', 'Choose dates.', 'closing']],
  [{ kind: 'message', ms: { title: 'Cuti', text: 'Pilih tarikh.' }, en: null, go: null }, ['Cuti', 'Pilih tarikh.', null], ['Cuti', 'Pilih tarikh.', null]]
];

test('every kind says what happened, in both languages', () => {
  for (const [n, ms, en] of SAY) {
    assert.deepEqual(say(n, 'ms'), ms);
    assert.deepEqual(say(n, 'en'), en);
    for (const words of [...ms, ...en]) assert.ok(!/undefined|—|·/.test(words || ''), JSON.stringify(n));
  }
  assert.deepEqual([...new Set(SAY.map(([n]) => n.kind))].sort(), Object.keys(N.KINDS).sort(), 'no kind is left out here');
});

test('every button has words, and a message can only lead to a part of the page', () => {
  for (const [n] of SAY) { const { go } = N.words(n, { lang: 'ms', reasons: {} }); if (go) assert.equal(N.GO[go].length, 2, go); }
  for (const go of ['closing', 'hours', 'photos', 'services', 'offer', 'certificate']) assert.equal(N.GO[go].length, 2, go);
  assert.equal(N.words({ kind: 'message', ms: { title: 'a', text: 'b' }, en: null, go: 'elsewhere' }, { lang: 'ms' }).go, null);
});

test('a shop without premises has a business name', () => {
  assert.equal(say({ kind: 'rejected', parts: ['name'], reason: 'X', first: false }, 'ms', { goes: true })[0], 'Nama perniagaan belum diluluskan');
  assert.equal(say({ kind: 'rejected', parts: ['name'], reason: 'X', first: false }, 'en', { goes: true })[0], 'Business name not approved yet');
});

test('how long ago', () => {
  const now = Date.parse('2026-12-29T04:00:00Z'); // noon in Malaysia
  const ago = (iso, lang) => N.ago(iso, lang, now);
  for (const [iso, ms, en] of [
    ['2026-12-29T04:00:20Z', 'Baru sahaja', 'Just now'], // the phone's clock is behind
    ['2026-12-29T03:59:30Z', 'Baru sahaja', 'Just now'],
    ['2026-12-29T03:59:00Z', '1 minit lalu', '1 min ago'],
    ['2026-12-29T03:00:00Z', '1 jam lalu', '1 hour ago'],
    ['2026-12-28T05:00:00Z', '23 jam lalu', '23 hours ago'],
    ['2026-12-28T04:00:00Z', 'Semalam', 'Yesterday'],
    ['2026-12-27T15:30:00Z', '2 hari lalu', '2 days ago'], // 23:30 on the 27th: 36 hours, but not yesterday
    ['2026-12-23T04:00:00Z', '6 hari lalu', '6 days ago'],
    ['2026-12-22T04:00:00Z', '22 Dis', '22 Dec']
  ]) assert.deepEqual([ago(iso, 'ms'), ago(iso, 'en')], [ms, en], iso);
});
