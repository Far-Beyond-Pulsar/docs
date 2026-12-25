// Imports the engine repository's documentation into public/docs/engine-dev/.
//
//   npm run sync:engine -- [path-to-Pulsar-Native] [git-ref]
//
// Imported pages carry a marker and are rewritten on every run. A page that has been
// rewritten by hand (no marker) is kept, and reported when its source document changes.
// Which documents are imported is decided by .agents/INDEX.md: "Ref" documents (how it
// works today) become pages, plans and records are only linked.
import { execFileSync } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';

const engine = path.resolve(process.argv[2] ?? process.env.PULSAR_NATIVE ?? '../Pulsar-Native');
const ref = process.argv[3] ?? 'origin/main';
const out = path.join(process.cwd(), 'public/docs/engine-dev');
const MARKER = '<!-- synced from Pulsar-Native by scripts/sync-engine-docs.mjs: do not edit -->';
const GITHUB = 'https://github.com/Far-Beyond-Pulsar/Pulsar-Native';

const git = (...args) => execFileSync('git', ['-C', engine, ...args], { encoding: 'utf8', maxBuffer: 64 << 20 });
const show = file => git('show', `${ref}:${file}`).replace(/\r\n/g, '\n');
const commit = git('rev-parse', '--short', ref).trim();
const tracked = new Set(git('ls-tree', '-r', '--name-only', ref).split('\n').filter(Boolean));

// Submodule mount points, so links into them go to the repository that holds the file.
const submodules = [];
for (const block of show('.gitmodules').split(/^\[submodule /m)) {
  const at = /^\s*path\s*=\s*(.+)$/m.exec(block)?.[1].trim();
  const url = /^\s*url\s*=\s*(.+)$/m.exec(block)?.[1].trim().replace(/\.git$/, '');
  if (at && url) submodules.push({ at, url });
}

// [INDEX.md heading, directory, title, icon]
const SECTIONS = [
  ["The engine's foundations", 'foundations', 'Foundations', 'Blocks'],
  ['Scene data and types', 'scene-data', 'Scene Data and Types', 'Database'],
  ['Game code, scripts and gameplay', 'gameplay', 'Game Code and Gameplay', 'Gamepad2'],
  ['Multiplayer and editing together', 'multiplayer', 'Multiplayer and Collaboration', 'Users'],
  ['Building, running and shipping', 'building', 'Building and Shipping', 'Package'],
  ['Rendering', 'rendering', 'Rendering', 'Image'],
  ['Memory and textures', 'memory', 'Memory and Textures', 'MemoryStick'],
  ['Meshes, plants and terrain', 'geometry', 'Meshes, Plants and Terrain', 'Trees'],
  ['The editor', 'editor', 'The Editor', 'PanelsTopLeft'],
];
const HOWTO = ['add-plugin', 'add-component', 'add-language', 'add-blueprint-node', 'add-editor-panel',
  'blueprint-system', 'gpui-patterns', 'debug-compile-errors', 'bump-deps', 'repo-map'];

const slugOf = file => path.posix.basename(file, '.md').toLowerCase().replace(/_/g, '-');

// ---- Read the index ----
const sections = new Map(SECTIONS.map(([heading, dir, title, icon]) => [heading, { dir, title, icon, pages: [], other: [] }]));
let current;
for (const line of show('.agents/INDEX.md').split('\n')) {
  const heading = /^##+ (.+)$/.exec(line)?.[1].trim();
  if (heading) {
    current = sections.get(heading);
    if (!current && heading) console.warn(`INDEX.md heading not mapped to a section: "${heading}"`);
    continue;
  }
  const row = /^\| \[([^\]]+)\]\(([^)]+)\) \| (Ref|Built|Plan|Record) \| (.+?) \|$/.exec(line);
  if (!row || !current) continue;
  const [, name, target, mark, about] = row;
  const source = /^https?:/.test(target) ? null : path.posix.join('.agents', target);
  if (mark === 'Ref' && source?.startsWith('.agents/')) {
    current.pages.push({ source, about, dir: current.dir, slug: slugOf(source) });
  } else {
    current.other.push({ name, source, url: source ? null : target, mark, about });
  }
}

const extra = [
  { source: 'ARCHITECTURE.md', about: 'How the engine, the renderer and the plugins fit together.', dir: '', slug: 'architecture', order: 1, title: 'Architecture', icon: 'Network' },
  ...HOWTO.map(name => ({ source: `.claude/commands/${name}.md`, about: null, dir: 'how-to', slug: name })),
];
const pages = [...extra, ...[...sections.values()].flatMap(s => s.pages)];
const routes = new Map(pages.map(p => [p.source, `/docs/engine-dev/${p.dir ? p.dir + '/' : ''}${p.slug}`]));
routes.set('.agents/INDEX.md', '/docs/engine-dev');

// ---- Links ----
function github(file, hash = '') {
  const module = submodules.find(m => file === m.at || file.startsWith(m.at + '/'));
  if (module) {
    const rest = file.slice(module.at.length + 1);
    if (!rest) return module.url + hash;
    return `${module.url}/${path.posix.extname(rest) ? 'blob' : 'tree'}/main/${rest}${hash}`;
  }
  return `${GITHUB}/${tracked.has(file) ? 'blob' : 'tree'}/main/${file}${hash}`;
}

