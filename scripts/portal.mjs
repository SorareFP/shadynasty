// Looks up the players in the transfer portal.
//
// A portal entry names its player only by playerId and his old school only by a
// team index, so this fetches every school's latest roster once, keeps the
// players who are in the portal, and works out which index is which school
// from where those players were found. It runs again only when Dynasty Rewired
// captures new rosters, or the portal names a player not yet looked up.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The newest transfer portal capture in a season's recruiting data, or null.
export function latestPortal(recruiting) {
  const caps = (recruiting?.captures ?? []).filter((c) => c.dataset === 'transfer_portal' && c.portal?.length);
  return caps.sort((a, b) => (a.capturedAt ?? 0) - (b.capturedAt ?? 0)).at(-1) ?? null;
}

function latestRun(rosters) {
  const runs = (rosters?.runs ?? []).filter((r) => r.state === 'complete' && r.schools?.length);
  return runs.sort((a, b) => (a.startedAt ?? 0) - (b.startedAt ?? 0)).at(-1) ?? null;
}

// Bump when compact() keeps a new field, so archived lookups are redone once.
export const LOOKUP_VERSION = 2;

function compact(player, team, abilities) {
  return {
    playerId: player.playerId,
    name: player.name,
    position: player.position,
    positionCode: player.positionCode ?? null,
    year: player.year ?? null,
    overall: player.overall ?? null,
    speed: player.speed ?? null,
    heightInches: player.heightInches ?? null,
    weightPounds: player.weightPounds ?? null,
    devTraitId: player.devTraitId ?? null,
    nilCompensation: player.nilCompensation ?? null,
    ratings: player.ratings ?? {},
    abilities: abilities.get(player.playerId) ?? [],
    teamId: team.teamId,
    team: team.name,
  };
}

// Returns the new portal-players document, or null when the archived one is still good.
export async function fetchPortalPlayers({ client, league, year, portal, archived, delayMs = 1100 }) {
  if (!portal?.portal?.length) return null;
  const base = `/leagues/${league}/seasons/${year}`;
  const run = latestRun((await client.get(`${base}/rosters`))?.data);
  if (!run) return null;

  const wanted = new Set(portal.portal.map((e) => String(e.playerId)));
  const known = new Set(Object.keys(archived?.players ?? {}));
  const missing = [...wanted].some((id) => !known.has(id));
  // Look again when the rosters are new, or when a new portal capture names
  // players not seen yet. Once players leave for the portal (from National
  // Signing Day on) they are on no roster, so a name can stay missing for good:
  // the same rosters and the same portal capture are never searched twice.
  const sameRun = archived?.runId === run.id;
  const samePortal = (archived?.portalCapturedAt ?? null) === (portal.capturedAt ?? null);
  const current = archived?.version === LOOKUP_VERSION;
  if (archived && current && sameRun && (!missing || samePortal)) return null;

  // Start from the players already archived: they keep their last known
  // ratings and old team after they drop off their school's roster.
  const players = {};
  for (const [id, p] of Object.entries(archived?.players ?? {})) if (wanted.has(id)) players[id] = p;
  for (const [i, school] of run.schools.entries()) {
    if (i && delayMs) await sleep(delayMs);
    const data = (await client.get(`${base}/rosters/${school.teamId}`))?.data;
    const team = { teamId: school.teamId, name: data?.team?.name ?? school.name };
    const abilities = new Map();
    for (const a of data?.abilities ?? []) {
      if (!a.owned && a.owned !== undefined) continue;
      if (!abilities.has(a.playerId)) abilities.set(a.playerId, []);
      abilities.get(a.playerId).push(`${a.name} (${a.tier})`);
    }
    for (const p of data?.players ?? []) {
      if (wanted.has(String(p.playerId))) players[p.playerId] = compact(p, team, abilities);
    }
  }

  // Each portal entry names its old school's index; vote on which team that is.
  const votes = new Map();
  for (const e of portal.portal) {
    const p = players[e.playerId];
    if (!p || e.previousTeamIndex == null) continue;
    const key = `${e.previousTeamIndex}|${p.teamId}`;
    votes.set(key, (votes.get(key) ?? 0) + 1);
  }
  const best = new Map();
  for (const [key, n] of votes) {
    const [index, teamId] = key.split('|');
    if (!best.has(index) || best.get(index).n < n) best.set(index, { teamId, n });
  }
  const names = new Map(Object.values(players).filter((p) => p.team).map((p) => [p.teamId, p.team]));
  for (const s of run.schools) names.set(s.teamId, s.name);
  const teams = Object.fromEntries([...best].map(([index, { teamId }]) => [index, { teamId, name: names.get(teamId) ?? teamId }]));
  // Keep earlier mappings for indexes no player turned up for this time.
  for (const [index, t] of Object.entries(archived?.teams ?? {})) if (!(index in teams)) teams[index] = t;

  return { version: LOOKUP_VERSION, runId: run.id, portalCapturedAt: portal.capturedAt ?? null, teams, players };
}
