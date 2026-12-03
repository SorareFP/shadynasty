import { test } from 'node:test';
import assert from 'node:assert/strict';
import { incomingSignees, athletePosition, classCommits } from '../src/incoming.mjs';
import { incomingSection } from '../src/pages/incoming.mjs';

const recruit = (rank, name, position, archetype, height, weight) =>
  ({ recruitId: `rank:${rank}`, rank, name, position, archetype, height, weight, stars: 4 });

const season = {
  recruiting: {
    captures: [
      { dataset: 'all_recruits', capturedAt: 1, recruits: [
        recruit(1, 'Big Athlete', 'ATH', 'Physical Route Runner', 78, 248),
        recruit(2, 'Lean Athlete', 'ATH', 'Physical Route Runner', 76, 205),
        recruit(3, 'Linebacker', 'MIKE', 'Lurker', 73, 221),
        recruit(4, 'Someone Else', 'QB', 'Pocket Passer', 76, 210),
      ] },
      { dataset: 'recruit_status', capturedAt: 2, status: [
        { recruitId: 'rank:1', stage: 6, school: { name: 'Texas' } },
        { recruitId: 'rank:2', stage: 6, school: { name: 'Texas' } },
        { recruitId: 'rank:3', stage: 6, school: { name: 'Texas' } },
        { recruitId: 'rank:4', stage: 6, school: { name: 'Clemson' } },
      ] },
      { dataset: 'top_classes', capturedAt: 3, classes: [{ school: 'Texas', commits: 5 }] },
    ],
  },
};

test('finds the team signees and suggests positions for athletes', () => {
  const { signees } = incomingSignees(season, 'Texas');
  assert.deepEqual(signees.map((r) => r.name), ['Big Athlete', 'Lean Athlete', 'Linebacker']);
  assert.equal(signees[0].athlete.position, 'TE');
  assert.equal(signees[1].athlete.position, 'WR');
  assert.equal(signees[2].athlete, null);
  assert.equal(classCommits(season, 'Texas'), 5);
});

test('athlete archetypes map to their position family', () => {
  assert.equal(athletePosition({ archetype: 'Lurker' }).position, 'MIKE');
  assert.equal(athletePosition({ archetype: 'Contested Specialist', height: 76 }).position, 'WR');
  assert.equal(athletePosition({ archetype: 'Speed Rusher', weight: 240 }).position, 'SAM');
  assert.equal(athletePosition({ archetype: 'Backfield Threat' }).position, 'HB');
  assert.equal(athletePosition({ archetype: 'Mystery' }).position, null);
});

test('the section lists athletes first and counts likely transfers', () => {
  const html = incomingSection(incomingSignees(season, 'Texas'), 5, 'Texas');
  assert.ok(html.indexOf('Athletes: where to put them') < html.indexOf('High school signees (3)'));
  assert.ok(html.includes('about 2 are probably transfers'));
  assert.equal(incomingSection(null, null, 'Texas'), '');
});
