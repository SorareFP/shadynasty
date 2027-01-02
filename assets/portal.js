// Recommended targets: the − button removes a player (locked out, or minused
// in the game) from both lists, remembered in this browser; spares fill in.
(function () {
  var key = 'shadynasty:portal-removed:' + (window.PORTAL_KEY || location.pathname);
  var tables = [].slice.call(document.querySelectorAll('table.rec'));
  if (!tables.length) return;
  function load() { try { return JSON.parse(localStorage.getItem(key)) || []; } catch (e) { return []; } }
  function save(ids) { try { localStorage.setItem(key, JSON.stringify(ids)); } catch (e) { /* private mode */ } }
  function apply() {
    var removed = load();
    tables.forEach(function (t) {
      var max = Number(t.getAttribute('data-show')) || 15;
      var n = 0;
      var gone = 0;
      [].slice.call(t.tBodies[0].rows).forEach(function (tr) {
        var out = removed.indexOf(tr.getAttribute('data-id')) >= 0;
        if (out) gone++;
        var show = !out && n < max;
        if (show) n++;
        tr.hidden = !show;
      });
      var section = t.closest('section');
      var note = section && section.querySelector('.removed-note');
      if (note) {
        note.hidden = !gone;
        note.querySelector('.n-removed').textContent = gone + (gone === 1 ? ' player removed' : ' players removed');
      }
    });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button.remove');
    if (b) {
      var ids = load();
      var id = b.getAttribute('data-id');
      if (ids.indexOf(id) < 0) ids.push(id);
      save(ids);
      apply();
      return;
    }
    if (e.target.closest && e.target.closest('button.restore')) { save([]); apply(); }
  });
  apply();
})();

