// Kongsi laptop step, Phase 2 (docs/specs/kongsi-laptop-step.md): suggestions
// under the Model box, from the MacBook table and the shop list. Pure logic,
// run the way the browser loads it (a classic script on a window).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const sandbox = { window: {} };
vm.runInNewContext(readFileSync(new URL('../spec-suggest.js', import.meta.url), 'utf8'), sandbox);
const S = sandbox.window.SpecSuggest;
const plain = (x) => JSON.parse(JSON.stringify(x));

test('cleanName splits the brand off and drops trailing SKU codes', () => {
  const cases = {
    'MSI Cyborg 15 A13VEO-2494MY': ['MSI', 'Cyborg 15'],
    'Acer Nitro V 15 ANV15-52-5914': ['Acer', 'Nitro V 15'],
    'ASUS VivoBook S 16 M3607K': ['ASUS', 'VivoBook S 16'],
    'ASUS ExpertBook B5 B5405CCA-NZ0223X': ['ASUS', 'ExpertBook B5'],
    'HP ProBook 4 G1i-BV5X8PT': ['HP', 'ProBook 4'],
    'Lenovo Legion Pro 5i 16IAX10': ['Lenovo', 'Legion Pro 5i'],
    'Dell 14 Pro PV14250': ['Dell', '14 Pro'],
    'Gigabyte A16 CVHI3-MY894SH': ['Gigabyte', 'A16'],
    'GIGABYTE G5': ['Gigabyte', 'G5'],
    'Microsoft Surface Laptop 15': ['Microsoft', 'Surface Laptop 15'],
  };
  for (const [name, [brand, model]] of Object.entries(cases)) {
    assert.deepEqual(plain(S.cleanName(name)), { brand, model }, name);
  }
});

test('cleanName keeps a code that is the only model word', () => {
  assert.deepEqual(plain(S.cleanName('Lenovo Legion Y9000P')), { brand: 'Lenovo', model: 'Legion Y9000P' });
  assert.deepEqual(plain(S.cleanName('Lenovo LOQ 4UMJ')), { brand: 'Lenovo', model: 'LOQ 4UMJ' });
});

test('cleanName maps sub-brands to the form brand and keeps them in the model', () => {
  assert.deepEqual(plain(S.cleanName('OMEN 16-am2163TX')), { brand: 'HP', model: 'OMEN 16' });
  assert.deepEqual(plain(S.cleanName('HyperX OMEN 15-gb0187AX')), { brand: 'HP', model: 'HyperX OMEN 15' });
  assert.deepEqual(plain(S.cleanName('ThinkPad E14 Gen 2')), { brand: 'Lenovo', model: 'ThinkPad E14 Gen 2' });
  assert.deepEqual(plain(S.cleanName('TUF Gaming F15 FX507V')), { brand: 'ASUS', model: 'TUF Gaming F15' });
  assert.deepEqual(plain(S.cleanName('Redmi G Pro 2024')), { brand: 'Xiaomi', model: 'Redmi G Pro 2024' });
});

test('cleanName gives up on a bare code or an unknown brand', () => {
  assert.equal(S.cleanName('Huawei 53012BYF'), null);
  assert.equal(S.cleanName('Chuwi HeroBook Pro'), null);
  assert.equal(S.cleanName(''), null);
  assert.equal(S.cleanName(null), null);
});

const SPECS = { specs: {
  a: { displayName: 'Acer Nitro V 15 ANV15-52-5914', cpu: 'Core 5 210H', gpu: 'RTX 4050', ramGb: 16, storageGb: 512, multiVariant: false, confidence: 'high' },
  b: { displayName: 'Acer Nitro V 15 ANV15-52-77AA', cpu: 'Core 5 210H', gpu: 'RTX 4060', ramGb: 16, storageGb: 512, multiVariant: false, confidence: 'high' },
  c: { displayName: 'Acer Swift Go 14 SFG14-73', cpu: 'Core Ultra 5 125H', gpu: null, ramGb: 8, storageGb: 512, multiVariant: true, confidence: 'medium' },
  d: { displayName: 'Acer Aspire 5', cpu: 'i5-1335U', gpu: null, ramGb: 8, storageGb: 512, multiVariant: false, confidence: 'low' },
  e: { displayName: null, cpu: 'i7', ramGb: 16 },
  f: { displayName: 'Huawei 53012BYF', cpu: 'i5', ramGb: 16, storageGb: 512, confidence: 'high' },
} };

test('buildShopIndex merges listings of one model and blanks fields they disagree on', () => {
  const ix = S.buildShopIndex(SPECS);
  const nitro = ix.find((e) => e.model === 'Nitro V 15');
  assert.deepEqual(plain(nitro), { src: 'shop', brand: 'Acer', model: 'Nitro V 15', cpu: 'Core 5 210H', gpu: null, ramGb: 16, storageGb: 512, count: 2 });
});

