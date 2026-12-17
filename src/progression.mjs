// Next season's ratings, projected from dev trait and class.
//
// Measured in this league: comparing each Texas and Clemson player's last
// capture of a season with his first of the next (151 players over the
// 2037 and 2038 offseasons), a player's ten best ratings closed this share of
// their gap to 99:
//
//              all     FR     SO     JR
//   Elite      20%     23%    14%    13%
//   Star       19%     24%    15%     6%
//   Impact     12%     15%     7%    11%
//   Normal     11%     13%     -      8%
//
// The projection uses the dev trait's overall share, scaled by class
// (freshmen grow most), on the player's best ratings only: those are the ones
// his position trains, and the others barely move.

export const GROWTH_SHARE = { 0: 0.11, 1: 0.12, 2: 0.19, 3: 0.2 };
export const CLASS_FACTOR = { FR: 1.2, SO: 0.75, JR: 0.65 };
const GROWN = 12;
// Size and other fixed ratings don't train.
const FIXED = new Set(['PHGT', 'PWGT', 'PINJ', 'PTGH', 'PSTA', 'LONG']);

const classOf = (year) => String(year ?? '').slice(0, 2);
export const isSenior = (p) => classOf(p.year) === 'SR';

// The share of the gap to 99 a player's best ratings close this offseason.
export function growthShare(player) {
  const factor = CLASS_FACTOR[classOf(player.year)];
  if (!factor) return 0;
  return (GROWTH_SHARE[player.devTraitId] ?? GROWTH_SHARE[1]) * factor;
}

// The player with next season's projected ratings; his current ones stay in
// ratingsNow. Seniors and unknown classes are returned as they are.
export function projectPlayer(player) {
  const share = growthShare(player);
  if (!share || !player.ratings) return player;
  const grown = Object.entries(player.ratings)
    .filter(([code, v]) => !FIXED.has(code) && Number.isFinite(Number(v)))
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .slice(0, GROWN);
  const ratings = { ...player.ratings };
  for (const [code, v] of grown) {
    const now = Number(v);
    ratings[code] = Math.min(99, Math.round(now + (99 - now) * share));
  }
  return { ...player, ratings, ratingsNow: player.ratings };
}

export const projectRoster = (roster) =>
  roster ? { ...roster, players: (roster.players ?? []).map(projectPlayer) } : roster;

// True when the roster was captured before this offseason's training, so its
// ratings don't include the growth yet. Training happens at the Training
// Results stage, which the recruiting captures mark.
export function beforeTraining(season, roster) {
  const training = (season?.recruiting?.captures ?? [])
    .filter((c) => c.stage?.label === 'Training Results' || c.stage?.label === 'Offseason')
    .map((c) => c.capturedAt ?? 0);
  if (!training.length) return true;
  return (roster?.capturedAt ?? 0) < Math.min(...training);
}