// Transfer portal board: filters, sorting and paging over the rows in PORTAL_DATA.
(function () {
  var PAGE = 50;
  var form = document.getElementById('portal-filters');
  var table = document.getElementById('portal-table');
  if (!form || !table || !window.PORTAL_DATA) return;
  var body = table.querySelector('tbody');
  var count = document.getElementById('portal-count');
  var more = document.getElementById('portal-more');
  var all = [];
  var shown = PAGE;
  var sortKey = 'upgrade';
  var sortDir = -1;

  function esc(v) {
    if (v === null || v === undefined || v === '') return '—';
    return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function height(i) { return i ? Math.floor(i / 12) + "'" + (i % 12) + '"' : '—'; }
  function n1(v) { return v === null || v === undefined ? '—' : (Math.round(v * 10) / 10).toFixed(1); }

  function sortValue(r) {
    switch (sortKey) {
      case 'name': return (r.name || '').toLowerCase();
      case 'topSchools': return (r.topSchools[0] || '').toLowerCase();
      case 'committed': return r.committed ? r.committed.toLowerCase() : null;
      case 'slotLabel': return r.slotLabel ? r.slotLabel.toLowerCase() : null;
      default: return r[sortKey];
    }
  }

  function matches(r) {
    var f = form.elements;
    if (f.group.value && r.group !== f.group.value) return false;
    if (f.slot.value && r.slot !== f.slot.value) return false;
    if (f.dev.value === '2or90') {
      // Star and Elite always; Normal and Impact only when already 90 or better.
      if (!(r.devId >= 2 || r.overall >= 90)) return false;
    } else if (f.dev.value && !(r.devId >= Number(f.dev.value))) return false;
    if (f.stars.value === 'max2') {
      if (!(r.stars <= 2)) return false;
    } else if (f.stars.value && !(r.stars >= Number(f.stars.value))) return false;
    if (f.min.value && !(r.overall >= Number(f.min.value))) return false;
    if (f.nilmax.value !== '' && r.nil !== null && r.nil !== undefined && !(r.nil <= Number(f.nilmax.value))) return false;
    if (f.name.value && r.name.toLowerCase().indexOf(f.name.value.trim().toLowerCase()) < 0) return false;
    if (f.listed.checked && !r.listed) return false;
    if (f.upgrades.checked && !(r.upgrade > 0)) return false;
    if (f.open.checked && r.committed) return false;
    return true;
  }

  function row(r) {
    var up = r.upgrade === null ? '—' : '<span class="' + (r.upgrade > 0 ? 'up' : 'down') + '">' + (r.upgrade > 0 ? '+' : '') + n1(r.upgrade) + '</span>';
    return '<tr' + (r.committed ? ' class="committed"' : '') + '>' +
      '<td class="names"><strong>' + esc(r.name) + '</strong> <span class="muted">' + esc(r.position) + ' · ' + esc(r.year) + ' → ' + esc(r.next) + '</span>' +
      '<br><span class="muted small">' + esc(r.from) + ' · ' + height(r.height) + ', ' + esc(r.weight) + ' lb</span></td>' +
      '<td class="n">' + esc(r.overall) + '</td>' +
      '<td>' + esc(r.dev) + '</td>' +
      '<td class="names">' + esc(r.slotLabel) + (r.keys.length ? '<br><span class="muted small">' + esc(r.keys.join(' · ')) + '</span>' : '') + '</td>' +
      '<td class="n">' + n1(r.fit) + '</td>' +
      '<td class="n">' + up + (r.replaces ? '<br><span class="muted small">over ' + esc(r.replaces) + '</span>' : '') + '</td>' +
      '<td>' + (r.myRank ? '#' + r.myRank + ' <span class="muted small">(' + esc(r.myInfluence) + ')</span>' : '<span class="muted">No</span>') + '</td>' +
      '<td class="n">' + esc(r.stars) + '★</td>' +
      '<td class="n">' + (r.nil === null || r.nil === undefined ? '—' : esc(r.nil)) + '</td>' +
      '<td class="n">' + esc(r.rank) + '</td>' +
      '<td class="names">' + esc(r.topSchools.join(', ')) + '</td>' +
      '<td>' + (r.committed ? 'Committed: ' + esc(r.committed) : 'Open') + '</td></tr>';
  }

  function render() {
    var rows = all.filter(matches);
    rows.sort(function (a, b) {
      var x = sortValue(a);
      var y = sortValue(b);
      var xb = x === null || x === undefined;
      var yb = y === null || y === undefined;
      if (xb || yb) return xb === yb ? 0 : xb ? 1 : -1;
      var d = typeof x === 'string' ? x.localeCompare(y) : x - y;
      return d === 0 ? (a.rank || 0) - (b.rank || 0) : d * sortDir;
    });
    body.innerHTML = rows.slice(0, shown).map(row).join('');
    count.textContent = rows.length
      ? 'Showing ' + Math.min(shown, rows.length) + ' of ' + rows.length + ' players'
      : 'No players match these filters';
    more.hidden = rows.length <= shown;
    table.querySelectorAll('button.sort').forEach(function (b) {
      var active = b.getAttribute('data-sort') === sortKey;
      b.parentNode.setAttribute('aria-sort', active ? (sortDir === 1 ? 'ascending' : 'descending') : 'none');
    });
  }

  form.addEventListener('input', function () { shown = PAGE; render(); });
  form.addEventListener('change', function () { shown = PAGE; render(); });
  more.addEventListener('click', function () { shown += PAGE; render(); });
  table.querySelectorAll('button.sort').forEach(function (b) {
    b.addEventListener('click', function () {
      var key = b.getAttribute('data-sort');
      if (key === sortKey) sortDir = -sortDir;
      else {
        sortKey = key;
        // Numbers where bigger is better start high; names, ranks and list position start low.
        sortDir = ['overall', 'devId', 'fit', 'upgrade', 'stars'].indexOf(key) >= 0 ? -1 : 1;
      }
      shown = PAGE;
      render();
    });
  });
  document.querySelectorAll('button[data-slot]').forEach(function (b) {
    b.addEventListener('click', function () {
      form.elements.slot.value = b.getAttribute('data-slot');
      form.elements.group.value = '';
      shown = PAGE;
      render();
      document.getElementById('portal').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  count.textContent = 'Loading the portal…';
  fetch(window.PORTAL_DATA)
    .then(function (r) { return r.json(); })
    .then(function (rows) { all = rows; render(); })
    .catch(function () { count.textContent = 'Could not load the portal data.'; });
})();
