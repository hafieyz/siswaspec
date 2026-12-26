/* Sharing one laptop from Cari Model or a chat card (docs/specs/listing-share.md).
 * Says what each side of the Kongsi sheet (share-sheet.js) holds; app.js loads
 * both on the first tap.
 *
 * ListingShare.open(o) with o = { name, priceRm, priceFrom, used, shop, url,
 *   date, specs: { cpu, gpu, ramGb, storageGb }, event }
 */
(function (root) {
  'use strict';
  const size = (v) => (typeof v === 'number' && v > 0 ? advisor.formatGb(v) : '');
  // "NVIDIA (unspecified)" tells nobody anything.
  const part = (v) => (typeof v === 'string' && !/unspecified/i.test(v) ? v.replace(/\s+/g, ' ').trim().slice(0, 60) : '');

  function open(o) {
    const name = String(o.name || '').replace(/\s+/g, ' ').trim();
    const shop = tr('wa.at-shop', { shop: o.shop === 'lazada' ? 'Lazada' : 'Shopee' }).trim();
    const n = Number(o.priceRm);
    const price = Number.isFinite(n) && n > 0 ? app.priceText(n, o.priceFrom === true) : '';
    const ts = Date.parse(o.date || '');
    const day = Number.isFinite(ts) ? new Date(ts).toLocaleDateString(app.locale(), { day: 'numeric', month: 'short' }) : '';
    const s = o.specs || {};
    // Known specs only: what we don't know is left out, not guessed.
    const specs = [['CPU', part(s.cpu)], ['GPU', part(s.gpu)], ['RAM', size(s.ramGb)], [tr('spec.storage'), size(s.storageGb)]].filter((r) => r[1]);
    // A used laptop's price means little without saying it is used.
    const used = o.used === true ? [[tr('lst.condition'), tr('models.used')]] : [];
    const foundOn = tr('wa.found-on');

    const friend = () => ({
      event: o.event + '_friend', note: tr('lst.friend-note'), toggle: null, link: app.SITE_URL,
      copy: { label: tr('sheet.copy'), text: o.url },
      card: { tone: 'friend', title: tr('wa.is-this-ok'), sub: [], foot: tr('lst.friend-foot'), name: name, price: price,
        priceNote: day ? shop + ', ' + day : shop, rows: [...used, ...specs] },
      text: [tr('wa.is-this-ok'), name, ...used.map((r) => r[1]),
        (price ? price + ' ' + shop : tr('wa.at', { shopLabel: o.shop === 'lazada' ? 'Lazada' : 'Shopee' })) + (day ? tr('wa.price-on', { date: day }) : ''),
        o.url, '', foundOn].join('\n')
    });
    const seller = ({ extra }) => {
      const found = extra ? [[tr('lst.price-found'), price], ...used] : [];
      return {
        event: o.event + '_seller', note: tr('qms.seller-note'), link: app.SITE_URL, copy: { label: tr('sheet.copy-message') },
        toggle: price ? { label: tr('lst.show-price'), hint: tr('lst.show-price-hint') } : null,
        card: { tone: 'seller', title: tr('lst.seller-title'), sub: [tr('lst.seller-sub')], foot: tr('qms.seller-foot'), name: name, rows: [...specs, ...found] },
        text: [tr('lst.seller-ask'), name, ...found.map((r) => r.join(': ')), tr('lst.how-much'), '', foundOn].join('\n')
      };
    };
    ShareSheet.open({ title: tr('lst.sheet-title'), side: 'friend', sides: { friend: friend, seller: seller } });
  }
  root.ListingShare = { open };
})(window);
