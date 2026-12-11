// Position changes for next season: where each returning lineman and linebacker
// fits best in the Air Raid and 3-3-5 Tite, and who should switch positions.
//
// The roster's `position` is only the group (OL, LB, DL), so the exact spot
// comes from EA's position code. Dynasty Rewired doesn't document the codes;
// these follow EA's usual numbering, and Texas's roster matches it (the code-13
// linebackers are the big thumpers, the code-15 ones the coverage players).

import { SLOTS, slotScore, RATING_LABELS } from './depth.mjs';
import { nextSeasonChart, nextYear } from './portal.mjs';

export const POSITION_CODES = {
  0: 'QB', 1: 'HB', 2: 'FB', 3: 'WR', 4: 'TE', 5: 'LT', 6: 'LG', 7: 'C', 8: 'RG', 9: 'RT',
  10: 'LEDG', 11: 'REDG', 12: 'DT', 13: 'SAM', 14: 'MIKE', 15: 'WILL', 16: 'CB', 17: 'FS', 18: 'SS', 19: 'K', 20: 'P',
};

const slot = (key) => SLOTS.find((s) => s.key === key);

// The kinds of spot a player can move between. Left and right versions of a
// spot are scored the same, so they count as one kind.
const KINDS = {
  OL: [
    { kind: 'tackle', label: 'Tackle', positions: ['LT', 'RT'], slot: slot('LT') },
    { kind: 'guard', label: 'Guard', positions: ['LG', 'RG'], slot: slot('LG') },
    { kind: 'center', label: 'Center', positions: ['C'], slot: slot('C') },
  ],
  LB: [
    { kind: 'edge', label: 'On the ball (SAM/WILL)', positions: ['SAM', 'WILL', 'LEDG', 'REDG'], slot: slot('JACK') },
    { kind: 'mike', label: 'Off the ball (MIKE)', positions: ['MIKE'], slot: slot('MIKE1') },
  ],
};
// Spot in the lineup → kind of position.
const SLOT_KIND = { LT: 'tackle', RT: 'tackle', LG: 'guard', RG: 'guard', C: 'center', JACK: 'edge', WILL: 'edge', MIKE1: 'mike', MIKE2: 'mike' };
// The game position to switch to for each lineup spot.
const SLOT_POSITION = { LT: 'LT', RT: 'RT', LG: 'LG', RG: 'RG', C: 'C', JACK: 'SAM', WILL: 'WILL', MIKE1: 'MIKE', MIKE2: 'MIKE' };

const MIN_GAIN = 2;

export const gamePosition = (p) => POSITION_CODES[p.positionCode] ?? p.position;

function groupOf(p) {
  if (p.position === 'OL') return 'OL';
  if (p.position === 'LB' || (p.position === 'DL' && (p.positionCode === 10 || p.positionCode === 11))) return 'LB';
  return null;
}

function kindOf(group, position) {
  return KINDS[group].find((k) => k.positions.includes(position))?.kind ?? null;
}

const keys = (s, p) => Object.entries(s.weights).sort((a, b) => b[1] - a[1]).slice(0, 3)
  .map(([code]) => `${RATING_LABELS[code] ?? code} ${p.ratings?.[code] ?? '?'}`);

