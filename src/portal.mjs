// Transfer portal board: who is in the portal, where he would fit in the Air Raid
// and 3-3-5 Tite, and how much better he is than the player who would start
// there next season.

import { SLOTS, slotScore, depthChart, RATING_LABELS } from './depth.mjs';
import { positionGroup } from './model.mjs';
import { DEV_TRAITS } from './statcodes.mjs';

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

// The newest transfer portal capture in a season, or null.
export function portalCapture(season) {
  const caps = (season?.recruiting?.captures ?? []).filter((c) => c.dataset === 'transfer_portal' && c.portal?.length);
  return caps.sort((a, b) => (a.capturedAt ?? 0) - (b.capturedAt ?? 0)).at(-1) ?? null;
}

// The team's lineup for next season: no seniors, and none of its own players in the portal.
export function nextSeasonChart(roster, portalIds = new Set()) {
  const players = (roster?.players ?? []).filter((p) => !isSenior(p) && !portalIds.has(String(p.playerId)));
  return depthChart({ ...roster, players });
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
  const myIndex = Object.entries(teams).find(([, t]) => t.teamId === teamId)?.[0] ?? null;

  const portalIds = new Set(capture.portal.map((e) => String(e.playerId)));
  const roster = season?.rosters?.[teamId];
  const chart = nextSeasonChart(roster, portalIds);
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
    const fit = bestFit(p, starters);
    const keys = fit
      ? Object.entries(fit.slot.weights).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([code]) => `${RATING_LABELS[code] ?? code} ${p.ratings?.[code] ?? '?'}`)
      : [];
    rows.push({
      id: String(e.playerId),
      name: p.name,
      position: p.position,
      group: positionGroup(p.position),
      year: p.year,
      next: nextYear(p.year),
      overall: p.overall,
      dev: DEV_TRAITS[p.devTraitId] ?? null,
      devId: p.devTraitId ?? null,
      stars: e.stars ?? null,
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
export function bestTargets(board, { limit = 25, min = 2 } = {}) {
  return (board?.rows ?? [])
    .filter((r) => r.listed && !r.committed && (r.upgrade ?? 0) >= min)
    .sort((a, b) => b.upgrade - a.upgrade || b.fit - a.fit)
    .slice(0, limit);
}
