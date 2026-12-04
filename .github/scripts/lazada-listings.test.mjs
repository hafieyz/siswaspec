import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isAccessory, isUsed, PRICE_MIN, PRICE_MAX, LAZADA_IMAGE_HOSTS, selectListings, toModelRow } from './lazada-listings.mjs';

test('isAccessory flags accessories that mention laptops', () => {
    for (const name of ['Laptop Bag 15.6', 'Lenovo | Laptop & Desktop RAM Module 16GB DDR5 5600MHz', 'USB-C Charger for Laptop 65W']) {
        assert.equal(isAccessory(name), true, name);
    }
});

test('isAccessory keeps laptops that name a processor or battery life', () => {
    for (const name of ['Brand New HP EliteBook 840 G9 i5 12th Gen … 32GB DDR5 RAM 1TB SSD',
        'H3C | Local AI Long Battery Life Dual OS 2-in-1 Laptop', 'ASUS TUF Gaming Laptop i7 free bag & mouse']) {
        assert.equal(isAccessory(name), false, name);
    }
});

test('isUsed flags used and refurbished listings', () => {
    for (const name of ['Asus … Condition 10/10', 'Refurbished Dell Latitude', 'Used ThinkPad T480', 'Second Hand MacBook', 'Ex-demo HP']) {
        assert.equal(isUsed(name), true, name);
    }
    for (const name of ['Brand New HP EliteBook', 'Lenovo IdeaPad Slim 3']) assert.equal(isUsed(name), false, name);
});

const row = (o) => ({ productId: 1, productName: 'ASUS Vivobook 15 Laptop i5', discountPrice: 2499, sales7d: 1, totalCommissionRate: 0.01, ...o });

test('price band is RM800 to RM12,000', () => {
    assert.equal(PRICE_MIN, 800);
    assert.equal(PRICE_MAX, 12000);
});

test('selectListings keeps a RM2,499 laptop', () => {
    assert.deepEqual(selectListings([row({})]).map(r => r.productId), [1]);
});

test('selectListings drops prices outside the band and the placeholder', () => {
    assert.deepEqual(selectListings([row({ productId: 2, discountPrice: 799 }), row({ productId: 3, discountPrice: 12001 }),
        row({ productId: 4, discountPrice: 9999999999 })]), []);
});

test('selectListings drops names without laptop or notebook', () => {
    assert.deepEqual(selectListings([row({ productName: 'ASUS Vivobook 15 i5' })]), []);
});

test('selectListings drops accessories and used listings', () => {
    assert.deepEqual(selectListings([row({ productId: 5, productName: 'Laptop Stand Aluminium', discountPrice: 900 }),
        row({ productId: 6, productName: 'Used ThinkPad T480 Laptop' })]), []);
});

test('selectListings keeps one of two rows with the same name and price', () => {
    const out = selectListings([row({ productId: 7, sales7d: 1 }), row({ productId: 8, productName: ' asus vivobook 15 laptop i5 ', sales7d: 2 })]);
    assert.deepEqual(out.map(r => r.productId), [8]);
});

const feed = { productId: 123, productName: 'ASUS Vivobook 15 Laptop', brandName: 'ASUS', discountPrice: 2499, totalCommissionRate: 0.062,
    sellerName: 'ASUS Official', pictures: ['https://my-live-01.slatic.net/p/abc.jpg'] };

test('toModelRow builds the site row', () => {
    assert.deepEqual(toModelRow(feed, 'https://c.lazada.com.my/t/x'), {
        id: 'lz-123', shop: 'lazada', name: 'ASUS Vivobook 15 Laptop', priceRm: 2499, commRate: 6.2,
        url: 'https://c.lazada.com.my/t/x', imageUrl: 'https://my-live-01.slatic.net/p/abc.jpg', shopName: 'ASUS Official', brand: 'ASUS',
    });
});

test('toModelRow keeps only images on the Lazada hosts', () => {
    assert.ok(LAZADA_IMAGE_HOSTS.includes('my-live-01.slatic.net'));
    assert.ok(LAZADA_IMAGE_HOSTS.includes('filebroker-cdn.lazada.com.my'));
    assert.equal(toModelRow({ ...feed, pictures: ['https://filebroker-cdn.lazada.com.my/a.png'] }, 'u').imageUrl, 'https://filebroker-cdn.lazada.com.my/a.png');
    assert.equal(toModelRow({ ...feed, pictures: ['https://evil.example/a.jpg'] }, 'u').imageUrl, null);
    assert.equal(toModelRow({ ...feed, pictures: ['http://my-live-01.slatic.net/a.jpg'] }, 'u').imageUrl, null);
    assert.equal(toModelRow({ ...feed, pictures: [] }, 'u').imageUrl, null);
    assert.equal(toModelRow({ ...feed, pictures: undefined, sellerName: '', brandName: undefined }, 'u').shopName, null);
});
