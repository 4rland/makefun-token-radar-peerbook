// The token radar's dashboard. It reads window.RADAR (written beside dashboard/ as data.js by main.ts)
// and renders the ranked board, filters over it, the category book the multiples come from, the
// benched protocols, the live set, and a detail drawer with one protocol's arithmetic and farm plan.
// No network: every byte it shows is in data.js.
(function () {
  'use strict';

  var D = window.RADAR;
  if (!D) return;

  var ap = document.getElementById('app');
  var state = { q: '', category: 'all', chain: 'all', floor: 0, watch: false, sort: 'ranks', dir: 1, selected: null };

  var usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

  function usd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    var a = Math.abs(n);
    if (a >= 1e12) return '$' + (n / 1e12).toFixed(2) + 'T';
    if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd0.format(n);
  }
  function usdFull(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return '$' + Math.round(n).toLocaleString('en-US');
  }
  function pct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function age(days) {
    if (days === null || days === undefined) return 'no listing date';
    if (days >= 730) return (days / 365).toFixed(1) + ' years tracked';
    if (days >= 365) return '1 year tracked';
    return Math.max(0, Math.round(days)) + ' days tracked';
  }
  function cls(n) {
    if (n === null || n === undefined || !isFinite(n) || Math.abs(n) < 0.005) return 'flat';
    return n > 0 ? 'up' : 'down';
  }
  function num(n, places) {
    return n === null || n === undefined || !isFinite(n) ? 'n/a' : n.toFixed(places);
  }
  function text(tag, cls, s) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (s !== undefined) e.textContent = s;
    return e;
  }

  // ---------------------------------------------------------------- head

  var facts = document.getElementById('facts');
  [
    ['Snapshot', D.as_of],
    ['Record no token', String(D.board_size + D.bench_total)],
    ['Ranked', String(D.board_size)],
    ['Benched', String(D.bench_total)],
    ['Peers that trade', String(D.market_peers)],
    ['Market multiple', num(D.market_multiple, 2) + '×']
  ].forEach(function (f) {
    var box = document.createElement('div');
    box.appendChild(text('dt', '', f[0]));
    box.appendChild(text('dd', '', f[1]));
    facts.appendChild(box);
  });
  document.getElementById('dek').textContent =
    'Every protocol in this snapshot that records no token, ranked by what its launch would be worth if its record stayed as it is. ' +
    D.board_size + ' ranked, ' + D.bench_total + ' benched with a reason, priced from the ' + D.market_peers +
    ' protocols that already trade.';

  // The model, as steps a reader can follow.
  var steps = document.getElementById('model-steps');
  var m = D.model;
  [
    ['Peer multiple', 'A token is worth some fraction of the TVL it custodies. The snapshot holds that fraction for every protocol that trades, so the model reads the median of the protocol\u2019s own category instead of assuming one number, and pulls a thin category toward the market median of ' + num(D.market_multiple, 3) + '\u00d7 by n / (n + ' + m.shrink_k + ').'],
    ['Size tilt', 'Bigger treasuries trade at a lower fraction of their TVL: the slope is ' + m.size_slope + ' against ' + usd(m.size_ref_usd) + ', clamped to ' + m.size_floor + '\u2013' + m.size_ceiling + ', so a giant is not valued as if it could earn a small protocol\u2019s multiple.'],
    ['Momentum', m.momentum_weight + ' of the seven-day TVL change reaches the value, clamped to ' + m.momentum_floor + '%\u2026' + m.momentum_cap + '%: a treasury that is growing is a launch worth more.'],
    ['Maturity', 'A long record under DefiLlama lowers launch risk, so age adds ' + m.maturity_floor + '\u2192' + (m.maturity_floor + m.maturity_range).toFixed(2) + ' over ' + m.maturity_days + ' days; a protocol with no listing date is scored at ' + m.unknown_age_days + ' days.']
  ].forEach(function (s) {
    var li = document.createElement('li');
    var b = text('b', '', s[0] + '. ');
    li.appendChild(b);
    li.appendChild(document.createTextNode(s[1]));
    steps.appendChild(li);
  });
  var formula = document.createElement('li');
  formula.appendChild(text('b', '', 'Implied value. '));
  formula.appendChild(document.createTextNode('TVL \u00d7 category multiple \u00d7 size tilt \u00d7 momentum \u00d7 maturity. '));
  formula.appendChild(text('code', '', 'implied = TVL \u00d7 multiple \u00d7 tilt \u00d7 momentum \u00d7 maturity'));
  steps.appendChild(formula);

  // ---------------------------------------------------------------- controls

  var cats = [];
  D.rows.forEach(function (r) {
    if (r.category && cats.indexOf(r.category) === -1) cats.push(r.category);
  });
  cats.sort();
  var chains = [];
  D.rows.forEach(function (r) {
    r.chains.forEach(function (c) {
      if (chains.indexOf(c) === -1) chains.push(c);
    });
  });
  chains.sort();

  var selCat = document.getElementById('category');
  selCat.appendChild(new Option('all categories', 'all'));
  cats.forEach(function (c) { selCat.appendChild(new Option(c, c)); });
  var selChain = document.getElementById('chain');
  selChain.appendChild(new Option('all chains', 'all'));
  chains.forEach(function (c) { selChain.appendChild(new Option(c, c)); });

  var q = document.getElementById('q');
  var floor = document.getElementById('floor');
  var watch = document.getElementById('watch');
  q.addEventListener('input', function () { state.q = q.value.trim().toLowerCase(); render(); });
  selCat.addEventListener('change', function () { state.category = selCat.value; render(); });
  selChain.addEventListener('change', function () { state.chain = selChain.value; render(); });
  floor.addEventListener('change', function () { state.floor = Number(floor.value) || 0; render(); });
  watch.addEventListener('change', function () { state.watch = watch.checked; render(); });
  document.getElementById('reset').addEventListener('click', function () {
    state.q = ''; state.category = 'all'; state.chain = 'all'; state.floor = 0; state.watch = false; state.sort = 'ranks'; state.dir = 1;
    q.value = ''; selCat.value = 'all'; selChain.value = 'all'; floor.value = '0'; watch.checked = false;
    document.querySelectorAll('.sort').forEach(function (b) { b.classList.remove('on', 'asc'); });
    render();
  });

  var sortBtns = Array.prototype.slice.call(document.querySelectorAll('.sort'));
  sortBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      var key = b.getAttribute('data-key');
      if (state.sort === key) state.dir = -state.dir;
      else { state.sort = key; state.dir = key === 'name' || key === 'category' ? 1 : -1; }
      sortBtns.forEach(function (o) { o.classList.remove('on', 'asc'); });
      b.classList.add('on');
      if (state.dir === 1) b.classList.add('asc');
      render();
    });
  });

  // ---------------------------------------------------------------- board

  var tbody = document.getElementById('rows');
  var countEl = document.getElementById('count');
  var maxImplied = D.rows.length > 0 ? D.rows[0].implied_value_usd : 1;

  function matches(r) {
    if (state.category !== 'all' && r.category !== state.category) return false;
    if (state.chain !== 'all' && r.chains.indexOf(state.chain) === -1) return false;
    if (state.floor > 0 && r.tvl_usd < state.floor) return false;
    if (state.watch && !r.watchlist) return false;
    if (state.q) {
      var hay = (r.name + ' ' + r.slug + ' ' + (r.category || '') + ' ' + r.chains.join(' ')).toLowerCase();
      if (hay.indexOf(state.q) === -1) return false;
    }
    return true;
  }

  function ordered(rows) {
    var out = rows.slice();
    var k = state.sort === 'ranks' ? 'rank' : state.sort;
    var dir = state.sort === 'ranks' ? 1 : state.dir;
    out.sort(function (a, b) {
      var x, y;
      if (k === 'name' || k === 'category') { x = (a[k] || '').toLowerCase(); y = (b[k] || '').toLowerCase(); return x < y ? -dir : x > y ? dir : a.rank - b.rank; }
      if (k === 'tvl') { x = a.tvl_usd; y = b.tvl_usd; }
      else if (k === 'change') { x = a.change_7d === null ? -1e9 : a.change_7d; y = b.change_7d === null ? -1e9 : b.change_7d; }
      else if (k === 'implied') { x = a.implied_value_usd; y = b.implied_value_usd; }
      else { x = a.rank; y = b.rank; }
      return x === y ? a.rank - b.rank : (x < y ? -dir : dir);
    });
    return out;
  }

  function render() {
    var shown = ordered(D.rows.filter(matches));
    tbody.innerHTML = '';
    if (shown.length === 0) {
      var tr = document.createElement('tr');
      var td = text('td', 'empty', 'Nothing matches these filters: widen the search or reset.');
      td.colSpan = 8;
      tr.appendChild(td);
      tbody.appendChild(tr);
    }
    var frag = document.createDocumentFragment();
    shown.forEach(function (r) {
      var tr = document.createElement('tr');
      tr.tabIndex = 0;
      tr.setAttribute('data-slug', r.slug);
      if (state.selected === r.slug) tr.className = 'sel';

      tr.appendChild(text('td', 'num rank', String(r.rank)));

      var nameCell = document.createElement('td');
      nameCell.appendChild(text('span', 'name', r.name));
      nameCell.appendChild(text('span', 'sub', r.watchlist ? 'watchlist \u00b7 ' + age(r.age_days) : age(r.age_days)));
      tr.appendChild(nameCell);

      var catCell = document.createElement('td');
      catCell.className = 'nowrap';
      catCell.appendChild(text('span', 'chip', r.category || 'uncategorised'));
      tr.appendChild(catCell);

      var chainCell = document.createElement('td');
      chainCell.className = 'chains';
      r.chains.slice(0, 3).forEach(function (c) { chainCell.appendChild(text('span', 'chip', c)); });
      if (r.chains.length > 3) chainCell.appendChild(text('span', 'bench-flag', '+' + (r.chains.length - 3)));
      if (r.chains.length === 0) chainCell.appendChild(text('span', 'bench-flag', 'no chain named'));
      tr.appendChild(chainCell);

      tr.appendChild(text('td', 'num', usd(r.tvl_usd)));
      tr.appendChild(text('td', 'num ' + cls(r.change_7d), pct(r.change_7d)));
      var multCell = document.createElement('td');
      multCell.className = 'num';
      multCell.appendChild(document.createTextNode(num(r.category_multiple, 3) + '\u00d7'));
      multCell.appendChild(text('span', 'multiple-sub', r.category_peers > 0 ? r.category_peers + ' peers' : 'market median'));
      tr.appendChild(multCell);

      var impliedCell = document.createElement('td');
      impliedCell.className = 'num';
      impliedCell.appendChild(text('span', 'implied', usd(r.implied_value_usd)));
      var bar = document.createElement('span');
      bar.className = 'bar';
      var fill = document.createElement('i');
      fill.style.width = Math.max(2, Math.round((r.implied_value_usd / maxImplied) * 100)) + '%';
      bar.appendChild(fill);
      impliedCell.appendChild(bar);
      tr.appendChild(impliedCell);

      tr.addEventListener('click', function () { open(r.slug); });
      tr.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(r.slug); }
      });
      frag.appendChild(tr);
    });
    tbody.appendChild(frag);
    countEl.textContent = shown.length === D.rows.length
      ? shown.length + ' rows, every protocol that records no token'
      : shown.length + ' of ' + D.rows.length + ' rows';
    highlightSort();
  }

  function highlightSort() {
    sortBtns.forEach(function (b) {
      var key = b.getAttribute('data-key');
      var on = state.sort !== 'ranks' && state.sort === key;
      b.classList.toggle('on', on);
      b.classList.toggle('asc', on && state.dir === 1);
    });
  }

  // ---------------------------------------------------------------- category book, bench, live

  var catBody = document.querySelector('#categories tbody');
  D.categories.slice(0, 16).forEach(function (c) {
    var tr = document.createElement('tr');
    tr.appendChild(text('td', '', c.category));
    tr.appendChild(text('td', 'num', String(c.peers)));
    tr.appendChild(text('td', 'num', num(c.median_multiple, 3) + '\u00d7'));
    tr.appendChild(text('td', 'num', num(c.weight * 100, 0) + '%'));
    tr.appendChild(text('td', 'num', num(c.shrunk_multiple, 3) + '\u00d7'));
    catBody.appendChild(tr);
  });
  var rest = D.categories.length - 16;
  if (rest > 0) {
    var trr = document.createElement('tr');
    var td = text('td', 'note', rest + ' more categories with fewer peers, each priced the same way');
    td.colSpan = 5;
    trr.appendChild(td);
    catBody.appendChild(trr);
  }

  var benchList = document.getElementById('bench');
  document.getElementById('bench-note').textContent =
    D.bench_total + ' protocols that record no token are left off the board because their value is not a launch: a wrapped, staked or bridged product of a token that already trades, or a venue\u2019s own product. The ' +
    D.bench.length + ' largest are listed here with the reason.';
  D.bench.slice(0, 10).forEach(function (b) {
    var li = document.createElement('li');
    li.appendChild(text('b', '', b.name));
    li.appendChild(document.createTextNode(' \u00b7 ' + usd(b.tvl_usd) + ' \u00b7 ' + (b.category || 'uncategorised')));
    li.appendChild(text('span', 'why', b.reason));
    benchList.appendChild(li);
  });

  var liveBody = document.querySelector('#live tbody');
  D.live.slice(0, 10).forEach(function (l) {
    var tr = document.createElement('tr');
    tr.appendChild(text('td', '', l.name));
    tr.appendChild(text('td', 'num', usd(l.tvl_usd)));
    tr.appendChild(text('td', 'num', usd(l.mcap_usd)));
    tr.appendChild(text('td', 'num', num(l.multiple, 3) + '\u00d7'));
    liveBody.appendChild(tr);
  });

  // ---------------------------------------------------------------- drawer

  var drawer = document.getElementById('drawer');
  var byslug = {};
  D.rows.forEach(function (r) { byslug[r.slug] = r; });

  function open(slug) {
    var r = byslug[slug];
    if (!r) return;
    state.selected = slug;
    document.querySelectorAll('#rows tr').forEach(function (tr) {
      tr.classList.toggle('sel', tr.getAttribute('data-slug') === slug);
    });

    document.getElementById('drawer-rank').textContent = 'Rank ' + r.rank + ' of ' + D.board_size + (r.watchlist ? ' \u00b7 on the watchlist' : '');
    document.getElementById('drawer-name').textContent = r.name;
    document.getElementById('drawer-sub').textContent =
      (r.category || 'uncategorised') + ' \u00b7 ' + (r.chains.length > 0 ? r.chains.join(' \u00b7 ') : 'no chain named') + ' \u00b7 ' + age(r.age_days);
    document.getElementById('drawer-value').textContent = usd(r.implied_value_usd);
    document.getElementById('drawer-value-note').textContent =
      'TVL \u00d7 category multiple \u00d7 size tilt \u00d7 momentum \u00d7 maturity, as measured: ' +
      usdFull(r.tvl_usd) + ' \u00d7 ' + num(r.category_multiple, 4) + ' \u00d7 ' + num(r.size_tilt, 4) +
      ' \u00d7 ' + num(r.momentum_multiplier, 4) + ' \u00d7 ' + num(r.maturity_multiplier, 4);

    var peersLine = r.category_peers > 0
      ? (r.category_peers === 1 ? 'the single peer that trades in this category' : 'the median of ' + r.category_peers + ' peers that trade in this category')
      : 'the market median, because this category has no peer that trades';

    var sum = document.getElementById('drawer-sum');
    sum.innerHTML = '';
    [
      ['TVL', usdFull(r.tvl_usd)],
      ['Seven-day TVL change', pct(r.change_7d)],
      ['Category multiple', num(r.category_multiple, 4) + '\u00d7'],
      ['Size tilt', num(r.size_tilt, 4) + '\u00d7'],
      ['Momentum factor', num(r.momentum_multiplier, 4) + '\u00d7'],
      ['Maturity factor', num(r.maturity_multiplier, 4) + '\u00d7'],
      ['Implied launch value', usdFull(r.implied_value_usd)]
    ].forEach(function (row) {
      var tr = document.createElement('tr');
      tr.appendChild(text('td', '', row[0]));
      tr.appendChild(text('td', '', row[1]));
      sum.appendChild(tr);
    });

    var runs = [r.tvl_usd];
    [r.category_multiple, r.size_tilt, r.momentum_multiplier, r.maturity_multiplier].forEach(function (m, i) {
      runs.push(runs[i] * m);
    });

    var arith = document.getElementById('drawer-arith');
    arith.innerHTML = '';
    [
      ['Start from the TVL', usdFull(r.tvl_usd) + ', the value the protocol custodies in this snapshot.'],
      ['Price it like its category', 'multiply by ' + num(r.category_multiple, 4) + ', ' + peersLine + ', pulled toward the market median of ' + num(D.market_multiple, 4) + '\u00d7 when the peer set is thin: ' + usdFull(runs[1]) + '.'],
      ['Tilt it for size', 'multiply by ' + num(r.size_tilt, 4) + ', the tilt a treasury this size earns against ' + usd(D.model.size_ref_usd) + ': ' + usdFull(runs[2]) + '.'],
      ['Move it with the week', 'multiply by ' + num(r.momentum_multiplier, 4) + ', the share of the seven-day change of ' + pct(r.change_7d) + ' the model lets through: ' + usdFull(runs[3]) + '.'],
      ['Weigh its record', 'multiply by ' + num(r.maturity_multiplier, 4) + ' for ' + (r.age_days === null ? 'no listing date' : Math.round(r.age_days) + ' days of record') + ': ' + usdFull(runs[4]) + '.'],
      ['Carry it to the board', 'the product to four places is ' + usdFull(runs[4]) + ', and the board carries the same product at full precision: ' + usd(r.implied_value_usd) + ', or ' + num(r.implied_value_usd / r.tvl_usd, 4) + '\u00d7 the protocol\u2019s TVL.']
    ].forEach(function (pair) {
      var li = document.createElement('li');
      li.appendChild(text('b', '', pair[0] + ': '));
      li.appendChild(document.createTextNode(pair[1]));
      arith.appendChild(li);
    });

    var rec = document.getElementById('drawer-rec');
    rec.textContent = 'DefiLlama records no token for this protocol' + (r.listed_at ? '; it has been tracked since ' + r.listed_at : '; it carries no listing date');

    var farm = document.getElementById('drawer-farm');
    farm.innerHTML = '';
    r.farm_steps.forEach(function (s) {
      var li = document.createElement('li');
      var at = s.lastIndexOf(' Cost: ');
      li.appendChild(document.createTextNode(at > 0 ? s.slice(0, at) : s));
      if (at > 0) li.appendChild(text('span', '', s.slice(at + 6)));
      farm.appendChild(li);
    });

    drawer.hidden = false;
  }

  document.getElementById('drawer-close').addEventListener('click', function () {
    drawer.hidden = true;
    state.selected = null;
    document.querySelectorAll('#rows tr').forEach(function (tr) { tr.classList.remove('sel'); });
  });
  drawer.addEventListener('click', function (e) { if (e.target === drawer) document.getElementById('drawer-close').click(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !drawer.hidden) document.getElementById('drawer-close').click();
  });

  document.getElementById('foot-snapshot').textContent =
    'Snapshot ' + D.as_of + ' \u00b7 ' + D.source + ' \u00b7 floor ' + usd(D.floor_usd) + ' \u00b7 model ' + D.model_version;

  render();
  ap.setAttribute('aria-busy', 'false');
})();