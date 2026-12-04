// A stray "}" in a stylesheet is not a syntax error the browser reports: it
// becomes part of the next selector, and that whole rule is silently dropped.
// One left over from #37 hid `.share-step { border: 0 }` for months and gave
// the Kongsi form a white box in dark mode. Catch it here instead.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Line numbers of braces that don't match, ignoring comments and strings.
export function unbalancedBraces(css) {
  const out = [];
  const open = [];
  let line = 1;
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === '\n') line++;
    else if (c === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      const stop = end === -1 ? css.length : end + 2;
      for (let j = i; j < stop; j++) if (css[j] === '\n') line++;
      i = stop - 1;
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < css.length && css[j] !== c && css[j] !== '\n') j += css[j] === '\\' ? 2 : 1;
      i = j;
    } else if (c === '{') open.push(line);
    else if (c === '}') { if (open.length) open.pop(); else out.push(line); }
  }
  return out.concat(open);
}

test('unbalancedBraces finds a stray closing brace and an unclosed block', () => {
  assert.deepEqual(unbalancedBraces('a { b: c; }\n}\n.d { e: f; }'), [2]);
  assert.deepEqual(unbalancedBraces('@media x {\n a { b: c; }\n'), [1]);
  assert.deepEqual(unbalancedBraces('/* } { */ a { content: "}"; }'), []);
});

for (const file of ['styles.css', 'src/styles/islands.css']) {
  test(`${file} has balanced braces`, () => {
    assert.deepEqual(unbalancedBraces(readFileSync(file, 'utf8')), [], `unmatched brace(s) in ${file} at these lines`);
  });
}
