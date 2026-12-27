'use strict';
const { stocks, dates, benchmark } = snapshot;
const $ = (s) => document.querySelector(s);
const last = (xs) => xs[xs.length - 1];
const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const num = (x, n = 2) =>
  x == null ? '—' : x.toLocaleString('en-IN', { minimumFractionDigits: n, maximumFractionDigits: n });
const pct = (x) => (x == null ? '—' : (x > 0 ? '+' : '') + num(x) + '%');
const tone = (x) => (x > 0 ? 'up' : x < 0 ? 'down' : '');
const pp = (x) =>
  Math.abs(x) < 0.005 && x !== 0 ? (x < 0 ? '−' : '+') + '<0.01' : (x > 0 ? '+' : '') + num(x);
const day = (s, year = true) =>
  new Date(s + 'T12:00:00Z').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: year ? 'numeric' : undefined,
    timeZone: 'UTC',
  });
const ends = last(dates);
const segments = [...new Set(stocks.map((x) => x.segment))].sort();
const periods = { '1W': 7, '1M': 1, '3M': 3, '6M': 6, '1Y': 12 };
const findStock = (t) => stocks.find((x) => x.ticker === t);
const holding = (obj, key) => (100 * (key === 'total' ? obj.fii + obj.dii : obj[key])) / obj.shares;
const growth = (a, b) => (b > 0 ? (a / b - 1) * 100 : null);
const returns = (prices, i) => prices.slice(i).map((x) => 100 * (x / prices[i] - 1));
const paths = {
  'Defence electronics': 'M12 2 3.5 5.5v5Q4 18 12 22q8-4 8.5-11.5v-5z M8.5 12l2.5 2.5 5-5',
  'EMS & assembly': 'M3 20V10l6-4v5l6-4v4l5-3v12zM7 15v1m5-1v1m5-1v1M4 8V3h3v3',
  'Consumer devices': 'M3 4h18v13H3zM7 21h10m-5-4v4',
  'Computing & networks': 'M3 3h18v7H3zM3 14h18v7H3zM6 6.5h1m3 0h1m-5 11h1m3 0h1',
  'Components & design': 'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
  'Industrial systems': 'M4 4h16v16H4zM4 9h16M9 9v11M13 13h3m-3 3h3M7 6.5h1',
};
const icon = (p, size = 19, fill = 'none') =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" stroke-width="1.65" aria-hidden="true"><path d="${p}"/></svg>`;
const star = (on) =>
  icon(
    'M12 3.2l2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9L6.5 20l1.1-6.1-4.4-4.3 6.1-.9z',
    19,
    on ? '#ffc957' : 'none'
  );
const storageKey = 'circuit-atlas-watchlist-v1';
let watchlist = new Set();
try {
  watchlist = new Set(JSON.parse(localStorage.getItem(storageKey) || '[]').filter(findStock));
} catch {}
let saved = false,
  segment = '',
  mode = 'market',
  period = '1Y',
  sort = 'cap',
  direction = -1,
  visible = [],
  start = 0;
