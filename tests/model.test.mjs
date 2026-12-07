import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { validateModel } from '../skills/system-atlas/scripts/lib/validate.mjs';
import { toMermaid, toMarkdown, toText } from '../skills/system-atlas/scripts/lib/export.mjs';
import { computeLayout } from '../src/layout.js';

const load = (p) => JSON.parse(readFileSync(resolve(p), 'utf8'));
const demo = () => load('examples/demo/atlas.json');
const scripts = resolve('skills/system-atlas/scripts');

test('demo and starter models have no errors', () => {
  assert.deepEqual(validateModel(demo()).errors, []);
  assert.deepEqual(validateModel(load('skills/system-atlas/assets/starter.atlas.json')).errors, []);
});

test('the copy shipped inside the skill matches the demo', () => {
  assert.deepEqual(load('skills/system-atlas/assets/example.atlas.json'), demo());
});

test('broken references are errors', () => {
  const m = demo();
  m.edges.push({ from: 'gateway', to: 'nowhere' });
  m.journeys[0].steps[0].path.push('ghostNode');
  m.nodes[0].layer = 'missing';
  const { errors } = validateModel(m);
  assert.ok(errors.some((e) => e.includes('nowhere')));
  assert.ok(errors.some((e) => e.includes('ghostNode')));
  assert.ok(errors.some((e) => e.includes('missing')));
});

test('a node with neither evidence nor inferred is a warning', () => {
  const m = demo();
  delete m.nodes[1].evidence;
  assert.ok(validateModel(m).warnings.some((w) => w.includes(m.nodes[1].id) && w.includes('inferred')));
});

test('secret-shaped values stop the build', () => {
  const samples = ['postgres://admin:hunter2pass@db.internal:5432/app', 'ghp_' + 'a'.repeat(36), '-----BEGIN RSA PRIVATE KEY-----', 'AKIA' + 'ABCDEFGHIJKLMNOP'];
  for (const s of samples) {
    const m = demo();
    m.nodes[3].detail = `Connects with ${s}`;
    assert.ok(validateModel(m).errors.some((e) => e.includes('nodes[3].detail')), s);
  }
  const names = demo();
  names.nodes[3].detail = 'Reads `DATABASE_URL` and `STRIPE_WEBHOOK_SECRET` from the secret store.';
  assert.deepEqual(validateModel(names).errors, []);
});

test('layout places every node without overlap', () => {
  for (const m of [demo(), load('skills/system-atlas/assets/starter.atlas.json'), big(140)]) {
    const l = computeLayout(m);
    const ids = m.nodes.map((n) => n.id);
    ids.forEach((id) => { const p = l.nodes[id]; assert.ok(p && Number.isFinite(p.x) && Number.isFinite(p.z), id); });
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const a = l.nodes[ids[i]], b = l.nodes[ids[j]];
      assert.ok(!(Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 1e-6 && Math.abs(a.z - b.z) < (a.d + b.d) / 2 - 1e-6), `${ids[i]} overlaps ${ids[j]}`);
    }
  }
});

test('a database sits behind the service that owns it', () => {
  const l = computeLayout(demo());
  assert.ok(Math.abs(l.nodes.dbOrders.x - l.nodes.orders.x) < 1.5);
  assert.ok(l.nodes.dbOrders.z > l.nodes.orders.z);
});

test('ghost nodes are laid out with the rest', () => {
  const m = demo();
  const g = m.guides.find((x) => x.ghost).ghost;
  const l = computeLayout(m, g);
  assert.ok(l.nodes.newSvc && l.nodes.newDb);
});

test('exports mention every node', () => {
  const m = demo();
  const mermaid = toMermaid(m), md = toMarkdown(m), txt = toText(m);
  assert.ok(mermaid.startsWith('flowchart TB'));
  m.nodes.forEach((n) => { assert.ok(mermaid.includes(n.id)); assert.ok(md.includes(n.name)); });
  assert.ok(txt.includes('Connections'));
});

test('build writes one self-contained page and escapes the model', () => {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-'));
  const m = demo();
  m.meta.title = 'T </script><script>alert(1)</script>';
  const src = join(dir, 'a.json'), out = join(dir, 'a.html');
  execFileSync(process.execPath, ['-e', `require('fs').writeFileSync(${JSON.stringify(src)}, ${JSON.stringify(JSON.stringify(m))})`]);
  execFileSync(process.execPath, [join(scripts, 'build_atlas.mjs'), src, out]);
  const html = readFileSync(out, 'utf8');
  assert.ok(!html.includes('<script>alert(1)'));
  assert.ok(!html.includes('__ATLAS_JSON__'));
  assert.ok(!/<(script|link|img)[^>]+(src|href)=["']https?:/i.test(html), 'no external resources');
  const data = /<script type="application\/json" id="atlas-data">([\s\S]*?)<\/script>/.exec(html)[1];
  assert.equal(JSON.parse(data).meta.title, m.meta.title);
});

test('--strip-evidence leaves no file paths in the page', () => {
  const out = join(mkdtempSync(join(tmpdir(), 'atlas-')), 'p.html');
  execFileSync(process.execPath, [join(scripts, 'build_atlas.mjs'), resolve('examples/demo/atlas.json'), out, '--strip-evidence']);
  const data = /<script type="application\/json" id="atlas-data">([\s\S]*?)<\/script>/.exec(readFileSync(out, 'utf8'))[1];
  assert.ok(!data.includes('"evidence"'));
  assert.ok(demo().nodes.some((n) => n.evidence), 'the source model keeps them');
});

test('build refuses a model with errors', () => {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-'));
  const src = join(dir, 'bad.json');
  execFileSync(process.execPath, ['-e', `require('fs').writeFileSync(${JSON.stringify(src)}, '{"atlas":1,"meta":{},"layers":[],"nodes":[]}')`]);
  const r = spawnSync(process.execPath, [join(scripts, 'build_atlas.mjs'), src, join(dir, 'bad.html')]);
  assert.equal(r.status, 1);
});

function big(n) {
  const layers = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: id }));
  layers.push({ id: 'r', name: 'r', lane: 'right' }, { id: 'l', name: 'l', lane: 'left' });
  const nodes = [], edges = [];
  for (let i = 0; i < n; i++) nodes.push({ id: 'n' + i, layer: layers[i % layers.length].id, name: 'N' + i, inferred: true, replicas: i % 9 === 0 ? 3 : 1 });
  for (let i = 0; i < n * 2; i++) { const a = (i * 7) % n, b = (i * 13 + 5) % n; if (a !== b) edges.push({ from: 'n' + a, to: 'n' + b }); }
  return { atlas: 1, meta: { title: 'big' }, layers, nodes, edges };
}

test('the example model has no warnings (agents copy it)', () => {
  assert.deepEqual(validateModel(demo()).warnings, []);
});
