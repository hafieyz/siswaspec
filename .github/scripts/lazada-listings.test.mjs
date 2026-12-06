import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isAccessory, isUsed, PRICE_MIN, PRICE_MAX, LAZADA_IMAGE_HOSTS, selectListings, toModelRow, makeTrackingLinks, LINK_BATCH } from './lazada-listings.mjs';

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

test('isUsed flags "like new" wording, bare condition scores and old Intel generations', () => {
    for (const name of [
        'MSI i7 High end gaming laptop 7Th Gen like 10/10 with Box Orignal Charger 16Gb Ram',
        'Dell Latitude 5490 i5 Like New',
        'HP ProBook i5 9/10 mint',
        'Lenovo ThinkPad i5 8th Gen 8GB',
        'Dell Latitude i7 4th gen',
        'Dell Latitude i7 7th-gen 16GB',
        'Intel Core i5 8th-Gen ThinkPad',
        'MacBook Air M1 like-new',
    ]) assert.equal(isUsed(name), true, name);
    for (const name of [
        'ASUS | New 3rd Gen Core AI Ultra-thin Laptop',
        'New Microsoft Surface Pro 8 | i7 11th Gen | 16GB RAM | 1TB SSD',
        'New Dell Latitude 7450 Ultra 7 14th Gen | 32GB DDR5 RAM',
        'Brand New HP EliteBook 840 G9 i5 12th Gen | 3 Years Warranty',
        'Acer Aspire 5 with box and charger',
        'ASUS Vivobook 14 1920x1080 FHD',
        'Lenovo V14 i5 Windows 10/11 Pro',
        'ASUS Vivobook i5 13th Gen 512GB PCIe 4th Gen SSD',
        'HP Victus 8th Gen AMD Ryzen 7 8845HS',
        'Lenovo Legion 5 15ARP8 5th gen Ryzen',
        'Lenovo Ryzen 5 7530U 8/10 core',
        'MSI Thin 15 i7 6/10 core',
        'ASUS Wifi 6 | 8/10 threads',
    ]) assert.equal(isUsed(name), false, name);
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

test('selectListings never lets commission pick between duplicates', () => {
    const out = selectListings([row({ productId: 9, sales7d: 1, totalCommissionRate: 0.01 }), row({ productId: 10, sales7d: 1, totalCommissionRate: 0.1 })]);
    assert.deepEqual(out.map(r => r.productId), [9]);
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
    // The fetch report of 2026-12-06 put all 87 photos left out on this host.
    assert.equal(toModelRow({ ...feed, pictures: ['https://sg-test-11.slatic.net/p/a.jpg'] }, 'u').imageUrl, 'https://sg-test-11.slatic.net/p/a.jpg');
    assert.equal(toModelRow({ ...feed, pictures: ['https://sg-test-11.slatic.net.evil.example/a.jpg'] }, 'u').imageUrl, null);
    assert.equal(toModelRow({ ...feed, pictures: ['https://filebroker-cdn.lazada.com.my/a.png'] }, 'u').imageUrl, 'https://filebroker-cdn.lazada.com.my/a.png');
    assert.equal(toModelRow({ ...feed, pictures: ['https://evil.example/a.jpg'] }, 'u').imageUrl, null);
    assert.equal(toModelRow({ ...feed, pictures: ['http://my-live-01.slatic.net/a.jpg'] }, 'u').imageUrl, null);
    assert.equal(toModelRow({ ...feed, pictures: [] }, 'u').imageUrl, null);
    assert.equal(toModelRow({ ...feed, pictures: undefined, sellerName: '', brandName: undefined }, 'u').shopName, null);
});

// Fake /marketing/getlink answering in the shape the probe saw.
function fakeGetLink({ failWhen = () => false, linkFor = (id) => `https://s.lazada.com.my/s.${id}?t=x` } = {}) {
    const calls = [];
    const fetchImpl = async (url) => {
        const q = new URL(url).searchParams;
        calls.push({ path: new URL(url).pathname, inputType: q.get('inputType'), ids: q.get('inputValue').split(','), subIdObject: q.get('subIdObject'), userToken: q.get('userToken') });
        const ids = q.get('inputValue').split(',');
        const body = failWhen(ids)
            ? { code: 'ServiceError', message: 'boom' }
            : { code: '0', result: { data: { productBatchGetLinkInfoList: ids.map(id => ({ productId: id, regularPromotionLink: linkFor(id), productName: 'x' })) } } };
        return { status: 200, text: async () => JSON.stringify(body) };
    };
    return { calls, fetchImpl };
}
const keys = { userToken: 'tok', appKey: 'k', secret: 's' };

test('makeTrackingLinks links every id, tagged siswaspec, in batches', async () => {
    const ids = Array.from({ length: LINK_BATCH + 3 }, (_, i) => 1000 + i);
    const { calls, fetchImpl } = fakeGetLink();
    const links = await makeTrackingLinks(ids, { ...keys, fetchImpl });
    assert.equal(links.size, ids.length);
    assert.equal(links.get('1000'), 'https://s.lazada.com.my/s.1000?t=x');
    assert.equal(calls.length, 2);
    assert.equal(calls[0].path, '/rest/marketing/getlink');
    assert.equal(calls[0].inputType, 'productId');
    assert.equal(calls[0].ids.length, LINK_BATCH);
    assert.deepEqual(JSON.parse(calls[0].subIdObject), { subId1: 'siswaspec' });
    assert.equal(calls[0].userToken, 'tok');
});

test('makeTrackingLinks leaves out only the ids of a failed batch', async () => {
    const ids = Array.from({ length: LINK_BATCH * 2 }, (_, i) => 1000 + i);
    const { fetchImpl } = fakeGetLink({ failWhen: (got) => got.includes('1000') });
    const links = await makeTrackingLinks(ids, { ...keys, fetchImpl });
    assert.equal(links.size, LINK_BATCH);
    assert.equal(links.has('1000'), false);
    assert.equal(links.has(String(1000 + LINK_BATCH)), true);
});

test('makeTrackingLinks leaves out a network error and a link on another host', async () => {
    const { fetchImpl } = fakeGetLink({ linkFor: (id) => (id === '2' ? 'https://evil.example/s.2' : `https://s.lazada.com.my/s.${id}`) });
    const links = await makeTrackingLinks([1, 2], { ...keys, fetchImpl });
    assert.deepEqual([...links.keys()], ['1']);
    const down = await makeTrackingLinks([1], { ...keys, fetchImpl: async () => { throw new Error('ECONNRESET'); } });
    assert.equal(down.size, 0);
});

test('makeTrackingLinks makes no calls for no ids', async () => {
    const { calls, fetchImpl } = fakeGetLink();
    assert.equal((await makeTrackingLinks([], { ...keys, fetchImpl })).size, 0);
    assert.equal(calls.length, 0);
});