const prepared = stocks.map((s) => {
  const { prices, results, jun, sep } = s,
    cur = last(results),
    prev = results[0];
  const price = last(prices),
    cap = (price * s.shares) / 1e7;
  const ttm = results.slice(1).reduce((v, r) => v + r.eps, 0);
  const r = {
    ...s,
    price,
    cap,
    ttm,
    pe: ttm > 0 ? price / ttm : null,
    daily: growth(price, prices.at(-2)),
    revenue: cur.revenue,
    profit: cur.profit,
    margin: (100 * cur.profit) / cur.revenue,
    salesGrowth: growth(cur.revenue, prev.revenue),
    profitGrowth: growth(cur.profit, prev.profit),
  };
  for (const key of ['fii', 'dii', 'mf', 'promoter', 'total']) {
    r[key] = holding(sep, key);
    r[key + 'Change'] = r[key] - holding(jun, key);
  }
  return r;
});
function base() {
  return prepared.filter((s) => !saved || watchlist.has(s.ticker));
}
function setPeriod(p) {
  period = p;
  let d = new Date(ends + 'T00:00:00Z');
  if (p === '1W') d.setUTCDate(d.getUTCDate() - 7);
  else d.setUTCMonth(d.getUTCMonth() - periods[p]);
  start = Math.max(
    0,
    dates.findLastIndex((date) => date <= d.toISOString().slice(0, 10))
  );
  for (const s of prepared) {
    s.line = returns(s.prices, start);
    s.change = last(s.line);
  }
}
const svgNS = 'http://www.w3.org/2000/svg';
function plot(host, values, label, bench, seriesDates) {
  const w = host.clientWidth,
    h = host.clientHeight;
  if (w < 60 || !values.length) return;
  const all = [...values, ...bench, 0],
    top = Math.max(...all),
    bottom = Math.min(...all);
  const raw = Math.max((top - bottom) / 4, 0.1),
    factor = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((v) => v * factor >= raw) * factor;
  const lo = Math.floor(bottom / step) * step,
    hi = Math.max(lo + step, Math.ceil(top / step) * step);
  const L = 45,
    R = w - 9,
    T = 12,
    B = h - 29,
    N = values.length;
  const x = (i) => L + (i * (R - L)) / (N - 1),
    y = (v) => T + ((B - T) * (hi - v)) / (hi - lo);
  const path = (v) => v.map((n, i) => (i ? 'L' : 'M') + x(i).toFixed(2) + ',' + y(n).toFixed(2)).join('');
  const id = host.id + 'Fill';
  let content = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#2565e2" stop-opacity=".17"/><stop offset="1" stop-color="#2565e2" stop-opacity=".01"/></linearGradient></defs>`;
  for (let v = lo; v <= hi + step / 100; v += step) {
    content += `<line x1="${L}" y1="${y(v)}" x2="${R}" y2="${y(v)}" stroke="${Math.abs(v) < 0.0001 ? '#cad5e4' : '#e9edf4'}" stroke-dasharray="${Math.abs(v) < 0.0001 ? 'none' : '3 3'}"/><text x="${L - 9}" y="${y(v) + 4}" text-anchor="end">${+v.toFixed(2)}%</text>`;
  }
  const labels = Math.min(N, w < 480 ? 4 : 7);
  for (let k = 0; k < labels; k++) {
    const i = Math.round((k * (N - 1)) / (labels - 1));
    const txt =
      period === '1Y'
        ? day(seriesDates[i], false).split(' ')[1] + ' ’' + seriesDates[i].slice(2, 4)
        : day(seriesDates[i], false);
    content += `<text x="${x(i)}" y="${h - 4}" text-anchor="${k === 0 ? 'start' : k === labels - 1 ? 'end' : 'middle'}">${txt}</text>`;
  }
  content += `<path d="${path(values)}L${R},${B} L${L},${B} Z" fill="url(#${id})"/>
 <path d="${path(bench)}" stroke-width="1.8" stroke="#8293aa" stroke-dasharray="5 4" fill="none" stroke-linejoin="round"/>
 <path d="${path(values)}" stroke-width="2.35" stroke="#1c5cdd" stroke-linejoin="round" stroke-linecap="round" fill="none"/>
 <circle cx="${R}" cy="${y(last(values))}" r="4.2" fill="#1b58db" stroke="white" stroke-width="1.5"/>
 <g visibility="hidden"><line y1="${T}" y2="${B}" stroke="#7387a1" stroke-dasharray="3 3"/><circle r="4" stroke="white" stroke-width="1.5" fill="#1b58db"/><circle r="3" fill="#65758b"/></g>`;
  host.innerHTML = `<svg xmlns="${svgNS}" width="${w}" height="${h}" role="img" aria-label="${label} ${pct(last(values))}, Nifty 50 ${pct(last(bench))}, ${day(seriesDates[0])} to ${day(last(seriesDates))}">${content}</svg><div class="tooltip" hidden></div>`;
  const g = host.querySelector('g'),
    tip = host.querySelector('.tooltip');
  function point(i) {
    g.setAttribute('visibility', 'visible');
    g.setAttribute('transform', `translate(${x(i)},0)`);
    g.children[1].setAttribute('cy', y(values[i]));
    g.children[2].setAttribute('cy', y(bench[i]));
    tip.hidden = false;
    tip.innerHTML = `<div class="tipdate">${day(seriesDates[i])}</div><div class="pair">${label}<b>${pct(values[i])}</b></div><div class="pair">Nifty 50<b>${pct(bench[i])}</b></div>`;
    tip.style.left =
      Math.max(
        0,
        Math.min(
          w - tip.offsetWidth,
          x(i) + 12 + tip.offsetWidth > w ? x(i) - tip.offsetWidth - 12 : x(i) + 12
        )
      ) + 'px';
    tip.style.top = '2px';
  }
  let index = N - 1;
  host.tabIndex = 0;
  host.setAttribute(
    'aria-label',
    'Interactive performance chart. Use the left and right keys to inspect dates.'
  );
  const hide = () => {
    tip.hidden = true;
    g.setAttribute('visibility', 'hidden');
  };
  host.onpointermove = host.onpointerdown = (e) => {
    index = Math.max(
      0,
      Math.min(N - 1, Math.round(((e.clientX - host.getBoundingClientRect().left - L) * (N - 1)) / (R - L)))
    );
    point(index);
  };
  host.onpointerleave = host.onblur = hide;
  host.onkeydown = (e) => {
    if (e.key === 'Escape') hide();
    if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      index = Math.max(0, Math.min(N - 1, index + (e.key === 'ArrowRight' ? 1 : -1)));
      point(index);
    }
  };
}
function drawOverview() {
  const list = base(),
    chosen = list.filter((s) => !segment || s.segment === segment);
  const line = chosen.length ? chosen[0].line.map((_, i) => avg(chosen.map((s) => s.line[i]))) : [];
  const ref = returns(benchmark, start);
  const label = segment || (saved ? 'Watchlist' : 'Electronics');
  $('#title').textContent = saved ? 'My watchlist' : 'Indian electronics';
  $('#chartName').textContent = segment || (saved ? 'Watchlist performance' : 'Basket performance');
  $('#asof').textContent = 'NSE close · ' + day(ends);
  $('#duration').textContent = period + ' return';
  $('#legend').innerHTML = line.length
    ? `<div class="legendkey"><span>${segment ? 'Segment' : label} (${chosen.length})</span><b>${pct(last(line))}</b></div><div class="legendkey alt"><span>Nifty 50</span><b>${pct(last(ref))}</b></div>`
    : '';
  $('.overview').hidden = !list.length;
  if (line.length) plot($('#mainchart'), line, label, ref, dates.slice(start));
  let group = segments
    .map((name) => ({ name, items: list.filter((x) => x.segment === name) }))
    .filter((g) => g.items.length);
  group.forEach((g) => (g.ret = avg(g.items.map((s) => s.change))));
  group.sort((a, b) => b.ret - a.ret);
  const max = Math.max(...group.map((g) => Math.abs(g.ret)), 0.01);
  $('#segments').innerHTML = group
    .map(
      ({ name, items, ret }) =>
        `<button class="seg ${segment === name ? 'active' : ''}" aria-pressed="${segment === name}" data-segment="${name}" title="${segment === name ? 'Show all segments' : 'Filter by ' + name}">${icon(paths[name])}<span><span class="segment-label">${name}<small>${items.length}</small></span><span class="bar-track"><i class="${tone(ret)}" style="width:${(Math.abs(ret) / max) * 100}%"></i></span></span><span class="value ${tone(ret)}">${pct(ret)}</span></button>`
    )
    .join('');
}
function spark(v) {
  const lo = Math.min(...v),
    hi = Math.max(...v);
  const line = v
    .map((n, i) =>
      [+((i * 97) / (v.length - 1)).toFixed(1), +(27 - (24 * (n - lo)) / (hi - lo || 1)).toFixed(1)].join(
        ','
      )
    )
    .join(' ');
  return `<svg class="spark ${tone(last(v))}" aria-hidden="true" width="98" height="30" viewBox="0 0 98 30"><polyline fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round" points="${line}"/></svg>`;
}
const cash = (x) => '₹' + num(x),
  cr = (x) => num(x, 0),
  ratio = (x) => (x == null ? '—' : num(x, 1) + '×');
