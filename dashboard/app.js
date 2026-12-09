// Token Launch Radar — the dashboard. Reads window.RADAR (written beside dashboard/ by main.ts)
// and renders the ranked board, its filters, a detail view per protocol with the model's working
// and the farm plan, the methodology, and the already-trading peer set the multiples come from.
// No network: every byte it shows arrived in data.js.
(function () {
  'use strict';
  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var M = DATA.model;

  var state = { q: '', category: 'all', chain: 'all', watch: false, sort: 'implied', dir: -1, selected: null, preset: 'all' };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + ' yrs';
    return Math.max(0, Math.round(days)) + ' days';
  }
  function fmtMult(n) { return n === null || n === undefined ? 'n/a' : n.toFixed(3) + 'x'; }

  // The model, recomputed in the page from the row's own figures: the same arithmetic lib/model.ts
  // ran, so the number on screen can be checked against board.json line by line.
  function impliedOf(row) {
    var raw = row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d;
    var g = Math.min(M.growth_cap_pct, Math.max(M.growth_floor_pct, raw));
    var growthFactor = 1 + (g / 100) * M.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? M.unknown_age_days : row.age_days;
    var maturityFactor = M.maturity_base + (Math.min(Math.max(age, 0), M.maturity_days) / M.maturity_days) * M.maturity_span;
    return Math.max(1, Math.round(row.tvl_usd * row.model.peer_multiple * growthFactor * maturityFactor * row.model.breadth_factor));
  }

  function confChip(r) {
    var label = { A: 'A - deep peer evidence', B: 'B - fair evidence', C: 'C - thin evidence' }[r.confidence] || r.confidence;
    return el('span', { 'class': 'badge conf conf-' + r.confidence.toLowerCase(), text: label, title: 'Confidence in this row\u2019s implied value, from its category\u2019s trading-peer count and record completeness' });
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function categories() {
    var seen = {};
    DATA.rows.forEach(function (r) { if (r.category) seen[r.category] = true; });
    return Object.keys(seen).sort();
  }
  function chains() {
    var seen = {};
    DATA.rows.forEach(function (r) { r.chains.forEach(function (c) { seen[c] = true; }); });
    return Object.keys(seen).sort();
  }

  function filtered() {
    var q = state.q.trim().toLowerCase();
    var rows = DATA.rows.filter(function (r) {
      if (state.preset === 'watch' && !r.on_watchlist) return false;
      if (state.preset === 'early' && r.on_watchlist) return false;
      if (state.preset === 'growers' && !(r.change_7d > 0)) return false;
      if (state.preset === 'confident' && r.confidence !== 'A') return false;
      if (state.watch && !r.on_watchlist) return false;
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) === -1) return false;
      if (q && r.name.toLowerCase().indexOf(q) === -1 && r.slug.indexOf(q) === -1) return false;
      return true;
    });
    var key = state.sort;
    rows.sort(function (a, b) {
      var va, vb;
      if (key === 'tvl') { va = a.tvl_usd; vb = b.tvl_usd; }
      else if (key === 'change') { va = a.change_7d || 0; vb = b.change_7d || 0; }
      else if (key === 'age') { va = a.age_days || 0; vb = b.age_days || 0; }
      else if (key === 'multiple') { va = a.model.peer_multiple; vb = b.model.peer_multiple; }
      else { va = a.implied_value_usd; vb = b.implied_value_usd; }
      return (va - vb) * state.dir || a.rank - b.rank;
    });
    return rows;
  }

  function badge(r) {
    return r.on_watchlist
      ? el('span', { 'class': 'badge watch', text: 'WATCHLIST' })
      : el('span', { 'class': 'badge early', text: 'EARLY' });
  }

  function boardTable(rows) {
    var head = el('thead', null, el('tr', null,
      el('th', { 'class': 'num sortable', text: '#', onclick: function () { sortBy('implied'); } }),
      el('th', { text: 'Protocol' }),
      el('th', { 'class': 'hide-s', text: 'Chains' }),
      el('th', { 'class': 'num sortable', text: 'TVL', onclick: function () { sortBy('tvl'); } }),
      el('th', { 'class': 'num sortable', text: '7d', onclick: function () { sortBy('change'); } }),
      el('th', { 'class': 'num sortable hide-s', text: 'No token for', onclick: function () { sortBy('age'); } }),
      el('th', { 'class': 'num sortable', text: 'Peer x', onclick: function () { sortBy('multiple'); } }),
      el('th', { 'class': 'num sortable', text: 'Implied value', onclick: function () { sortBy('implied'); } }),
      el('th', { 'class': 'num hide-s', text: 'Value band (peer quartiles)' })
    ));
    var body = el('tbody');
    rows.forEach(function (r) {
      var change = el('td', { 'class': 'num ' + (r.change_7d > 0 ? 'pos' : r.change_7d < 0 ? 'neg' : '') }, fmtPct(r.change_7d));
      var bandW = Math.max(4, Math.min(100, Math.round(100 * Math.log(r.implied_high_usd / Math.max(1, r.implied_low_usd)) / Math.log(40))));
      body.appendChild(el('tr', { onclick: function () { location.hash = '/p/' + r.slug; } },
        el('td', { 'class': 'rank num', text: String(r.rank) }),
        el('td', null,
          el('span', { 'class': 'pname', text: r.name }), badge(r), confChip(r),
          el('span', { 'class': 'pcat', text: r.category || 'Uncategorised' })),
        el('td', { 'class': 'chains hide-s', text: r.chains.slice(0, 3).join(', ') + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') }),
        el('td', { 'class': 'num' }, fmtUsd(r.tvl_usd)),
        change,
        el('td', { 'class': 'num hide-s' }, fmtAge(r.age_days)),
        el('td', { 'class': 'num multiple' }, fmtMult(r.model.peer_multiple)),
        el('td', { 'class': 'num value' }, fmtUsd(r.implied_value_usd)),
        el('td', { 'class': 'num hide-s bandcell' },
          el('span', { 'class': 'bandrange', text: fmtUsd(r.implied_low_usd) + ' - ' + fmtUsd(r.implied_high_usd) }),
          el('span', { 'class': 'bandbar' }, el('span', { 'class': 'bandfill', style: 'width:' + bandW + '%' })))
      ));
    });
    return el('table', { 'class': 'board' }, head, body);
  }

  function sortBy(key) {
    if (state.sort === key) state.dir = -state.dir;
    else { state.sort = key; state.dir = -1; }
    render();
  }

  function controls() {
    var catSel = el('select', { onchange: function () { state.category = this.value; render(); } },
      [el('option', { value: 'all', text: 'All categories' })].concat(categories().map(function (c) {
        return el('option', { value: c, text: c, selected: state.category === c ? 'selected' : null });
      })));
    var chainSel = el('select', { onchange: function () { state.chain = this.value; render(); } },
      [el('option', { value: 'all', text: 'All chains' })].concat(chains().map(function (c) {
        return el('option', { value: c, text: c, selected: state.chain === c ? 'selected' : null });
      })));
    var sortSel = el('select', { onchange: function () { state.sort = this.value; render(); } },
      [['implied', 'Implied value'], ['tvl', 'TVL'], ['change', '7d change'], ['age', 'Time tokenless'], ['multiple', 'Peer multiple']].map(function (o) {
        return el('option', { value: o[0], text: o[1], selected: state.sort === o[0] ? 'selected' : null });
      }));
    var presets = [['all', 'All ranked'], ['watch', 'Watchlist'], ['early', 'Early finds'], ['growers', 'Growing now'], ['confident', 'Grade A only']];
    var presetRow = el('div', { 'class': 'presets' }, presets.map(function (p) {
      return el('button', {
        'class': 'preset' + (state.preset === p[0] ? ' on' : ''), text: p[1],
        onclick: function () {
          state.preset = p[0];
          if (p[0] === 'growers') { state.sort = 'change'; state.dir = -1; }
          if (p[0] === 'all' || p[0] === 'watch' || p[0] === 'early' || p[0] === 'confident') { state.sort = 'implied'; state.dir = -1; }
          render();
        }
      });
    }));
    return el('div', null, presetRow, el('div', { 'class': 'controls' },
      el('div', { 'class': 'ctl' }, el('label', { text: 'Search' }),
        el('input', { type: 'search', placeholder: 'Protocol name', value: state.q, oninput: function () { state.q = this.value; render(); } })),
      el('div', { 'class': 'ctl' }, el('label', { text: 'Category' }), catSel),
      el('div', { 'class': 'ctl' }, el('label', { text: 'Chain' }), chainSel),
      el('div', { 'class': 'ctl' }, el('label', { text: 'Sort by' }), sortSel),
      el('div', { 'class': 'ctl check' },
        el('input', { type: 'checkbox', id: 'watchonly', onchange: function () { state.watch = this.checked; render(); } }),
        el('label', { 'for': 'watchonly', text: 'Watchlist only (the $50M floor)' }))
    ));
  }

  function detail(r) {
    var check = impliedOf(r);
    var kv = [
      ['Implied value', fmtUsd(r.implied_value_usd)],
      ['Value band', fmtUsd(r.implied_low_usd) + ' - ' + fmtUsd(r.implied_high_usd)],
      ['Confidence', { A: 'A - deep peer evidence', B: 'B - fair evidence', C: 'C - thin evidence' }[r.confidence]],
      ['TVL', fmtUsd(r.tvl_usd)],
      ['7d TVL change', fmtPct(r.change_7d)],
      ['Records no token for', fmtAge(r.age_days)],
      ['Tracked since', r.listed_at || 'not reported'],
      ['Category', r.category || 'Uncategorised'],
      ['Board status', r.on_watchlist ? 'On the house watchlist' : 'Early find, below the floor'],
      ['Chains', r.chains.slice(0, 4).join(', ') + (r.chains.length > 4 ? ' +' + (r.chains.length - 4) + ' more' : '') || 'none named']
    ];
    var working = 'implied = TVL ' + fmtUsd(r.tvl_usd) +
      ' x peer multiple ' + r.model.peer_multiple.toFixed(4) + ' (' + r.model.peer_count + ' trading peer' + (r.model.peer_count === 1 ? '' : 's') + ' in ' + (r.category || 'its category') + ')' +
      ' x growth ' + r.model.growth_factor.toFixed(4) +
      ' x maturity ' + r.model.maturity_factor.toFixed(4) +
      ' x breadth ' + r.model.breadth_factor.toFixed(4) + ' (' + r.chains.length + ' chain' + (r.chains.length === 1 ? '' : 's') + ')' +
      ' = ' + fmtUsd(r.implied_value_usd) +
      (check === r.implied_value_usd ? ' — recomputed in this page, matches board.json' : '');
    var bandNote = 'Band: the same formula at the category\u2019s quartile peer multiples (' + r.model.peer_multiple_low.toFixed(4) + 'x to ' + r.model.peer_multiple_high.toFixed(4) + 'x) gives ' + fmtUsd(r.implied_low_usd) + ' to ' + fmtUsd(r.implied_high_usd) + ' — the range the category\u2019s own trading evidence supports. Confidence ' + r.confidence + ': ' + r.model.peer_count + ' trading peer' + (r.model.peer_count === 1 ? '' : 's') + ' stand' + (r.model.peer_count === 1 ? 's' : '') + ' behind this row\u2019s multiple' + (r.age_days === null ? ', and the snapshot reports no listing date for it' : '') + (r.change_7d === null ? ', and no seven-day change' : '') + '.';
    var weeks = Math.max(1, Math.round(r.farm_hold_days / 7));
    var budget = 'Plan budget: $' + r.farm_capital_usd + ' of capital held about ' + r.farm_hold_days + ' days, roughly $2 of gas a week for ' + weeks + ' weeks (less on most L2s) plus setup gas — call it $' + (r.farm_capital_usd + 2 * weeks + 15) + ' all-in at most, about 2 hours of your time across the whole hold.';
    return el('div', { 'class': 'detail' },
      el('button', { 'class': 'back', text: '<- Back to the board', onclick: function () { location.hash = '/board'; } }),
      el('h2', null, r.name, badge(r)),
      el('p', { 'class': 'sub', text: 'Rank #' + r.rank + ' of ' + DATA.board_size + ' pre-token protocols. ' + r.name + ' records no token in the snapshot; the value below is what a launch would be worth if its record stayed as it is — this radar\u2019s claim, not a prediction that a token will come.' }),
      el('div', { 'class': 'kv' }, kv.map(function (pair) {
        return el('div', { 'class': pair[0] === 'Chains' ? 'cell wide' : 'cell' }, el('span', { 'class': 'k', text: pair[0] }), el('span', { 'class': 'v', text: pair[1] }));
      })),
      el('div', { 'class': 'working', text: working }),
      el('p', { 'class': 'bandnote', text: bandNote }),
      el('h3', { 'class': 'plan', text: 'How to farm ' + r.name }),
      el('p', { 'class': 'budget', text: budget }),
      el('ol', { 'class': 'steps' }, r.farm_steps.map(function (s) { return el('li', { text: s }); }))
    );
  }

  function methodology() {
    var catRows = DATA.categories.slice(0, 14).map(function (c) {
      return el('tr', null,
        el('td', { text: c.category }),
        el('td', { 'class': 'num' }, String(c.peers)),
        el('td', { 'class': 'num' }, fmtMult(c.quartile_low)),
        el('td', { 'class': 'num' }, fmtMult(c.median_multiple)),
        el('td', { 'class': 'num' }, fmtMult(c.quartile_high)),
        el('td', { 'class': 'num' }, fmtMult(c.applied_multiple)));
    });
    return el('section', { 'class': 'block' },
      el('h2', { text: 'How the radar values a launch' }),
      el('div', { 'class': 'method' },
        el('p', null, el('strong', { text: 'The question. ' }), 'What would a token be worth if this protocol issued one and its record stayed as it is? The radar never claims a token is coming; it prices the launch, and leaves the timing to the reader.'),
        el('p', null, el('strong', { text: 'Peer multiple. ' }), 'Protocols whose token already trades reveal what the market pays per dollar of TVL in their category (market cap / TVL). A category\u2019s multiple is the median of its trading protocols\u2019 ratios, shrunk toward the market median of ' + DATA.market_median_multiple.toFixed(3) + 'x with weight K = ' + M.shrink_k + ', so one lucky peer cannot carry a category, and clamped between ' + M.multiple_floor + 'x and ' + M.multiple_cap + 'x.'),
        el('p', null, el('strong', { text: 'Growth and patience. ' }), 'The multiple is then adjusted by the protocol\u2019s own seven-day TVL change (weight ' + M.growth_weight + ', clamped at ' + M.growth_floor_pct + '% to +' + M.growth_cap_pct + '%) and by how long it has run with no token: the maturity factor rises from ' + M.maturity_base + ' to ' + (M.maturity_base + M.maturity_span).toFixed(2) + ' over ' + M.maturity_days + ' days tracked. A protocol that has grown for years without issuing has users to launch to.'),
        el('p', null, el('strong', { text: 'Distribution breadth. ' }), 'A protocol live on several chains has more wallets to launch to than a single-chain protocol of the same size, so the model adds ' + (M.breadth_per_chain * 100).toFixed(0) + ' per cent per extra chain beyond the first, capped at ' + M.breadth_chain_cap + ' extra chains — at most a ' + (1 + M.breadth_per_chain * M.breadth_chain_cap).toFixed(2) + 'x factor, never a ranking on its own.'),
        el('p', null, el('strong', { text: 'The band and the grade. ' }), 'A point value pretends to a precision one snapshot cannot carry, so every row also shows a band: the same formula priced at the category\u2019s first- and third-quartile peer multiples, shrunk the same way. A wide band is information, not failure — it says the category\u2019s own market disagrees with itself. And every row is graded A, B or C for the evidence behind its number: A needs eight or more trading peers in the category and a complete record; C means the category has no trading peers at all, or the record lacks both a listing date and a seven-day change, so the market median is doing the work.'),
        el('p', null, el('strong', { text: 'Who is on the board. ' }), 'Every protocol on the house watchlist (TVL at or above ' + fmtUsd(DATA.floor_usd) + ', no token recorded, no wrapper), plus every other protocol in the snapshot that records no token and is not a wrapped, staked or versioned product of something that trades — all ' + DATA.universe_size + ' of them, down to the snapshot\u2019s own ' + fmtUsd(M.early_min_tvl_usd) + ' floor. There is no second, higher cutoff of the radar\u2019s own: the smaller early finds are ranked with the giants, and their bands and grades say how much weight each number can bear. Trading protocols are never ranked; the largest are listed below as the peer set, at the market\u2019s own values.'),
        el('p', null, el('strong', { text: 'Honest limits. ' }), 'The snapshot is one frozen fetch: TVL is the only size figure it carries, there are no fee or revenue figures to anchor on, and a protocol may hold a token its record does not show — which is why every row says records no token, never has none. Treat the ranking as a reading order for your own research, not as prices.')
      ),
      el('h2', { text: 'Category peer multiples' }),
      el('p', { text: 'The trading peers behind the board\u2019s values: each category\u2019s median market-cap-to-TVL ratio, and the shrunk multiple the model actually applies.' }),
      el('table', { 'class': 'mini' },
        el('thead', null, el('tr', null,
          el('th', { text: 'Category' }), el('th', { 'class': 'num', text: 'Trading peers' }),
          el('th', { 'class': 'num', text: 'Q1 mcap / TVL' }), el('th', { 'class': 'num', text: 'Median mcap / TVL' }), el('th', { 'class': 'num', text: 'Q3 mcap / TVL' }), el('th', { 'class': 'num', text: 'Applied multiple' }))),
        el('tbody', null, catRows))
    );
  }

  function liveSection() {
    var rows = DATA.live.map(function (p) {
      return el('tr', null,
        el('td', null, el('span', { 'class': 'pname', text: p.name }), el('span', { 'class': 'pcat', text: (p.symbol || '') + (p.category ? ' - ' + p.category : '') })),
        el('td', { 'class': 'num' }, fmtUsd(p.tvl_usd)),
        el('td', { 'class': 'num' }, fmtUsd(p.mcap_usd)),
        el('td', { 'class': 'num multiple' }, fmtMult(p.tvl_multiple)));
    });
    return el('section', { 'class': 'block' },
      el('h2', { text: 'Already trading — the peer set, never ranked' }),
      el('p', { text: 'These protocols\u2019 tokens already trade, so the board shows the market\u2019s own market cap and never a model\u2019s guess. They are here because their ratios set the peer multiples above.' }),
      el('table', { 'class': 'mini' },
        el('thead', null, el('tr', null,
          el('th', { text: 'Protocol' }), el('th', { 'class': 'num', text: 'TVL' }),
          el('th', { 'class': 'num', text: 'Market cap' }), el('th', { 'class': 'num', text: 'Mcap / TVL' }))),
        el('tbody', null, rows))
    );
  }

  function render() {
    var selected = state.selected ? DATA.rows.find(function (r) { return r.slug === state.selected; }) : null;
    var rows = filtered();
    var frag = el('div', { 'class': 'wrap' },
      el('header', { 'class': 'top' },
        el('p', { 'class': 'kicker', text: 'Token Launch Radar - model ' + DATA.model_version }),
        el('h1', { text: 'Protocols with no token yet, ranked by what a launch would be worth' }),
        el('p', { 'class': 'lede' }, 'Every protocol here ', el('strong', { text: 'records no token' }), ' in the DefiLlama snapshot of ' + DATA.as_of + '. Each is priced by what comparable, already-trading protocols fetch per dollar of TVL, adjusted for its own growth and for how long it has run tokenless — and each row carries the steps to farm it before a launch, if one comes.'),
        el('div', { 'class': 'stats' },
          el('div', { 'class': 'stat' }, el('span', { 'class': 'n', text: String(DATA.board_size) + ' / ' + String(DATA.universe_size) }), el('span', { 'class': 'l', text: 'Pre-token protocols ranked' })),
          el('div', { 'class': 'stat' }, el('span', { 'class': 'n', text: String(DATA.watchlist_size) }), el('span', { 'class': 'l', text: 'On the watchlist' })),
          el('div', { 'class': 'stat' }, el('span', { 'class': 'n', text: String(DATA.early_size) }), el('span', { 'class': 'l', text: 'Early finds below the floor' })),
          el('div', { 'class': 'stat' }, el('span', { 'class': 'n', text: DATA.market_median_multiple.toFixed(3) + 'x' }), el('span', { 'class': 'l', text: 'Market median mcap / TVL' })),
          el('div', { 'class': 'stat' }, el('span', { 'class': 'n', text: fmtUsd(DATA.rows.length ? DATA.rows[0].implied_value_usd : 0) }), el('span', { 'class': 'l', text: 'Top implied value' }))
        )
      ),
      selected ? null : el('div', { 'class': 'model-strip' },
        el('div', { 'class': 'formula', text: 'implied value = TVL x peer multiple (category, shrunk) x growth factor x maturity factor x breadth factor' }),
        el('p', { text: 'No name is special-cased: one function prices every row from the snapshot\u2019s own figures, and each detail view shows its working, the value band the category\u2019s quartile peers support, and the confidence grade behind the number. Click any row for its farm plan.' })
      ),
      selected ? detail(selected) : null,
      selected ? null : controls(),
      selected ? null : el('p', { 'class': 'count-line', text: 'Showing ' + rows.length + ' of ' + DATA.board_size + ' ranked protocols' + (state.preset !== 'all' ? ' - view: ' + { watch: 'watchlist', early: 'early finds', growers: 'growing now', confident: 'grade A only' }[state.preset] : '') + (state.category !== 'all' ? ' - category: ' + state.category : '') + (state.chain !== 'all' ? ' - chain: ' + state.chain : '') + (state.watch ? ' - watchlist only' : '') }),
      selected ? null : boardTable(rows),
      methodology(),
      liveSection(),
      el('footer', null,
        el('p', { text: 'Built from the sealed DefiLlama snapshot dated ' + DATA.as_of + ' (' + DATA.board_size + ' pre-token protocols ranked, ' + DATA.live_size + ' trading peers listed). Implied values are this radar\u2019s own claims about a hypothetical launch, not make.fun\u2019s and not financial advice. A protocol may hold a token its record does not show.' }))
    );
    app.textContent = '';
    app.appendChild(frag);
    app.setAttribute('aria-busy', 'false');
  }

  function route() {
    var hash = location.hash.replace(/^#/, '');
    var detailMatch = hash.match(/^\/p\/(.+)$/);
    if (detailMatch) {
      state.selected = decodeURIComponent(detailMatch[1]);
    } else {
      state.selected = null;
      var qm = hash.match(/\?(.*)$/);
      if (qm) {
        var params = new URLSearchParams(qm[1]);
        if (params.get('cat')) state.category = params.get('cat');
        if (params.get('chain')) state.chain = params.get('chain');
        if (params.get('watch') === '1') state.watch = true;
        if (params.get('q')) state.q = params.get('q');
      }
    }
    render();
  }

  window.addEventListener('hashchange', route);
  route();
})();
