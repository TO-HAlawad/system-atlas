#!/usr/bin/env node
// Turns a model (atlas.json) into one self-contained HTML file.
//   node build_atlas.mjs <atlas.json> [out.html] [--strip-evidence]
// Checks the model first; errors stop the build. --strip-evidence leaves file
// paths out of the page, for maps shared outside the team.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateModel } from './lib/validate.mjs';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!args[0]) { console.error('Usage: node build_atlas.mjs <atlas.json> [out.html] [--strip-evidence]'); process.exit(2); }
const src = resolve(args[0]);
const out = resolve(args[1] || src.replace(/\.json$/i, '') + '.html');
const here = dirname(fileURLToPath(import.meta.url));

let model;
try { model = JSON.parse(readFileSync(src, 'utf8').replace(/^\uFEFF/, '')); }
catch (e) { console.error(`Cannot read ${src} as JSON: ${e.message}`); process.exit(1); }

const { errors, warnings, stats } = validateModel(model);
warnings.forEach((w) => console.warn(`warning: ${w}`));
if (errors.length) {
  errors.forEach((e) => console.error(`error: ${e}`));
  console.error(`\n${errors.length} error(s). Fix the model and run again. Nothing was written.`);
  process.exit(1);
}

const templatePath = resolve(here, '../assets/atlas-template.html');
let template;
try { template = readFileSync(templatePath, 'utf8'); }
catch (e) { console.error(`Template not found at ${templatePath}. The skill folder is incomplete.`); process.exit(1); }

const strip = process.argv.includes('--strip-evidence');
const dropEvidence = (v) => {
  if (Array.isArray(v)) v.forEach(dropEvidence);
  else if (v && typeof v === 'object') { delete v.evidence; Object.values(v).forEach(dropEvidence); }
};
if (strip) dropEvidence(model);

// The model sits inside a <script type="application/json"> block. Escaping "<"
// keeps any text in the model from closing that block or opening a tag.
const json = JSON.stringify(model).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const title = String((model.meta || {}).title || 'System Atlas').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const html = template.replace('__ATLAS_JSON__', () => json).replace('<title>System Atlas by H-Log</title>', () => `<title>${title}</title>`);
writeFileSync(out, html);

console.log(`Wrote ${out} (${(html.length / 1024).toFixed(0)} KB)`);
console.log(`${stats.nodes} parts, ${stats.edges} connections, ${stats.journeys} journeys, ${stats.failures} what-ifs, ${stats.guides} guides.` + (stats.inferredNodes ? ` ${stats.inferredNodes} parts are marked as assumptions.` : ''));
if (warnings.length) console.log(`${warnings.length} warning(s) above are worth a look.`);