function rewrite(href, from) {
  if (href.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(href)) return href;
  const [target, anchor] = href.split('#');
  const hash = anchor ? '#' + anchor : '';
  let file = path.posix.join(path.posix.dirname(from), target).replace(/\/$/, '');
  // Skills write paths from the repository root.
  if (!tracked.has(file) && tracked.has(target)) file = target;
  if (file.startsWith('..')) return href;
  return routes.has(file) ? routes.get(file) + hash : github(file, hash);
}

/** Rewrite link targets outside code fences and inline code. */
function relink(text, from) {
  let fence = null;
  return text.split('\n').map(line => {
    const marker = /^\s*(```+|~~~+)/.exec(line)?.[1];
    if (marker) {
      if (!fence) fence = marker;
      else if (marker.startsWith(fence)) fence = null;
      return line;
    }
    if (fence) return line;
    const reference = /^(\s*\[[^\]]+\]:\s+)(\S+)(.*)$/.exec(line);
    if (reference) return reference[1] + rewrite(reference[2], from) + reference[3];
    return line.replace(/\]\(([^()\s]+)\)/g, (_, href) => `](${rewrite(href, from)})`);
  }).join('\n');
}

const plain = text => text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[`*]/g, '').trim();
const frontmatter = fields => ['---', ...Object.entries(fields).map(([k, v]) => `${k}: ${JSON.stringify(v)}`), '---', ''].join('\n');

// Pages without the marker were rewritten by hand: they are kept, never overwritten.
const kept = [];
async function write(relative, fields, body) {
  const file = path.join(out, relative);
  const old = await fs.readFile(file, 'utf8').catch(() => null);
  if (old !== null && !old.includes(MARKER)) {
    kept.push({ relative, ...matter(old).data });
    return;
  }
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, `${frontmatter(fields)}\n${MARKER}\n\n${body.trim()}\n`);
}

// ---- Remove what the last run wrote ----
async function clean(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await clean(file);
      const left = await fs.readdir(file);
      // Only generated build outputs left: the directory goes too.
      if (left.every(name => name === '_meta.json' || name === 'index.html')) await fs.rm(file, { recursive: true });
    } else if (entry.name.endsWith('.md') && (await fs.readFile(file, 'utf8')).includes(MARKER)) {
      await fs.rm(file);
    }
  }
}
await clean(out);

// ---- Pages ----
let order = {};
for (const page of pages) {
  const { content, data } = matter(show(page.source));
  const heading = /^# (.+)$/m.exec(content);
  const title = page.title ?? plain(heading?.[1] ?? page.slug.replace(/-/g, ' '));
  let body = heading && content.slice(0, heading.index).trim() === '' ? content.slice(heading.index + heading[0].length) : content;
  const firstLine = body.trim().split('\n\n')[0].replace(/\n/g, ' ');
  const about = plain(page.about ?? data.description ?? (/^[#|`>-]/.test(firstLine) ? title : firstLine));
  page.title = title;
  page.about = about.length > 200 ? about.slice(0, about.lastIndexOf(' ', 197)) + '...' : about;
  order[page.dir] = (order[page.dir] ?? 0) + 1;
  await write(`${page.dir ? page.dir + '/' : ''}${page.slug}.md`,
    { title, description: page.about, order: page.order ?? order[page.dir], ...(page.icon && { icon: page.icon }), source: page.source, sourceCommit: commit },
    relink(body, page.source));
}

// ---- Section index pages ----
const cell = text => text.replace(/\|/g, '\\|');
const list = items => ['| Page | What it answers |', '|---|---|',
  ...items.map(p => `| [${cell(p.title)}](${routes.get(p.source)}) | ${cell(p.about)} |`)].join('\n');

const all = [
  { dir: 'how-to', title: 'How To', icon: 'Hammer', pages: pages.filter(p => p.dir === 'how-to'), other: [] },
  ...sections.values(),
];
for (const [i, section] of all.entries()) {
  let body = list(section.pages);
  if (section.other.length) {
    body += '\n\n## Plans and records\n\nThese are not kept as descriptions of the engine today, so they stay in the engine repository.\n\n'
      + '| Document | Kind | About |\n|---|---|---|\n'
      + section.other.map(o => `| [${o.name}](${o.url ?? github(o.source)}) | ${o.mark} | ${cell(relink(o.about, '.agents/INDEX.md'))} |`).join('\n');
  }
  await write(`${section.dir}/index.md`,
    { title: section.title, description: `${section.title}: engine documentation.`, order: i + 2, icon: section.icon, collapsed: true }, body);
}

for (const page of kept) {
  if (!page.source || !page.sourceCommit) continue;
  if (git('diff', '--name-only', page.sourceCommit, ref, '--', page.source).trim()) {
    console.log(`Out of date: ${page.relative} (${page.source} changed since ${page.sourceCommit})`);
  }
}
console.log(`Kept ${kept.length} hand-written pages.`);
console.log(`Synced ${pages.length} pages from ${ref} (${commit}).`);
