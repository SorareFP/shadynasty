import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectPlayer, growthShare, beforeTraining } from '../src/progression.mjs';
import { render } from '../src/pages/depth.mjs';

const ratings = { PPBK: 80, PPBF: 80, PPBP: 80, PRBK: 80, PRBP: 80, PSTR: 80, PLIB: 70, PAWR: 70, PSPD: 60, PACC: 60, PAGI: 60, CODR: 60, PJMP: 55, PCTH: 20, PHGT: 76 };
const lineman = (extra) => ({ playerId: 'x', name: 'X', position: 'OL', year: 'FR', devTraitId: 3, overall: 80, ratings: { ...ratings }, ...extra });

test('elite freshmen grow more than normal juniors, and seniors not at all', () => {
  const elite = projectPlayer(lineman({ year: 'FR', devTraitId: 3 }));
  const normal = projectPlayer(lineman({ year: 'JR', devTraitId: 0 }));
  const senior = projectPlayer(lineman({ year: 'SR', devTraitId: 3 }));
  assert.ok(elite.ratings.PPBK - 80 > normal.ratings.PPBK - 80);
  assert.ok(normal.ratings.PPBK > 80);
  assert.equal(senior.ratings.PPBK, 80);
  assert.equal(elite.ratingsNow.PPBK, 80);
  // Redshirts count by their class, and star beats impact at the same class.
  assert.ok(growthShare({ year: 'SO (RS)', devTraitId: 2 }) > growthShare({ year: 'SO (RS)', devTraitId: 1 }));
});

test('only the best ratings grow, and size never does', () => {
  const p = projectPlayer(lineman({}));
  assert.equal(p.ratings.PCTH, 20);
  assert.equal(p.ratings.PHGT, 76);
  assert.ok(p.ratings.PPBK <= 99);
});

test('no projection once training has run', () => {
  const season = { recruiting: { captures: [{ dataset: 'top_classes', stage: { label: 'Training Results' }, capturedAt: 100 }] } };
  assert.equal(beforeTraining(season, { capturedAt: 50 }), true);
  assert.equal(beforeTraining(season, { capturedAt: 150 }), false);
  assert.equal(beforeTraining({ recruiting: { captures: [] } }, { capturedAt: 150 }), true);
});

test('in the offseason the depth chart drops seniors and projects growth', () => {
  const ol = (id, name, year, v, dev = 1) => ({ playerId: id, name, position: 'OL', year, devTraitId: dev, overall: v, heightInches: 77, weightPounds: 310,
    ratings: { PPBK: v, PPBF: v, PPBP: v, PRBK: v, PRBP: v, PSTR: v, PLIB: v, PAWR: v } });
  const roster = { capturedAt: 1, players: [ol('1', 'Old Senior', 'SR', 95), ol('2', 'Young Elite', 'FR', 85, 3), ol('3', 'Junior', 'JR', 86, 0)], abilities: [] };
  const season = { year: 2039, schedule: { teams: [{ teamId: 't', name: 'Texas', user: true }] }, rosters: { t: roster }, recruiting: { captures: [] } };
  const archive = { league: { stage: { phase: 'offseason', year: 2039, label: 'Offseason Recruiting Week 1 of 4' } }, seasons: { 2039: season }, current: 2039 };
  const html = render(archive, 't');
  assert.ok(!html.includes('Old Senior'));
  assert.match(html, /next season \(2040\)/);
  assert.match(html, /class="gain"/);
  assert.match(html, /Young Elite<\/strong> <span class="muted">OL · SO/);
});

test('rising seniors are not shaded as leaving in the next-season view', () => {
  const ol = (id, name, year, v) => ({ playerId: id, name, position: 'OL', year, devTraitId: 1, overall: v, heightInches: 77, weightPounds: 310,
    ratings: { PPBK: v, PPBF: v, PPBP: v, PRBK: v, PRBP: v, PSTR: v, PLIB: v, PAWR: v } });
  const season = { year: 2039, schedule: { teams: [{ teamId: 't', name: 'Texas', user: true }] }, rosters: { t: { capturedAt: 1, players: [ol('1', 'Junior', 'JR', 90)], abilities: [] } }, recruiting: { captures: [] } };
  const html = render({ league: { stage: { phase: 'offseason', year: 2039 } }, seasons: { 2039: season }, current: 2039 }, 't');
  assert.match(html, /Junior<\/strong> <span class="muted">OL · SR/);
  assert.ok(!html.includes('class="names leaving"'));
});
