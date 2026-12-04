// Which Chromium the browser tests and Lighthouse launch. Normally Playwright's
// own browser for its version (CI installs it with `npx playwright install`).
// When that isn't installed, e.g. in a cloud workspace whose preinstalled
// browser matches a different Playwright version, fall back to CHROMIUM_PATH
// or /opt/pw-browsers/chromium. Returns null to let Playwright decide.
const fs = require('fs');

const PREINSTALLED = '/opt/pw-browsers/chromium';

function pickChromium({ playwrightPath, exists, env }) {
  if (playwrightPath && exists(playwrightPath)) return null;
  for (const p of [env.CHROMIUM_PATH, PREINSTALLED]) if (p && exists(p)) return p;
  return null;
}

/** The executablePath to launch with, or undefined for Playwright's own. */
function chromiumExecutable() {
  const { chromium } = require('playwright');
  let playwrightPath = null;
  try { playwrightPath = chromium.executablePath(); } catch { /* unknown platform */ }
  return pickChromium({ playwrightPath, exists: fs.existsSync, env: process.env }) || undefined;
}

module.exports = { pickChromium, chromiumExecutable };
