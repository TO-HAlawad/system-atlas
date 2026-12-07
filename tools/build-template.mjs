// Maintainers only. Bundles src/ (and three.js) into the single template file
// the skill ships: skills/system-atlas/assets/atlas-template.html.
// People who use the skill never run this; they only run build_atlas.mjs.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const three = JSON.parse(readFileSync(resolve(root, 'node_modules/three/package.json'), 'utf8'));

const result = await build({
  entryPoints: [resolve(root, 'src/app.js')],
  bundle: true,
  format: 'iife',
  minify: true,
  target: ['es2020'],
  legalComments: 'none',
  write: false,
  logLevel: 'warning',
});
// A literal "</script" inside the bundle would end the inline script early.
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const banner = `/*! System Atlas by H-Log ${pkg.version}. Copyright (c) 2026 Hekmat Alawad. MIT License. Includes three.js ${three.version}, Copyright 2010-2025 three.js authors, MIT License. */\n`;

const template = readFileSync(resolve(root, 'src/template.html'), 'utf8');
if (!template.includes('/*__ATLAS_APP__*/') || !template.includes('__ATLAS_JSON__')) throw new Error('src/template.html lost a placeholder.');
const html = template.replace('__ATLAS_VERSION__', pkg.version).replace('/*__ATLAS_APP__*/', () => banner + js);

const out = resolve(root, 'skills/system-atlas/assets/atlas-template.html');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`Wrote ${out} (${(html.length / 1024).toFixed(0)} KB)`);

// The skill must work when copied on its own, so it carries the demo model too.
copyFileSync(resolve(root, 'examples/demo/atlas.json'), resolve(root, 'skills/system-atlas/assets/example.atlas.json'));
