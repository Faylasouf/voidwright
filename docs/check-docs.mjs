// Zero-dependency docs checker. Run from the repo root:  node docs/check-docs.mjs
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';

const root = process.cwd();
const errors = [];
const mdFiles = [];
(function walk(d) {
  for (const f of readdirSync(d)) {
    if (f === 'node_modules' || f.startsWith('.')) continue;
    const p = join(d, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (f.endsWith('.md')) mdFiles.push(p);
  }
})(root);

const linkRe = /\[[^\]]*\]\(([^)\s]+)\)/g;
const linksOf = (file) => {
  const out = [];
  const text = readFileSync(file, 'utf8').replace(/```[\s\S]*?```/g, '');
  for (const m of text.matchAll(linkRe)) {
    const href = m[1].split('#')[0];
    if (!href || /^[a-z]+:/i.test(href)) continue;
    out.push(resolve(dirname(file), href));
  }
  return out;
};

// 1. every relative link resolves
for (const f of mdFiles) for (const t of linksOf(f)) {
  if (!existsSync(t)) errors.push(`Broken link in ${relative(root, f)} -> ${relative(root, t)}`);
}

// 2. every module doc is listed in its INDEX; every INDEX is linked from MASTER
const master = join(root, 'MASTER.md');
const masterLinks = new Set(existsSync(master) ? linksOf(master) : []);
if (!existsSync(master)) errors.push('MASTER.md is missing at the repo root');
for (const dirKind of ['modules', 'process', 'project', 'roadmap']) {
  const base = join(root, 'docs', dirKind);
  if (!existsSync(base)) continue;
  const dirs = dirKind === 'modules' ? readdirSync(base).map((d) => join(base, d)) : [base];
  for (const d of dirs) {
    if (!statSync(d).isDirectory()) continue;
    const idx = join(d, 'INDEX.md');
    if (!existsSync(idx)) { errors.push(`Missing INDEX.md in ${relative(root, d)}`); continue; }
    if (!masterLinks.has(idx)) errors.push(`MASTER.md does not link ${relative(root, idx)}`);
    const listed = new Set(linksOf(idx));
    for (const f of readdirSync(d)) {
      if (f.endsWith('.md') && f !== 'INDEX.md' && !listed.has(join(d, f)))
        errors.push(`${relative(root, join(d, f))} is not listed in its INDEX.md`);
    }
  }
}

if (errors.length) { console.error('Docs check FAILED:\n- ' + errors.join('\n- ')); process.exit(1); }
console.log(`Docs check passed (${mdFiles.length} markdown files).`);