test('buildShopIndex never fills RAM or storage from a multi-variant listing (its lowest option)', () => {
  const swift = S.buildShopIndex(SPECS).find((e) => e.model === 'Swift Go 14');
  assert.equal(swift.cpu, 'Core Ultra 5 125H');
  assert.equal(swift.ramGb, null);
  assert.equal(swift.storageGb, null);
});

test('buildShopIndex skips low-confidence, unnamed and bare-code listings', () => {
  const models = S.buildShopIndex(SPECS).map((e) => e.model).sort();
  assert.deepEqual(plain(models), ['Nitro V 15', 'Swift Go 14']);
  assert.deepEqual(plain(S.buildShopIndex(null)), []);
});

const macDoc = JSON.parse(readFileSync(new URL('../data/macbooks.json', import.meta.url), 'utf8'));

test('the MacBook table: Apple chips only, 2020 onwards, M1 to M5, Air and Pro', () => {
  const ix = S.buildMacIndex(macDoc);
  assert.ok(ix.length >= 20, `${ix.length} rows`);
  for (const e of ix) {
    assert.equal(e.brand, 'Apple');
    assert.match(e.model, /^MacBook (Air|Pro) \d\d M[1-5]( Pro| Max)?$/, e.model);
    assert.match(e.cpu, /^Apple M[1-5]( Pro| Max)?$/, e.model);
    assert.ok(e.year >= 2020, e.model);
    // A MacBook's graphics are part of the chip: no graphics card, and RAM and
    // storage differ per unit, so the table never fills them.
    assert.equal(e.gpu, null); assert.equal(e.ramGb, null); assert.equal(e.storageGb, null);
    assert.equal(e.src, 'mac');
  }
  for (const m of ['MacBook Air 13 M1', 'MacBook Pro 16 M1 Max', 'MacBook Air 15 M2', 'MacBook Air 13 M4', 'MacBook Pro 14 M5']) {
    assert.ok(ix.some((e) => e.model === m), m);
  }
  assert.equal(new Set(ix.map((e) => e.model)).size, ix.length, 'no duplicate rows');
});

test('search needs the brand and 2+ letters or digits, and returns at most 6', () => {
  const ix = [...S.buildMacIndex(macDoc), ...S.buildShopIndex(SPECS)];
  assert.deepEqual(plain(S.search(ix, 'Apple', 'm')), []);
  assert.deepEqual(plain(S.search(ix, '', 'nitro')), []);
  assert.deepEqual(plain(S.search(ix, 'Acer', 'air')), []);
  assert.ok(S.search(ix, 'Apple', 'macbook').length === 6);
  assert.deepEqual(plain(S.search(ix, 'Acer', 'nitro').map((e) => e.model)), ['Nitro V 15']);
});

test('search matches every typed word, in any order, ignoring case and spaces', () => {
  const ix = S.buildMacIndex(macDoc);
  const models = (q) => S.search(ix, 'Apple', q).map((e) => e.model);
  assert.ok(models('air m2').includes('MacBook Air 13 M2'));
  assert.ok(models('M2 AIR').includes('MacBook Air 15 M2'));
  assert.ok(!models('air m2').some((m) => /Pro/.test(m)));
  assert.deepEqual(plain(models('pro 16 m1 max')), ['MacBook Pro 16 M1 Max']);
});

test('search puts names that start with the typed text first', () => {
  const ix = [
    { src: 'shop', brand: 'ASUS', model: 'ROG Strix G16', count: 1 },
    { src: 'shop', brand: 'ASUS', model: 'TUF Gaming A15', count: 9 },
    { src: 'shop', brand: 'ASUS', model: 'Gaming V16', count: 1 },
  ];
  assert.deepEqual(plain(S.search(ix, 'ASUS', 'gaming').map((e) => e.model)), ['Gaming V16', 'TUF Gaming A15']);
  assert.deepEqual(plain(S.search(ix, 'ASUS', 'g16').map((e) => e.model)), ['ROG Strix G16']);
});

test('buildShopIndex only fills a GPU that names a card', () => {
  const doc = { specs: {
    a: { displayName: 'Acer Predator Helios Neo 16S', gpu: 'NVIDIA (unspecified)', confidence: 'high' },
    b: { displayName: 'Lenovo LOQ 4UMJ', gpu: 'NVIDIA 8GB', confidence: 'high' },
    c: { displayName: 'Dell Precision 3571', gpu: 'Quadro T600 4GB', confidence: 'high' },
    d: { displayName: 'ASUS TUF Gaming A16', gpu: 'Radeon RX 7700S', confidence: 'high' },
  } };
  const gpu = Object.fromEntries(S.buildShopIndex(doc).map((e) => [e.model, e.gpu]));
  assert.deepEqual(plain(gpu), { 'Predator Helios Neo 16S': null, 'LOQ 4UMJ': null, 'Precision 3571': 'Quadro T600 4GB', 'TUF Gaming A16': 'Radeon RX 7700S' });
});