const common = [
  ['name', 'Company'],
  ['segment', 'Segment'],
];
function columns() {
  const change = ['change', period + ' return', pct, true];
  if (mode === 'market') {
    const prices = [
      ['price', 'Close', cash],
      ['daily', '1D', pct, true],
    ];
    const stats = [
      ['cap', 'Mkt cap (₹ cr)', cr],
      ['pe', 'P/E', ratio],
      change,
      ['line', period + ' trend'],
    ];
    return window.matchMedia('(max-width: 700px)').matches
      ? [common[0], ...prices, ...stats, common[1]]
      : [...common, ...prices, ...stats];
  }
  if (mode === 'earnings')
    return [
      common[0],
      ['revenue', 'Revenue (₹ cr)', num],
      ['salesGrowth', 'Sales YoY', pct, true],
      ['profit', 'PAT (₹ cr)', num],
      ['profitGrowth', 'PAT YoY', pct, true],
      ['margin', 'Net margin', (x) => num(x) + '%'],
      ['pe', 'P/E', ratio],
      change,
    ];
  return [
    common[0],
    ['fii', 'FII %', num],
    ['fiiChange', 'Δ FII', pp, true],
    ['dii', 'DII %', num],
    ['diiChange', 'Δ DII', pp, true],
    ['mf', 'MF %', num],
    ['mfChange', 'Δ MF', pp, true],
    ['total', 'FII + DII %', num],
    ['totalChange', 'Δ Total', pp, true],
  ];
}
function renderTable() {
  const term = $('#search').value.trim().toLowerCase();
  visible = base().filter(
    (s) =>
      (!segment || s.segment === segment) &&
      [s.name, s.ticker, s.isin, s.segment].some((x) => x.toLowerCase().includes(term))
  );
  visible.sort((a, b) => {
    const x = a[sort],
      y = b[sort];
    if (x == null || y == null) return (x == null) - (y == null);
    return direction * (typeof x === 'string' ? x.localeCompare(y) : x - y) || a.name.localeCompare(b.name);
  });
  const cols = columns();
  $('thead').innerHTML =
    '<tr>' +
    cols
      .map(([k, l]) => {
        const active = sort === k;
        const mark = icon(
          active ? (direction > 0 ? 'M5 15l7-7 7 7' : 'M5 8l7 7 7-7') : 'M6 9l6-6 6 6M6 15l6 6 6-6',
          13
        );
        return `<th scope="col" class="${k === 'segment' ? 'left' : ''}" aria-sort="${active ? (direction > 0 ? 'ascending' : 'descending') : 'none'}">${k === 'line' ? l : `<button data-sort="${k}">${l} ${mark}</button>`}</th>`;
      })
      .join('') +
    '</tr>';
  $('tbody').innerHTML = visible
    .map((s) => {
      const on = watchlist.has(s.ticker);
      return (
        `<tr data-stock="${s.ticker}">` +
        cols
          .map(([k, l, format, colored]) => {
            if (k === 'name')
              return `<td><div class="tdname"><button class="star" aria-pressed="${on}" aria-label="${on ? 'Remove' : 'Save'} ${s.name} ${on ? 'from' : 'to'} watchlist" data-save="${s.ticker}">${star(on)}</button><button class="name" data-open="${s.ticker}">${s.name}<span class="symbol">${s.ticker}</span></button></div></td>`;
            const val = k === 'line' ? spark(s.line) : format ? format(s[k]) : s[k];
            return `<td class="${colored ? tone(s[k]) : k === 'segment' ? 'left' : ''}">${val}</td>`;
          })
          .join('') +
        '</tr>'
      );
    })
    .join('');
  $('#count').textContent = visible.length + ' of ' + base().length + ' stocks';
  $('#context').textContent =
    mode === 'owners'
      ? '30 Sep 2026 · Changes since 30 Jun in percentage points · MF included in DII'
      : mode === 'earnings'
        ? 'Quarter ended 30 Sep 2026 · YoY uses Sep 2025 · P/E uses trailing EPS'
        : day(dates[start]) + ' – ' + day(ends) + ' · Adjusted price returns';
  $('#download').disabled = !visible.length;
  $('#empty').hidden = !!visible.length;
  const noSaved = saved && !watchlist.size;
  $('#empty').innerHTML = noSaved
    ? '<h2>Your watchlist is empty</h2><p>Use the star beside a company to save it on this device.</p><button data-reset>Browse all stocks</button>'
    : '<h2>No matching stocks</h2><p>Try a company name or a different segment.</p><button data-reset>Clear filters</button>';
}
function render() {
  if (!base().some((s) => s.segment === segment)) segment = '';
  $('#savedCount').textContent = watchlist.size || '';
  $('#market').toggleAttribute('aria-current', !saved);
  $('#watch').toggleAttribute('aria-current', saved);
  $(saved ? '#watch' : '#market').setAttribute('aria-current', 'page');
  $('#periods').innerHTML = Object.keys(periods)
    .map((p) => `<button data-period="${p}" aria-pressed="${period === p}">${p}</button>`)
    .join('');
  document
    .querySelectorAll('[data-mode]')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
  $('#sector').innerHTML =
    '<option value="">All segments</option>' +
    segments
      .filter((name) => base().some((s) => s.segment === name))
      .map((name) => `<option>${name}</option>`)
      .join('');
  $('#sector').value = segment;
  drawOverview();
  renderTable();
}
const link = (url, txt) => `<a class="source" target="_blank" rel="noopener" href="${url}">${txt}</a>`;
const sheet = $('#sheet');
const hbl =
  'https://nsearchives.nseindia.in/corporate/xbrl/INTEGRATED_FILING_INDAS_1507979_09082025074419_WEB.xml';
