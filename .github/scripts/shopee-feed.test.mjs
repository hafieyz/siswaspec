// node --test .github/scripts/shopee-feed.test.mjs
// The whole Shopee feed (docs/specs/shopee-picks.md, Whole feed). Every
// laptop in the feed is listed; removed only: no usable price, a bait price
// (no price from RM 500 to RM 20,000), the same title twice from one shop,
// and instalment listings. The price is the lower of sale_price and the
// cheapest variant at RM 500 or more; "Dari" when the listing has several
// prices. Used laptops are kept and flagged.
import assert from 'node:assert/strict';
import test from 'node:test';

import { fromPrice, feedListing, tallyFeed, feedMarkdown } from './shopee-feed.mjs';

const row = (o = {}) => ({
    shopid: '1', itemid: '10', title: 'Acer Aspire Lite 15 i5 16GB 512GB', shop_name: 'Acer Store', is_official_shop: 'Official shop',
    global_brand: 'Acer', price: '2599.00', sale_price: '2299.00', model_ids: '99|100', model_prices: '2299.00|2599.00',
    image_link: 'https://down-my.img.susercontent.com/file/my-11134207-abcdefgh',
    ...o,
});

test('the price is the cheapest variant when it is under sale_price', () => {
    assert.equal(fromPrice(row({ model_prices: '2599.00|2199.50', sale_price: '2599' })), 2199.5);
});

test('the price is sale_price when it is under every variant (variant prices before the discount)', () => {
    assert.equal(fromPrice(row({ model_ids: '1', model_prices: '3999', sale_price: '2793' })), 2793);
});

test('variants under RM 500 (a bag, a RAM upgrade) are ignored', () => {
    assert.equal(fromPrice(row({ model_prices: '29|2599', sale_price: '2599' })), 2599);
    assert.equal(fromPrice(row({ model_prices: '29|2599', sale_price: '29' })), 2599);
});

test('without usable variant prices, sale_price, then price', () => {
    assert.equal(fromPrice(row({ model_ids: '1|2|3' })), 2299, 'ids and prices do not line up');
    assert.equal(fromPrice(row({ model_prices: '2299|abc', sale_price: '2499' })), 2499, 'a variant price is not a number');
    assert.equal(fromPrice(row({ model_ids: '', model_prices: '', sale_price: '' })), 2599);
    assert.equal(fromPrice(row({ model_ids: '', model_prices: '', sale_price: '', price: '0' })), null);
});

test('a listing keeps its ids, shop, price, photo, and whether the price is a "Dari" price', () => {
    assert.deepEqual(feedListing(row()), { ok: true, listing: { key: '1:10', shopId: '1', itemId: '10',
        title: 'Acer Aspire Lite 15 i5 16GB 512GB', shopName: 'Acer Store', official: true, fromRm: 2299, priceFrom: true,
        used: false, photo: 'my-11134207-abcdefgh' } });
    assert.equal(feedListing(row({ model_ids: '', model_prices: '' })).listing.priceFrom, false, 'one price');
    assert.equal(feedListing(row({ model_ids: '1|2', model_prices: '2299|2299', sale_price: '2299' })).listing.priceFrom, false, 'all the same');
});

test('no price and bait prices are removed, with the reason', () => {
    assert.deepEqual(feedListing(row({ model_ids: '', model_prices: '', sale_price: '', price: '' })), { ok: false, why: 'no-price' });
    assert.deepEqual(feedListing(row({ model_prices: '29|99', sale_price: '99', price: '99' })), { ok: false, why: 'bait-price' });
    assert.deepEqual(feedListing(row({ model_prices: '20001|20500', sale_price: '20001' })), { ok: false, why: 'bait-price' });
    assert.equal(feedListing(row({ model_prices: '500|2599' })).ok, true, 'RM 500 is in');
    assert.equal(feedListing(row({ model_prices: '20000|20000', sale_price: '20000' })).ok, true, 'RM 20,000 is in');
});

test('instalment listings are removed, by title or shop name', () => {
    for (const o of [{ title: 'Asus Vivobook Go 15（Aeon Credit Services-36 Monthly Installments)' }, { shop_name: 'Ansuran Pc & Laptop Scorpion Tech' },
        { title: 'HP Victus 15 instalment 0%' }, { title: 'Lenovo LOQ AEONCREDIT' }]) {
        assert.deepEqual(feedListing(row(o)), { ok: false, why: 'instalment' }, JSON.stringify(o));
    }
});

test('used laptops are kept and flagged', () => {
    for (const title of ['USED Avita Pura 14', 'Laptop Terpakai Dell', 'Refurbished ThinkPad T480', 'Dell G7 7588 100% Original Use',
        'Second hand MacBook', '2nd hand HP', 'Recond Lenovo', 'Pre-owned ASUS',
        'LAPTOP TOSHIBA B554 CORE I5 4th laju LIKE NEW', 'Dell Latitude 7290 like-new', 'Fujitsu A577 (Like  New)']) {
        assert.equal(feedListing(row({ title })).listing.used, true, title);
    }
    for (const title of ['Acer Aspire Lite 15', 'Brand new sealed ASUS', 'Laptop for daily use', 'User friendly HP']) {
        assert.equal(feedListing(row({ title })).listing.used, false, title);
    }
});

test('the same title twice from one shop counts once; other shops keep theirs', () => {
    const rows = [row(), row({ itemid: '11', title: '  acer aspire LITE 15 i5 16GB  512GB ' }), row({ shopid: '2', itemid: '12' }),
        row({ itemid: '13', sale_price: '', price: '', model_ids: '', model_prices: '' }), row({ itemid: '14', model_prices: '99|99', sale_price: '99', price: '99' }),
        row({ itemid: '15', title: 'HP 14 Ansuran' })];
    const t = tallyFeed(rows);
    assert.equal(t.laptops, 6);
    assert.equal(t.shown.length, 2);
    assert.deepEqual(t.removed, { 'no-price': 1, 'bait-price': 1, duplicate: 1, instalment: 1 });
});

test('the report counts photos and used laptops and samples across the price range', () => {
    const rows = Array.from({ length: 50 }, (_, i) => row({ itemid: String(100 + i), title: `Laptop ${i}${i < 5 ? ' USED' : ''}`, model_ids: '', model_prices: '',
        sale_price: String(1000 + i * 100), ...(i < 10 ? { image_link: '' } : {}) }));
    const t = tallyFeed(rows);
    assert.equal(t.withPhoto, 40);
    assert.equal(t.used, 5);
    const md = feedMarkdown(t);
    assert.match(md, /Listed: \*\*50\*\* of 50 laptops/);
    assert.match(md, /Used \(shown with "Terpakai"\): 5/);
    assert.match(md, /RM 1,000/);
    assert.match(md, /RM 5,900/, 'the dearest is sampled too');
    assert.equal((md.match(/^\| Laptop \d+/gm) || []).length, 20, '20 samples');
});

test('seller text in the report stays plain: no pipes, links, markup or new lines', () => {
    const t = tallyFeed([row({ title: 'Promo | <b>RTX</b> https://evil.test/x [click](https://evil.test)\nnew line', shop_name: 'Kedai | A' })]);
    const md = feedMarkdown(t);
    const line = md.split('\n').find(l => l.includes('Promo'));
    assert.ok(line, md);
    assert.equal(line.split('|').length, 6, `four cells only: ${line}`);
    assert.doesNotMatch(md, /https?:\/\/|<b>|\]\(/);
});
