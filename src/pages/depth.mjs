import { esc, layout, scroll, num, depthFile, DASH } from '../html.mjs';
import { currentTeams, activeSeason } from '../model.mjs';
import { depthChart } from '../depth.mjs';
import { positionChanges } from '../positions.mjs';
import { portalCapture, incomingTransfers, withTransfers, ownPortalIds, nextYear, signedByName } from '../portal.mjs';
import { projectRoster, beforeTraining, isSenior } from '../progression.mjs';
import { DEV_TRAITS } from '../statcodes.mjs';
import { changesSection } from './position-changes.mjs';
import { incomingSignees, classCommits } from '../incoming.mjs';
import { incomingSection } from './incoming.mjs';

function playerCell(p) {
  if (!p) return `<td class="names muted">${DASH}</td>`;
  const keys = p.keys.map((k) => `${esc(k.label)} ${esc(k.value)}`).join(' · ');
  const abilities = p.abilities.length ? `<br><span class="muted small">${esc(p.abilities.join(', '))}</span>` : '';
  return `<td class="names${p.leaving ? ' leaving' : ''}">
  <strong>${esc(p.name)}</strong> <span class="muted">${esc(p.position)} · ${esc(p.year)} · ${esc(p.overall)} OVR${p.gain != null ? ` now · ${esc(DEV_TRAITS[p.dev] ?? 'Unknown dev')}` : ''}</span>${p.transferFrom ? ` <span class="new">new: transfer from ${esc(p.transferFrom)}</span>` : ''}${p.startsAt ? ` <span class="also">starts at ${esc(p.startsAt)}</span>` : ''}
  <span class="fit-score" title="How well his ratings suit this spot">${num(p.score, 1)}</span>${p.gain ? ` <span class="gain" title="Projected growth this offseason, from his dev trait and class">+${num(p.gain, 1)}</span>` : ''}
  <br><span class="muted small">${keys}</span>${abilities}</td>`;
}

function sideTable(slots) {
  const strings = Math.max(1, ...slots.map((s) => s.players.length));
  const heads = ['Starter', 'Backup', 'Third'].slice(0, Math.max(2, strings));
  return scroll(`<table class="compact depth">
<thead><tr><th>Spot</th>${heads.map((h) => `<th>${h}</th>`).join('')}<th>What the spot needs</th></tr></thead>
<tbody>${slots.map((s) => `<tr>
  <td class="names spot"><strong>${esc(s.label)}</strong>${SETUP_NOTES[s.key] ? `<span class="setup">${esc(SETUP_NOTES[s.key])}</span>` : ''}</td>
  ${heads.map((_, i) => playerCell(s.players[i])).join('')}
  <td class="names muted">${esc(s.want)}</td></tr>`).join('')}</tbody></table>`);
}

// How to set each spot up in the game's depth chart, shown under the spot's name.
const DL_NOTE = 'Set tackle and end substitutions to rotate all of them: the nose and both 4i tackles take double teams every play.';
const EDGE_NOTE = 'In every 3-3-5 and 3-4 formation, switch the package to SAM/WILL Edge so he lines up on the ball and the Mikes play behind.';
const MIKE_NOTE = 'Whoever comes in at sub linebacker for nickel should be your best coverage linebackers.';
export const SETUP_NOTES = {
  X: 'In the game: receiver 1 (WR1).',
  Z: 'In the game: receiver 2 (WR2).',
  Y: 'In the game: slot receiver 1.',
  H: 'In the game: slot receiver 2.',
  NT: DL_NOTE, DT1: DL_NOTE, DT2: DL_NOTE,
  JACK: EDGE_NOTE, WILL: EDGE_NOTE,
  MIKE1: MIKE_NOTE, MIKE2: MIKE_NOTE,
  NB: 'Only matters if you blitz from the slot; otherwise your third corner plays there.',
};

