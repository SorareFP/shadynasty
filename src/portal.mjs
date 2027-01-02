// Transfer portal board: who is in the portal, where he would fit in the Air Raid
// and 3-3-5 Tite, and how much better he is than the player who would start
// there next season.

import { SLOTS, slotScore, depthChart, RATING_LABELS } from './depth.mjs';
import { positionGroup } from './model.mjs';
import { DEV_TRAITS } from './statcodes.mjs';
import { projectRoster, projectPlayer, beforeTraining } from './progression.mjs';

// The tight end spot isn't used in four-receiver sets, so it never counts as a fit.
const FIT_SLOTS = SLOTS.filter((s) => s.key !== 'TE');

// Paired spots (two interior tackles, two Mikes, two corners) filter as one.
export const slotFamily = (key) => (key ? key.replace(/[12]$/, '') : null);

const NEXT_YEAR = { FR: 'SO', SO: 'JR', JR: 'SR', SR: 'Gone' };
export function nextYear(year) {
  const base = String(year ?? '').split(' ')[0];
  return NEXT_YEAR[base] ?? null;
}

const isSenior = (p) => String(p.year ?? '').startsWith('SR');

// A portal entry's star rating as the game shows it. Dynasty Rewired stores
// portal stars from 0 to 4 (recruits are stored 1 to 5), so add one: its top
// 16 by national rank are its "4", which the game shows as five stars.
export const portalStars = (e) => (e?.stars == null ? null : Number(e.stars) + 1);

// The newest transfer portal capture in a season, or null.
export function portalCapture(season) {
  const caps = (season?.recruiting?.captures ?? []).filter((c) => c.dataset === 'transfer_portal' && c.portal?.length);
  return caps.sort((a, b) => (a.capturedAt ?? 0) - (b.capturedAt ?? 0)).at(-1) ?? null;
}

// The team's lineup for next season: no seniors, and none of its own players
// in the portal. Transfers coming in (transferFrom) stay, though they are in it too.
export function nextSeasonChart(roster, portalIds = new Set()) {
  const players = (roster?.players ?? []).filter((p) => !isSenior(p) && (p.transferFrom || !portalIds.has(String(p.playerId))));
  return depthChart({ ...roster, players });
}

// The portal names schools by an index; this is the team's, or null.
function teamIndex(lookup, teamId) {
  return Object.entries(lookup?.teams ?? {}).find(([, t]) => t.teamId === teamId)?.[0] ?? null;
}

// The team's own players in the portal, by player id.
export function ownPortalIds(season, teamId) {
  const capture = portalCapture(season);
  const index = teamIndex(season?.portalPlayers, teamId);
  if (!capture || index == null) return new Set();
  return new Set(capture.portal.filter((e) => String(e.previousTeamIndex) === String(index)).map((e) => String(e.playerId)));
}

// Portal players who have committed to the team, as roster-style players
// (with transferFrom set). The game adds them to the roster only when the new
// season starts, but the portal lookup already has their ratings.
export function incomingTransfers(season, teamId) {
  const capture = portalCapture(season);
  const lookup = season?.portalPlayers;
  const index = teamIndex(lookup, teamId);
  if (!capture || !lookup?.players || index == null) return [];
  const found = capture.portal
    .filter((e) => e.committedTeamIndex != null && String(e.committedTeamIndex) === String(index))
    .map((e) => lookup.players[e.playerId])
    .filter(Boolean);
  const ids = new Set(found.map((p) => String(p.playerId)));
  for (const p of signedByName(season, teamId).players) {
    if (!ids.has(String(p.playerId))) { ids.add(String(p.playerId)); found.push(p); }
  }
  return found.map((p) => ({ ...p, transferFrom: p.team }));
}

