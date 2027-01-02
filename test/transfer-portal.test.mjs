import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, cp, readFile, writeFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchPortalPlayers, LOOKUP_VERSION } from '../scripts/portal.mjs';
import { createClient } from '../scripts/api.mjs';
import { portalBoard, bestTargets, nextYear, incomingTransfers, withTransfers, portalStars } from '../src/portal.mjs';
import { depthChart } from '../src/depth.mjs';
import { build } from '../scripts/build.mjs';

const dl = (id, name, weight, strength, year = 'JR') => ({
  playerId: id, name, position: 'DL', positionCode: 12, year, overall: 80, heightInches: 75, weightPounds: weight,
  devTraitId: 2, nilCompensation: weight === 330 ? 120 : 15, ratings: { PSTR: strength, PBSG: strength, PLPM: strength, PTAK: 70, PLPU: 70 },
});

// Two schools: ours (index 7) and Bama (index 3). Bama's nose tackle is in the portal.
const rosters = {
  mine: { team: { teamId: 'mine', name: 'Texas' }, players: [dl('m1', 'Old Nose', 300, 70, 'SO'), dl('m2', 'Our Transfer', 280, 50, 'FR'), dl('m3', 'Tackle One', 285, 85, 'SO'), dl('m4', 'Tackle Two', 285, 85, 'SO')], abilities: [] },
  bama: { team: { teamId: 'bama', name: 'Alabama' }, players: [dl('b1', 'Big Nose', 320, 92), dl('b2', 'Stays Home', 300, 99)],
    abilities: [{ playerId: 'b1', name: 'Run Stopper', tier: 'gold', owned: true }] },
};
const portalCapture = {
  dataset: 'transfer_portal', stage: { key: 'p1', label: 'Offseason Recruiting Week 1 of 4' }, capturedAt: 5,
  portal: [
    { playerId: 'b1', stars: 4, nationalRank: 1, positionRank: 1, previousTeamIndex: 3, committedTeamIndex: null,
      targets: [{ teamIndex: 3, influence: 60 }, { teamIndex: 7, influence: 55 }] },
    { playerId: 'm2', stars: 1, nationalRank: 900, positionRank: 90, previousTeamIndex: 7, committedTeamIndex: 3, targets: [] },
  ],
};

function fakeClient(runId = 'run1') {
  const calls = [];
  return {
    calls,
    async get(path) {
      calls.push(path);
      if (path.endsWith('/rosters')) {
        return { data: { runs: [{ id: runId, state: 'complete', startedAt: 1, schools: [{ teamId: 'mine', name: 'Texas' }, { teamId: 'bama', name: 'Alabama' }] }] } };
      }
      const id = path.split('/').pop();
      return { data: rosters[id] };
    },
  };
}

test('looks up portal players and works out which index is which school', async () => {
  const client = fakeClient();
  const doc = await fetchPortalPlayers({ client, league: 'L', year: 2037, portal: portalCapture, archived: null, delayMs: 0 });
  assert.deepEqual(Object.keys(doc.players).sort(), ['b1', 'm2']);
  assert.equal(doc.players.b1.team, 'Alabama');
  assert.deepEqual(doc.players.b1.abilities, ['Run Stopper (gold)']);
  assert.equal(doc.teams['3'].name, 'Alabama');
  assert.equal(doc.teams['7'].teamId, 'mine');
  assert.equal(doc.runId, 'run1');
});

test('skips the roster lookups when nothing changed, and redoes them for a new run', async () => {
  const archived = await fetchPortalPlayers({ client: fakeClient(), league: 'L', year: 2037, portal: portalCapture, archived: null, delayMs: 0 });
  const same = fakeClient();
  assert.equal(await fetchPortalPlayers({ client: same, league: 'L', year: 2037, portal: portalCapture, archived, delayMs: 0 }), null);
  assert.equal(same.calls.length, 1);
  const fresh = fakeClient('run2');
  const doc = await fetchPortalPlayers({ client: fresh, league: 'L', year: 2037, portal: portalCapture, archived, delayMs: 0 });
  assert.equal(doc.runId, 'run2');
  assert.equal(fresh.calls.length, 3);
});

