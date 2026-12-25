// Builds the static site in site/ from the archive in data/.

import { mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadArchive } from '../src/archive.mjs';
import { currentTeams, activeSeason } from '../src/model.mjs';
import { teamFile, depthFile, portalFile, portalData, hasPortal } from '../src/html.mjs';
import * as portal from '../src/pages/portal.mjs';
import * as depth from '../src/pages/depth.mjs';
import * as home from '../src/pages/home.mjs';
import * as team from '../src/pages/team.mjs';
import * as h2h from '../src/pages/h2h.mjs';
import * as recruiting from '../src/pages/recruiting.mjs';
import * as history from '../src/pages/history.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = ['style.css', 'recruits.js', 'portal.js'];

const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 10);

// GitHub Pages lets browsers keep a file for 10 minutes, so a fresh page could
// run with yesterday's script or data. Every link to a script, style sheet or
// data file gets "?v=<content hash>", so a changed file is always fetched anew.
// Data files first (scripts name them), then scripts and styles, then pages.
export function versionLinks(files) {
  const names = Object.keys(files);
  const rewrite = (targets, sources) => {
    const versions = targets.map((n) => [n, hash(files[n])]);
    for (const src of sources) {
      for (const [n, v] of versions) files[src] = files[src].split(`"${n}"`).join(`"${n}?v=${v}"`).split(`'${n}'`).join(`'${n}?v=${v}'`);
    }
  };
  rewrite(names.filter((n) => n.endsWith('.json')), names.filter((n) => n.endsWith('.js') || n.endsWith('.html')));
  rewrite(names.filter((n) => n.endsWith('.js') || n.endsWith('.css')), names.filter((n) => n.endsWith('.html')));
}

export async function build({ dataDir, outDir }) {
  const archive = await loadArchive(dataDir);
  const season = activeSeason(archive);

  const files = {
    'index.html': home.render(archive),
    'head-to-head.html': h2h.render(archive),
    'recruiting.html': recruiting.render(archive),
    'history.html': history.render(archive),
    'prospects.json': JSON.stringify(recruiting.prospectRows(season)),
  };
  for (const t of currentTeams(season)) {
    files[teamFile(t)] = team.render(archive, t.teamId);
    files[depthFile(t)] = depth.render(archive, t.teamId);
    if (hasPortal(season)) {
      files[portalFile(t)] = portal.render(archive, t.teamId, portalData(t));
      files[portalData(t)] = JSON.stringify(portal.rows(archive, t.teamId));
    }
  }

  for (const asset of ASSETS) files[asset] = await readFile(join(ROOT, 'assets', asset), 'utf8');
  versionLinks(files);

  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  for (const [name, content] of Object.entries(files)) await writeFile(join(outDir, name), content);
  return Object.keys(files);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const written = await build({ dataDir: join(ROOT, 'data'), outDir: join(ROOT, 'site') });
  console.log(`built ${written.length} files in site/`);
}
