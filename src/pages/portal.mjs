import { esc, layout, scroll, num, portalFile, DASH } from '../html.mjs';
import { currentTeams, activeSeason, POSITION_TARGETS } from '../model.mjs';
import { portalBoard, bestTargets, bestValue, slotFamily } from '../portal.mjs';
import { SLOTS } from '../depth.mjs';

const height = (inches) => (inches ? `${Math.floor(inches / 12)}'${inches % 12}"` : DASH);
const upgradeCell = (u) => (u == null ? DASH : `<span class="${u > 0 ? 'up' : 'down'}">${u > 0 ? '+' : ''}${num(u, 1)}</span>`);
const listCell = (r) => (r.myRank ? `#${r.myRank} <span class="muted small">(${esc(r.myInfluence)})</span>` : '<span class="muted">No</span>');

function playerCell(r) {
  return `<td class="names"><strong>${esc(r.name)}</strong> <span class="muted">${esc(r.position)} · ${esc(r.year)} → ${esc(r.next)}</span>
  <br><span class="muted small">${esc(r.from)} · ${height(r.height)}, ${esc(r.weight)} lb</span></td>`;
}

function targetsTable(rows, team) {
  if (!rows.length) return `<p class="muted">No player who lists ${esc(team)} would start over next season's lineup yet.</p>`;
  return scroll(`<table class="compact depth rec" data-show="${TARGETS_SHOWN}">
<thead><tr><th>Player</th><th class="n">OVR</th><th>Dev</th><th>Spot</th><th class="n">Fit</th><th class="n">Upgrade</th><th>Would replace</th><th>${esc(team)} on his list</th><th class="n">Stars</th><th class="n" title="His NIL figure in the game data">NIL</th>${REMOVE_TH}</tr></thead>
<tbody>${rows.map((r) => `<tr data-id="${esc(r.id)}">
  ${playerCell(r)}
  <td class="n">${esc(r.overall)}</td>
  <td>${esc(r.dev)}</td>
  <td class="names">${esc(r.slotLabel)}<br><span class="muted small">${esc(r.keys.join(' · '))}</span></td>
  <td class="n">${num(r.fit, 1)}</td>
  <td class="n">${upgradeCell(r.upgrade)}</td>
  <td class="names">${esc(r.replaces)}</td>
  <td>${listCell(r)}</td>
  <td class="n">${esc(r.stars)}★</td>
  <td class="n">${r.nil == null ? '—' : esc(r.nil)}</td>${removeCell(r)}</tr>`).join('')}</tbody></table>`) + REMOVED_NOTE;
}

// The recommendation tables list spares beyond what they show, so a player
// removed with the − button (kept in this browser) is replaced by the next.
const TARGETS_SHOWN = 25;
const VALUE_SHOWN = 15;
const SPARES = 25;
const REMOVE_TH = '<th><span class="visually-hidden">Remove</span></th>';
const removeCell = (r) => `<td><button type="button" class="remove" data-id="${esc(r.id)}" title="Remove ${esc(r.name)} from these lists (locked out, or not interested)" aria-label="Remove ${esc(r.name)}">−</button></td>`;
const REMOVED_NOTE = '<p class="muted small removed-note" hidden><span class="n-removed"></span> with − in this browser. <button type="button" class="link restore">Bring them all back</button></p>';

function valueTable(rows, team) {
  if (!rows.length) return `<p class="muted">No cheap player who lists ${esc(team)} would start for you yet.</p>`;
  return scroll(`<table class="compact depth rec" data-show="${VALUE_SHOWN}">
<thead><tr><th>Player</th><th class="n">OVR</th><th>Dev</th><th>Spot</th><th class="n">Upgrade</th><th class="n">NIL</th><th>${esc(team)} on his list</th><th class="n">Stars</th><th class="n" title="Upgrade + dev bonus + odds bonus − NIL ÷ 10">Value</th>${REMOVE_TH}</tr></thead>
<tbody>${rows.map((r) => `<tr data-id="${esc(r.id)}">
  ${playerCell(r)}
  <td class="n">${esc(r.overall)}</td>
  <td>${esc(r.dev)}</td>
  <td class="names">${esc(r.slotLabel)}${r.replaces ? `<br><span class="muted small">over ${esc(r.replaces)}</span>` : ''}</td>
  <td class="n">${upgradeCell(r.upgrade)}</td>
  <td class="n">${r.nil == null ? DASH : esc(r.nil)}</td>
  <td>${listCell(r)}</td>
  <td class="n">${esc(r.stars)}★</td>
  <td class="n"><strong>${num(r.value, 1)}</strong></td>${removeCell(r)}</tr>`).join('')}</tbody></table>`) + REMOVED_NOTE;
}

