// The "Incoming players" section of the depth chart page.

import { esc, scroll } from '../html.mjs';
import { height, stars, fitLabels } from './recruiting.mjs';

export function incomingSection(incoming, commits, teamName) {
  if (!incoming?.signees.length) return '';
  const { signees } = incoming;
  const athletes = signees.filter((r) => r.athlete);
  const transfers = commits != null ? commits - signees.length : null;
  const row = (r) => `<tr>
  <td class="names"><strong>${esc(r.name)}</strong></td>
  <td>${esc(r.position)}${r.athlete?.position ? ` → <strong>${esc(r.athlete.position)}</strong>` : ''}</td>
  <td class="names">${esc(r.archetype)}</td>
  <td class="n">${stars(r.stars)}</td>
  <td class="n">${height(r.height)}, ${esc(r.weight)} lb</td>
  <td class="names">${fitLabels(r.roles) || '<span class="muted">—</span>'}${r.athlete ? `<br><span class="muted small">${esc(r.athlete.note)}</span>` : ''}</td></tr>`;
  const table = (list) => scroll(`<table class="compact depth">
<thead><tr><th>Player</th><th>Position</th><th>Archetype</th><th class="n">Stars</th><th class="n">Size</th><th>Scheme fit</th></tr></thead>
<tbody>${list.map(row).join('')}</tbody></table>`);

  return `<section id="incoming">
  <h2>Incoming players</h2>
  <p class="note">The game adds signees and transfers to the roster when the new season starts, so they aren't in the lineup or position changes above yet. Once Dynasty Rewired captures rosters after that, they'll appear there with real ratings. Until then, this is your signed high school class from the recruiting data.</p>
  ${athletes.length ? `<h3>Athletes: where to put them</h3>
  <p class="muted small">An athlete's archetype is shared with one family of positions, which is where the game means him to play. The arrow is the suggested position; size decides receiver or tight end.</p>
  ${table(athletes)}` : ''}
  <h3>High school signees (${signees.length})</h3>
  ${table(signees)}
  ${transfers > 0 ? `<p class="muted small">${esc(teamName)}'s class shows ${commits} commits and ${signees.length} high school signees, so about ${transfers} are probably transfers. The portal data doesn't record where players transfer to, so they'll first show up in the roster capture after the new season starts.</p>` : ''}
  <p class="muted small">Signees are matched to the prospect list by Dynasty Rewired's rank-based id. If a name here isn't one of yours, the ranking moved since the prospect list was captured.</p>
</section>`;
}