export function render(archive, teamId) {
  const season = activeSeason(archive);
  const teams = currentTeams(season);
  const team = teams.find((t) => t.teamId === teamId) ?? { name: 'Team' };
  const transfers = incomingTransfers(season, teamId);
  const captured = season?.rosters?.[teamId];
  // In the offseason the page shows next season: no seniors, none of the
  // team's own portal players, and (until training has run) everyone's
  // ratings projected one offseason forward from dev trait and class.
  const stage = archive?.league?.stage;
  const nextSeason = stage?.phase === 'offseason' && Number(stage?.year) === Number(season?.year);
  const projected = nextSeason && beforeTraining(season, captured);
  const leavingIds = ownPortalIds(season, teamId);
  const withNew = withTransfers(captured, transfers);
  const staying = nextSeason
    ? { ...withNew, players: (withNew?.players ?? []).filter((p) => !isSenior(p) && !leavingIds.has(String(p.playerId))) }
    : withNew;
  // Project first (growth depends on this year's class), then show next year's class.
  const grown = projected ? projectRoster(staying) : staying;
  const lineup = nextSeason
    ? { ...grown, players: grown.players.map((p) => ({ ...p, year: nextYear(p.year) ?? p.year })) }
    : grown;
  const roster = projected ? projectRoster(withNew) : withNew;
  const chart = depthChart(lineup);
  // Next season's seniors aren't leaving yet: nobody listed is.
  if (nextSeason) for (const s of chart.slots) for (const p of s.players) p.leaving = false;
  const gone = nextSeason ? (withNew?.players ?? []).length - staying.players.length : 0;
  const side = (name) => chart.slots.filter((s) => s.side === name);
  const others = teams.filter((t) => t.teamId !== teamId);
  const portal = portalCapture(season);
  const changes = positionChanges(roster, new Set((portal?.portal ?? []).map((e) => String(e.playerId))));
  const leaving = chart.slots.flatMap((s) => s.players.slice(0, 1)).filter((p) => p.leaving).length;

  const body = roster?.players?.length
    ? `<header class="page-head">
  <h1>Depth chart: ${esc(team.name)}${nextSeason ? ` <span class="muted small">next season (${esc(Number(season.year) + 1)})</span>` : ''}</h1>
  ${others.length ? `<p class="muted small">Other teams: ${others.map((t) => `<a href="${depthFile(t)}">${esc(t.name)}</a>`).join(', ')}</p>` : ''}
</header>
<p class="note">A recommended lineup for the Air Raid offense and the 3-3-5 Tite defense, worked out from each player's ratings. The site cannot see the depth chart you have set in the game, so this is who should play where, not who does.</p>
<p class="muted small">The number in the box is how well a player's ratings suit that spot (99 is best), using the ratings each scheme's video says matter there. Nobody starts at two spots, but a spot's backups are simply its next best players, so a starter elsewhere can be the backup too, as the game allows. If he slides over, his own backup steps in. ${nextSeason ? '' : `Shaded players are seniors${leaving ? `; ${leaving} of your starters here leave after this season` : ''}.`}</p>
${nextSeason ? `<p class="note">It's the offseason, so this is next season's lineup: the ${gone} senior${gone === 1 ? '' : 's'} and portal leavers are gone, and classes are next season's.${projected ? ` Ratings are projected one offseason forward from each player's dev trait and class, from how this league's players actually grew: over an offseason their best ratings closed about 20% of the gap to 99 for Elite, 19% for Star, 12% for Impact and 11% for Normal, more for freshmen and less for juniors. The <span class="gain">+</span> beside a fit score is the projected growth; OVR is today's.` : ' Training has already run, so the ratings are the real ones.'}</p>` : ''}
${missingTransfersNote(season, team, transfers)}
${transfers.length ? `<p class="note">Includes the ${transfers.length} transfer${transfers.length === 1 ? '' : 's'} who committed to ${esc(team.name)} (${transfers.map((p) => esc(p.name)).join(', ')}), marked <span class="new">new</span>, with their ratings from the portal. The game adds them to the roster when the new season starts; high school signees join then too, and appear here once Dynasty Rewired captures them.</p>` : ''}
<section>
  <h2>Offense <span class="muted small">Air Raid</span></h2>
  ${sideTable(side('offense'))}
</section>
<section>
  <h2>Defense <span class="muted small">3-3-5 Tite</span></h2>
  ${sideTable(side('defense'))}
</section>
<section>
  <h2>Specialists</h2>
  ${sideTable(side('special'))}
</section>
${changesSection(changes)}
${incomingSection(incomingSignees(season, team.name), classCommits(season, team.name), team.name)}
<section class="quiet">
  <h2>Sources</h2>
  <p class="muted small">The in-game setup notes under each spot come from <a href="https://www.youtube.com/watch?v=PckbWSx28mM">Coach TWILL's Air Raid recruiting guide</a> and <a href="https://www.youtube.com/watch?v=W1p9CemZ09I">Mills' 3-3-5 Tite masterclass</a>. The rating weights behind each spot are this site's own reading of their advice.</p>
</section>`
    : `<h1>Depth chart: ${esc(team.name)}</h1><p class="muted">No roster captured for ${esc(team.name)} yet. ${DASH}</p>`;
  return layout({ archive, active: 'depth', title: `Depth chart: ${team.name}`, body });
}

// The class rankings count every commit, transfers included. When they show
// more transfers than the portal snapshots name (signings after the last
// snapshot), say so, since those players are missing from the lineup above.
function missingTransfersNote(season, team, transfers) {
  const total = classCommits(season, team.name);
  const hs = incomingSignees(season, team.name)?.signees.length;
  const missing = signedByName(season, team.teamId).missing;
  const parts = [];
  if (total != null && hs != null && total - hs > transfers.length) {
    const signed = total - hs;
    parts.push(`The game shows <strong>${signed} transfers</strong> signed with ${esc(team.name)}, but only ${transfers.length} are known by name, so ${signed - transfers.length === 1 ? 'the other one isn\'t' : `the other ${signed - transfers.length} aren\'t`} in this lineup yet. Dynasty Rewired's last portal snapshot came before ${signed - transfers.length === 1 ? 'he' : 'they'} signed; ${signed - transfers.length === 1 ? 'he\'ll' : 'they\'ll'} appear once the new season's roster arrives, or sooner if added to the signed-transfers list.`);
  }
  if (missing.length) parts.push(`Not found in the portal: ${missing.map(esc).join(', ')}.`);
  return parts.length ? `<p class="note warn">${parts.join(' ')}</p>` : '';
}