const sbcl = 'https://nsearchives.nseindia.in/corporate/SBCL_18122026140631_Intimation.pdf';
const archive = 'https://nsearchives.nseindia.in/content/cm/';
const marketSource = archive + 'BhavCopy_NSE_CM_0_0_0_20261224_F_0000.csv.zip';
const masterSource = archive + 'NSE_CM_security_24122026.csv.gz';
function show(title, html) {
  $('#sheetTitle').textContent = title;
  $('#inner').innerHTML = html;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
function detail(s) {
  const entries = [
    ['promoter', 'Promoter'],
    ['fii', 'Foreign institutions'],
    ['dii', 'Domestic institutions'],
    ['mf', 'Of which mutual funds'],
    ['total', 'FII + DII'],
  ];
  const notes = {
    HBLENGINE: `September 2025 revenue and profit use the half year less the ${link(hbl, 'June quarter')}.`,
    SBCL: `Prior prices and EPS reflect the ${link(sbcl, '2-for-1 bonus issue')} on 24 December 2026.`,
    DATAPATTNS:
      'The company began reporting consolidated figures in September 2026. This comparison keeps all periods standalone.',
    SYRMA: 'March 2026 EPS reconciles to annual EPS less the December nine-month total.',
    NETWEB: 'March 2026 EPS reconciles to annual EPS less the December nine-month total.',
  };
  const change = 100 * (s.sep.shares / s.jun.shares - 1);
  show(
    s.name,
    `<div class="action"><span class="symbol">NSE · ${s.ticker} &nbsp; / &nbsp; ${s.isin}</span><button id="saveDetail"></button></div>
 <p>${s.description}</p>
 <h3>${s.segment}</h3>
 <div class="px">${cash(s.price)} <small class="${tone(s.change)}">${pct(s.change)} · ${period}</small></div>
 <p class="sub">Market cap ₹${cr(s.cap)} cr &nbsp; · &nbsp; Trailing P/E ${ratio(s.pe)} &nbsp; · &nbsp; ${day(ends)}</p>
 <div class="chart" id="detailChart"></div>
 <p class="sub">${s.ticker} in blue · Nifty 50 dashed · ${day(dates[start])} to ${day(ends)}</p>
 <h3>Quarterly financials</h3><p class="sub">${s.basis} · ₹ crore, except EPS in ₹ · Select a period to open its NSE filing.</p>
 <div class="wide"><table aria-label="Quarterly earnings"><thead><tr><th>Period</th><th>Revenue</th><th>PAT</th><th>Net margin</th><th>EPS</th></tr></thead><tbody>
 ${[...s.results]
   .reverse()
   .map(
     (r) =>
       `<tr><td>${link(r.src, day(r.period + '-01').slice(2))}</td><td>${num(r.revenue)}</td><td>${num(r.profit)}</td><td>${num((100 * r.profit) / r.revenue)}%</td><td>${num(r.eps)}</td></tr>`
   )
   .join('')}</tbody></table></div>
 ${notes[s.ticker] ? `<p class="sub">${notes[s.ticker]}</p>` : ''}
 <h3>Ownership</h3><div class="wide"><table aria-label="Shareholding changes"><thead><tr><th>Holder</th><th>${link(s.jun.src, 'Jun 2026')}</th><th>${link(s.sep.src, 'Sep 2026')}</th><th>Change (pp)</th></tr></thead><tbody>
 ${entries.map(([key, label]) => `<tr><td>${label}</td><td>${num(holding(s.jun, key))}%</td><td>${num(s[key])}%</td><td class="${tone(s[key + 'Change'])}">${pp(s[key + 'Change'])}</td></tr>`).join('')}</tbody></table></div>
 <p class="sub">Issued shares ${num(s.jun.shares, 0)} in June and ${num(s.sep.shares, 0)} in September (${pct(change)}). Changes in percentages can reflect new issues or reclassifications. ${s.jun.mfDerived || s.sep.mfDerived ? 'An omitted mutual fund line is treated as zero where other categories fully reconcile the domestic total.' : ''}</p>
 <div class="detailLinks">${link('https://www.nseindia.com/get-quotes/equity?symbol=' + s.ticker, 'NSE quote')} ${link(marketSource, 'Closing prices (ZIP)')} ${link(masterSource, 'Share counts (GZ)')}</div>`
  );
  const btn = $('#saveDetail');
  function savedLabel() {
    const on = watchlist.has(s.ticker);
    btn.innerHTML = star(on) + (on ? 'Saved' : 'Save stock');
    btn.setAttribute('aria-pressed', on);
  }
  btn.onclick = () => {
    toggle(s.ticker);
    savedLabel();
  };
  savedLabel();
  plot($('#detailChart'), s.line, s.ticker, returns(benchmark, start), dates.slice(start));
}
function methods() {
  show(
    'Methodology',
    `<div class="facts">
 <p>Circuit Atlas tracks 36 NSE-listed companies across six parts of India’s electronics industry. Each company has one primary segment. Some also make appliances, cables, batteries or other products.</p>
 <h3>How the chart works</h3><p>Each company starts with equal weight on the selected start date. The chart shows the average gain or loss since then, with the Nifty 50 price index for context. It uses closing prices and excludes dividends, costs and taxes. The basket is a fixed list selected today, so past performance can reflect selection bias.</p>
 <h3>Dates and adjustments</h3><p>The last close is ${day(ends)}. If a start date was a market holiday, we use the preceding session. Shivalik Bimetal’s earlier prices and EPS are divided by three for its ${link(sbcl, 'bonus issue')}. We use reported prices for the other companies.</p>
 <h3>Financials</h3><p>Market capitalisation uses the closing price and issued shares. P/E divides price by the sum of the last four published quarterly basic earnings per share through September 2026. A dash in the P/E column means earnings were zero or negative. Exceptional items remain in earnings.</p>
 <p>Sales and profit compare the September 2026 and September 2025 quarters. PAT is total profit after tax. Net margin divides PAT by revenue from operations. Growth with a non-positive base is omitted. Each company view shows the reporting basis and source filings.</p>
 <h3>Ownership</h3><p>FII covers the foreign institutional category in company filings. DII includes mutual funds, insurers and other domestic institutions. The combined share is FII plus DII. Changes compare 30 June and 30 September 2026 in percentage points. A rising stake alone cannot establish open-market purchases.</p>
 <h3>Using the screener</h3><p>Select a segment to filter the basket and table. Search narrows the table only. Exports include every metric for visible stocks, in the current sort order. Stars save a watchlist in this browser.</p>
 <h3>Primary sources</h3><div class="detailLinks">${link('https://www.nseindia.com/all-reports', 'NSE daily reports')} ${link(marketSource, '24 Dec close (ZIP)')} ${link(masterSource, 'Share master (GZ)')} ${link('https://www.nseindia.com/companies-listing/corporate-filings-shareholding-pattern', 'Shareholding filings')}</div></div>`
  );
}
function download() {
  const header = [
    'Symbol',
    'Company',
    'ISIN',
    'Segment',
    'Price date',
    'Close INR',
    'Day %',
    'Market cap INR cr',
    'TTM EPS INR',
    'Trailing PE',
    'Return from',
    period + ' return %',
    'Basis',
    'Sep 2026 revenue INR cr',
    'Sales YoY %',
    'Sep 2026 PAT INR cr',
    'PAT YoY %',
    'Net margin %',
    'Jun FII %',
    'Sep FII %',
    'FII change pp',
    'Jun DII %',
    'Sep DII %',
    'DII change pp',
    'Jun MF %',
    'Sep MF %',
    'MF change pp',
    'Sep FII + DII %',
    'Combined change pp',
    'Jun filing',
    'Sep filing',
    'Results filing',
  ];
  const rows = visible.map((s) => [
    s.ticker,
    s.name,
    s.isin,
    s.segment,
    ends,
    s.price,
    s.daily,
    s.cap,
    s.ttm,
    s.pe,
    dates[start],
    s.change,
    s.basis,
    s.revenue,
    s.salesGrowth,
    s.profit,
    s.profitGrowth,
    s.margin,
    holding(s.jun, 'fii'),
    s.fii,
    s.fiiChange,
    holding(s.jun, 'dii'),
    s.dii,
    s.diiChange,
    holding(s.jun, 'mf'),
    s.mf,
    s.mfChange,
    s.total,
    s.totalChange,
    s.jun.src,
    s.sep.src,
    last(s.results).src,
  ]);
  const csv = [header, ...rows]
    .map((r) =>
      r
        .map((x) =>
          typeof x === 'number' ? x.toFixed(4) : '"' + String(x ?? '').replaceAll('"', '""') + '"'
        )
        .join(',')
    )
    .join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
  a.download = 'circuit-atlas-' + ends + '-' + period + '.csv';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function toggle(t) {
  watchlist.has(t) ? watchlist.delete(t) : watchlist.add(t);
  try {
    localStorage.setItem(storageKey, JSON.stringify([...watchlist]));
  } catch {}
  render();
}
function reset(w) {
  saved = w;
  segment = '';
  $('#search').value = '';
  render();
}
$('#market').onclick = () => reset(false);
$('#watch').onclick = () => reset(true);
$('#method').onclick = $('#about').onclick = methods;
$('#download').onclick = download;
$('#search').oninput = renderTable;
$('#sector').onchange = (e) => {
  segment = e.target.value;
  render();
};
$('#close').onclick = () => sheet.close();
sheet.onclick = (e) => {
  if (e.target !== sheet) return;
  const { left, right, top, bottom } = sheet.getBoundingClientRect();
  if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) sheet.close();
};
document.addEventListener('click', (e) => {
  if (sheet.open) return;
  const b = e.target.closest('button');
  const d = b?.dataset || {};
  if (d.period) {
    setPeriod(d.period);
    render();
    $(`[data-period="${period}"]`).focus({ preventScroll: true });
  } else if (d.mode) {
    mode = d.mode;
    sort = { market: 'cap', earnings: 'revenue', owners: 'totalChange' }[mode];
    direction = -1;
    render();
    $('#scroll').scrollLeft = 0;
  } else if (d.segment) {
    segment = d.segment === segment ? '' : d.segment;
    render();
  } else if (d.sort) {
    direction = sort === d.sort ? -direction : ['name', 'segment'].includes(d.sort) ? 1 : -1;
    sort = d.sort;
    renderTable();
    $(`[data-sort="${sort}"]`).focus({ preventScroll: true });
  } else if (d.save) {
    toggle(d.save);
    $(`[data-save="${d.save}"]`)?.focus({ preventScroll: true });
  } else if ('reset' in d) reset(saved && watchlist.size > 0);
  else {
    const tr = e.target.closest('tr[data-stock]');
    if (tr) detail(prepared.find((s) => s.ticker === tr.dataset.stock));
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !sheet.open && !e.metaKey && !e.ctrlKey && document.activeElement !== $('#search')) {
    e.preventDefault();
    $('#search').focus();
  }
});
setPeriod(period);
render();
let previousWidth = document.documentElement.clientWidth;
window.addEventListener('resize', () => {
  if (previousWidth === document.documentElement.clientWidth) return;
  previousWidth = document.documentElement.clientWidth;
  drawOverview();
  renderTable();
  if (sheet.open && $('#detailChart'))
    detail(prepared.find((s) => s.name === $('#sheetTitle').textContent));
});