const normName = (n) => String(n ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Transfers listed by name in signed-transfers.json (for signings the portal
// snapshots missed), matched to the portal lookup. Names may carry a position,
// "Seth Starr WR", to pick between two players with the same name.
export function signedByName(season, teamId) {
  const names = season?.signedTransfers?.[teamId] ?? [];
  const players = Object.values(season?.portalPlayers?.players ?? {});
  const out = { players: [], missing: [] };
  for (const raw of names) {
    const want = normName(raw);
    let hits = players.filter((p) => normName(p.name) === want);
    if (!hits.length) hits = players.filter((p) => normName(`${p.name} ${p.position}`) === want);
    if (hits.length === 1) out.players.push(hits[0]);
    else out.missing.push(raw);
  }
  return out;
}

// The roster with incoming transfers added (once each: after the new season
// starts they are on the roster itself).
export function withTransfers(roster, transfers) {
  const have = new Set((roster?.players ?? []).map((p) => String(p.playerId)));
  const add = transfers.filter((p) => !have.has(String(p.playerId)));
  if (!add.length) return roster;
  const abilities = add.flatMap((p) => (p.abilities ?? []).map((text) => {
    const m = /^(.*) \(([^)]+)\)$/.exec(text);
    return { playerId: p.playerId, name: m ? m[1] : text, tier: m ? m[2] : '' };
  }));
  const players = add.map(({ abilities: _a, team: _t, teamId: _id, ...p }) => p);
  return { ...roster, players: [...(roster?.players ?? []), ...players], abilities: [...(roster?.abilities ?? []), ...abilities] };
}

function bestFit(player, starters) {
  let best = null;
  for (const slot of FIT_SLOTS) {
    if (!slot.pool(player)) continue;
    const score = slotScore(slot, player);
    if (!score) continue;
    const starter = starters.get(slot.key);
    const upgrade = Math.round((score - (starter?.score ?? 0)) * 10) / 10;
    if (!best || upgrade > best.upgrade || (upgrade === best.upgrade && score > best.score)) {
      best = { slot, score, upgrade, starter };
    }
  }
  return best;
}

export function portalBoard(season, teamId) {
  const capture = portalCapture(season);
  const lookup = season?.portalPlayers;
  if (!capture || !lookup?.players) return null;

  const teams = lookup.teams ?? {};
  const teamName = (index) => (index == null ? null : teams[index]?.name ?? null);
  const myIndex = teamIndex(lookup, teamId);

  const portalIds = new Set(capture.portal.map((e) => String(e.playerId)));
  const roster = season?.rosters?.[teamId];
  // Before training, compare everyone as they should be next season: the
  // team's players and the portal players alike, projected one offseason on.
  const grow = beforeTraining(season, roster);
  const incoming = withTransfers(roster, incomingTransfers(season, teamId));
  const chart = nextSeasonChart(grow ? projectRoster(incoming) : incoming, portalIds);
  const starters = new Map(chart.slots.map((s) => [s.key, s.players[0]]));

  const rows = [];
  const mine = [];
  for (const e of capture.portal) {
    const p = lookup.players[e.playerId];
    if (!p) continue;
    if (myIndex != null && String(e.previousTeamIndex) === String(myIndex)) {
      mine.push({ name: p.name, position: p.position, year: p.year, overall: p.overall });
    }
    const targets = [...(e.targets ?? [])].sort((a, b) => (b.influence ?? 0) - (a.influence ?? 0));
    const myRank = targets.findIndex((t) => String(t.teamIndex) === String(myIndex));
    const next = grow ? projectPlayer(p) : p;
    const fit = bestFit(next, starters);
    const keys = fit
      ? Object.entries(fit.slot.weights).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([code]) => `${RATING_LABELS[code] ?? code} ${next.ratings?.[code] ?? '?'}`)
      : [];
    rows.push({
      id: String(e.playerId),
      name: p.name,
      position: p.position,
      group: positionGroup(p.position),
      year: p.year,
      next: nextYear(p.year),
      overall: p.overall,
      nil: p.nilCompensation ?? null,
      dev: DEV_TRAITS[p.devTraitId] ?? null,
      devId: p.devTraitId ?? null,
      // The portal capture counts stars from 0 (0-4); the game shows 1-5.
      stars: portalStars(e),
      rank: e.nationalRank ?? null,
      posRank: e.positionRank ?? null,
      from: teamName(e.previousTeamIndex) ?? p.team,
      height: p.heightInches,
      weight: p.weightPounds,
      slot: slotFamily(fit?.slot.key),
      slotLabel: fit?.slot.label ?? null,
      fit: fit?.score ?? null,
      upgrade: fit?.upgrade ?? null,
      replaces: fit?.starter ? `${fit.starter.name} (${fit.starter.score})` : null,
      keys,
      listed: myRank >= 0,
      myRank: myRank >= 0 ? myRank + 1 : null,
      myInfluence: myRank >= 0 ? targets[myRank].influence : null,
      topSchools: targets.slice(0, 3).map((t) => teamName(t.teamIndex) ?? '?'),
      committed: teamName(e.committedTeamIndex),
      abilities: p.abilities ?? [],
    });
  }

  // Spots where next season's starter is missing or weak, weakest first.
  const holes = chart.slots
    .filter((s) => s.key !== 'TE' && s.side !== 'special')
    .map((s) => ({ key: s.key, family: slotFamily(s.key), label: s.label, starter: s.players[0] ?? null }))
    .sort((a, b) => (a.starter?.score ?? 0) - (b.starter?.score ?? 0));

  return { capture, rows, mine, holes, myIndex };
}

// Players worth chasing: a real upgrade, the team is on his list, and he hasn't committed elsewhere.
// Best value: starters for next season who come cheap, with a good dev trait
// and good odds of signing. Value = upgrade + dev bonus + odds bonus - NIL/10,
// so a point of upgrade is worth 10 NIL, a Star trait about 3.5 points and
// being first on his list 3. At most two players per spot, so one deep
// position can't fill the list.
const DEV_BONUS = { 0: 0, 1: 1.5, 2: 3.5, 3: 5 };
const oddsBonus = (rank) => (rank === 1 ? 3 : rank === 2 ? 2 : rank === 3 ? 1.5 : rank && rank <= 5 ? 0.5 : 0);
export const valueScore = (r) => (r.upgrade ?? 0) + (DEV_BONUS[r.devId] ?? 0) + oddsBonus(r.myRank) - (r.nil ?? 0) / 10;

export function bestValue(board, { limit = 15, min = 2, maxNil = 25, perSpot = 2 } = {}) {
  const picks = [];
  const bySpot = {};
  const pool = (board?.rows ?? [])
    .filter((r) => r.listed && !r.committed && (r.upgrade ?? 0) >= min && (r.nil ?? 0) <= maxNil)
    .map((r) => ({ ...r, value: valueScore(r) }))
    .sort((a, b) => b.value - a.value || b.upgrade - a.upgrade);
  for (const r of pool) {
    const spot = slotFamily(r.slot) ?? r.slot;
    if ((bySpot[spot] ?? 0) >= perSpot) continue;
    bySpot[spot] = (bySpot[spot] ?? 0) + 1;
    picks.push(r);
    if (picks.length >= limit) break;
  }
  return picks;
}

export function bestTargets(board, { limit = 25, min = 2 } = {}) {
  return (board?.rows ?? [])
    .filter((r) => r.listed && !r.committed && (r.upgrade ?? 0) >= min)
    .sort((a, b) => b.upgrade - a.upgrade || b.fit - a.fit)
    .slice(0, limit);
}