// ---- Phase 3 (Q13): soft warnings on Seterusnya. They never block.
test('softWarnings: a MacBook under 8 GB RAM', () => {
  const keys = (f) => S.softWarnings(f).map((w) => w.key);
  assert.deepEqual(plain(keys({ brand: 'Apple', model: 'MacBook Air 13 M1', ramGb: 4, priceRm: 3000 })), ['mac-ram']);
  assert.deepEqual(plain(keys({ brand: 'Apple', model: 'MacBook Air 13 M1', ramGb: 8, priceRm: 3000 })), []);
  assert.deepEqual(plain(keys({ brand: 'ASUS', model: 'Vivobook 15', ramGb: 4, priceRm: 1500 })), []);
});

test('softWarnings: an RTX x070 or higher under RM4,000', () => {
  const keys = (gpu, priceRm) => S.softWarnings({ brand: 'Lenovo', model: 'Legion 9i Pro', ramGb: 32, gpu, priceRm }).map((w) => w.key);
  for (const g of ['RTX 4070', 'RTX 5070', 'RTX 5080', 'RTX 5090', 'rtx5090 24GB', 'NVIDIA GeForce RTX 4090', 'RTX 5070 Ti']) {
    assert.deepEqual(plain(keys(g, 3999)), ['gpu-price'], g);
  }
  assert.deepEqual(plain(keys('RTX 5090', 4000)), [], 'RM4,000 itself is fine');
  for (const g of ['RTX 4060', 'RTX 3070', 'RTX 5050', 'Tak pasti', '', null]) assert.deepEqual(plain(keys(g, 3000)), [], String(g));
  const w = S.softWarnings({ brand: 'Lenovo', model: 'Legion', ramGb: 32, gpu: 'RTX 5090', priceRm: 5000 });
  assert.deepEqual(plain(w), []);
  assert.equal(S.softWarnings({ brand: 'Lenovo', model: 'Legion', ramGb: 32, gpu: 'RTX 5090 24GB', priceRm: 3500 })[0].gpu, 'RTX 5090');
});

test('softWarnings: any price over RM15,000', () => {
  const keys = (priceRm) => S.softWarnings({ brand: 'MSI', model: 'Titan 18', ramGb: 64, gpu: 'RTX 5090', priceRm }).map((w) => w.key);
  assert.deepEqual(plain(keys(15001)), ['price-high']);
  assert.deepEqual(plain(keys(15000)), []);
  assert.deepEqual(plain(S.softWarnings({ brand: 'Apple', model: 'MacBook Pro 16 M4 Max', ramGb: 4, priceRm: 16000 }).map((w) => w.key)), ['mac-ram', 'price-high']);
  assert.deepEqual(plain(S.softWarnings({})), []);
});

// ---- Cari Model cards (docs/specs/cari-model.md): the spec line and the
// "Spesifikasi jelas dahulu" order.
const SPEC = { ramGb: 16, storageGb: 1024, cpu: 'Core i7-13620H', gpu: 'RTX 4060 8GB', confidence: 'high', multiVariant: false };

test('listingSpec: RAM, storage, CPU, and only a real graphics card', () => {
  assert.deepEqual(plain(S.listingSpec(SPEC)), { parts: ['16GB', '1TB', 'Core i7-13620H', 'RTX 4060 8GB'], multi: false });
  assert.deepEqual(plain(S.listingSpec({ ...SPEC, storageGb: 512, gpu: 'NVIDIA (unspecified)' }).parts), ['16GB', '512GB', 'Core i7-13620H']);
  assert.deepEqual(plain(S.listingSpec({ ...SPEC, gpu: null }).parts), ['16GB', '1TB', 'Core i7-13620H']);
  assert.equal(S.listingSpec({ ...SPEC, multiVariant: true }).multi, true);
});

test('listingSpec: unsure or incomplete specs are unknown, never guessed', () => {
  for (const s of [undefined, null, {}, { ...SPEC, confidence: 'low' }, { ...SPEC, ramGb: null }, { ...SPEC, storageGb: 0 }, { ...SPEC, cpu: ' ' }]) {
    assert.equal(S.listingSpec(s), null, JSON.stringify(s));
  }
});

test('clearFirst: unmarked, known specs and 8GB or more come first', () => {
  assert.equal(S.clearFirst({}, SPEC), true);
  assert.equal(S.clearFirst({}, { ...SPEC, ramGb: 8 }), true);
  assert.equal(S.clearFirst({}, { ...SPEC, ramGb: 4 }), false);
  assert.equal(S.clearFirst({ used: true }, SPEC), false);
  assert.equal(S.clearFirst({}, { ...SPEC, confidence: 'low' }), false);
  assert.equal(S.clearFirst({}, undefined), false);
});
