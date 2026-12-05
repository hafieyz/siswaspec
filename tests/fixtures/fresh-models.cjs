// Serves the real data/models.json with every shop's date set to now.
// The site hides a shop whose prices are over 60 days old (stale-shop.cjs), so
// tests that need the real Shopee rows must not depend on the committed date.
const fs = require('fs');
const path = require('path');

async function serveFreshModels(ctx) {
  const doc = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/models.json'), 'utf8'));
  const now = new Date().toISOString();
  doc.generated_at = now;
  doc.shopee_generated_at = now;
  if (doc.lazada_generated_at) doc.lazada_generated_at = now;
  const body = JSON.stringify(doc);
  await ctx.route(/\/data\/models\.json/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body }));
}

module.exports = { serveFreshModels };
