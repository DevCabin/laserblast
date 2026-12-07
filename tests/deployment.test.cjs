const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { build, PUBLIC_FILES } = require('../scripts/build.cjs');
const root = path.resolve(__dirname, '..');

test('Vercel runs the dependency-free static staging script', () => {
  const config = require('../vercel.json');
  assert.equal(config.framework, null);
  assert.equal(config.installCommand, '');
  assert.equal(config.buildCommand, 'node scripts/build.cjs');
  assert.equal(config.outputDirectory, 'dist');
});

test('the deploy output contains the game, its relative asset paths, and nothing else', async (t) => {
  const fixture = await fs.mkdtemp(path.join(os.tmpdir(), 'laserblast-deploy-'));
  t.after(() => fs.rm(fixture, { recursive: true, force: true }));
  for (const file of PUBLIC_FILES) {
    const dest = path.join(fixture, file);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.copyFile(path.join(root, file), dest);
  }
  await fs.mkdir(path.join(fixture, 'dist'));
  await fs.writeFile(path.join(fixture, 'dist/stale-file.txt'), 'This should not deploy.');
  await fs.writeFile(path.join(fixture, 'DEVELOPERS.md'), 'This should stay in Git.');
  const out = await build(fixture);
  const html = await fs.readFile(path.join(out, 'index.html'), 'utf8');
  assert.match(html,/<audio[^>]+preload="none"[^>]+loop/);
  const refs = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(refs.sort(), PUBLIC_FILES.filter(f => f !== 'index.html').sort());
  assert.deepEqual((await fs.readdir(out)).sort(), ['audio', 'favicon.svg', 'index.html', 'src', 'style.css']);
  assert.deepEqual((await fs.readdir(path.join(out, 'src'))).sort(), ['main.js', 'render.js', 'sim.js']);
  for (const file of PUBLIC_FILES) {
    assert.deepEqual(await fs.readFile(path.join(out, file)), await fs.readFile(path.join(root, file)));
  }
});
