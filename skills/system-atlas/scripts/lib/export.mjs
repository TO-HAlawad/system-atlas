// Text forms of the same model: Mermaid, Markdown outline and a plain-text
// mini-map. Used by export_atlas.mjs and by the export menu inside the page.

const strip = (s) => String(s == null ? '' : s).replace(/\*\*(.+?)\*\*/g, '$1');
const plainText = (s) => strip(s).replace(/`([^`]+)`/g, '$1');

export function toMermaid(m) {
  const q = (s) => plainText(s).replace(/"/g, "'").replace(/[\[\]{}<>|]/g, ' ').trim();
  const out = ['flowchart TB'];
  m.layers.forEach((l) => {
    const ns = m.nodes.filter((n) => n.layer === l.id);
    if (!ns.length) return;
    out.push(`  subgraph ${l.id}["${q(l.name)}"]`);
    ns.forEach((n) => {
      const text = n.real && n.real !== n.name ? `${q(n.name)}<br/><small>${q(n.real)}</small>` : q(n.name);
      const shape = n.kind === 'database' ? [`[("`, `")]`] : n.kind === 'queue' ? [`[["`, `"]]`] : n.kind === 'external' || n.kind === 'client' || n.kind === 'person' ? [`(["`, `"])`] : [`["`, `"]`];
      out.push(`    ${n.id}${shape[0]}${text}${shape[1]}`);
    });
    out.push('  end');
  });
  m.edges.forEach((e) => {
    const k = e.kind || 'sync';
    const label = e.label ? `|"${q(e.label)}"|` : '';
    const arrow = k === 'async' ? '-.->' : k === 'data' ? '-->' : k === 'deploy' ? '==>' : k === 'link' ? '-.-' : '-->';
    out.push(`  ${e.from} ${arrow}${label} ${e.to}`);
  });
  return out.join('\n') + '\n';
}

export function toMarkdown(m) {
  const meta = m.meta || {};
  const name = (id) => { const n = m.nodes.find((x) => x.id === id); return n ? n.name : id; };
  const o = [`# ${strip(meta.title)}`, ''];
  if (meta.subtitle) o.push(strip(meta.subtitle), '');
  if (meta.analogy && meta.analogy.plain) o.push(`> ${strip(meta.analogy.plain)}`, '');
  (meta.notes || []).forEach((n) => o.push(`- Note: ${strip(n)}`));
  if ((meta.notes || []).length) o.push('');
  o.push('## Parts', '');
  m.layers.forEach((l) => {
    const ns = m.nodes.filter((n) => n.layer === l.id);
    if (!ns.length) return;
    o.push(`### ${strip(l.name)}`, '');
    if (l.plain) o.push(strip(l.plain), '');
    ns.forEach((n) => {
      o.push(`- **${strip(n.name)}**${n.real ? ` (\`${plainText(n.real)}\`)` : ''}${n.inferred ? ' _(assumed)_' : ''}: ${strip(n.plain || n.detail || '')}`);
      if (n.detail && n.plain) o.push(`  - ${strip(n.detail)}`);
      if (n.evidence && n.evidence.length) o.push(`  - Seen in: ${n.evidence.map((e) => `\`${e}\``).join(', ')}`);
      const outs = m.edges.filter((e) => e.from === n.id).map((e) => `${name(e.to)}${e.label ? ` (${plainText(e.label)})` : ''}`);
      if (outs.length) o.push(`  - Talks to: ${outs.join(', ')}`);
    });
    o.push('');
  });
  if ((m.journeys || []).length) {
    o.push('## Journeys', '');
    m.journeys.forEach((j) => {
      o.push(`### ${strip(j.name)}`, '');
      j.steps.forEach((s, i) => {
        o.push(`${i + 1}. **${strip(s.title)}** — ${s.path.map(name).join(' → ')}`);
        if (s.plain) o.push(`   ${strip(s.plain)}`);
        if (s.detail) o.push(`   _${strip(s.detail)}_`);
      });
      o.push('');
    });
  }
  if ((m.failures || []).length) {
    o.push('## What if something breaks', '');
    m.failures.forEach((f) => {
      o.push(`### ${name(f.node)} is down${f.inferred ? ' _(predicted, not tested)_' : ''}`, '', `- Breaks: ${strip(f.breaks)}`);
      if (f.survives) o.push(`- Keeps working: ${strip(f.survives)}`);
      if ((f.affected || []).length) o.push(`- Affected: ${f.affected.map(name).join(', ')}`);
      o.push('');
    });
  }
  (m.guides || []).forEach((g) => {
    o.push(`## ${strip(g.title)}`, '');
    if (g.plain) o.push(strip(g.plain), '');
    (g.blocks || []).forEach((b) => {
      if (b.type === 'text') o.push(strip(b.text), '');
      if (b.type === 'warn') o.push(`> Warning: ${strip(b.text)}`, '');
      if (b.type === 'code') o.push('```', b.text, '```', '');
      if (b.type === 'steps') { b.items.forEach((s, i) => o.push(`${i + 1}. ${strip(s)}`)); o.push(''); }
      if (b.type === 'table') {
        o.push(`| ${b.head.map(strip).join(' | ')} |`, `| ${b.head.map(() => '---').join(' | ')} |`);
        b.rows.forEach((r) => o.push(`| ${r.map(strip).join(' | ')} |`));
        o.push('');
      }
    });
  });
  if ((m.glossary || []).length) {
    o.push('## Words', '');
    m.glossary.forEach((g) => o.push(`- **${strip(g.term)}**: ${strip(g.meaning)}`));
    o.push('');
  }
  return o.join('\n');
}

// A fixed-width mini-map for terminals, READMEs and chat: one line per layer.
export function toText(m) {
  const width = 78;
  const o = [plainText((m.meta || {}).title || 'System'), '='.repeat(Math.min(width, plainText((m.meta || {}).title || 'System').length)), ''];
  m.layers.forEach((l) => {
    const ns = m.nodes.filter((n) => n.layer === l.id);
    if (!ns.length) return;
    o.push(`${plainText(l.name)}${l.lane && l.lane !== 'main' ? `  (beside the main flow)` : ''}`);
    let line = '  ';
    ns.forEach((n) => {
      const cell = `[${plainText(n.real || n.name)}${n.replicas > 1 ? ` x${n.replicas}` : ''}] `;
      if (line.length + cell.length > width) { o.push(line.trimEnd()); line = '  '; }
      line += cell;
    });
    o.push(line.trimEnd(), '');
  });
  o.push('Connections', '-----------');
  const real = (id) => { const n = m.nodes.find((x) => x.id === id); return n ? plainText(n.real || n.name) : id; };
  const arrow = { sync: '-->', async: '~~>', data: '..>', deploy: '==>', link: '- -' };
  const groups = {};
  m.edges.forEach((e) => { const k = `${e.from}|${e.kind || 'sync'}`; (groups[k] = groups[k] || []).push(real(e.to)); });
  Object.keys(groups).forEach((k) => { const [from, kind] = k.split('|'); o.push(`  ${real(from)} ${arrow[kind]} ${groups[k].join(', ')}`); });
  o.push('', '  --> asks and waits   ~~> leaves a message   ..> reads/writes data   ==> deploys   - - link only', '');
  return o.join('\n');
}
