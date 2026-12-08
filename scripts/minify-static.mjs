// Minifies the old site's scripts and stylesheet in dist/ (site audit,
// 2026-12-08: about 96 KB to 48 KB after Brotli on a first visit). The
// sources keep their comments; only the copies in dist/ are minified.
//
// The scripts are classic <script defer> files that share globals (app,
// advisor ...), so they are minified as scripts, not modules, and top-level
// names are never renamed or dropped.
import { minify } from 'rolldown/utils';
import { transform } from 'lightningcss';

export async function minifyJs(filename, code) {
  const r = await minify(filename, code, { module: false, mangle: { toplevel: false }, compress: true });
  if (r.errors?.length) throw new Error(`${filename}: ${r.errors.map((e) => e.message).join('; ')}`);
  return r.code;
}

// The oldest browsers styles.css already works in, as written: oklch() and
// svh need Chrome 111, Safari 15.4 and Firefox 113. With these targets
// Lightning CSS never emits newer syntax than the source (without them it
// turns min-width media queries into range syntax, which Safari only reads
// from 16.4).
const v = (major, minor = 0) => (major << 16) | (minor << 8);
const TARGETS = { chrome: v(111), safari: v(15, 4), ios_saf: v(15, 4), firefox: v(113), edge: v(111) };

export function minifyCss(filename, code) {
  const r = transform({ filename, code: Buffer.from(code), minify: true, errorRecovery: false, targets: TARGETS });
  return r.code.toString();
}
