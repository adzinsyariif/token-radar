// LaunchScope dashboard (scope-3): renders window.RADAR (written by main.ts as data.js) with no
// network, no framework and no build step. Board mode is the radar; ?view=detail&slug=<slug> is a
// full brief. Every price on screen shows its working: the multiple and where it came from, the
// three adjustments, the peer range around it, and the launch signal beside it.
(function () {
  'use strict';
  var R = window.RADAR;
  var app = document.getElementById('app');
  if (!R || !app) return;

  var params = new URLSearchParams(location.search);
  var state = {
    q: params.get('q') || '',
    cat: params.get('cat') || '',
    chain: params.get('chain') || '',
    tier: params.get('tier') || '',
    mintvl: params.get('mintvl') || '',
    watch: params.get('watch') === '1',
    sort: params.get('sort') || 'implied',
    sel: params.get('sel') || '',
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmtUsd(n) {
    if (n == null) return '—';
    var a = Math.abs(n);
    if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
    return '$' + n;
  }
  function fmtFull(n) { return n == null ? '—' : '$' + Math.round(n).toLocaleString('en-US'); }
  function fmtPct(x) {
    if (x == null) return '<span class="flat">—</span>';
    var cls = x > 0.05 ? 'up' : x < -0.05 ? 'down' : 'flat';
    return '<span class="' + cls + '">' + (x > 0 ? '+' : '') + x.toFixed(2) + '%</span>';
  }
  function fmtMult(x) { return x == null ? '—' : x.toFixed(2) + '×'; }
  function fmtAge(days) {
    if (days == null) return 'unknown';
    if (days < 365) return days + 'd';
    return (days / 365).toFixed(1) + 'y';
  }
  function chainsShort(chains) {
    if (!chains || chains.length === 0) return '—';
    if (chains.length <= 2) return esc(chains.join(', '));
    return esc(chains.slice(0, 2).join(', ')) + ' +' + (chains.length - 2);
  }
  function badge(row) {
    return row.watchlist
      ? '<span class="badge wl">WATCHLIST</span>'
      : '<span class="badge early">EARLY</span>';
  }
  function tierChip(row) {
    var cls = row.signal_tier === 'Strong signal' ? 'strong' : row.signal_tier === 'Building' ? 'building' : 'earlywatch';
    return '<span class="tier ' + cls + '">' + row.signal_score + ' · ' + esc(row.signal_tier) + '</span>';
  }
  function bar(v, lo, hi, cls) {
    var pct = Math.max(3, Math.min(100, ((v - lo) / (hi - lo)) * 100));
    return '<div class="fbar"><i class="' + (cls || '') + '" style="width:' + pct.toFixed(0) + '%"></i></div>';
  }
  function basisNote(row) {
    if (row.multiple_basis === 'size-matched') return 'size-matched peers (' + row.peer_count + ' within 10× TVL)';
    if (row.multiple_basis === 'category') return row.peer_count + ' launched peer' + (row.peer_count === 1 ? '' : 's');
    return 'global median — no launched peers';
  }
  function auditLine(row) {
    return (
      '<p class="audit">' + fmtFull(row.tvl_usd) + ' TVL × ' + fmtMult(row.category_multiple) +
      ' <span class="dim">(' + esc(row.category || 'Uncategorised') + ', ' + basisNote(row) + ')</span> × ' +
      fmtMult(row.momentum_multiplier) + ' momentum × ' + fmtMult(row.maturity_multiplier) +
      ' maturity × ' + fmtMult(row.breadth_multiplier) + ' breadth = <b>' + fmtFull(row.implied_value_usd) + '</b></p>'
    );
  }
  function rangeText(row) {
    return row.implied_low_usd === row.implied_high_usd
      ? 'single-peer estimate'
      : fmtUsd(row.implied_low_usd) + ' – ' + fmtUsd(row.implied_high_usd);
  }
  function rangeLine(row) {
    if (row.implied_low_usd === row.implied_high_usd) {
      return '<p class="formula">Peer range: a single peer prices this category, so the range collapses to the estimate — thin evidence, treat with care.</p>';
    }
    return '<p class="formula">Peer range (25th–75th percentile of the same peer set): ' + fmtUsd(row.implied_low_usd) + ' – ' + fmtUsd(row.implied_high_usd) + '.</p>';
  }
  function factorRows(row) {
    return (
      '<div class="fk"><span>Category multiple · ' + esc(row.category || 'Uncategorised') + ' (' + basisNote(row) + ')</span><b>' + fmtMult(row.category_multiple) + '</b></div>' + bar(row.category_multiple, 0, 2.5, 'acc') +
      '<div class="fk"><span>Momentum · 7d TVL flow, damped</span><b>' + fmtMult(row.momentum_multiplier) + '</b></div>' + bar(row.momentum_multiplier, 0.7, 1.5) +
      '<div class="fk"><span>Maturity · age ' + fmtAge(row.age_days) + '</span><b>' + fmtMult(row.maturity_multiplier) + '</b></div>' + bar(row.maturity_multiplier, 0.5, 1.05) +
      '<div class="fk"><span>Breadth · ' + row.chains.length + ' chain' + (row.chains.length === 1 ? '' : 's') + '</span><b>' + fmtMult(row.breadth_multiplier) + '</b></div>' + bar(row.breadth_multiplier, 0.9, 1.3)
    );
  }
  function signalRows(row) {
    var p = row.signal_parts;
    function srow(label, pts, max) {
      return '<div class="fk"><span>' + label + '</span><b>' + pts.toFixed(1) + ' / ' + max + '</b></div>' + bar(pts, 0, max, 'sig');
    }
    return (
      srow('Pre-token run · ' + fmtAge(row.age_days) + ' tracked, no token recorded', p.age, R.model.signal_age_weight) +
      srow('Size · ' + fmtUsd(row.tvl_usd) + ' TVL (log scale)', p.size, R.model.signal_size_weight) +
      srow('Momentum · 7d flow', p.momentum, R.model.signal_momentum_weight) +
      srow('Breadth · ' + row.chains.length + ' chains', p.breadth, R.model.signal_breadth_weight) +
      '<p class="formula">Signal ' + row.signal_score + ' / 100 — ' + esc(row.signal_tier) + '. The signal never moves the price; it says where farming effort is likeliest to be noticed.</p>'
    );
  }
  function figures(row) {
    return (
      '<div class="figures">' +
      '<div class="fig"><div class="k">TVL</div><div class="v">' + fmtUsd(row.tvl_usd) + '</div></div>' +
      '<div class="fig"><div class="k">7d change</div><div class="v">' + fmtPct(row.change_7d) + '</div></div>' +
      '<div class="fig"><div class="k">Tracked since</div><div class="v">' + esc(row.listed_at || '—') + '</div></div>' +
      '<div class="fig"><div class="k">Chains</div><div class="v">' + row.chains.length + '</div></div>' +
      '</div>'
    );
  }
  function planStrip(row) {
    return (
      '<div class="plan-strip">' +
      '<span><b>$' + row.plan_capital_usd + '</b> capital</span>' +
      '<span><b>' + row.plan_hold_days + ' days</b> hold</span>' +
      '<span><b>' + row.farm_steps.length + ' steps</b></span>' +
      '<span><b>~10 min</b> a week</span>' +
      '</div>'
    );
  }
  function stepsList(row) {
    return '<ol class="steps">' + row.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>';
  }
  function peerFor(row) {
    for (var i = 0; i < R.peers.length; i++) if (R.peers[i].category === row.category) return R.peers[i];
    return null;
  }
  function peerNamesTable(row) {
    var peer = peerFor(row);
    if (!peer || !peer.top_peers || peer.top_peers.length === 0) {
      return '<p class="formula">No launched peers in this category: priced at the global median multiple ' + fmtMult(R.global_multiple) + ' (peer range ' + fmtMult(R.global_p25) + ' – ' + fmtMult(R.global_p75) + ').</p>';
    }
    var rows = peer.top_peers.map(function (t) {
      return '<tr><td>' + esc(t.name) + '</td><td class="r num">' + fmtUsd(t.mcap_usd) + '</td><td class="r num">' + fmtMult(t.multiple) + '</td></tr>';
    }).join('');
    return (
      '<p class="formula">Peer evidence: ' + peer.peers + ' launched ' + esc(peer.category) + ' protocol' + (peer.peers === 1 ? '' : 's') +
      ', raw median ' + fmtMult(peer.raw_median) + ' (range ' + fmtMult(peer.p25) + ' – ' + fmtMult(peer.p75) + '), in force ' + fmtMult(peer.multiple) +
      ' after shrinkage to the global median ' + fmtMult(R.global_multiple) + '. The largest peers:</p>' +
      '<table class="mini"><thead><tr><th>Launched peer</th><th class="r">Market cap</th><th class="r">Mcap / TVL</th></tr></thead><tbody>' + rows + '</tbody></table>'
    );
  }

  // ---------- header + footer ----------
  document.getElementById('top-meta').innerHTML =
    'snapshot <b>' + esc(R.as_of) + '</b> · model <b>' + esc(R.model_version) + '</b><br>' + esc(R.source.replace(/^DefiLlama /, ''));
  document.getElementById('foot').innerHTML =
    '<b>LaunchScope</b> prices a launch the snapshot cannot see: implied values are model estimates built from the snapshot\'s own peer market, not predictions and not financial advice. ' +
    'A protocol listed here is one the snapshot records no token for — that is a statement about the data, not a promise that a token will ever exist. ' +
    'Data: ' + esc(R.source) + '.';

  function bySlug(slug) {
    for (var i = 0; i < R.rows.length; i++) if (R.rows[i].slug === slug) return R.rows[i];
    return null;
  }

  // ---------- detail page ----------
  function renderDetail(slug) {
    var row = bySlug(slug) || R.rows[0];
    var ratio = row.tvl_usd > 0 ? row.implied_value_usd / row.tvl_usd : 0;
    app.innerHTML =
      '<p class="crumb"><a href="index.html">← Back to the board</a></p>' +
      '<section class="hero"><div>' +
      '<h2>' + esc(row.name) + badge(row) + '</h2>' +
      '<p class="sub">#' + row.rank + ' of ' + R.board_size + ' · ' + esc(row.category || 'Uncategorised') + ' · ' + esc(row.chains.join(', ') || 'no chains recorded') + '<br>' +
      'The snapshot records no token for ' + esc(row.name) + '; this brief prices the launch it has not had.</p>' +
      '<p class="sub">' + tierChip(row) + '</p></div>' +
      '<div class="big"><div class="k">Implied launch value</div><div class="v">' + fmtUsd(row.implied_value_usd) + '</div>' +
      '<div class="s">' + fmtFull(row.implied_value_usd) + ' · ' + ratio.toFixed(2) + '× its TVL</div>' +
      '<div class="s">peer range ' + rangeText(row) + '</div></div></section>' +
      '<div class="detail-grid">' +
      '<section class="card"><h2>Why this price</h2><div class="body">' + figures(row) +
      auditLine(row) +
      '<div class="factors">' + factorRows(row) + '</div>' +
      rangeLine(row) + peerNamesTable(row) +
      '</div></section>' +
      '<div>' +
      '<section class="card" style="margin-bottom:14px"><h2>Launch signal</h2><div class="body">' + signalRows(row) + '</div></section>' +
      '<section class="card"><h2>Farm plan — positioning for a potential launch</h2><div class="body">' + planStrip(row) + stepsList(row) + '</div></section>' +
      '</div></div>';
    app.setAttribute('aria-busy', 'false');
  }

  // ---------- board page ----------
  function filtered() {
    var minTvl = state.mintvl ? Number(state.mintvl) : 0;
    var rows = R.rows.filter(function (r) {
      if (state.watch && !r.watchlist) return false;
      if (state.cat && (r.category || 'Uncategorised') !== state.cat) return false;
      if (state.chain && r.chains.indexOf(state.chain) === -1) return false;
      if (state.tier && r.signal_tier !== state.tier) return false;
      if (minTvl && r.tvl_usd < minTvl) return false;
      if (state.q) {
        var q = state.q.toLowerCase();
        if (r.name.toLowerCase().indexOf(q) === -1 && r.slug.indexOf(q) === -1) return false;
      }
      return true;
    });
    rows = rows.slice();
    if (state.sort === 'tvl') rows.sort(function (a, b) { return b.tvl_usd - a.tvl_usd; });
    else if (state.sort === 'change') rows.sort(function (a, b) { return (b.change_7d == null ? -1e9 : b.change_7d) - (a.change_7d == null ? -1e9 : a.change_7d); });
    else if (state.sort === 'signal') rows.sort(function (a, b) { return b.signal_score - a.signal_score || b.implied_value_usd - a.implied_value_usd; });
    else if (state.sort === 'age') rows.sort(function (a, b) { return (b.age_days == null ? -1 : b.age_days) - (a.age_days == null ? -1 : a.age_days); });
    else if (state.sort === 'multiple') rows.sort(function (a, b) { return b.category_multiple - a.category_multiple; });
    else rows.sort(function (a, b) { return a.rank - b.rank; });
    return rows;
  }

  function detailPanel(row) {
    if (!row) return '<section class="card detail"><h2>Protocol brief</h2><div class="body"><p class="sub">No protocol matches the current filters.</p></div></section>';
    return (
      '<section class="card detail"><h2>Protocol brief <span class="hint">#' + row.rank + ' of ' + R.board_size + '</span></h2><div class="body">' +
      '<h3>' + esc(row.name) + badge(row) + '</h3>' +
      '<p class="sub">' + esc(row.category || 'Uncategorised') + ' · ' + esc(row.chains.join(', ') || '—') + '<br>The snapshot records no token for this protocol.</p>' +
      '<div class="impl-big"><div class="k">Implied launch value</div><div class="v">' + fmtUsd(row.implied_value_usd) + '</div>' +
      '<div class="s">peer range ' + rangeText(row) + ' · ' + tierChip(row) + '</div></div>' +
      figures(row) + auditLine(row) +
      '<div class="factors">' + factorRows(row) + '</div>' +
      '<h2 style="border:0;padding:0 0 8px">Launch signal</h2>' + signalRows(row) +
      '<h2 style="border:0;padding:0 0 8px">Farm plan</h2>' + planStrip(row) + stepsList(row) +
      '<a class="brief-link" href="?view=detail&slug=' + encodeURIComponent(row.slug) + '">Open the full brief →</a>' +
      '</div></section>'
    );
  }

  function sortMark(key) {
    return state.sort === key ? ' <span class="smark">▼</span>' : '';
  }

  function renderBoard() {
    var rows = filtered();
    var sel = bySlug(state.sel) || rows[0] || R.rows[0];
    if (sel && rows.indexOf(sel) === -1 && rows.length > 0) sel = rows[0];
    var totalImpl = R.rows.reduce(function (n, r) { return n + r.implied_value_usd; }, 0);
    var strongCount = R.rows.filter(function (r) { return r.signal_tier === 'Strong signal'; }).length;
    var cats = {};
    R.rows.forEach(function (r) { cats[r.category || 'Uncategorised'] = (cats[r.category || 'Uncategorised'] || 0) + 1; });
    var catOpts = Object.keys(cats).sort(function (a, b) { return cats[b] - cats[a]; });
    var chainCount = {};
    R.rows.forEach(function (r) { r.chains.forEach(function (c) { chainCount[c] = (chainCount[c] || 0) + 1; }); });
    var chainOpts = Object.keys(chainCount).sort(function (a, b) { return chainCount[b] - chainCount[a]; });

    var stats =
      '<div class="stat"><div class="k">Protocols swept</div><div class="v">' + R.universe_size + '</div><div class="s">' + R.board_size + ' ranked · ' + R.live_size + ' shown already trading</div></div>' +
      '<div class="stat"><div class="k">Watchlist</div><div class="v"><em>' + R.watchlist_size + '</em></div><div class="s">at or above the ' + fmtUsd(R.floor_usd) + ' floor</div></div>' +
      '<div class="stat"><div class="k">Early finds</div><div class="v">' + R.early_size + '</div><div class="s">credible names below the floor</div></div>' +
      '<div class="stat"><div class="k">Strong signals</div><div class="v"><em>' + strongCount + '</em></div><div class="s">signal ≥ ' + R.model.signal_strong_at + ' of 100</div></div>' +
      '<div class="stat"><div class="k">Board value</div><div class="v">' + fmtUsd(totalImpl) + '</div><div class="s">summed implied launch value</div></div>' +
      '<div class="stat"><div class="k">Global multiple</div><div class="v">' + fmtMult(R.global_multiple) + '</div><div class="s">median mcap/TVL · ' + R.peer_protocols + ' peers</div></div>';

    var topSignals = R.rows.slice().sort(function (a, b) { return b.signal_score - a.signal_score || b.implied_value_usd - a.implied_value_usd; }).slice(0, 5);
    var spotlight = topSignals.map(function (r) {
      return (
        '<a class="spot" href="?view=detail&slug=' + encodeURIComponent(r.slug) + '">' +
        '<div class="spot-top"><span class="spot-rank">#' + r.rank + '</span>' + tierChip(r) + '</div>' +
        '<div class="spot-name">' + esc(r.name) + '</div>' +
        '<div class="spot-impl">' + fmtUsd(r.implied_value_usd) + ' <span>implied</span></div>' +
        '<div class="spot-sub">' + esc(r.category || 'Uncategorised') + ' · TVL ' + fmtUsd(r.tvl_usd) + ' · ' + fmtAge(r.age_days) + ' pre-token</div>' +
        '</a>'
      );
    }).join('');

    var controls =
      '<input type="search" id="f-q" placeholder="Search name or slug…" value="' + esc(state.q) + '">' +
      '<select id="f-cat"><option value="">All categories</option>' + catOpts.map(function (c) { return '<option value="' + esc(c) + '"' + (state.cat === c ? ' selected' : '') + '>' + esc(c) + ' (' + cats[c] + ')</option>'; }).join('') + '</select>' +
      '<select id="f-chain"><option value="">All chains</option>' + chainOpts.map(function (c) { return '<option value="' + esc(c) + '"' + (state.chain === c ? ' selected' : '') + '>' + esc(c) + ' (' + chainCount[c] + ')</option>'; }).join('') + '</select>' +
      '<select id="f-tier"><option value="">All signals</option>' +
      ['Strong signal', 'Building', 'Early watch'].map(function (t) { return '<option value="' + t + '"' + (state.tier === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') + '</select>' +
      '<select id="f-mintvl"><option value="">Any TVL</option>' +
      [['10000000', 'TVL ≥ $10M'], ['50000000', 'TVL ≥ $50M'], ['250000000', 'TVL ≥ $250M'], ['1000000000', 'TVL ≥ $1B']].map(function (o) { return '<option value="' + o[0] + '"' + (state.mintvl === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>' +
      '<select id="f-sort">' +
      '<option value="implied"' + (state.sort === 'implied' ? ' selected' : '') + '>Sort · implied value</option>' +
      '<option value="signal"' + (state.sort === 'signal' ? ' selected' : '') + '>Sort · launch signal</option>' +
      '<option value="tvl"' + (state.sort === 'tvl' ? ' selected' : '') + '>Sort · TVL</option>' +
      '<option value="change"' + (state.sort === 'change' ? ' selected' : '') + '>Sort · 7d change</option>' +
      '<option value="age"' + (state.sort === 'age' ? ' selected' : '') + '>Sort · longest pre-token</option>' +
      '<option value="multiple"' + (state.sort === 'multiple' ? ' selected' : '') + '>Sort · multiple</option></select>' +
      '<label class="toggle"><input type="checkbox" id="f-watch"' + (state.watch ? ' checked' : '') + '> Watchlist only</label>' +
      '<span class="count">' + rows.length + ' of ' + R.board_size + ' rows</span>';

    var shown = rows.slice(0, 60);
    var body = shown.map(function (r) {
      return (
        '<tr data-slug="' + esc(r.slug) + '" class="' + (sel && r.slug === sel.slug ? 'sel' : '') + (r.rank <= 3 ? ' top3' : '') + '">' +
        '<td class="rank">' + r.rank + '</td>' +
        '<td><span class="pname">' + esc(r.name) + '</span>' + badge(r) + '<br><span class="pslug">' + esc(r.slug) + '</span></td>' +
        '<td class="cat">' + esc(r.category || '—') + '</td>' +
        '<td class="chains">' + chainsShort(r.chains) + '</td>' +
        '<td class="r val">' + fmtUsd(r.tvl_usd) + '</td>' +
        '<td class="r val">' + fmtPct(r.change_7d) + '</td>' +
        '<td class="r impl">' + fmtUsd(r.implied_value_usd) + '<br><span class="rng">' + rangeText(r) + '</span></td>' +
        '<td class="r">' + tierChip(r) + '</td>' +
        '</tr>'
      );
    }).join('');

    // implied-value histogram on a log scale: where the board's prices actually sit
    var buckets = [];
    var lo = 6, hi = 10, nb = 12;
    for (var i = 0; i < nb; i++) buckets.push(0);
    R.rows.forEach(function (r) {
      var x = Math.log10(Math.max(r.implied_value_usd, 1));
      var idx = Math.max(0, Math.min(nb - 1, Math.floor(((x - lo) / (hi - lo)) * nb)));
      buckets[idx]++;
    });
    var maxB = Math.max.apply(null, buckets.concat([1]));
    var hist = buckets.map(function (n, i) {
      var from = Math.pow(10, lo + ((hi - lo) * i) / nb);
      return '<div class="hcol" title="' + fmtUsd(from) + '+: ' + n + '"><i style="height:' + Math.max(4, Math.round((n / maxB) * 100)) + '%"></i><span>' + (i % 3 === 0 ? fmtUsd(from) : '') + '</span></div>';
    }).join('');

    var peersTop = R.peers.slice(0, 12).map(function (p) {
      return '<tr><td>' + esc(p.category) + '</td><td class="r num">' + p.peers + '</td><td class="r num">' + fmtMult(p.p25) + '–' + fmtMult(p.p75) + '</td><td class="r num">' + fmtMult(p.multiple) + '</td></tr>';
    }).join('');
    var liveTop = R.live.slice(0, 10).map(function (p) {
      var m = p.mcap_usd && p.tvl_usd ? p.mcap_usd / p.tvl_usd : null;
      return '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.category || '—') + '</td><td class="r num">' + fmtUsd(p.mcap_usd) + '</td><td class="r num">' + fmtMult(m) + '</td></tr>';
    }).join('');
    var catTop = R.categories.slice(0, 10).map(function (c) {
      return '<tr class="catrow" data-cat="' + esc(c.category) + '"><td>' + esc(c.category) + '</td><td class="r num">' + c.rows + '</td><td class="r num">' + fmtUsd(c.total_implied_usd) + '</td><td>' + esc(c.top_name) + '</td></tr>';
    }).join('');

    app.innerHTML =
      '<section class="stats">' + stats + '</section>' +
      '<section class="spotlight"><h2 class="sec-title">Strongest launch signals <span class="hint">long pre-token run · real size · momentum · breadth</span></h2><div class="spots">' + spotlight + '</div></section>' +
      '<section class="controls">' + controls + '</section>' +
      '<div class="grid">' +
      '<section class="card"><h2>The board <span class="hint">ranked by implied launch value — click a row for its brief, a header to sort</span></h2>' +
      '<table class="board"><thead><tr><th>#</th><th>Protocol</th><th>Category</th><th>Chains</th>' +
      '<th class="r sortable" data-sort="tvl">TVL' + sortMark('tvl') + '</th>' +
      '<th class="r sortable" data-sort="change">7d' + sortMark('change') + '</th>' +
      '<th class="r sortable" data-sort="implied">Implied value' + sortMark('implied') + '</th>' +
      '<th class="r sortable" data-sort="signal">Signal' + sortMark('signal') + '</th></tr></thead><tbody>' + body + '</tbody></table>' +
      (rows.length > shown.length ? '<p class="more">Showing the top ' + shown.length + ' of ' + rows.length + ' matching rows — filter or search to narrow the sweep.</p>' : '') +
      '</section>' +
      detailPanel(sel) +
      '</div>' +
      '<div class="below">' +
      '<section class="card"><h2>How LaunchScope prices a launch</h2><div class="prose">' +
      '<div class="formula-box">implied = TVL × multiple × momentum × maturity × breadth<br>multiple = median mcap/TVL of launched peers — size-matched when 5+ peers sit within 10× TVL, else the category median, else the global median</div>' +
      '<p><b>Priced from the market, not from a constant.</b> The snapshot\'s own launched protocols say what a dollar of TVL is worth in each category: the global median is ' + fmtMult(R.global_multiple) + ' across ' + R.peer_protocols + ' peers. Each category\'s median is winsorised to [0.005×, 10×] and shrunk toward that global median by its peer count, so a category priced by one protocol leans on the whole market.</p>' +
      '<p><b>Size-matched before category-wide.</b> Market cap per TVL dollar falls as protocols grow, so when at least five of a category\'s peers sit within a 10× TVL band of the protocol being priced, their median prices it — and the board says which basis each row used. Every price also carries the peer range: the same product at the peer set\'s 25th and 75th percentile multiples.</p>' +
      '<p><b>Then three adjustments, all printed per row.</b> Momentum damps the last 7 days of TVL flow (clamped to −50%…+100%, weight 0.4). Maturity pays for survival: a protocol tracked for three years prices at 1.00×, a brand-new one at 0.65×. Breadth adds 3% per extra chain, up to eight, for distribution a launch can reach.</p>' +
      '<p><b>The launch signal is separate from the price.</b> It scores how much of what a launch rewards is already in place — pre-token run (35), size (30), momentum (20), breadth (15) — so a reader can tell a cheap protocol from a ready one. <b>Coverage</b> is all ' + R.watchlist_size + ' watchlist protocols plus ' + R.early_size + ' early finds below the ' + fmtUsd(R.floor_usd) + ' floor that pass the same product test: no wrapped, staked or bridged products, no exchanges, no versioned pools.</p>' +
      '</div></section>' +
      '<div>' +
      '<section class="card" style="margin-bottom:14px"><h2>Implied value spread <span class="hint">log scale, all ' + R.board_size + ' rows</span></h2><div class="hist">' + hist + '</div></section>' +
      '<section class="card" style="margin-bottom:14px"><h2>Peer multiples — the evidence</h2><table class="mini"><thead><tr><th>Category</th><th class="r">Peers</th><th class="r">Peer range</th><th class="r">In force</th></tr></thead><tbody>' + peersTop + '</tbody></table></section>' +
      '<section class="card" style="margin-bottom:14px"><h2>Category footprint <span class="hint">click a row to filter</span></h2><table class="mini"><thead><tr><th>Category</th><th class="r">Rows</th><th class="r">Implied</th><th>Top name</th></tr></thead><tbody>' + catTop + '</tbody></table></section>' +
      '<section class="card"><h2>Already launched — the peer set</h2><table class="mini"><thead><tr><th>Protocol</th><th>Category</th><th class="r">Market cap</th><th class="r">Mcap / TVL</th></tr></thead><tbody>' + liveTop + '</tbody></table></section>' +
      '</div></div>';
    app.setAttribute('aria-busy', 'false');

    document.getElementById('f-q').addEventListener('input', function (e) { state.q = e.target.value; rerender(false); });
    document.getElementById('f-cat').addEventListener('change', function (e) { state.cat = e.target.value; rerender(true); });
    document.getElementById('f-chain').addEventListener('change', function (e) { state.chain = e.target.value; rerender(true); });
    document.getElementById('f-tier').addEventListener('change', function (e) { state.tier = e.target.value; rerender(true); });
    document.getElementById('f-mintvl').addEventListener('change', function (e) { state.mintvl = e.target.value; rerender(true); });
    document.getElementById('f-sort').addEventListener('change', function (e) { state.sort = e.target.value; rerender(true); });
    document.getElementById('f-watch').addEventListener('change', function (e) { state.watch = e.target.checked; rerender(true); });
    app.querySelectorAll('th.sortable').forEach(function (th) {
      th.addEventListener('click', function () { state.sort = th.getAttribute('data-sort'); rerender(true); });
    });
    app.querySelectorAll('tr.catrow').forEach(function (tr) {
      tr.addEventListener('click', function () { state.cat = tr.getAttribute('data-cat'); rerender(true); window.scrollTo(0, 0); });
    });
    wireRows();
  }

  function wireRows() {
    var trs = app.querySelectorAll('table.board tbody tr');
    trs.forEach(function (tr) {
      tr.addEventListener('click', function () {
        state.sel = tr.getAttribute('data-slug');
        var sel = bySlug(state.sel);
        var panel = app.querySelector('.detail');
        if (panel && sel) {
          var wrap = document.createElement('div');
          wrap.innerHTML = detailPanel(sel);
          panel.replaceWith(wrap.firstChild);
        }
        trs.forEach(function (x) { x.classList.remove('sel'); });
        tr.classList.add('sel');
      });
    });
  }

  function rerender(refocus) {
    var q = document.getElementById('f-q');
    var pos = q ? q.selectionStart : 0;
    renderBoard();
    if (!refocus) {
      var nq = document.getElementById('f-q');
      if (nq) { nq.focus(); nq.setSelectionRange(pos, pos); }
    }
  }

  if (params.get('view') === 'detail') renderDetail(params.get('slug') || '');
  else renderBoard();
})();
