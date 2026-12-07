// Model checks shared by validate_model.mjs and build_atlas.mjs.
// Returns { errors: [...], warnings: [...], stats: {...} }. Errors block a build.

export const NODE_KINDS = ['service', 'worker', 'gateway', 'frontend', 'database', 'cache', 'queue', 'storage', 'edge', 'client', 'person', 'external', 'tool', 'job', 'other'];
export const EDGE_KINDS = ['sync', 'async', 'data', 'deploy', 'link'];
export const SIZES = ['s', 'm', 'l', 'xl'];
export const LANES = ['main', 'left', 'right'];
export const THEMES = ['paper', 'midnight', 'blueprint', 'brutalist'];
export const BLOCK_TYPES = ['text', 'steps', 'code', 'table', 'warn'];

const ID = /^[A-Za-z][A-Za-z0-9_-]{0,47}$/;
const COLOR = /^(l[1-8]|#[0-9a-fA-F]{6})$/;
// Shapes that look like a secret value rather than the name of one.
const SECRET_PATTERNS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'],
  [/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b/, 'a GitHub token'],
  [/\bgithub_pat_[A-Za-z0-9_]{40,}\b/, 'a GitHub token'],
  [/\bsk-[A-Za-z0-9_-]{24,}\b/, 'an API key'],
  [/\bxox[abprs]-[A-Za-z0-9-]{10,}\b/, 'a Slack token'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'an AWS access key id'],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/, 'a JWT'],
  [/\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s/@]{3,}@/i, 'a URL with a password in it'],
];