function holesTable(holes) {
  return scroll(`<table class="compact">
<thead><tr><th>Spot</th><th>Next season's starter</th><th class="n">Fit</th></tr></thead>
<tbody>${holes.map((h) => `<tr><td class="names"><button type="button" class="link" data-slot="${esc(h.family)}">${esc(h.label)}</button></td>
  <td class="names">${h.starter ? `${esc(h.starter.name)} <span class="muted small">${esc(h.starter.position)} · ${esc(h.starter.overall)} OVR</span>` : '<strong>Nobody</strong>'}</td>
  <td class="n">${h.starter ? num(h.starter.score, 1) : DASH}</td></tr>`).join('')}</tbody></table>`);
}

function boardSection(team) {
  const groups = POSITION_TARGETS.map((t) => `<option value="${esc(t.group)}">${esc(t.label)}</option>`).join('');
  const seen = new Set();
  const slots = SLOTS.filter((s) => s.key !== 'TE' && !seen.has(slotFamily(s.key)) && seen.add(slotFamily(s.key)))
    .map((s) => `<option value="${esc(slotFamily(s.key))}">${esc(s.label)}</option>`).join('');
  const th = (label, key, n = false) => `<th${n ? ' class="n"' : ''} aria-sort="none"><button type="button" class="sort" data-sort="${key}">${label}</button></th>`;
  return `<form class="filters" id="portal-filters" onsubmit="return false">
  <label>Position <select name="group"><option value="">All</option>${groups}</select></label>
  <label>Best spot <select name="slot"><option value="">Any</option>${slots}</select></label>
  <label>Dev trait <select name="dev"><option value="">Any</option><option value="1">Impact or better</option><option value="2">Star or better</option><option value="2or90">Star or better, or 90+ OVR</option><option value="3">Elite</option></select></label>
  <label>Stars <select name="stars"><option value="">Any</option><option value="5">5 only</option><option value="4">4 and up</option><option value="3">3 and up</option><option value="2">2 and up</option><option value="max2">2 and under</option></select></label>
  <label>Min OVR <input name="min" type="number" min="0" max="99" step="1" inputmode="numeric" style="width:5rem"></label>
  <label title="Keep players whose NIL figure is at most this. Players with no NIL figure are kept.">NIL up to <input name="nilmax" type="number" min="0" step="5" inputmode="numeric" style="width:5.5rem"></label>
  <label>Name <input name="name" type="search" placeholder="Search"></label>
  <label class="check"><input name="listed" type="checkbox"> Lists ${esc(team)}</label>
  <label class="check"><input name="upgrades" type="checkbox"> Upgrades only</label>
  <label class="check"><input name="open" type="checkbox" checked> Hide committed</label>
</form>
<p class="muted small" id="portal-count" aria-live="polite"></p>
${scroll(`<table id="portal-table" class="compact">
<thead><tr>${th('Player', 'name')}${th('OVR', 'overall', true)}${th('Dev', 'devId')}${th('Best spot', 'slotLabel')}${th('Fit', 'fit', true)}${th('Upgrade', 'upgrade', true)}${th(`${esc(team)} on list`, 'myRank')}${th('Stars', 'stars', true)}${th('NIL', 'nil', true)}${th('Rank', 'rank', true)}${th('Top schools', 'topSchools')}${th('Status', 'committed')}</tr></thead>
<tbody></tbody></table>`)}
<button type="button" id="portal-more" hidden>Show more</button>`;
}

