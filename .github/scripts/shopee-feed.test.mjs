// node --test .github/scripts/shopee-feed.test.mjs
// The whole Shopee feed, step 1: report only (docs/specs/shopee-picks.md,
// Whole feed). Every laptop in the feed is a candidate; only listings with no
// usable price, a bait price (under RM 500 or over RM 20,000) or the same
// title twice from one shop are removed. The price is "Dari RM X": the
// cheapest variant, else sale_price, else price. Nothing is written to the
// site yet: the daily job's summary shows what would be shown.
import assert from 'node:assert/strict';
import test from 'node:test';

import { fromPrice, feedListing, tallyFeed, feedMarkdown } from './shopee-feed.mjs';

const row = (o = {}) => ({
    shopid: '1', itemid: '10', title: 'Acer Aspire Lite 15 i5 16GB 512GB', shop_name: 'Acer Store', is_official_shop: 'Official shop',
    global_brand: 'Acer', price: '2599.00', sale_price: '2299.00', model_ids: '99|100', model_prices: '2299.00|2599.00',
    image_link: 'https://down-my.img.susercontent.com/file/my-11134207-abcdefgh', 'product_short link': 'https://s.shopee.com.my/abc',
    ...o,
});

test('the price is the cheapest variant when the variant lists line up', () => {
    assert.equal(fromPrice(row({ model_prices: '2599.00|2199.50', sale_price: '2599' })), 2199.5);
});

test('without usable variant prices, sale_price, then price', () => {
    assert.equal(fromPrice(row({ model_ids: '1|2|3' })), 2299, 'ids and prices do not line up');
    assert.equal(fromPrice(row({ model_prices: '2299|abc' })), 2299, 'a variant price is not a number');
    assert.equal(fromPrice(row({ model_ids: '', model_prices: '' })), 2299, 'no variants');
    assert.equal(fromPrice(row({ model_ids: '', model_prices: '', sale_price: '' })), 2599);
    assert.equal(fromPrice(row({ model_ids: '', model_prices: '', sale_price: '', price: '0' })), null);
});

test('a listing keeps its key, shop, price, photo and short-link host; never a URL', () => {
    const l = feedListing(row());
    assert.deepEqual(l, { ok: true, listing: { key: '1:10', title: 'Acer Aspire Lite 15 i5 16GB 512GB', shopName: 'Acer Store',
        official: true, fromRm: 2299, photo: 'my-11134207-abcdefgh', linkHost: 's.shopee.com.my' } });
});

test('no price and bait prices are removed, with the reason', () => {
    assert.deepEqual(feedListing(row({ model_ids: '', model_prices: '', sale_price: '', price: '' })), { ok: false, why: 'no-price' });
    assert.deepEqual(feedListing(row({ model_prices: '499|2599' })), { ok: false, why: 'bait-price' });
    assert.deepEqual(feedListing(row({ model_prices: '20001|20500', sale_price: '20001' })), { ok: false, why: 'bait-price' });
    assert.equal(feedListing(row({ model_prices: '500|2599' })).ok, true, 'RM 500 is in');
    assert.equal(feedListing(row({ model_prices: '20000|20000' })).ok, true, 'RM 20,000 is in');
});

test('a missing or odd short link reports no host', () => {
    assert.equal(feedListing(row({ 'product_short link': '' })).listing.linkHost, null);
    assert.equal(feedListing(row({ 'product_short link': 'javascript:alert(1)' })).listing.linkHost, null);
});

test('the same title twice from one shop counts once; other shops keep theirs', () => {
    const rows = [row(), row({ itemid: '11', title: '  acer aspire LITE 15 i5 16GB  512GB ' }), row({ shopid: '2', itemid: '12' }),
        row({ itemid: '13', sale_price: '', price: '', model_ids: '', model_prices: '' }), row({ itemid: '14', model_prices: '99|99' })];
    const t = tallyFeed(rows);
    assert.equal(t.laptops, 5);
    assert.equal(t.shown.length, 2);
    assert.deepEqual(t.removed, { 'no-price': 1, 'bait-price': 1, duplicate: 1 });
});

test('the report counts link hosts and photos and samples across the price range', () => {
    const rows = Array.from({ length: 50 }, (_, i) => row({ itemid: String(100 + i), title: `Laptop ${i}`, model_ids: '', model_prices: '',
        sale_price: String(1000 + i * 100), 'product_short link': i % 2 ? 'https://s.shopee.com.my/x' : '', ...(i < 10 ? { image_link: '' } : {}) }));
    const t = tallyFeed(rows);
    assert.deepEqual(t.linkHosts, { 's.shopee.com.my': 25, none: 25 });
    assert.equal(t.withPhoto, 40);
    const md = feedMarkdown(t);
    assert.match(md, /Would show: \*\*50\*\* of 50 laptops/);
    assert.match(md, /Dari RM 1,000/);
    assert.match(md, /Dari RM 5,900/, 'the dearest is sampled too');
    assert.equal((md.match(/^\| Laptop \d+ \|/gm) || []).length, 20, '20 samples');
    assert.match(md, /Nothing changes on the site yet/);
});

test('seller text in the report stays plain: no pipes, links, markup or new lines', () => {
    const t = tallyFeed([row({ title: 'Promo | <b>RTX</b> https://evil.test/x [click](https://evil.test)\nnew line', shop_name: 'Kedai | A' })]);
    const md = feedMarkdown(t);
    const line = md.split('\n').find(l => l.includes('Promo'));
    assert.ok(line, md);
    assert.equal(line.split('|').length, 6, `four cells only: ${line}`);
    assert.doesNotMatch(md, /https?:\/\/|<b>|\]\(/);
});
