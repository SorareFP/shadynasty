// The "Position changes for next season" section of the depth chart page.

import { esc, scroll, num } from '../html.mjs';

function changeCell(p) {
  if (!p.to) return '<td class="names"><span class="muted">Keep</span></td>';
  const badge = p.optional
    ? `<span class="need need-some">Optional: ${esc(p.to)}</span>`
    : `<span class="need need-portal">Move to ${esc(p.to)}</span>`;
  return `<td class="names">${badge}<br><span class="muted small">${esc(p.why)}</span></td>`;
}

function changesTable(list, kinds) {
  if (!list.length) return '<p class="muted">Nobody returning here.</p>';
  const fit = (p, k) => (k.kind === p.best ? `<strong>${num(p.fits[k.kind], 1)}</strong>` : num(p.fits[k.kind], 1));
  return scroll(`<table class="compact depth">
<thead><tr><th>Player</th><th>Now</th>${kinds.map((k) => `<th class="n">${esc(k.label)}</th>`).join('')}<th>Next season</th><th>Change</th></tr></thead>
<tbody>${list.map((p) => `<tr>
  <td class="names"><strong>${esc(p.name)}</strong> <span class="muted">${esc(p.year)} → ${esc(p.next)} · ${esc(p.overall)} OVR</span><br><span class="muted small">${esc(p.keys.join(' · '))}</span></td>
  <td>${esc(p.listed)}</td>
  ${kinds.map((k) => `<td class="n">${fit(p, k)}</td>`).join('')}
  <td class="names">${p.spot ? `${p.spot.string === 1 ? 'Starts' : 'Backup'}: ${esc(p.spot.label)}` : '<span class="muted">Depth</span>'}</td>
  ${changeCell(p)}</tr>`).join('')}</tbody></table>`);
}

function crossoverTable(crossovers, weakest) {
  if (!crossovers.length) return '';
  return `<h3>Worth a try on the defensive line</h3>
  <p class="muted small">Your weakest defensive tackle next season is ${esc(weakest.starter?.name ?? 'nobody')} (${num(weakest.starter?.score, 1)} at ${esc(weakest.label.toLowerCase())}). These players' ratings would fit there better. Only players of 250 pounds or more are considered. Their overall changes after a switch, since it is worked out for the new position.</p>
  ${scroll(`<table class="compact depth"><thead><tr><th>Player</th><th>Now</th><th>Best spot</th><th class="n">Fit</th><th class="n">Gain</th><th>Note</th></tr></thead><tbody>${crossovers.map((c) => `<tr>
  <td class="names"><strong>${esc(c.name)}</strong> <span class="muted">${esc(c.year)} → ${esc(c.next)} · ${esc(c.overall)} OVR · ${esc(c.weight)} lb</span><br><span class="muted small">${esc(c.keys.join(' · '))}</span></td>
  <td>${esc(c.listed)}</td>
  <td class="names">${esc(c.spot)}</td>
  <td class="n">${num(c.score, 1)}</td>
  <td class="n"><span class="up">+${num(c.gain, 1)}</span></td>
  <td class="names">${c.startsAt ? `Would leave his starting spot at ${esc(c.startsAt.toLowerCase())}` : 'Not a starter where he is now'}</td></tr>`).join('')}</tbody></table>`)}`;
}

export function changesSection(changes) {
  if (!changes) return '';
  const { groups, crossovers, weakest, kinds } = changes;
  return `<section id="position-changes">
  <h2>Position changes for next season</h2>
  <p class="note">Who should switch positions in the offseason, judged on next season's roster: seniors and your own players in the portal are left out. The numbers are how well each player's ratings suit that kind of spot (99 is best), with his best in bold. Starters move to wherever the best lineup puts them; everyone else moves only when another spot suits him at least 2 points better. Left and right versions of a spot score the same, so a guard can play either side without a change.</p>
  <h3>Offensive line</h3>
  ${changesTable(groups.OL, kinds.OL)}
  <h3>Linebackers and edges</h3>
  <p class="muted small">In the 3-3-5 Tite, SAM and WILL play on the ball as thumpers who set the edge; the Mikes play off the ball in coverage. Edge rushers are scored as on-ball linebackers. A defensive end shown starting at interior tackle stays put: the 4i tackles line up in the end spots.</p>
  ${changesTable(groups.LB, kinds.LB)}
  ${crossoverTable(crossovers, weakest)}
  <p class="muted small">The "Now" positions come from EA's position codes, which Dynasty Rewired doesn't label. If one doesn't match the game, the advice for that player is off.</p>
</section>`;
}
