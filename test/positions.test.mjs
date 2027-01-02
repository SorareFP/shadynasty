import { test } from 'node:test';
import assert from 'node:assert/strict';
import { positionChanges, gamePosition } from '../src/positions.mjs';

const ol = (id, name, code, r, extra = {}) => ({
  playerId: id, name, position: 'OL', positionCode: code, year: 'SO', overall: 80, heightInches: 77, weightPounds: 310,
  ratings: { PPBK: r.pass, PPBF: r.pass, PPBP: r.pass, PRBK: r.run, PRBP: r.run, PSTR: r.str, PLIB: 70, PAWR: 70,
    PBSG: r.bsh ?? 40, PLPM: r.pmv ?? 40, PTAK: 40, PLPU: 40 },
  ...extra,
});
const lb = (id, name, code, r, extra = {}) => ({
  playerId: id, name, position: 'LB', positionCode: code, year: 'JR', overall: 80, heightInches: 74, weightPounds: 230,
  ratings: { PBSG: r.thump, PLHT: r.thump, PTAK: 80, PLPU: 80, PLZC: r.cover, PLMC: r.cover, PSPD: r.cover, CODR: r.cover, PLPR: 80, PSTR: r.thump, PLPM: r.thump },
  ...extra,
});
const dl = (id, name, strength) => ({
  playerId: id, name, position: 'DL', positionCode: 12, year: 'SO', overall: 70, weightPounds: 300,
  ratings: { PSTR: strength, PBSG: strength, PLPM: strength, PTAK: 60, PLPU: 60 },
});

const roster = {
  players: [
    // Tackles and guards: the best pass blocker is listed at guard.
    ol('1', 'Guard Who Pass Blocks', 6, { pass: 95, run: 70, str: 80 }),
    ol('2', 'Real Tackle', 5, { pass: 88, run: 75, str: 80 }),
    ol('3', 'Right Guard', 8, { pass: 80, run: 88, str: 82 }),
    ol('4', 'Left Guard', 6, { pass: 80, run: 87, str: 82 }),
    ol('5', 'Center', 7, { pass: 75, run: 80, str: 95 }),
    ol('6', 'Leaving Senior', 5, { pass: 99, run: 99, str: 99 }, { year: 'SR' }),
    ol('7', 'Big Backup', 9, { pass: 60, run: 60, str: 92, bsh: 90, pmv: 90 }),
    // Linebackers: a coverage player listed at SAM, and a thumper listed at MIKE.
    lb('10', 'Coverage SAM', 13, { thump: 60, cover: 92 }),
    lb('11', 'Thumper MIKE', 14, { thump: 92, cover: 60 }),
    lb('12', 'Thumper SAM', 13, { thump: 90, cover: 62 }),
    lb('13', 'Cover MIKE', 14, { thump: 62, cover: 90 }),
    lb('14', 'Backup WILL', 15, { thump: 70, cover: 70 }),
    dl('20', 'Weak Nose', 60), dl('21', 'Weak Tackle', 62), dl('22', 'Okay Tackle', 75),
  ],
};

test('position codes map to game positions', () => {
  assert.equal(gamePosition({ positionCode: 5, position: 'OL' }), 'LT');
  assert.equal(gamePosition({ positionCode: 13, position: 'LB' }), 'SAM');
  assert.equal(gamePosition({ positionCode: 99, position: 'LB' }), 'LB');
});

test('starters move to the spot the best lineup needs them in', () => {
  const { groups } = positionChanges(roster);
  const by = (name) => [...groups.OL, ...groups.LB].find((p) => p.name === name);
  assert.equal(by('Guard Who Pass Blocks').to?.endsWith('T'), true);
  assert.equal(by('Coverage SAM').to, 'MIKE');
  assert.equal(by('Thumper MIKE').to, 'SAM');
  assert.equal(by('Center').to, null);
});

test('seniors and players in the portal are left out', () => {
  const { groups } = positionChanges(roster, new Set(['3']));
  const names = groups.OL.map((p) => p.name);
  assert.ok(!names.includes('Leaving Senior'));
  assert.ok(!names.includes('Right Guard'));
});

