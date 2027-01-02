// The "Position changes for next season" section of the depth chart page.

import { esc, scroll, num } from '../html.mjs';
import { BIG_WR, FAST_LB, LIGHT_END } from '../positions.mjs';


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

function crossoverTable(crossovers, weakest, { title, what, who, none, extra = () => '' }) {
  const intro = `Your weakest ${what} next season is ${esc(weakest.starter?.name ?? 'nobody')} (${num(weakest.starter?.score, 1)} at ${esc(weakest.label.toLowerCase())}).`;
  if (!crossovers.length) return `<h3>${title}</h3><p class="muted small">${intro} ${none}</p>`;
  return `<h3>${title}</h3>
  <p class="muted small">${intro} These players' ratings would fit there better. ${who} Their overall changes after a switch, since it is worked out for the new position.</p>
  ${scroll(`<table class="compact depth"><thead><tr><th>Player</th><th>Now</th><th>Best spot</th><th class="n">Fit</th><th class="n">Gain</th><th>Note</th></tr></thead><tbody>${crossovers.map((c) => `<tr>
  <td class="names"><strong>${esc(c.name)}</strong> <span class="muted">${esc(c.year)} → ${esc(c.next)} · ${esc(c.overall)} OVR · ${esc(c.weight)} lb${extra(c)}</span><br><span class="muted small">${esc(c.keys.join(' · '))}</span></td>
  <td>${esc(c.listed)}</td>
  <td class="names">${esc(c.spot)}</td>
  <td class="n">${num(c.score, 1)}</td>
  <td class="n"><span class="up">+${num(c.gain, 1)}</span></td>
  <td class="names">${c.startsAt ? `Would leave his starting spot at ${esc(c.startsAt.toLowerCase())}` : 'Not a starter where he is now'}</td></tr>`).join('')}</tbody></table>`)}`;
}

export function changesSection(changes) {
  if (!changes) return '';
  const { groups, crossovers, weakest, toTE, toSafety, kinds } = changes;
  const feet = (c) => (c.height ? ` · ${Math.floor(c.height / 12)}'${c.height % 12}"` : '');
  return `<section id="position-changes">
  <h2>Position changes for next season</h2>
  <p class="note">Who should switch positions in the offseason, judged on next season's roster: seniors and your own players in the portal are left out. The numbers are how well each player's ratings suit that kind of spot (99 is best), with his best in bold. Starters move to wherever the best lineup puts them; everyone else moves only when another spot suits him at least 2 points better. Left and right versions of a spot score the same, so a guard can play either side without a change.</p>
  <h3>Offensive line</h3>
  ${changesTable(groups.OL, kinds.OL)}
  ${toTE ? crossoverTable(toTE.list, toTE.weakest, { title: 'Big receivers who could play tight end', what: 'tight end',
    who: `Only receivers who don't start at receiver, stand 6'${BIG_WR.height - 72}" or taller, weigh ${BIG_WR.weight} lb or more and have ${BIG_WR.maxSpeed} speed or less are considered.`,
    none: `None of your backup receivers is big and slow enough (6'${BIG_WR.height - 72}"+, ${BIG_WR.weight}+ lb, ${BIG_WR.maxSpeed} speed or less) and a better fit there.`, extra: feet }) : ''}
  <h3>Defensive ends</h3>
  <p class="muted small">The Tite sets its edges with the on-ball linebackers (SAM and WILL), not ends, so ends move inside to DT. An end who starts on the ball moves to linebacker instead. An end lighter than ${LIGHT_END} lb moving inside is only an option.</p>
  ${changesTable(groups.DE, kinds.DE)}
  <h3>Linebackers</h3>
  <p class="muted small">In the 3-3-5 Tite, SAM and WILL play on the ball as thumpers who set the edge; the Mikes play off the ball in coverage.</p>
  ${changesTable(groups.LB, kinds.LB)}
  ${toSafety ? crossoverTable(toSafety.list, toSafety.weakest, { title: 'Fast linebackers who could play safety', what: 'safety',
    who: `Only linebackers with speed and acceleration both around 87 (${FAST_LB.each}+ each) are considered.`,
    none: `None of your linebackers with safety speed (${FAST_LB.each}+ speed and acceleration) would fit there better.`,
    extra: (c) => ` · ${c.speed} spd · ${c.acceleration} acc` }) : ''}
  ${crossoverTable(crossovers, weakest, { title: 'Worth a try on the defensive line', what: 'defensive tackle',
    who: 'Only players of 250 pounds or more are considered.', none: 'Nobody from another group would fit there better.' })}
  <p class="muted small">The "Now" positions come from EA's position codes, which Dynasty Rewired doesn't label. If one doesn't match the game, the advice for that player is off.</p>
</section>`;
}
