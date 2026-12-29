// A partner shop's website and social accounts (docs/specs/shop-links.md): what
// each box takes and the form it is kept in. The API (rakan_rules.py in
// siswaspec-api) refuses every other form, so change both together.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const sandbox = { window: {}, URL };
vm.runInNewContext(read('shop-links.js'), sandbox);
const L = sandbox.window.ShopLinks;

const TAKES = [
  ['website', 'kedaicontoh.com.my', 'https://kedaicontoh.com.my'],
  ['website', '  https://WWW.KedaiContoh.my/Servis/laptop-1/?utm_source=x#atas ', 'https://www.kedaicontoh.my/Servis/laptop-1'],
  ['website', 'kedai.contoh.site/店', 'https://kedai.contoh.site/%E5%BA%97'],
  ['facebook', 'kedaicontoh', 'kedaicontoh'],
  ['facebook', '@kedaicontoh', 'kedaicontoh'],
  ['facebook', 'https://m.facebook.com/kedaicontoh/?ref=share', 'kedaicontoh'],
  ['facebook', 'fb.com/Kedai-Contoh-100123', 'Kedai-Contoh-100123'],
  ['facebook', 'https://www.facebook.com/pg/kedaicontoh/about', 'kedaicontoh'],
  ['facebook', 'https://www.facebook.com/profile.php?id=100123&mibextid=x', 'profile.php?id=100123'],
  ['facebook', 'https://www.facebook.com/share/1AbCdEf/', 'share/1AbCdEf'],
  ['facebook', 'https://www.facebook.com/p/Kedai-Contoh-100123/', 'p/Kedai-Contoh-100123'],
  ['facebook', 'https://www.facebook.com/people/Kedai-Contoh/100123/', 'people/Kedai-Contoh/100123'],
  ['instagram', '@kedai.contoh_1', 'kedai.contoh_1'],
  ['instagram', 'https://www.instagram.com/kedaicontoh?igsh=abc', 'kedaicontoh'],
  ['instagram', '@kedai.my', 'kedai.my'],
  ['threads', 'https://www.threads.net/@kedaicontoh?xmt=abc', 'kedaicontoh'],
  ['threads', 'https://www.threads.com/@kedaicontoh/post/ABC', 'kedaicontoh'],
  ['tiktok', 'https://www.tiktok.com/@kedaicontoh/video/123', 'kedaicontoh'],
];

test('each box tidies what a shop types or pastes', () => {
  for (const [kind, typed, kept] of TAKES) assert.deepEqual({ ...L.read(kind, typed, 'ms') }, { value: kept }, `${kind}: ${typed}`);
  assert.equal(L.read('website', '   ', 'ms').value, null);
});

test('a saved link in its box reads back the same, so nothing looks changed', () => {
  for (const [kind, , kept] of TAKES) assert.equal(L.read(kind, L.typed(kind, kept), 'ms').value, kept, `${kind}: ${L.typed(kind, kept)}`);
});

test('a link in the wrong box is told which box it belongs in', () => {
  assert.equal(L.read('website', 'instagram.com/kedaicontoh', 'ms').wrong, 'Ini pautan Instagram. Letak di kotak Instagram.');
  assert.equal(L.read('instagram', 'https://www.threads.com/@kedaicontoh', 'en').wrong, 'This is a Threads link. Put it in the Threads box.');
  assert.equal(L.read('threads', 'https://www.instagram.com/kedaicontoh', 'en').wrong, 'This is an Instagram link. Put it in the Instagram box.');
  assert.equal(L.read('website', 'https://vt.tiktok.com/abc', 'ms').wrong, 'Ini pautan TikTok. Letak di kotak TikTok.');
});

test('what no box takes', () => {
  const NO = {
    'Alamat mesti bermula dengan https://': [['website', 'http://kedaicontoh.com.my']],
    'Pautan Shopee dan Lazada tidak diterima di sini.': [['website', 'https://shopee.com.my/kedaicontoh'], ['website', 's.lazada.com.my/x'], ['facebook', 'https://shopee.com.my/x']],
    'Taip alamat penuh, contohnya kedaicontoh.com.my': ['kedaicontoh', 'kedai contoh', 'javascript:alert(1)', 'https://a:b@kedai.com', 'kedai.com:8080', '10.20.30.40', 'https://kedai.com/' + 'x'.repeat(200), 'mailto:a@kedai.com'].map((t) => ['website', t]),
    'Taip nama akaun Facebook, contohnya @kedaicontoh, atau tampal pautan ke halaman itu.': ['Kedai Contoh', 'https://www.facebook.com/', 'https://www.facebook.com/share/p/1AbCdEf/', 'https://www.facebook.com/groups/123', 'https://www.facebook.com/people/Kedai', 'https://www.facebook.com/share/', 'https://www.facebook.com/p', '..', 'https://www.facebook.com/profile.php', 'kedaicontoh.com.my'].map((t) => ['facebook', t]),
    'Taip nama akaun Instagram, contohnya @kedaicontoh, atau tampal pautan ke halaman itu.': ['https://www.instagram.com/p/ABC/', 'https://www.instagram.com/reel/ABC/', 'kedai/contoh', 'https://kedaicontoh.com.my'].map((t) => ['instagram', t]),
    'Taip nama akaun TikTok, contohnya @kedaicontoh, atau tampal pautan ke halaman itu.': [['tiktok', 'https://vt.tiktok.com/ABC/'], ['tiktok', 'https://www.tiktok.com/']],
  };
  for (const [wrong, list] of Object.entries(NO)) for (const [kind, typed] of list) assert.deepEqual({ ...L.read(kind, typed, 'ms') }, { wrong }, `${kind}: ${typed}`);
});

test('where each link goes, and the short form people read', () => {
  const all = { website: 'https://www.kedaicontoh.my/servis', facebook: 'kedaicontoh', instagram: 'kedaicontoh', threads: 'kedaicontoh', tiktok: 'kedaicontoh' };
  assert.deepEqual([...L.kinds(all)], ['website', 'facebook', 'instagram', 'threads', 'tiktok']);
  assert.deepEqual([...L.kinds(null)], []);
  assert.deepEqual([...L.KINDS].map((k) => [L.href(k, all[k]), L.short(k, all[k])]), [
    ['https://www.kedaicontoh.my/servis', 'kedaicontoh.my/servis'],
    ['https://www.facebook.com/kedaicontoh', 'facebook.com/kedaicontoh'],
    ['https://www.instagram.com/kedaicontoh', '@kedaicontoh'],
    ['https://www.threads.com/@kedaicontoh', '@kedaicontoh'],
    ['https://www.tiktok.com/@kedaicontoh', '@kedaicontoh'],
  ]);
});