test('big linemen who would beat the weakest defensive tackle are suggested', () => {
  const { crossovers, weakest } = positionChanges(roster);
  assert.equal(weakest.starter.name, 'Weak Nose');
  assert.equal(crossovers[0].name, 'Big Backup');
  assert.ok(crossovers.every((c) => c.gain >= 2));
  // Linebackers under 250 pounds are never suggested for the line.
  assert.ok(!crossovers.some((c) => c.listed === 'SAM' || c.listed === 'MIKE'));
});

test('a starter who also backs up another spot is reported where he starts', () => {
  const changes = positionChanges(roster, new Set());
  for (const g of ['OL', 'LB']) {
    for (const p of changes.groups[g].filter((x) => x.spot)) {
      // Every starter in the next-season lineup must show string 1, not a backup listing.
      const starts = changes.groups[g].filter((x) => x.spot?.key === p.spot.key && x.spot.string === 1);
      assert.ok(starts.length <= 1, `${p.spot.key} has one starter`);
    }
  }
  const olStarters = changes.groups.OL.filter((x) => x.spot?.string === 1).map((x) => x.spot.key).sort();
  assert.deepEqual(olStarters, ['C', 'LG', 'LT', 'RG', 'RT']);
});

// A fuller defense and receiver room for the system-fit moves.
const player = (id, name, position, positionCode, ratings, extra = {}) => ({
  playerId: id, name, position, positionCode, year: 'SO', overall: 75, heightInches: 74, weightPounds: 230, ratings, ...extra,
});
const all = (v, more = {}) => ({
  PSPD: v, PACC: v, PAGI: v, CODR: v, PSTR: v, PAWR: v, PJMP: v, PCTH: v, PLCI: v, PLSC: v, PRRS: v, PRRM: v, PRRD: v,
  PLRL: v, PBSG: v, PLPM: v, PTAK: v, PLPU: v, PLHT: v, PLZC: v, PLMC: v, PLPE: v, PLPR: v, PRBK: v, ...more,
});
const system = {
  players: [
    player('d1', 'Heavy End', 'DL', 10, all(80), { weightPounds: 270 }),
    player('d2', 'Light End', 'DL', 11, all(75), { weightPounds: 225 }),
    player('d3', 'Nose', 'DL', 12, all(85), { weightPounds: 310 }),
    player('d4', 'Tackle', 'DL', 12, all(84), { weightPounds: 295 }),
    player('d5', 'Tackle Two', 'DL', 12, all(83), { weightPounds: 295 }),
    ...['SAM', 'WILL', 'MIKE', 'MIKE'].map((_, i) => player(`l${i}`, `Backer ${i}`, 'LB', [13, 15, 14, 14][i], all(86, { PSPD: 75, PACC: 75 }))),
    player('l9', 'Fast Backer', 'LB', 14, all(86, { PSPD: 88, PACC: 88 })),
    player('s1', 'Slow Safety', 'S', 17, all(65)),
    player('s2', 'Safety Two', 'S', 18, all(70)),
    ...[0, 1, 2, 3].map((i) => player(`w${i}`, `Receiver ${i}`, 'WR', 3, all(90, { PSPD: 92 }), { heightInches: 72, weightPounds: 185 })),
    player('w9', 'Big Slow Receiver', 'WR', 3, all(82, { PSPD: 80 }), { heightInches: 77, weightPounds: 220 }),
    player('t1', 'Weak Tight End', 'TE', 4, all(60)),
  ],
};

test('defensive ends move inside to DT; a light one only as an option', () => {
  const { groups } = positionChanges(system);
  const heavy = groups.DE.find((p) => p.name === 'Heavy End');
  const light = groups.DE.find((p) => p.name === 'Light End');
  assert.equal(heavy.to, 'DT');
  assert.equal(heavy.optional, false);
  assert.equal(light.to, 'DT');
  assert.equal(light.optional, true);
  assert.ok(!groups.LB.some((p) => p.name.endsWith('End')));
});

test('fast linebackers are suggested at safety and big, slower backup receivers at tight end', () => {
  const { toSafety, toTE } = positionChanges(system);
  assert.equal(toSafety.list[0].name, 'Fast Backer');
  assert.ok(!toSafety.list.some((c) => c.name.startsWith('Backer')));
  assert.equal(toTE.list[0].name, 'Big Slow Receiver');
  assert.ok(!toTE.list.some((c) => c.name.startsWith('Receiver')));
});
