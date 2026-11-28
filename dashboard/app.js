// LaunchScope's dashboard script. It renders window.RADAR — the dataset main.ts writes
// as data.js — into the page: no network, no framework, no build step. The default view
// is the board; ?view=detail&slug=<slug> renders one protocol's standalone brief.
(function () {
  'use strict';

  var RADAR = window.RADAR;
  var app = document.getElementById('app');
  if (!RADAR || !app) return;

  // The view state lives in the query string, so every view is a linkable URL.
  var query = new URLSearchParams(location.search);
  var state = {
    q: query.get('q') || '',
    cat: query.get('cat') || '',
    chain: query.get('chain') || '',
    watch: query.get('watch') === '1',
    sort: query.get('sort') || 'implied',
    sel: query.get('sel') || '',
  };

  // ---------- small formatters ----------
  var ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) { return ESCAPES[ch]; });
  }
  function usdShort(n) {
    if (n == null) return '—';
    var magnitude = Math.abs(n);
    if (magnitude >= 1000000000) return '$' + (n / 1000000000).toFixed(2) + 'B';
    if (magnitude >= 1000000) return '$' + (n / 1000000).toFixed(1) + 'M';
    if (magnitude >= 1000) return '$' + (n / 1000).toFixed(0) + 'K';
    return '$' + n;
  }
  function usdFull(n) {
    return n == null ? '—' : '$' + Math.round(n).toLocaleString('en-US');
  }
  function pctHtml(x) {
    if (x == null) return '<span class="flat">—</span>';
    var cls = x > 0.05 ? 'up' : x < -0.05 ? 'down' : 'flat';
    return '<span class="' + cls + '">' + (x > 0 ? '+' : '') + x.toFixed(2) + '%</span>';
  }
  function multText(x) {
    return x == null ? '—' : x.toFixed(2) + '×';
  }
  function ageText(days) {
    if (days == null) return 'unknown';
    return days < 365 ? days + 'd' : (days / 365).toFixed(1) + 'y';
  }
  // The board's chain cell names the home chain and counts the rest; the brief beside
  // the board and the detail page list every chain in full.
  function chainCell(chains) {
    if (!chains || chains.length === 0) return '—';
    if (chains.length === 1) return escapeHtml(chains[0]);
    return escapeHtml(chains[0]) + ' +' + (chains.length - 1);
  }
  function badgeHtml(row) {
    return row.watchlist
      ? '<span class="badge wl">WATCHLIST</span>'
      : '<span class="badge early">EARLY</span>';
  }
  // The launch signal is a display tier summed from the row's printed factors
  // (momentum, maturity, breadth, peer depth) in lib/model.ts; it never reprices.
  var SIGNAL_CLASS = { 'Strong signal': 'sig-strong', 'Building': 'sig-building', 'Early': 'sig-early', 'Thin': 'sig-thin' };
  function signalBadge(row) {
    var cls = SIGNAL_CLASS[row.signal_tier] || 'sig-thin';
    return '<span class="badge sig ' + cls + '">' + escapeHtml(row.signal_tier || 'Thin') + '</span>';
  }
  // One line over each farm plan: its size, its ticket and its hold window, all read
  // off the plan's own figures so the cost of acting is scannable before the prose.
  function farmStripHtml(row) {
    return '<p class="farmstrip">' + row.farm_steps.length + ' steps · <b>$' + row.farm_capital_usd +
      '</b> capital · hold <b>' + row.farm_hold_days + ' days</b> · one action a week</p>';
  }
  function factorBar(value, lo, hi, cls) {
    var pct = Math.max(3, Math.min(100, ((value - lo) / (hi - lo)) * 100));
    return '<div class="fbar"><i class="' + (cls || '') + '" style="width:' + pct.toFixed(0) + '%"></i></div>';
  }

  // ---------- the pieces a brief is built from ----------
  function factorHtml(row) {
    var peerNote = row.peer_count > 0
      ? 'from ' + row.peer_count + ' launched peer' + (row.peer_count === 1 ? '' : 's')
      : 'global median — no launched peers';
    var html = '';
    html += '<div class="fk"><span>Category multiple · ' + escapeHtml(row.category || 'Uncategorised') +
      ' (' + peerNote + ')</span><b>' + multText(row.category_multiple) + '</b></div>' +
      factorBar(row.category_multiple, 0, 2.5, 'acc');
    html += '<div class="fk"><span>Momentum · 7d TVL flow, damped</span><b>' +
      multText(row.momentum_multiplier) + '</b></div>' + factorBar(row.momentum_multiplier, 0.7, 1.5);
    html += '<div class="fk"><span>Maturity · age ' + ageText(row.age_days) + '</span><b>' +
      multText(row.maturity_multiplier) + '</b></div>' + factorBar(row.maturity_multiplier, 0.5, 1.05);
    html += '<div class="fk"><span>Breadth · ' + row.chains.length + ' chain' +
      (row.chains.length === 1 ? '' : 's') + '</span><b>' + multText(row.breadth_multiplier) +
      '</b></div>' + factorBar(row.breadth_multiplier, 0.9, 1.3);
    html += '<div class="fk"><span>Launch signal · momentum + maturity + breadth + peer depth</span><b>' +
      escapeHtml(row.signal_tier || 'Thin') + ' (' + (row.signal_score != null ? row.signal_score.toFixed(2) : '—') +
      ')</b></div>' + factorBar(row.signal_score || 0, -0.2, 1.14, 'sig');
    html += '<p class="formula">implied = TVL × multiple × momentum × maturity × breadth</p>';
    return html;
  }
  function figuresHtml(row) {
    function fig(label, valueHtml) {
      return '<div class="fig"><div class="k">' + label + '</div><div class="v">' + valueHtml + '</div></div>';
    }
    return '<div class="figures">' +
      fig('TVL', usdShort(row.tvl_usd)) +
      fig('7d change', pctHtml(row.change_7d)) +
      fig('Tracked since', escapeHtml(row.listed_at || '—')) +
      fig('Chains', row.chains.length) +
      '</div>';
  }
  // A farm step is one board string: the action, then "Cost: …" and "Time: …". A plan
  // reads concretely when its cost and its time stand out of the prose, so the tail is
  // split off and shown as labelled chips; the board's own words stay untouched.
  function splitStep(text) {
    var m = /^(.*) Cost: (.+)\. Time: (.+)\.$/.exec(text);
    if (!m) return { action: text, cost: null, time: null };
    return { action: m[1], cost: m[2], time: m[3] };
  }
  function stepsHtml(row) {
    var items = row.farm_steps.map(function (text) {
      var parts = splitStep(text);
      if (!parts.cost) return '<li>' + escapeHtml(parts.action) + '</li>';
      return '<li><span class="sact">' + escapeHtml(parts.action) + '</span>' +
        '<span class="stepmeta"><span class="chip">Cost <b>' + escapeHtml(parts.cost) + '</b></span>' +
        '<span class="chip">Time <b>' + escapeHtml(parts.time) + '</b></span></span></li>';
    });
    return '<ol class="steps">' + items.join('') + '</ol>';
  }

  // ---------- header and footer ----------
  document.getElementById('top-meta').innerHTML =
    'snapshot <b>' + escapeHtml(RADAR.as_of) + '</b> · model <b>' + escapeHtml(RADAR.model_version) + '</b><br>' +
    escapeHtml(RADAR.source.replace(/^DefiLlama /, ''));
  document.getElementById('foot').innerHTML =
    '<b>LaunchScope</b> prices a launch the snapshot cannot see: implied values are model estimates ' +
    'built from the snapshot\'s own peer market, not predictions and not financial advice. ' +
    'A protocol listed here is one the snapshot records no token for — that is a statement about the data, ' +
    'not a promise that a token will ever exist. ' +
    'Data: ' + escapeHtml(RADAR.source) + '.';

  function findRow(slug) {
    for (var i = 0; i < RADAR.rows.length; i++) {
      if (RADAR.rows[i].slug === slug) return RADAR.rows[i];
    }
    return null;
  }
  function peerStatFor(category) {
    for (var i = 0; i < RADAR.peers.length; i++) {
      if (RADAR.peers[i].category === category) return RADAR.peers[i];
    }
    return null;
  }

  // The detail view's peer context: where this protocol stands among the rows priced
  // like it — its own category when that category fields at least three rows, else its
  // rank neighbours. A price means little alone; against its peers it is the argument.
  function neighboursHtml(row) {
    var cat = row.category || 'Uncategorised';
    var sameCat = RADAR.rows.filter(function (r) { return (r.category || 'Uncategorised') === cat; });
    var pool = sameCat.length >= 3 ? sameCat : RADAR.rows;
    var at = pool.indexOf(row);
    if (at < 0) return '';
    var from = Math.max(0, Math.min(at - 2, pool.length - 5));
    var body = pool.slice(from, from + 5).map(function (r) {
      var ratio = r.tvl_usd > 0 ? (r.implied_value_usd / r.tvl_usd).toFixed(2) + '×' : '—';
      var name = r.slug === row.slug
        ? '<b>' + escapeHtml(r.name) + '</b>'
        : '<a href="?view=detail&slug=' + encodeURIComponent(r.slug) + '">' + escapeHtml(r.name) + '</a>';
      return '<tr' + (r.slug === row.slug ? ' class="me"' : '') + '><td class="num">' + r.rank + '</td><td>' + name + '</td>' +
        '<td class="r num">' + usdShort(r.tvl_usd) + '</td><td class="r num">' + usdShort(r.implied_value_usd) +
        '</td><td class="r num">' + ratio + '</td></tr>';
    }).join('');
    var title = sameCat.length >= 3
      ? 'Priced against its category — ' + escapeHtml(cat)
      : 'Priced against its rank neighbours';
    return '<section class="card neighbours"><h2>' + title + '</h2>' +
      '<table class="mini"><thead><tr><th>#</th><th>Protocol</th><th class="r">TVL</th>' +
      '<th class="r">Implied value</th><th class="r">Impl / TVL</th></tr></thead><tbody>' + body + '</tbody></table>' +
      '<p class="nb-note">Every row here is pre-token and priced by the same model: its own TVL, ' +
      'its category\'s peer multiple and its own momentum, maturity and breadth. ' +
      'The spread between neighbours is the model disagreeing with size alone.</p></section>';
  }

  // The peers behind a category multiple, named: the snapshot figures each multiple
  // was taken from, so the evidence can be checked line by line, not taken on trust.
  function peerRowsHtml(peer) {
    if (!peer || !peer.peer_rows || peer.peer_rows.length === 0) return '';
    var body = peer.peer_rows.map(function (p) {
      return '<tr><td>' + escapeHtml(p.name) + '</td><td class="r num">' + usdShort(p.mcap_usd) +
        '</td><td class="r num">' + usdShort(p.tvl_usd) + '</td><td class="r num">' + multText(p.multiple) + '</td></tr>';
    }).join('');
    var more = peer.peers > peer.peer_rows.length
      ? '<p class="nb-note">Largest ' + peer.peer_rows.length + ' of ' + peer.peers + ' peers by market cap; ' +
        'the median is taken over all ' + peer.peers + '.</p>'
      : '';
    return '<table class="mini peers"><thead><tr><th>Launched peer</th><th class="r">Market cap</th>' +
      '<th class="r">TVL</th><th class="r">Mcap / TVL</th></tr></thead><tbody>' + body + '</tbody></table>' + more;
  }

  // ---------- the standalone detail page ----------
  function showDetail(slug) {
    var row = findRow(slug) || RADAR.rows[0];
    var peer = peerStatFor(row.category);
    var ratio = row.tvl_usd > 0 ? row.implied_value_usd / row.tvl_usd : 0;
    var peerLine = peer
      ? '<p class="formula">Peer evidence: ' + peer.peers + ' launched ' + escapeHtml(peer.category) +
        ' protocol' + (peer.peers === 1 ? '' : 's') + ', raw median ' + multText(peer.raw_median) +
        ', shrunk to ' + multText(peer.multiple) + ' against the global median ' + multText(RADAR.global_multiple) + '.</p>'
      : '<p class="formula">No launched peers in this category: priced at the global median multiple ' +
        multText(RADAR.global_multiple) + '.</p>';
    app.innerHTML =
      '<p class="crumb"><a href="index.html">← Back to the board</a></p>' +
      '<section class="hero"><div>' +
      '<h2>' + escapeHtml(row.name) + badgeHtml(row) + signalBadge(row) + '</h2>' +
      '<p class="sub">#' + row.rank + ' of ' + RADAR.board_size + ' · ' + escapeHtml(row.category || 'Uncategorised') +
      ' · ' + escapeHtml(row.chains.join(', ') || 'no chains recorded') + '<br>' +
      'The snapshot records no token for ' + escapeHtml(row.name) + '; this brief prices the launch it has not had.</p></div>' +
      '<div class="big"><div class="k">Implied launch value</div><div class="v">' + usdShort(row.implied_value_usd) + '</div>' +
      '<div class="s">' + usdFull(row.implied_value_usd) + ' · ' + ratio.toFixed(2) + '× its TVL</div></div></section>' +
      '<div class="detail-grid">' +
      '<section class="card"><h2>Why this price</h2><div class="body">' + figuresHtml(row) +
      '<div class="factors">' + factorHtml(row) + '</div>' + peerLine + peerRowsHtml(peer) + '</div></section>' +
      '<section class="card"><h2>Farm plan — positioning for a potential launch</h2><div class="body">' +
      farmStripHtml(row) + stepsHtml(row) + '</div></section>' +
      '</div>' +
      neighboursHtml(row);
    app.setAttribute('aria-busy', 'false');
  }

  // ---------- the board page ----------
  function visibleRows() {
    var rows = RADAR.rows.filter(function (r) {
      if (state.watch && !r.watchlist) return false;
      if (state.cat && (r.category || 'Uncategorised') !== state.cat) return false;
      if (state.chain && r.chains.indexOf(state.chain) === -1) return false;
      if (state.q) {
        var needle = state.q.toLowerCase();
        if (r.name.toLowerCase().indexOf(needle) === -1 && r.slug.indexOf(needle) === -1) return false;
      }
      return true;
    });
    if (state.sort === 'tvl') {
      rows = rows.slice().sort(function (a, b) { return b.tvl_usd - a.tvl_usd; });
    }
    if (state.sort === 'change') {
      rows = rows.slice().sort(function (a, b) {
        return (b.change_7d == null ? -1000000000 : b.change_7d) - (a.change_7d == null ? -1000000000 : a.change_7d);
      });
    }
    return rows;
  }

  function briefHtml(row) {
    if (!row) {
      return '<section class="card detail"><h2>Protocol brief</h2><div class="body">' +
        '<p class="sub">No protocol matches the current filters.</p></div></section>';
    }
    return '<section class="card detail"><h2>Protocol brief <span class="hint">#' + row.rank + ' of ' + RADAR.board_size +
      '</span></h2><div class="body">' +
      '<h3>' + escapeHtml(row.name) + badgeHtml(row) + signalBadge(row) + '</h3>' +
      '<p class="sub">' + escapeHtml(row.category || 'Uncategorised') + ' · ' +
      escapeHtml(row.chains.join(', ') || '—') + '<br>The snapshot records no token for this protocol.</p>' +
      '<div class="impl-big"><div class="k">Implied launch value</div><div class="v">' + usdShort(row.implied_value_usd) + '</div></div>' +
      figuresHtml(row) +
      '<div class="factors">' + factorHtml(row) + '</div>' +
      '<h2 style="border:0;padding:0 0 8px">Farm plan</h2>' + farmStripHtml(row) + stepsHtml(row) +
      '<a class="brief-link" href="?view=detail&slug=' + encodeURIComponent(row.slug) + '">Open the full brief →</a>' +
      '</div></section>';
  }

  function showBoard() {
    var rows = visibleRows();
    var sel = findRow(state.sel) || rows[0] || RADAR.rows[0];
    if (sel && rows.indexOf(sel) === -1 && rows.length > 0) sel = rows[0];

    var boardTotal = 0;
    RADAR.rows.forEach(function (r) { boardTotal += r.implied_value_usd; });
    var catCounts = {};
    RADAR.rows.forEach(function (r) {
      var key = r.category || 'Uncategorised';
      catCounts[key] = (catCounts[key] || 0) + 1;
    });
    var catOpts = Object.keys(catCounts).sort(function (a, b) { return catCounts[b] - catCounts[a]; });
    var chainCounts = {};
    RADAR.rows.forEach(function (r) {
      r.chains.forEach(function (c) { chainCounts[c] = (chainCounts[c] || 0) + 1; });
    });
    var chainOpts = Object.keys(chainCounts).sort(function (a, b) { return chainCounts[b] - chainCounts[a]; });

    function statTile(label, valueHtml, note) {
      return '<div class="stat"><div class="k">' + label + '</div><div class="v">' + valueHtml +
        '</div><div class="s">' + note + '</div></div>';
    }
    var stats =
      statTile('Protocols swept', RADAR.universe_size, RADAR.board_size + ' ranked · ' + RADAR.live_size + ' shown already trading') +
      statTile('Watchlist', '<em>' + RADAR.watchlist_size + '</em>', 'at or above the ' + usdShort(RADAR.floor_usd) + ' floor') +
      statTile('Early finds', RADAR.early_size, 'credible names below the floor') +
      statTile('Board value', usdShort(boardTotal), 'summed implied launch value') +
      statTile('Global multiple', multText(RADAR.global_multiple), 'median mcap/TVL · ' + RADAR.peer_protocols + ' peers');

    function optionList(values, counts, current) {
      return values.map(function (c) {
        return '<option value="' + escapeHtml(c) + '"' + (current === c ? ' selected' : '') + '>' +
          escapeHtml(c) + ' (' + counts[c] + ')</option>';
      }).join('');
    }
    var controls =
      '<input type="search" id="f-q" placeholder="Search name or slug…" value="' + escapeHtml(state.q) + '">' +
      '<select id="f-cat"><option value="">All categories</option>' + optionList(catOpts, catCounts, state.cat) + '</select>' +
      '<select id="f-chain"><option value="">All chains</option>' + optionList(chainOpts, chainCounts, state.chain) + '</select>' +
      '<select id="f-sort">' +
      '<option value="implied"' + (state.sort === 'implied' ? ' selected' : '') + '>Sort · implied value</option>' +
      '<option value="tvl"' + (state.sort === 'tvl' ? ' selected' : '') + '>Sort · TVL</option>' +
      '<option value="change"' + (state.sort === 'change' ? ' selected' : '') + '>Sort · 7d change</option></select>' +
      '<label class="toggle"><input type="checkbox" id="f-watch"' + (state.watch ? ' checked' : '') + '> Watchlist only</label>' +
      '<span class="count">' + rows.length + ' of ' + RADAR.board_size + ' rows</span>';

    var shown = rows.slice(0, 80);
    var body = shown.map(function (r) {
      var ratio = r.tvl_usd > 0 ? r.implied_value_usd / r.tvl_usd : 0;
      var barWidth = Math.max(3, Math.min(100, (ratio / 2.5) * 100)).toFixed(0);
      return '<tr data-slug="' + escapeHtml(r.slug) + '" class="' +
        (sel && r.slug === sel.slug ? 'sel' : '') + (r.rank <= 3 ? ' top3' : '') + '">' +
        '<td class="rank">' + r.rank + '</td>' +
        '<td><span class="pname">' + escapeHtml(r.name) + '</span><br><span class="slugline"><span class="pslug">' +
        escapeHtml(r.slug) + '</span>' + badgeHtml(r) + signalBadge(r) + '</span></td>' +
        '<td class="cat">' + escapeHtml(r.category || '—') + '</td>' +
        '<td class="chains">' + chainCell(r.chains) + '</td>' +
        '<td class="r val">' + usdShort(r.tvl_usd) + '</td>' +
        '<td class="r val">' + pctHtml(r.change_7d) + '</td>' +
        '<td class="r impl">' + usdShort(r.implied_value_usd) + '</td>' +
        '<td class="r"><span class="ratio"><span class="num" style="font-size:12px;color:var(--muted)">' +
        ratio.toFixed(2) + '×</span><span class="bar"><i style="width:' + barWidth + '%"></i></span></span></td>' +
        '</tr>';
    }).join('');

    var peersTop = RADAR.peers.slice(0, 14).map(function (p) {
      return '<tr><td>' + escapeHtml(p.category) + '</td><td class="r num">' + p.peers + '</td>' +
        '<td class="r num">' + multText(p.raw_median) + '</td><td class="r num">' + multText(p.multiple) + '</td></tr>';
    }).join('');
    var liveTop = RADAR.live.slice(0, 10).map(function (p) {
      var m = p.mcap_usd && p.tvl_usd ? p.mcap_usd / p.tvl_usd : null;
      return '<tr><td>' + escapeHtml(p.name) + '</td><td>' + escapeHtml(p.category || '—') + '</td>' +
        '<td class="r num">' + usdShort(p.mcap_usd) + '</td><td class="r num">' + multText(m) + '</td></tr>';
    }).join('');

    var sortNames = { implied: 'implied launch value', tvl: 'TVL', change: '7d change' };
    var sortLabel = sortNames[state.sort] || 'implied launch value';
    function sortHead(label, key) {
      var active = state.sort === key;
      return '<th class="r sortable' + (active ? ' on' : '') + '" data-sort="' + key +
        '" title="Sort by ' + label + '">' + label + (active ? ' <span class="arr">▾</span>' : '') + '</th>';
    }
    function categoryMultipleOf(category) {
      var found = RADAR.peers.find(function (p) { return p.category === category; });
      return (found || {}).multiple || RADAR.global_multiple;
    }

    app.innerHTML =
      '<section class="stats">' + stats + '</section>' +
      '<section class="controls">' + controls + '</section>' +
      '<div class="grid">' +
      '<section class="card"><h2>The board <span class="hint">ranked by ' + sortLabel +
      ' — click a row for its brief, a column head to re-sort</span></h2>' +
      '<table class="board"><thead><tr><th>#</th><th>Protocol</th><th>Category</th><th>Chains</th>' +
      sortHead('TVL', 'tvl') + sortHead('7d', 'change') + sortHead('Implied value', 'implied') +
      '<th class="r">Impl / TVL</th></tr></thead><tbody>' + body + '</tbody></table>' +
      (rows.length > shown.length
        ? '<p class="more">Showing the top ' + shown.length + ' of ' + rows.length + ' matching rows — filter or search to narrow the sweep.</p>'
        : '') +
      '</section>' +
      briefHtml(sel) +
      '</div>' +
      '<div class="below">' +
      '<section class="card"><h2>How LaunchScope prices a launch</h2><div class="prose">' +
      '<div class="formula-box">implied = TVL × category multiple × momentum × maturity × breadth<br>' +
      'multiple = median mcap/TVL of the category\'s launched peers, winsorised, shrunk to the global median</div>' +
      '<p><b>Priced from the market, not from a constant.</b> The snapshot\'s own launched protocols say what a dollar of TVL is worth in each category: ' +
      'lending peers trade near ' + multText(categoryMultipleOf('Lending')) + ' of TVL, DEX peers near ' + multText(categoryMultipleOf('Dexs')) + '. ' +
      'The evidence is cleaned the same way the board is: wrapped, staked and bridged products, exchange entries and versioned pools are left out, ' +
      'because a derivative\'s market cap prices its parent, not its category. Each category\'s median is winsorised to [0.005×, 10×] and shrunk toward the global median by its peer count, ' +
      'so a category priced by one protocol leans on the whole market; a category with no launched peers prices at the global median ' +
      multText(RADAR.global_multiple) + '. Every detail page names the peers behind its multiple.</p>' +
      '<p><b>Then three adjustments, all printed per row.</b> Momentum damps the last 7 days of TVL flow (clamped to −50%…+100%, weight 0.4). ' +
      'Maturity pays for survival: a protocol tracked for three years prices at 1.00×, a brand-new one at 0.65×. ' +
      'Breadth adds 3% per extra chain, up to eight, for distribution a launch can reach.</p>' +
      '<p><b>The launch signal is a reading, not a repricing.</b> Each row\'s tier — Strong signal, Building, Early or Thin — sums its own printed factors ' +
      '(momentum above 1, maturity above its floor, breadth above 1, and the depth of peers behind its multiple), so a reader can see at a glance ' +
      'which rows the model itself argues for farming first. Ranking stays by implied value; the tier never feeds back into the price.</p>' +
      '<p><b>Coverage is the watchlist plus the early radar.</b> All ' + RADAR.watchlist_size + ' watchlist protocols are ranked, ' +
      'and below the ' + usdShort(RADAR.floor_usd) + ' floor the board adds ' + RADAR.early_size + ' more that pass the same product test the watchlist uses — ' +
      'no wrapped, staked or bridged products of another protocol, no exchanges, no versioned pools.</p>' +
      '</div></section>' +
      '<div>' +
      '<section class="card" style="margin-bottom:14px"><h2>Peer multiples — the evidence</h2>' +
      '<table class="mini"><thead><tr><th>Category</th><th class="r">Peers</th><th class="r">Raw median</th><th class="r">In force</th></tr></thead><tbody>' +
      peersTop + '</tbody></table></section>' +
      '<section class="card"><h2>Already launched — the peer set</h2>' +
      '<table class="mini"><thead><tr><th>Protocol</th><th>Category</th><th class="r">Market cap</th><th class="r">Mcap / TVL</th></tr></thead><tbody>' +
      liveTop + '</tbody></table></section>' +
      '</div></div>';
    app.setAttribute('aria-busy', 'false');

    // Wire the controls and the rows; a re-render rebuilds the board region while the
    // state object carries the user's place across it.
    document.getElementById('f-q').addEventListener('input', function (e) { state.q = e.target.value; redraw(false); });
    document.getElementById('f-cat').addEventListener('change', function (e) { state.cat = e.target.value; redraw(true); });
    document.getElementById('f-chain').addEventListener('change', function (e) { state.chain = e.target.value; redraw(true); });
    document.getElementById('f-sort').addEventListener('change', function (e) { state.sort = e.target.value; redraw(true); });
    document.getElementById('f-watch').addEventListener('change', function (e) { state.watch = e.target.checked; redraw(true); });
    wireRowClicks();
    wireSortHeads();
  }

  function wireSortHeads() {
    app.querySelectorAll('table.board th.sortable').forEach(function (th) {
      th.addEventListener('click', function () {
        var key = th.getAttribute('data-sort');
        if (key && key !== state.sort) {
          state.sort = key;
          redraw(true);
        }
      });
    });
  }

  function wireRowClicks() {
    var trs = app.querySelectorAll('table.board tbody tr');
    trs.forEach(function (tr) {
      tr.addEventListener('click', function () {
        state.sel = tr.getAttribute('data-slug');
        var sel = findRow(state.sel);
        var panel = app.querySelector('.detail');
        if (panel && sel) {
          var wrap = document.createElement('div');
          wrap.innerHTML = briefHtml(sel);
          panel.replaceWith(wrap.firstChild);
        }
        trs.forEach(function (x) { x.classList.remove('sel'); });
        tr.classList.add('sel');
      });
    });
  }

  function redraw(refocus) {
    var search = document.getElementById('f-q');
    var caret = search ? search.selectionStart : 0;
    showBoard();
    if (!refocus) {
      var again = document.getElementById('f-q');
      if (again) {
        again.focus();
        again.setSelectionRange(caret, caret);
      }
    }
  }

  // Dispatch: a detail URL renders the brief, anything else renders the board.
  if (query.get('view') === 'detail') showDetail(query.get('slug') || '');
  else showBoard();
})();
