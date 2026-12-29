// Serves the real data/models.json with every shop's and price's date set to now.
// The site hides a shop whose prices are over 60 days old (stale-shop.cjs), so
// tests that need the real Shopee rows must not depend on the committed date.
// It also hides a Shopee price checked over 48 hours ago (teroka-picks.cjs).
const fs = require('fs');
const path = require('path');

// extraModels: listings added to the real ones, for checks the live data may
// no longer cover (each copies a real row of its shop, then overrides fields).
async function serveFreshModels(ctx, { extraModels = [] } = {}) {
  const doc = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/models.json'), 'utf8'));
  for (const extra of extraModels) {
    const base = doc.models.find((m) => m.shop === extra.shop && !m.pickId);
    doc.models.push({ ...base, ...extra });
  }
  const now = new Date().toISOString();
  doc.generated_at = now;
  doc.shopee_generated_at = now;
  if (doc.lazada_generated_at) doc.lazada_generated_at = now;
  for (const m of doc.models) if (m.priceCheckedAt) m.priceCheckedAt = now;
  const body = JSON.stringify(doc);
  await ctx.route(/\/data\/models\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body }));
}

module.exports = { serveFreshModels };