test('a new name in the portal triggers a lookup even with the same rosters', async () => {
  const archived = { runId: 'run1', teams: {}, players: { b1: {} } };
  const client = fakeClient();
  const doc = await fetchPortalPlayers({ client, league: 'L', year: 2037, portal: portalCapture, archived, delayMs: 0 });
  assert.ok(doc.players.m2);
});

test('players who have left their roster keep their archived record', async () => {
  const archived = await fetchPortalPlayers({ client: fakeClient(), league: 'L', year: 2037, portal: portalCapture, archived: null, delayMs: 0 });
  // Signing day: new rosters, and the portal players are on none of them.
  const empty = { ...fakeClient('run2'), async get(path) {
    if (path.endsWith('/rosters')) return { data: { runs: [{ id: 'run2', state: 'complete', startedAt: 2, schools: [{ teamId: 'mine', name: 'Texas' }] }] } };
    return { data: { players: [], abilities: [] } };
  } };
  const doc = await fetchPortalPlayers({ client: empty, league: 'L', year: 2037, portal: portalCapture, archived, delayMs: 0 });
  assert.deepEqual(Object.keys(doc.players).sort(), ['b1', 'm2']);
  assert.equal(doc.players.b1.team, 'Alabama');
  assert.equal(doc.teams['3'].name, 'Alabama');
});

test('a name that is on no roster is not searched for again with the same rosters and capture', async () => {
  const archived = { version: LOOKUP_VERSION, runId: 'run1', portalCapturedAt: portalCapture.capturedAt ?? null, teams: {}, players: { b1: {} } };
  const client = fakeClient();
  assert.equal(await fetchPortalPlayers({ client, league: 'L', year: 2037, portal: portalCapture, archived, delayMs: 0 }), null);
  assert.equal(client.calls.length, 1);
});

test('the board scores upgrades against next season and reads the school lists', async () => {
  const lookup = await fetchPortalPlayers({ client: fakeClient(), league: 'L', year: 2037, portal: portalCapture, archived: null, delayMs: 0 });
  const season = { recruiting: { captures: [portalCapture] }, portalPlayers: lookup, rosters: { mine: rosters.mine } };
  const board = portalBoard(season, 'mine');
  const big = board.rows.find((r) => r.name === 'Big Nose');
  assert.equal(big.slot, 'NT');
  assert.ok(big.upgrade > 15, `upgrade ${big.upgrade}`); // the starter grows over the offseason too
  assert.match(big.replaces, /Old Nose/);
  assert.equal(big.myRank, 2);
  assert.equal(big.myInfluence, 55);
  assert.deepEqual(big.topSchools, ['Alabama', 'Texas']);
  assert.equal(big.dev, 'Star');
  assert.equal(big.next, 'SR');
  // Our own transfer is listed as leaving, and doesn't count as next season's starter.
  assert.deepEqual(board.mine.map((p) => p.name), ['Our Transfer']);
  const ours = board.rows.find((r) => r.name === 'Our Transfer');
  assert.equal(ours.committed, 'Alabama');
  assert.deepEqual(bestTargets(board).map((r) => r.name), ['Big Nose']);
});

test('next year moves each class up one', () => {
  assert.equal(nextYear('FR (RS)'), 'SO');
  assert.equal(nextYear('JR'), 'SR');
  assert.equal(nextYear(null), null);
});

test('the client waits and retries once when over the rate limit', async () => {
  let n = 0;
  const fetchImpl = async () => {
    n++;
    if (n === 1) return new Response(JSON.stringify({ error: { code: 'RATE_LIMITED' } }), { status: 429, headers: { 'retry-after': '0' } });
    return new Response(JSON.stringify({ data: 1 }), { status: 200 });
  };
  const client = createClient({ token: 't', fetchImpl });
  assert.deepEqual(await client.get('/x'), { data: 1 });
  assert.equal(n, 2);
});