export function render(archive, teamId, dataFile) {
  const season = activeSeason(archive);
  const teams = currentTeams(season);
  const team = teams.find((t) => t.teamId === teamId) ?? { name: 'Team' };
  const others = teams.filter((t) => t.teamId !== teamId);
  const board = portalBoard(season, teamId);

  if (!board) {
    const body = `<h1>Transfer portal: ${esc(team.name)}</h1><p class="muted">The portal opens in the offseason recruiting weeks. Nothing has been captured yet.</p>`;
    return layout({ archive, active: 'portal', title: `Transfer portal: ${team.name}`, body });
  }

  const listed = board.rows.filter((r) => r.listed).length;
  const committed = board.rows.filter((r) => r.committed).length;
  const targets = bestTargets(board, { limit: TARGETS_SHOWN + SPARES });
  const values = bestValue(board, { limit: VALUE_SHOWN + SPARES });
  const body = `<header class="page-head">
  <h1>Transfer portal: ${esc(team.name)}</h1>
  <p class="muted small">${esc(board.capture.stage?.label)} · ${board.rows.length.toLocaleString('en-US')} players · ${listed} list ${esc(team.name)}${committed ? ` · ${committed} committed` : ''}${others.length ? ` · Other teams: ${others.map((t) => `<a href="${portalFile(t)}">${esc(t.name)}</a>`).join(', ')}` : ''}</p>
</header>
<p class="note">Each player is matched to the Air Raid or 3-3-5 Tite spot where he would help most. <strong>Fit</strong> is how well his ratings suit that spot (99 is best, the same scale as the depth chart). <strong>Upgrade</strong> is how much better he fits than whoever would start there next season, once seniors and your own transfers are gone. Dev traits come straight from the save, so they are real even though the game hides them.</p>
<div class="hub">
<div class="hub-main">
<section>
  <h2>Best targets</h2>
  <p class="muted small">Players who list ${esc(team.name)} among their schools, haven't committed, and would start for you. "#3 (44)" means ${esc(team.name)} is third on his list, with 44 influence; the higher the number, the more he likes you. Fit and upgrade compare everyone as they should be next season, with this offseason's growth projected from dev trait and class.</p>
  ${targetsTable(targets, team.name)}
</section>
<section id="value">
  <h2>Best value</h2>
  <p class="muted small">The most for the least: players who would start for you, ask for 25 NIL or less, and list ${esc(team.name)}. <strong>Value</strong> adds his upgrade, a bonus for dev trait (Impact +1.5, Star +3.5, Elite +5) and a bonus for your odds (first on his list +3, second +2, third +1.5, fourth or fifth +0.5), and takes off a point for every 10 NIL. No more than two players per spot.</p>
  <p class="muted small">Locked out of a player, or pressed minus on him in the game? Press <strong>−</strong> on his row and he leaves both lists here, with the next best taking his place. The game data can't show lockouts, so this is kept in your browser (each device remembers its own).</p>
  ${valueTable(values, team.name)}
</section>
<section id="portal">
  <h2>Whole portal</h2>
  ${boardSection(team.name)}
</section>
</div>
<aside class="hub-side" aria-label="Where you need help">
<section>
  <h2>Weakest spots next season</h2>
  ${holesTable(board.holes.slice(0, 10))}
  <p class="muted small">Your lineup for next season from the depth chart, without seniors or your own players in the portal, weakest first. Choose a spot on the board to see who would fill it.</p>
</section>
${board.mine.length ? `<section>
  <h2>Your players in the portal</h2>
  <ul class="rules">${board.mine.map((p) => `<li>${esc(p.name)} <span class="muted small">${esc(p.position)} · ${esc(p.year)} · ${esc(p.overall)} OVR</span></li>`).join('')}</ul>
</section>` : ''}
</aside>
</div>`;
  return layout({
    archive, active: 'portal', title: `Transfer portal: ${team.name}`, body,
    scripts: `<script>window.PORTAL_DATA = ${JSON.stringify(dataFile)}; window.PORTAL_KEY = ${JSON.stringify(`${season.year}-${team.teamId}`)};</script><script src="portal.js" defer></script>`,
  });
}

// The rows the board script loads.
export function rows(archive, teamId) {
  return portalBoard(activeSeason(archive), teamId)?.rows ?? [];
}
