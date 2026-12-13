import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ROOT } from './helpers.js';

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]);
const srcFiles = walk(join(ROOT, 'src')).filter((p) => p.endsWith('.js'));
const rel = (p) => relative(ROOT, p).replaceAll('\\', '/');

test('Math.random is not used in src/ outside src/audio', () => {
  const strip = (c) => c.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const bad = srcFiles.filter((p) => !rel(p).startsWith('src/audio/') && /Math\.random/.test(strip(readFileSync(p, 'utf8'))));
  assert.deepEqual(bad.map(rel), []);
});

test('simulation folders never touch the DOM or a canvas', () => {
  const sim = srcFiles.filter((p) => /^src\/(core|world|entities|ai|systems)\//.test(rel(p)));
  const bad = [];
  for (const p of sim) {
    const code = readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    if (/(?<![.\w'"])(document|window|localStorage|HTMLElement|getContext|requestAnimationFrame|OffscreenCanvas|Image)\b(?!\s*:)/.test(code)) bad.push(rel(p));
  }
  assert.deepEqual(bad, []);
});

test('every exported function and public class method has a JSDoc comment', () => {
  const missing = [];
  const documented = (lines, i) => {
    let j = i - 1;
    while (j >= 0 && lines[j].trim() === '') j--;
    return j >= 0 && lines[j].trim().endsWith('*/');
  };
  for (const p of srcFiles) {
    const lines = readFileSync(p, 'utf8').split('\n');
    let inClass = false;
    lines.forEach((line, i) => {
      if (/^export (async )?function /.test(line) && !documented(lines, i)) missing.push(rel(p) + ':' + (i + 1));
      // A class marked @implements mirrors a browser interface method for method; skip its methods.
      if (/^export class /.test(line)) { inClass = !/@implements/.test(lines[i - 1] || ''); return; }
      if (/^\S/.test(line) && !/^}/.test(line)) inClass = false;
      // Public methods of exported classes: two-space indent, not starting with _ (private by convention).
      const m = inClass && /^  (?:static |async |get |set )*([A-Za-z]\w*)\s*\([^)]*\)\s*\{/.exec(line);
      if (m && !['if', 'for', 'while', 'switch'].includes(m[1]) && !documented(lines, i)) missing.push(rel(p) + ':' + (i + 1) + ' ' + m[1]);
    });
  }
  assert.deepEqual(missing, []);
});

test('files stay small: one job per file (aim under 300 lines, never over 400)', () => {
  const sizes = srcFiles.map((p) => [rel(p), readFileSync(p, 'utf8').split('\n').length]);
  const big = sizes.filter(([, n]) => n > 300);
  if (big.length) console.log('Files over 300 lines:', big.map(([p, n]) => p + ' ' + n).join(', '));
  assert.deepEqual(sizes.filter(([, n]) => n > 400), []);
});
