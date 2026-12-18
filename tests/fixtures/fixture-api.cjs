// Mock of the API's read endpoints for browser tests (docs/specs/real-data-only.md).
// The site ships no sample reviews any more, so a test that needs reviews or
// Q&A on screen calls serveFixtureApi(ctx) AFTER its own railway.app route (tests/browser/*.cjs):
// Playwright runs the newest matching route first, and anything that is not a
// GET of /api/submissions or /api/qa falls back to the test's own handler.
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, 'api');
const read = (f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const FIXTURE = { submissions: read('submissions.json'), qa: read('qa.json') };
const CORS = { 'access-control-allow-origin': '*' };

// opts.submissions / opts.qa: an array to serve instead of the fixture, or a
// number to answer with that HTTP status, or 'abort' to fail the request.
// opts.delayMs: answer that much later, like a slow phone network.
async function serveFixtureApi(ctx, opts = {}) {
  await ctx.route(/railway\.app\/api\/(submissions|qa)$/, async (r) => {
    if (r.request().method() !== 'GET') return r.fallback();
    if (opts.delayMs) await new Promise((done) => setTimeout(done, opts.delayMs));
    const key = /\/qa$/.test(r.request().url()) ? 'qa' : 'submissions';
    const v = key in opts ? opts[key] : FIXTURE[key];
    if (v === 'abort') return r.abort();
    if (typeof v === 'number') return r.fulfill({ status: v, contentType: 'application/json', headers: CORS, body: '{"detail":"down"}' });
    return r.fulfill({ status: 200, contentType: 'application/json', headers: CORS, body: JSON.stringify(v) });
  });
}

module.exports = { serveFixtureApi, FIXTURE };
