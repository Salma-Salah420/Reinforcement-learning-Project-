// Verify that the rebuilt web simulation contains executable client scripts.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { Script } = require('node:vm');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
execFileSync(process.execPath, ['tools/build.cjs'], { cwd: root, stdio: 'inherit' });
const html = fs.readFileSync(path.join(root, 'dist', 'simulation.html'), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
assert.ok(scripts.length >= 1, 'Expected inline simulation scripts');
for (const [index, match] of scripts.entries()) {
  try {
    new Script(match[1], { filename: 'simulation-inline-' + index + '.js' });
  } catch (error) {
    throw new Error(`Inline script ${index} in dist/simulation.html: ${error.message}`);
  }
}
console.log('Rebuilt simulation scripts parsed successfully.');
