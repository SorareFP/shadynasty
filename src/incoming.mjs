// Incoming high school signees, from the recruit status captures, and a
// suggested position for each athlete (ATH).
//
// A status entry names its recruit only by recruitId, which is rank-based, so
// it is matched to the newest prospect list. The game adds signees and
// transfers to the roster only when the new season starts.

import { rolesFor } from './schemes.mjs';

// Stage 6 is the only non-zero stage once the class is signed: committed or signed.
const SIGNED = 6;

function latest(season, dataset, field) {
  return (season?.recruiting?.captures ?? [])
    .filter((c) => c.dataset === dataset && c[field]?.length)
    .sort((a, b) => (a.capturedAt ?? 0) - (b.capturedAt ?? 0))
    .at(-1) ?? null;
}

// An athlete's archetype is shared with one family of positions, so it says
// where he is meant to play. Size settles the receiver-or-tight-end case.
export function athletePosition(r) {
  const a = r.archetype ?? '';
  const w = r.weight ?? 0;
  switch (a) {
    case 'Physical Route Runner':
      return w >= 235
        ? { position: 'TE', note: 'Tight-end size. The Air Raid has no tight end, so try him as the big receiver (Z or Y) first.' }
        : { position: 'WR', note: 'Big receiver: the Z or Y in the Air Raid.' };
    case 'Contested Specialist':
      return { position: 'WR', note: (r.height ?? 0) >= 75 ? 'Jump-ball receiver: the Z.' : 'Possession receiver: the Y or Z.' };
    case 'Lurker':
      return { position: 'MIKE', note: 'Coverage linebacker: a Mike in the 3-3-5 Tite.' };
    case 'Speed Rusher':
      return w >= 270
        ? { position: 'DT', note: 'Big enough for an interior tackle spot.' }
        : { position: 'SAM', note: 'Edge rusher: an on-ball SAM or WILL in the 3-3-5 Tite.' };
    case 'Agile':
      return { position: w >= 300 ? 'LT' : 'DT', note: 'Agile athletes can play anywhere on the line or at defensive tackle; your defensive line needs bodies most.' };
    case 'Backfield Threat':
    case 'Contact Seeker':
    case 'Elusive Bruiser':
      return { position: 'HB', note: 'Running back.' };
    case 'Dual Threat':
    case 'Pure Runner':
      return { position: 'QB', note: 'Quarterback, though not the pocket passer the Air Raid wants.' };
    default:
      return { position: null, note: 'No suggestion for this archetype.' };
  }
}

export function incomingSignees(season, teamName) {
  const status = latest(season, 'recruit_status', 'status');
  const pool = latest(season, 'all_recruits', 'recruits');
  if (!status || !pool) return null;
  const byId = new Map(pool.recruits.map((r) => [r.recruitId, r]));
  const signees = status.status
    .filter((s) => s.stage === SIGNED && s.school?.name === teamName)
    .map((s) => byId.get(s.recruitId))
    .filter(Boolean)
    .map((r) => ({ ...r, roles: rolesFor(r), athlete: r.position === 'ATH' ? athletePosition(r) : null }))
    .sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999));
  return { stage: status.stage?.label ?? null, signees };
}

// How many commits the team's class has in total, from the class rankings.
export function classCommits(season, teamName) {
  const tc = latest(season, 'top_classes', 'classes');
  return tc?.classes.find((c) => c.school === teamName)?.commits ?? null;
}