export function validateModel(m) {
  const errors = [], warnings = [];
  const err = (s) => errors.push(s), warn = (s) => warnings.push(s);
  if (!m || typeof m !== 'object' || Array.isArray(m)) return { errors: ['The model must be a JSON object.'], warnings, stats: {} };
  if (m.atlas !== 1) err('"atlas" must be 1 (the model format version).');

  const meta = m.meta || {};
  if (!str(meta.title)) err('meta.title is required.');
  if (meta.direction && !['ltr', 'rtl'].includes(meta.direction)) err('meta.direction must be "ltr" or "rtl".');
  if (meta.theme && !THEMES.includes(meta.theme)) err(`meta.theme must be one of: ${THEMES.join(', ')}.`);
  if (meta.language && !/^[a-z]{2,3}(-[A-Za-z0-9]+)*$/.test(meta.language)) err('meta.language must be a language tag such as "en" or "ar".');

  const layers = arr(m.layers), nodes = arr(m.nodes), edges = arr(m.edges);
  if (!layers.length) err('layers: at least one layer is required.');
  if (!nodes.length) err('nodes: at least one node is required.');

  const layerIds = new Set();
  layers.forEach((l, i) => {
    const at = `layers[${i}]`;
    if (!ID.test(l.id || '')) err(`${at}.id is missing or not a simple id (letters, digits, - and _).`);
    else if (layerIds.has(l.id)) err(`${at}.id "${l.id}" is used twice.`);
    layerIds.add(l.id);
    if (!str(l.name)) err(`${at}.name is required.`);
    if (l.lane && !LANES.includes(l.lane)) err(`${at}.lane must be one of: ${LANES.join(', ')}.`);
    if (l.color && !COLOR.test(l.color)) err(`${at}.color must be l1..l8 or a #rrggbb colour.`);
  });
  if (layers.length && !layers.some((l) => !l.lane || l.lane === 'main')) err('layers: at least one layer must be in the main lane (no "lane", or "lane": "main").');

  const zoneIds = new Set();
  arr(m.zones).forEach((z, i) => {
    if (!ID.test(z.id || '')) err(`zones[${i}].id is missing or not a simple id.`);
    if (!str(z.name)) err(`zones[${i}].name is required.`);
    zoneIds.add(z.id);
  });

  const nodeIds = new Set();
  const checkNode = (n, at, known) => {
    if (!ID.test(n.id || '')) { err(`${at}.id is missing or not a simple id (letters, digits, - and _).`); return; }
    if (known.has(n.id)) err(`${at}.id "${n.id}" is used twice.`);
    known.add(n.id);
    if (!layerIds.has(n.layer)) err(`${at} ("${n.id}"): layer "${n.layer}" is not defined in layers.`);
    if (!str(n.name)) err(`${at} ("${n.id}"): name is required (the plain-language name).`);
    if (!str(n.real)) warn(`${at} ("${n.id}"): no "real" name. People will not be able to match it to the code.`);
    if (!str(n.plain)) warn(`${at} ("${n.id}"): no "plain" explanation.`);
    if (n.kind && !NODE_KINDS.includes(n.kind)) err(`${at} ("${n.id}"): kind "${n.kind}" is not one of: ${NODE_KINDS.join(', ')}.`);
    if (n.size && !SIZES.includes(n.size)) err(`${at} ("${n.id}"): size must be one of: ${SIZES.join(', ')}.`);
    if (n.zone && !zoneIds.has(n.zone)) err(`${at} ("${n.id}"): zone "${n.zone}" is not defined in zones.`);
    if (n.replicas !== undefined && !(Number.isInteger(n.replicas) && n.replicas >= 1)) err(`${at} ("${n.id}"): replicas must be a whole number, 1 or more.`);
  };
  nodes.forEach((n, i) => {
    checkNode(n, `nodes[${i}]`, nodeIds);
    if (!hasEvidence(n) && n.inferred !== true) warn(`nodes[${i}] ("${n.id}"): no evidence and not marked "inferred": true. Say where this was seen, or mark it as an assumption.`);
  });

  const checkEdge = (e, at, ids) => {
    if (!ids.has(e.from)) err(`${at}: "from" points to "${e.from}", which is not a node.`);
    if (!ids.has(e.to)) err(`${at}: "to" points to "${e.to}", which is not a node.`);
    if (e.from === e.to && e.from !== undefined) err(`${at}: a node cannot connect to itself ("${e.from}").`);
    if (e.kind && !EDGE_KINDS.includes(e.kind)) err(`${at}: kind "${e.kind}" is not one of: ${EDGE_KINDS.join(', ')}.`);
  };
  const seenEdge = new Set();
  edges.forEach((e, i) => {
    checkEdge(e, `edges[${i}]`, nodeIds);
    const key = `${e.from}>${e.to}>${e.kind || 'sync'}`;
    if (seenEdge.has(key)) warn(`edges[${i}]: duplicate of an earlier ${e.from} → ${e.to} edge.`);
    seenEdge.add(key);
  });

  const connected = new Set();
  edges.forEach((e) => { connected.add(e.from); connected.add(e.to); });
  nodes.forEach((n) => { if (n.id && !connected.has(n.id)) warn(`node "${n.id}" has no connections. Is something missing, or should it be removed?`); });

  const journeyIds = new Set();
  arr(m.journeys).forEach((j, i) => {
    const at = `journeys[${i}]`;
    if (!ID.test(j.id || '')) err(`${at}.id is missing or not a simple id.`);
    else if (journeyIds.has(j.id)) err(`${at}.id "${j.id}" is used twice.`);
    journeyIds.add(j.id);
    if (!str(j.name)) err(`${at}.name is required.`);
    if (!arr(j.steps).length) err(`${at}: at least one step is required.`);
    arr(j.steps).forEach((s, k) => {
      const sat = `${at}.steps[${k}]`;
      if (!str(s.title)) err(`${sat}.title is required.`);
      if (!arr(s.path).length) err(`${sat}.path needs at least one node id.`);
      arr(s.path).forEach((id) => { if (!nodeIds.has(id)) err(`${sat}.path: "${id}" is not a node.`); });
      if (!str(s.plain) && !str(s.detail)) warn(`${sat}: no explanation ("plain" or "detail").`);
      const p = arr(s.path);
      for (let x = 0; x + 1 < p.length; x++) {
        if (!nodeIds.has(p[x]) || !nodeIds.has(p[x + 1])) continue;
        const linked = edges.some((e) => (e.from === p[x] && e.to === p[x + 1]) || (e.from === p[x + 1] && e.to === p[x]));
        if (!linked) warn(`${sat}.path: "${p[x]}" → "${p[x + 1]}" has no edge between them. Add the edge or fix the path.`);
      }
    });
  });

  arr(m.failures).forEach((f, i) => {
    const at = `failures[${i}]`;
    if (!nodeIds.has(f.node)) err(`${at}.node "${f.node}" is not a node.`);
    arr(f.affected).forEach((id) => { if (!nodeIds.has(id)) err(`${at}.affected: "${id}" is not a node.`); });
    if (!str(f.breaks)) err(`${at}.breaks is required (what stops working).`);
    if (!str(f.survives)) warn(`${at}: no "survives" text (what keeps working).`);
    if (f.inferred !== true && !hasEvidence(f)) warn(`${at}: mark it "inferred": true unless it was actually tested, and say how in "evidence".`);
  });

  const guideIds = new Set();
  arr(m.guides).forEach((g, i) => {
    const at = `guides[${i}]`;
    if (!ID.test(g.id || '')) err(`${at}.id is missing or not a simple id.`);
    else if (guideIds.has(g.id)) err(`${at}.id "${g.id}" is used twice.`);
    guideIds.add(g.id);
    if (!str(g.title)) err(`${at}.title is required.`);
    arr(g.focus).forEach((id) => { if (!nodeIds.has(id)) err(`${at}.focus: "${id}" is not a node.`); });
    arr(g.blocks).forEach((b, k) => {
      const bat = `${at}.blocks[${k}]`;
      if (!BLOCK_TYPES.includes(b.type)) { err(`${bat}.type must be one of: ${BLOCK_TYPES.join(', ')}.`); return; }
      if ((b.type === 'text' || b.type === 'warn' || b.type === 'code') && !str(b.text)) err(`${bat}: "text" is required.`);
      if (b.type === 'steps' && !arr(b.items).length) err(`${bat}: "items" is required.`);
      if (b.type === 'table' && (!arr(b.head).length || !arr(b.rows).length)) err(`${bat}: "head" and "rows" are required.`);
    });
    if (g.ghost) {
      const ids = new Set(nodeIds);
      arr(g.ghost.nodes).forEach((n, k) => checkNode(n, `${at}.ghost.nodes[${k}]`, ids));
      arr(g.ghost.edges).forEach((e, k) => checkEdge(e, `${at}.ghost.edges[${k}]`, ids));
      arr(g.ghost.path).forEach((id) => { if (!ids.has(id)) err(`${at}.ghost.path: "${id}" is not a node.`); });
    }
  });

  arr(m.glossary).forEach((g, i) => { if (!str(g.term) || !str(g.meaning)) err(`glossary[${i}] needs "term" and "meaning".`); });

  // Secrets must never reach a file that is made to be shared.
  walkStrings(m, '', (value, path) => {
    for (const [re, what] of SECRET_PATTERNS) if (re.test(value)) { err(`${path}: this looks like ${what}. Remove it; a map only ever needs the name of a secret, never its value.`); break; }
    if (/<\s*(script|iframe|img|svg|style|link)\b/i.test(value)) warn(`${path}: contains HTML. It will be shown as plain text, not rendered.`);
  });

  if (!arr(m.journeys).length) warn('No journeys. A map with no journey shows the parts but not how they work together.');
  const inferred = nodes.filter((n) => n.inferred === true).length;
  return {
    errors, warnings,
    stats: { layers: layers.length, nodes: nodes.length, edges: edges.length, journeys: arr(m.journeys).length, failures: arr(m.failures).length, guides: arr(m.guides).length, glossary: arr(m.glossary).length, inferredNodes: inferred },
  };
}

function arr(v) { return Array.isArray(v) ? v : []; }
function str(v) { return typeof v === 'string' && v.trim().length > 0; }
function hasEvidence(o) { return Array.isArray(o.evidence) && o.evidence.some(str); }
function walkStrings(v, path, fn) {
  if (typeof v === 'string') fn(v, path || '(root)');
  else if (Array.isArray(v)) v.forEach((x, i) => walkStrings(x, `${path}[${i}]`, fn));
  else if (v && typeof v === 'object') Object.keys(v).forEach((k) => walkStrings(v[k], path ? `${path}.${k}` : k, fn));
}
