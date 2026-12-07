const { copyFile, mkdir, rm } = require('node:fs/promises');
const { dirname, join, resolve } = require('node:path');

// List only the files the browser needs. Docs and test fixtures stay in Git.
const PUBLIC_FILES = Object.freeze([
  'index.html', 'style.css', 'favicon.svg', 'src/sim.js', 'src/render.js', 'src/main.js', 'audio/neon-groove.mp3'
]);

async function build(root = resolve(__dirname, '..')) {
  const output = join(root, 'dist');
  await rm(output, { recursive: true, force: true });
  for (const file of PUBLIC_FILES) {
    const target = join(output, file);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(join(root, file), target);
  }
  return output;
}

if (require.main === module) {
  build().then(() => console.log('Prepared LASERBLAST static site in dist/')).catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
module.exports = { build, PUBLIC_FILES };
