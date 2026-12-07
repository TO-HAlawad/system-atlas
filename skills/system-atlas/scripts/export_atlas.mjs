#!/usr/bin/env node
// Text forms of a model, for READMEs, wikis, terminals and chat.
//   node export_atlas.mjs <atlas.json> --format mermaid|markdown|text [--out file]
// Without --out the result goes to standard output.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { validateModel } from './lib/validate.mjs';
import { toMermaid, toMarkdown, toText } from './lib/export.mjs';

const argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
const file = argv.filter((a, i) => !a.startsWith('--') && !(argv[i - 1] || '').startsWith('--'))[0];
const format = opt('--format') || 'markdown';
const formats = { mermaid: toMermaid, markdown: toMarkdown, text: toText };
if (!file || !formats[format]) { console.error('Usage: node export_atlas.mjs <atlas.json> --format mermaid|markdown|text [--out file]'); process.exit(2); }

let model;
try { model = JSON.parse(readFileSync(resolve(file), 'utf8').replace(/^\uFEFF/, '')); }
catch (e) { console.error(`Cannot read ${file} as JSON: ${e.message}`); process.exit(1); }
const { errors } = validateModel(model);
if (errors.length) { errors.forEach((e) => console.error(`error: ${e}`)); process.exit(1); }

const text = formats[format](model);
const out = opt('--out');
if (out) { writeFileSync(resolve(out), text); console.error(`Wrote ${resolve(out)}`); } else process.stdout.write(text);