const FIX = fileURLToPath(new URL('./fixtures/data/', import.meta.url));

test('the site shows a portal page only once the portal is captured', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'portal-'));
  await cp(FIX, dir, { recursive: true });
  const out1 = await mkdtemp(join(tmpdir(), 'site-'));
  await build({ dataDir: dir, outDir: out1 });
  assert.ok(!(await readdir(out1)).some((f) => f.startsWith('portal-')));
  assert.ok(!(await readFile(join(out1, 'index.html'), 'utf8')).includes('Transfer portal'));

  // Add a portal entry for a real fixture player at Texas.
  const texas = JSON.parse(await readFile(join(dir, '2037', 'rosters', '829161584.json'), 'utf8'));
  const p = texas.players[0];
  const recFile = join(dir, '2037', 'recruiting.json');
  const rec = JSON.parse(await readFile(recFile, 'utf8'));
  rec.captures.push({ ...portalCapture, portal: [{ ...portalCapture.portal[0], playerId: p.playerId, previousTeamIndex: 90, targets: [] }] });
  await writeFile(recFile, JSON.stringify(rec));
  await writeFile(join(dir, '2037', 'portal-players.json'), JSON.stringify({
    runId: 'r', teams: { 90: { teamId: '829161584', name: 'Texas' } },
    players: { [p.playerId]: { ...p, team: 'Texas', teamId: '829161584', abilities: [] } },
  }));
  const out2 = await mkdtemp(join(tmpdir(), 'site-'));
  await build({ dataDir: dir, outDir: out2 });
  const files = await readdir(out2);
  for (const f of ['portal-texas.html', 'portal-texas.json', 'portal-clemson.html', 'portal.js']) assert.ok(files.includes(f), `missing ${f}`);
  const html = await readFile(join(out2, 'portal-texas.html'), 'utf8');
  assert.ok(html.includes('Transfer portal: Texas'));
  assert.ok(html.includes('Your players in the portal'));
  assert.ok(html.includes(p.name.replace(/'/g, '&#39;')));
  assert.ok((await readFile(join(out2, 'index.html'), 'utf8')).includes('href="portal-texas.html"'));
  const rows = JSON.parse(await readFile(join(out2, 'portal-texas.json'), 'utf8'));
  assert.equal(rows.length, 1);
});

test('players committed to a team join its lineup as transfers', async () => {
  const lookup = await fetchPortalPlayers({ client: fakeClient(), league: 'L', year: 2037, portal: portalCapture, archived: null, delayMs: 0 });
  const season = { recruiting: { captures: [portalCapture] }, portalPlayers: lookup, rosters: { bama: { players: [], abilities: [] } } };
  // Our Transfer (from Texas, index 7) committed to index 3, Alabama.
  const incoming = incomingTransfers(season, 'bama');
  assert.deepEqual(incoming.map((p) => p.name), ['Our Transfer']);
  assert.equal(incoming[0].transferFrom, 'Texas');
  assert.deepEqual(incomingTransfers(season, 'mine'), []);
  const roster = withTransfers({ players: [], abilities: [] }, incoming);
  assert.equal(withTransfers(roster, incoming).players.length, 1);
  const listed = depthChart(roster).slots.flatMap((s) => s.players);
  assert.ok(listed.some((p) => p.name === 'Our Transfer' && p.transferFrom === 'Texas'));
});

test('the lookup keeps each player\'s NIL and is redone once for an older lookup', async () => {
  const doc = await fetchPortalPlayers({ client: fakeClient(), league: 'L', year: 2037, portal: portalCapture, archived: null, delayMs: 0 });
  assert.equal(doc.version, LOOKUP_VERSION);
  assert.ok(Object.values(doc.players).every((p) => typeof p.nilCompensation === 'number'));
  // An archive written before NIL was kept: same rosters, same capture, but redone.
  const old = { ...doc, version: undefined };
  const client = fakeClient();
  const again = await fetchPortalPlayers({ client, league: 'L', year: 2037, portal: portalCapture, archived: old, delayMs: 0 });
  assert.ok(again);
  assert.ok(client.calls.length > 1);
  // And the board passes it on.
  const season = { recruiting: { captures: [portalCapture] }, portalPlayers: doc, rosters: { mine: rosters.mine } };
  const board = portalBoard(season, 'mine');
  assert.ok(board.rows.every((r) => typeof r.nil === 'number'));
});

test('portal stars read as the game shows them: stored 0-4, shown 1-5', async () => {
  assert.equal(portalStars({ stars: 0 }), 1);
  assert.equal(portalStars({ stars: 4 }), 5);
  assert.equal(portalStars({}), null);
  const lookup = await fetchPortalPlayers({ client: fakeClient(), league: 'L', year: 2037, portal: portalCapture, archived: null, delayMs: 0 });
  const board = portalBoard({ recruiting: { captures: [portalCapture] }, portalPlayers: lookup, rosters: { mine: rosters.mine } }, 'mine');
  // Big Nose is stored as a 4 (the portal's top tier): five stars in the game.
  assert.equal(board.rows.find((r) => r.name === 'Big Nose').stars, 5);
});

test('transfers listed by name join the incoming list, matched to the portal lookup', async () => {
  const { signedByName } = await import('../src/portal.mjs');
  const lookup = await fetchPortalPlayers({ client: fakeClient(), league: 'L', year: 2037, portal: portalCapture, archived: null, delayMs: 0 });
  const season = { recruiting: { captures: [portalCapture] }, portalPlayers: lookup, rosters: { mine: rosters.mine }, signedTransfers: { mine: ['big nose', 'Nobody Here'] } };
  const named = signedByName(season, 'mine');
  assert.deepEqual(named.players.map((p) => p.name), ['Big Nose']);
  assert.deepEqual(named.missing, ['Nobody Here']);
  const incoming = incomingTransfers(season, 'mine');
  assert.ok(incoming.some((p) => p.name === 'Big Nose' && p.transferFrom));
  // Listed twice (by snapshot and by name) still counts once.
  const ids = incoming.map((p) => p.playerId);
  assert.equal(new Set(ids).size, ids.length);
});

test('best value: cheap starters first, dev and odds break ties, two per spot at most', async () => {
  const { bestValue, valueScore } = await import('../src/portal.mjs');
  const row = (name, o) => ({ name, listed: true, committed: null, upgrade: 5, devId: 0, myRank: 8, nil: 0, slot: 'dt1', ...o });
  const board = { rows: [
    row('Cheap', { slot: 'nt' }),
    row('Pricey', { slot: 'nt', upgrade: 8, nil: 50 }),
    row('Star', { slot: 'cb', devId: 2 }),
    row('Favorite', { slot: 'fs', myRank: 1 }),
    row('Third DT', { slot: 'dt1', upgrade: 4 }),
    row('DT A', { slot: 'dt1', upgrade: 6 }),
    row('DT B', { slot: 'dt2', upgrade: 5.5 }),
    row('Committed', { slot: 'ss', committed: 'Alabama', upgrade: 20 }),
    row('Not listed', { slot: 'ss', listed: false, upgrade: 20 }),
    row('Bench', { slot: 'ss', upgrade: 1 }),
  ] };
  const picks = bestValue(board).map((r) => r.name);
  assert.ok(!picks.includes('Pricey'), 'over the NIL cap');
  assert.ok(!picks.includes('Committed') && !picks.includes('Not listed') && !picks.includes('Bench'));
  assert.ok(!picks.includes('Third DT'), 'two per spot: dt1 and dt2 are one spot');
  assert.ok(picks.indexOf('Star') < picks.indexOf('Cheap'));
  assert.ok(picks.indexOf('Favorite') < picks.indexOf('Cheap'));
  assert.equal(valueScore({ upgrade: 10, devId: 2, myRank: 1, nil: 20 }), 10 + 3.5 + 3 - 2);
});