export function positionChanges(roster, portalIds = new Set()) {
  const players = roster?.players ?? [];
  if (!players.length) return null;
  const chart = nextSeasonChart(roster, portalIds);
  const spotOf = new Map();
  // A player can be listed at several spots (a starter can back up another),
  // so keep his highest listing: where he starts, if he starts anywhere.
  for (const s of chart.slots) {
    s.players.forEach((p, i) => {
      const id = String(p.playerId);
      if (!spotOf.has(id) || spotOf.get(id).string > i + 1) spotOf.set(id, { key: s.key, label: s.label, string: i + 1 });
    });
  }
  const nextIds = new Set(chart.slots.flatMap((s) => s.players.map((p) => String(p.playerId))));
  const leaving = (p) => String(p.year ?? '').startsWith('SR') || (portalIds.has(String(p.playerId)) && !p.transferFrom);

  const groups = { OL: [], LB: [] };
  for (const p of players) {
    const group = groupOf(p);
    if (!group || leaving(p)) continue;
    const listed = gamePosition(p);
    const fits = Object.fromEntries(KINDS[group].map((k) => [k.kind, slotScore(k.slot, p)]));
    const best = KINDS[group].reduce((a, k) => (fits[k.kind] > fits[a.kind] ? k : a));
    const spot = spotOf.get(String(p.playerId)) ?? null;
    const spotKind = spot ? SLOT_KIND[spot.key] : null;
    const currentKind = kindOf(group, listed);
    const currentFit = currentKind ? fits[currentKind] : 0;

    // Starters move to the spot the lineup needs them in; everyone else moves
    // only when another spot suits him clearly better.
    let to = null;
    let why = null;
    let optional = false;
    if (spot && spot.string === 1 && spotKind && spotKind !== currentKind) {
      to = SLOT_POSITION[spot.key];
      const gain = Math.round((fits[spotKind] - currentFit) * 10) / 10;
      optional = gain < MIN_GAIN;
      why = optional
        ? `Starts at ${spot.label.toLowerCase()} in the best lineup, but he is nearly as good at ${listed} (${currentFit} vs ${fits[spotKind]})`
        : `Starts at ${spot.label.toLowerCase()} next season (+${gain})`;
    } else if (!(spot && spot.string === 1) && best.kind !== currentKind && fits[best.kind] - currentFit >= MIN_GAIN) {
      to = best.positions[0];
      why = `Suits ${best.label.toLowerCase()} better (+${Math.round((fits[best.kind] - currentFit) * 10) / 10})`;
    }
    groups[group].push({
      playerId: String(p.playerId), name: p.name, year: p.year, next: nextYear(p.year), overall: p.overall ?? null,
      height: p.heightInches ?? null, weight: p.weightPounds ?? null,
      listed, fits, best: best.kind, spot, to, why, optional, inLineup: nextIds.has(String(p.playerId)),
      keys: keys((KINDS[group].find((k) => k.kind === (spotKind ?? best.kind)) ?? best).slot, p),
    });
  }
  for (const list of Object.values(groups)) {
    list.sort((a, b) => (a.spot ? a.spot.string : 9) - (b.spot ? b.spot.string : 9) || Math.max(...Object.values(b.fits)) - Math.max(...Object.values(a.fits)));
  }

  // Players from other groups who would beat next season's weakest defensive tackle.
  const dtSlots = ['NT', 'DT1', 'DT2'].map(slot);
  const dtStarters = chart.slots.filter((s) => ['NT', 'DT1', 'DT2'].includes(s.key)).map((s) => ({ key: s.key, label: s.label, starter: s.players[0] ?? null }));
  const weakest = dtStarters.reduce((a, s) => ((s.starter?.score ?? 0) < (a.starter?.score ?? 0) ? s : a));
  const crossovers = players
    // Interior tackles take double teams, so only players of 250 pounds or more are considered.
    .filter((p) => !leaving(p) && ['OL', 'LB', 'TE'].includes(p.position) && (p.weightPounds ?? 0) >= 250)
    .map((p) => {
      const scored = dtSlots.map((s) => ({ s, score: slotScore(s, p) })).sort((a, b) => b.score - a.score)[0];
      return {
        playerId: String(p.playerId), name: p.name, listed: gamePosition(p), year: p.year, next: nextYear(p.year),
        overall: p.overall ?? null, weight: p.weightPounds ?? null, spot: scored.s.label, score: scored.score,
        gain: Math.round((scored.score - (weakest.starter?.score ?? 0)) * 10) / 10, keys: keys(scored.s, p),
        startsAt: spotOf.get(String(p.playerId))?.string === 1 ? spotOf.get(String(p.playerId)).label : null,
      };
    })
    .filter((c) => c.gain >= MIN_GAIN)
    .sort((a, b) => b.gain - a.gain)
    .slice(0, 5);

  return { groups, crossovers, dtStarters, weakest, kinds: KINDS };
}
