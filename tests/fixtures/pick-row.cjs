// A Shopee row as the daily price job writes it: an Involve Asia pick with a
// pickId, an invl.me link and a price checked just now. The site shows no
// other kind of Shopee row (docs/specs/shopee-picks.md).
function pickRow(row, checkedAt = new Date().toISOString()) {
  const slug = String(row.id).replace(/[^a-z0-9]/gi, '');
  return { ...row, shop: 'shopee', pickId: 'sp-' + slug, priceCheckedAt: checkedAt, url: 'https://invl.me/' + slug };
}

module.exports = { pickRow };
