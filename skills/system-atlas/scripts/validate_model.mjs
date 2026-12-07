#!/usr/bin/env node
// Checks a model without building anything.
//   node validate_model.mjs <atlas.json> [--json] [--strict]
// Exit code 0 = no errors (with --strict: no warnings either), 1 = problems.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { validateModel } from './lib/validate.mjs';

const flags = process.argv.slice(2).filter((a) => a.startsWith('--'));
const file = process.argv.slice(2).filter((a) => !a.startsWith('--'))[0];
if (!file) { console.error('Usage: node validate_model.mjs <atlas.json> [--json] [--strict]'); process.exit(2); }

let model;
try { model = JSON.parse(readFileSync(resolve(file), 'utf8').replace(/^\uFEFF/, '')); }
catch (e) { console.error(`Cannot read ${file} as JSON: ${e.message}`); process.exit(1); }

const res = validateModel(model);
if (flags.includes('--json')) console.log(JSON.stringify(res, null, 2));
else {
  res.errors.forEach((e) => console.log(`error: ${e}`));
  res.warnings.forEach((w) => console.log(`warning: ${w}`));
  const s = res.stats;
  console.log(`${res.errors.length} error(s), ${res.warnings.length} warning(s). ${s.nodes || 0} parts, ${s.edges || 0} connections, ${s.journeys || 0} journeys.`);
}
process.exit(res.errors.length || (flags.includes('--strict') && res.warnings.length) ? 1 : 0);
