'use strict';
const { stocks, dates, benchmark } = snapshot;
const calendar = calendarModel(snapshot, activity);
const study = returnStudy(snapshot, calendar, disclosures);
const $ = (s) => document.querySelector(s);
const last = (xs) => xs.at(-1);
const ends = last(dates);
const num = (v, d = 2) =>
  v == null ? '—' : v.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
const signed = (v, n = 2) => (v == null ? '—' : (v > 0 ? '+' : '') + num(v, n));
const pct = (v) => (v == null ? '—' : signed(v) + '%');
const share = (v) => (v == null ? '—' : num(v) + '%');
const tone = (v) => (v > 0 ? 'up' : v < 0 ? 'down' : '');
const pp = (v) =>
  v == null ? '—' : v !== 0 && Math.abs(v) < 0.005 ? (v < 0 ? '−' : '+') + '&lt;0.01' : signed(v);
const day = (s, year = true) =>
  new Date(s + 'T12:00:00Z').toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: year ? 'numeric' : undefined,
    timeZone: 'UTC',
  });
const short = (s) => day(s, false);
const cr = (x) => num(x, 0);
const cash = (x) => (x == null ? '—' : '₹' + num(x));
const ratio = (x) => (x == null ? '—' : num(x, 1) + '×');
const text = (x) => x;
const returns = (prices, i) => prices.slice(i).map((x) => 100 * (x / prices[i] - 1));
const holding = (o, k) => (100 * (k === 'total' ? o.fii + o.dii : o[k])) / o.shares;
const growth = (a, b) => (b > 0 ? (a / b - 1) * 100 : null);
const stockCodes = new Set(stocks.map((s) => s.ticker));
const quarterOf = (id) => calendar.quarters.find((q) => q.id === id);
const quarterLabel = (id) => {
  const q = quarterOf(id);
  return short(q.from).split(' ')[1] + ' – ' + q.label;
};
const latest = calendar.latest.id;
const fiscalLabel = (id) => {
  const [year, month] = id.split('-').map(Number);
  return 'Q' + (month === 3 ? 4 : month / 3 - 1) + ' FY' + String(year + (month > 3 ? 1 : 0)).slice(-2);
};
const quarters = calendar.quarters.map((q) => q.id).reverse();
const periods = { '1W': 7, '1M': 1, '3M': 3, '6M': 6, '1Y': 12 };
const link = (url, txt) => `<a class="source" target="_blank" rel="noopener" href="${url}">${txt}</a>`;
const cashSource = 'https://trendlyne.com/macro-data/fii-dii/month/cash-month/';
const nseCalendar =
  'https://www.nseindia.com/companies-listing/compliance-information-compliance-calendar-main-board';
const sheet = $('#sheet');
const storageKey = 'circuit-atlas-watchlist-v1';
let watchlist = new Set();
try {
  watchlist = new Set(JSON.parse(localStorage.getItem(storageKey) || '[]').filter((t) => stockCodes.has(t)));
} catch {}
const star = (on) =>
  `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path fill="${on ? '#ffcc67' : 'none'}" d="M12 3.2l2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9L6.5 20l1.1-6.1-4.4-4.3 6.1-.9z"/></svg>`;
const query = new URLSearchParams(location.search);
let analysis = query.get('view') === 'analysis';
let stockQ = quarters.includes(query.get('quarter')) ? query.get('quarter') : quarters[0];
let studyQ = analysis && query.get('quarter') === 'all' ? 'all' : stockQ;
let horizon = study.horizons.includes(+query.get('sessions')) ? +query.get('sessions') : 21;
let grouping = Array.from($('#group').options).some((o) => o.value === query.get('by'))
  ? query.get('by')
  : 'pair';
let selected = '',
  saved = false,
  visible = [],
  period = '6M',
  start = 0;
const sorts = [
  { key: 'move_total', dir: -1 },
  { key: 'gain', dir: -1 },
];
const prepared = stocks.map((s) => {
  const latestPrice = last(s.prices);
  const { ttm, factor } = calendar.metrics(s);
  const latestTTM = ttm == null ? null : ttm / factor;
  return {
    ...s,
    latestPrice,
    latestCap: (latestPrice * s.shares) / 1e7,
    latestPE: latestTTM > 0 ? latestPrice / latestTTM : null,
  };
});
const byTicker = new Map(prepared.map((s) => [s.ticker, s]));
const quarterData = new Map(
  study.events.map((e) => [e.ticker + e.quarter, calendar.metrics(byTicker.get(e.ticker), e.quarter)])
);
function setPeriod(p) {
  period = p;
  const d = new Date(ends + 'T00:00:00Z');
  if (p === '1W') d.setUTCDate(d.getUTCDate() - 7);
  else d.setUTCMonth(d.getUTCMonth() - periods[p]);
  start = Math.max(
    0,
    dates.findLastIndex((v) => v <= d.toISOString().slice(0, 10))
  );
  for (const s of prepared) {
    s.trailingLine = returns(s.prices, start);
    s.change = last(s.trailingLine);
  }
}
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
      N > 140
        ? day(seriesDates[i], false).split(' ')[1] + ' ’' + seriesDates[i].slice(2, 4)
        : day(seriesDates[i], false);
    content += `<text x="${x(i)}" y="${h - 4}" text-anchor="${k === 0 ? 'start' : k === labels - 1 ? 'end' : 'middle'}">${txt}</text>`;
  }
  content += `<path d="${path(values)}L${R},${B} L${L},${B} Z" fill="url(#${id})"/>
 <path d="${path(bench)}" stroke-width="1.8" stroke="#8293aa" stroke-dasharray="5 4" fill="none" stroke-linejoin="round"/>
 <path d="${path(values)}" stroke-width="2.35" stroke="#1c5cdd" stroke-linejoin="round" stroke-linecap="round" fill="none"/>
 <circle cx="${R}" cy="${y(last(values))}" r="4.2" fill="#1b58db" stroke="white" stroke-width="1.5"/>
 <g visibility="hidden"><line y1="${T}" y2="${B}" stroke="#7387a1" stroke-dasharray="3 3"/><circle r="4" stroke="white" stroke-width="1.5" fill="#1b58db"/><circle r="3" fill="#65758b"/></g>`;
  host.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" role="img" aria-label="${label} ${pct(last(values))}, Nifty 50 ${pct(last(bench))}, ${day(seriesDates[0])} to ${day(last(seriesDates))}">${content}</svg><div class="tooltip" hidden></div>`;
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
function spark(v) {
  const lo = Math.min(...v),
    hi = Math.max(...v);
  const line = v
    .map((n, i) =>
      [+((i * 97) / (v.length - 1)).toFixed(1), +(27 - (24 * (n - lo)) / (hi - lo || 1)).toFixed(1)].join(',')
    )
    .join(' ');
  return `<svg class="spark ${tone(last(v))}" aria-hidden="true" width="98" height="30" viewBox="0 0 98 30"><polyline fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round" points="${line}"/></svg>`;
}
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
function saveFile(header, rows, suffix) {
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
  a.download = 'circuit-atlas-' + suffix + '.csv';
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
const mainColumns = [
  ['name', 'Company', text],
  ['move_fii', 'Δ FII', pp, true, 'Change in foreign institutional ownership, in percentage points'],
  ['move_dii', 'Δ DII', pp, true, 'Change in domestic institutional ownership, in percentage points'],
  ['move_total', 'Δ Total', pp, true, 'Δ FII + Δ DII, in percentage points. Calculated before rounding.'],
];
const optional = [
  ['price', 'Qtr close', cash, false, 'Closing price on the last trading day of the selected quarter'],
  ['cap', 'Mkt cap', cr, false, 'Quarter-end share count times quarter-end price, in ₹ crore'],
  ['pe', 'P/E', ratio, false, 'Quarter-end close divided by four quarters of basic EPS ending that quarter'],
  ['salesQoQ', 'Sales QoQ', pct, true, 'Revenue change from the preceding quarter'],
  [
    'profitQoQ',
    'PAT QoQ',
    pct,
    true,
    'Net profit change from the preceding quarter. Losses and turnarounds are labelled.',
  ],
  ['quarterReturn', 'Qtr return', pct, true, 'Closing price return over the selected ownership quarter'],
  ['eps', 'Qtr EPS', cash],
  ['deltaProfit', 'Δ PAT (₹ cr)', (v) => signed(v), true],
  ['salesGrowth', 'Sales YoY', pct, true],
  ['profitGrowth', 'PAT YoY', pct, true],
  ['revenue', 'Sales (₹ cr)', num],
  ['profit', 'PAT (₹ cr)', num],
  ['margin', 'Net margin', share],
  ['ttm', 'TTM EPS', cash],
  ['stake_fii', 'FII %', share],
  ['stake_dii', 'DII %', share],
  ['stake_total', 'FII + DII %', share],
  ['stake_mf', 'MF %', share],
  ['move_mf', 'Δ MF', pp, true],
  ['promoter', 'Promoter %', share],
  ['daily', 'Last day of qtr', pct, true],
  ['segment', 'Segment', text],
  ['latestPrice', 'Latest close', cash],
  ['latestCap', 'Latest cap (₹ cr)', cr],
  ['latestPE', 'Latest P/E', ratio],
  ['change', 'Trailing return', pct, true],
];
const defaults = optional.slice(0, 6).map((c) => c[0]);
let enabled = new Set(defaults);
const chosenKey = 'circuit-atlas-columns-v4';
try {
  const prefs = JSON.parse(localStorage.getItem(chosenKey));
  if (Array.isArray(prefs?.columns)) enabled = new Set(prefs.columns);
  if (Object.hasOwn(periods, prefs?.period)) period = prefs.period;
} catch {}
function persistColumns() {
  try {
    localStorage.setItem(chosenKey, JSON.stringify({ columns: [...enabled], period }));
  } catch {}
}
function chooseColumns() {
  show(
    'Choose columns',
    `<p class="sub">Company, Δ FII, Δ DII and Δ Total always stay visible. Figures use the selected quarter unless labelled latest or trailing.</p>
 <div class="choices">${optional.map(([k, label]) => `<label><input type="checkbox" value="${k}" ${enabled.has(k) ? 'checked' : ''}>${k === 'cap' ? 'Mkt cap (₹ cr)' : label}</label>`).join('')}</div>
 <div class="chooseduration">Trailing return to ${day(ends)} <div id="periods">${Object.keys(periods)
   .map((p) => `<button aria-pressed="${period === p}" data-period="${p}">${p}</button>`)
   .join('')}</div></div>
 <div class="choosebottom"><button id="restore">Reset defaults</button><button id="apply" class="primary">Apply</button></div>`
  );
  const selectPeriod = (p) =>
    $('#periods')
      .querySelectorAll('button')
      .forEach((b) => b.setAttribute('aria-pressed', b.dataset.period === p));
  $('#periods').onclick = (e) => {
    if (e.target.dataset.period) selectPeriod(e.target.dataset.period);
  };
  $('#restore').onclick = () => {
    $('.choices')
      .querySelectorAll('input')
      .forEach((b) => (b.checked = defaults.includes(b.value)));
    selectPeriod('6M');
  };
  $('#apply').onclick = () => {
    enabled = new Set(Array.from($('.choices').querySelectorAll(':checked'), (b) => b.value));
    setPeriod($('#periods [aria-pressed=true]').dataset.period);
    persistColumns();
    if (!columns().some((c) => c[0] === sorts[0].key)) sorts[0] = { key: 'move_total', dir: -1 };
    sheet.close();
    render();
  };
}
function columns() {
  if (!analysis)
    return [
      ...mainColumns,
      ...optional
        .filter((c) => enabled.has(c[0]))
        .map((c) => (c[0] === 'change' ? ['change', period + ' return', pct, true] : c)),
    ];
  return [
    mainColumns[0],
    ['gain', 'Return', pct, true],
    ...mainColumns.slice(1),
    ['nifty', 'Nifty 50', pct, true],
    ['excess', 'vs Nifty', pp, true, 'Stock minus benchmark return, in percentage points'],
    ...(studyQ === 'all' ? [['quarter', 'Quarter', (q) => quarterOf(q).label]] : []),
    ['available', 'Public', short, false, 'Date both filings were available, including revisions'],
    ['startDate', 'Start', short],
    ['endDate', 'End', short],
  ];
}
function updateLink() {
  const u = new URL(location.href);
  u.search = '';
  u.hash = '';
  if (analysis) {
    u.searchParams.set('view', 'analysis');
    if (studyQ !== latest) u.searchParams.set('quarter', studyQ);
    if (horizon !== 21) u.searchParams.set('sessions', horizon);
    if (grouping !== 'pair') u.searchParams.set('by', grouping);
  } else if (stockQ !== quarters[0]) u.searchParams.set('quarter', stockQ);
  history.replaceState(null, '', u);
}
function sampleRows() {
  const term = $('#search').value.toLowerCase().trim();
  const sector = $('#sector').value;
  const valid = (s) =>
    (!saved || watchlist.has(s.ticker)) &&
    (!sector || sector === s.segment) &&
    (!term || [s.name, s.ticker, s.isin, s.segment].some((v) => v.toLowerCase().includes(term)));
  const source = prepared.filter(valid);
  const ids = new Set(source.map((s) => s.ticker));
  const join = (e) => ({
    ...byTicker.get(e.ticker),
    ...quarterData.get(e.ticker + e.quarter),
    ...e,
    promoter: holding(e.ownerTo, 'promoter'),
  });
  if (!analysis) return study.events.filter((e) => e.quarter === stockQ && ids.has(e.ticker)).map(join);
  const total = source.length * (studyQ === 'all' ? quarters.length : 1);
  const rows = study
    .sample(horizon, studyQ)
    .filter((e) => ids.has(e.ticker))
    .map(join);
  const groups = study.groups(rows, grouping);
  if (!groups.some((g) => g.id === selected)) selected = '';
  renderSummary(groups, rows.length, total);
  return selected ? rows.filter((e) => study.bucket(e, grouping) === selected) : rows;
}
function bar(v, max) {
  const span = Math.min(50, (50 * Math.abs(v)) / max);
  return `<span class="bar ${tone(v)}" aria-hidden="true"><i style="left:${v < 0 ? 50 - span : 50}%;width:${span}%"></i></span>`;
}
function renderSummary(groups, n, total) {
  const max = Math.max(0.01, ...groups.map((g) => Math.abs(g.mean)));
  const focus = groups.find((g) => g.id === selected) || groups[0];
  const fraction = (count, size) => `${count}/${size} <small>${num((100 * count) / size, 0)}%</small>`;
  $('#comparison').innerHTML = groups.length
    ? `<table aria-label="Return summary"><thead><tr><th>Holding change</th><th>Cases</th><th>Avg return</th><th>Median</th><th>Positive</th><th>Beat Nifty</th><th>Avg vs Nifty</th></tr></thead>
 <tbody>${groups
   .map(
     (
       g
     ) => `<tr data-bucket="${g.id}" title="Select to filter the stock table" class="${selected === g.id ? 'picked' : ''}"><td><button aria-pressed="${selected === g.id}">${g.label}</button></td>
 <td>${g.n}</td><td class="${tone(g.mean)}"><div class="mean">${bar(g.mean, max)}<b>${pct(g.mean)}</b></div></td>
 <td class="${tone(g.median)}">${pct(g.median)}</td><td>${fraction(g.positive, g.n)}</td><td>${fraction(g.beat, g.n)}</td>
 <td class="${tone(g.excess)}">${pp(g.excess)} pp</td></tr>`
   )
   .join('')}</tbody></table>`
    : '';
  const missing = total - n;
  const note =
    missing > 0 ? ` ${missing} incomplete ${missing === 1 ? 'window was' : 'windows were'} excluded.` : '';
  const takeaway = focus
    ? `<b>${focus.label}</b> · Over ${horizon} sessions, ${focus.positive} of ${focus.n} ${studyQ==='all'?'cases':'stocks'} gained and ${focus.beat} beat the Nifty 50.`
    : 'No completed returns for this selection.';
  $('#finding').innerHTML = takeaway + note;
  $('#study').hidden = !total;
}
function headerCell([key, label, fmt, colored, title]) {
  const { key: sorted, dir } = sorts[+analysis],
    active = sorted === key;
  const hint = title || label;
  return `<th scope="col" data-col="${key}" aria-sort="${active ? (dir > 0 ? 'ascending' : 'descending') : 'none'}">
 <button title="${hint}" data-sort="${key}">${key === 'cap' ? 'Mkt cap (₹ cr)' : label}<svg width="12" height="14" viewBox="0 0 12 14" aria-hidden="true">
 ${!active || dir > 0 ? '<path d="M2.6 5.2 6 1.8l3.4 3.4"/>' : ''}${!active || dir < 0 ? '<path d="M2.6 8.8 6 12.2l3.4-3.4"/>' : ''}</svg></button></th>`;
}
function company(s) {
  const on = watchlist.has(s.ticker);
  const meta = analysis ? quarterOf(s.quarter).label : s.segment;
  return `<div class="tdname"><button class="star" aria-label="${on ? 'Remove' : 'Save'} ${s.name} ${on ? 'from' : 'to'} watchlist" aria-pressed="${on}" data-save="${s.ticker}">${star(on)}</button>
 <button class="name" data-open="${s.ticker}" title="${s.name} · ${meta}"><span class="long">${s.name}</span><span class="compact">${s.ticker}</span>
 <span class="symbol"><span class="long">${s.ticker}<span class="metaSep"> · </span></span><span class="metadata">${meta}</span></span></button></div>`;
}
function row(s, index, cols, max) {
  return `<tr data-row="${index}">${cols
    .map(([key, , fmt, colored]) => {
      const value = s[key];
      if (key === 'name') return `<td>${company(s)}</td>`;
      const shown = fmt(value);
      let content = shown;
      if (key === 'move_total') content = `<div class="total">${bar(value, max)}<b>${shown}</b></div>`;
      if (key === 'profitQoQ' && value == null)
        content =
          s.profit > 0
            ? 'Turnaround'
            : s.profit === s.prior.profit
              ? 'Flat'
              : s.profit > s.prior.profit
                ? 'Loss shrank'
                : 'Loss grew';
      if (key === 'change' || key === 'quarterReturn')
        content = `<div class="trend">${spark(key === 'change' ? s.trailingLine : s.line)}<span>${shown}</span></div>`;
      return `<td data-col="${key}" class="${colored ? tone(value) : ''}">${content}</td>`;
    })
    .join('')}</tr>`;
}
function renderRows() {
  visible = sampleRows();
  const { key, dir } = sorts[+analysis];
  visible.sort((a, b) => {
    const x = a[key],
      y = b[key];
    if (x == null || y == null) return (x == null) - (y == null);
    return (
      dir * (typeof x === 'string' ? x.localeCompare(y) : x - y) ||
      a.name.localeCompare(b.name) ||
      b.quarter.localeCompare(a.quarter)
    );
  });
  const cols = columns(),
    max = Math.max(0.01, ...visible.map((s) => Math.abs(s.move_total)));
  $('#grid thead').innerHTML = '<tr>' + cols.map(headerCell).join('') + '</tr>';
  $('#grid tbody').innerHTML = visible.map((s, i) => row(s, i, cols, max)).join('');
  $('#scroll').hidden = !visible.length;
  $('#download').disabled = !visible.length;
  $('#empty').hidden = !!visible.length;
  $('#empty').innerHTML =
    saved && !watchlist.size
      ? '<h2>Your watchlist is empty</h2><p>Use the star beside a stock to save it on this device.</p><button data-reset>Show all stocks</button>'
      : '<h2>No matching stocks</h2><p>Try a different company, segment or period.</p><button data-reset>Clear filters</button>';
  $('#count').textContent =
    visible.length +
    ' ' +
    (analysis ? (visible.length === 1 ? 'case' : 'cases') : visible.length === 1 ? 'stock' : 'stocks') +
    (analysis && selected ? ' · ' + $('#comparison [aria-pressed=true]').textContent : '');
  $('#clear').hidden = !selected;
  $('#watch').innerHTML =
    star(saved) + '<span>Watchlist' + (watchlist.size ? ' (' + watchlist.size + ')' : '') + '</span>';
  $('#watch').setAttribute('aria-pressed', saved);
}
function render() {
  $('#title').textContent = analysis ? 'Returns after disclosure' : 'Indian electronics';
  const q = analysis ? studyQ : stockQ;
  $('#asof').textContent =
    q === 'all'
      ? 'All completed comparisons'
      : (q === latest ? 'Latest quarter · ' : '') + fiscalLabel(q) + ' · ' + day(quarterOf(q).to);
  document.querySelectorAll('nav button').forEach((b) => {
    if (b.dataset.mode === (analysis ? 'analysis' : 'stocks')) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  $('#study').hidden = $('#holdSelect').hidden = !analysis;
  $('#columns').hidden = analysis;
  $('#quarter').innerHTML =
    quarters.map((q) => `<option value="${q}">${quarterLabel(q)}</option>`).join('') +
    (analysis ? '<option value="all">Both quarters</option>' : '');
  $('#quarter').value = analysis ? studyQ : stockQ;
  if (analysis) {
    if (!study.sample(horizon, studyQ).length) horizon = 21;
    $('#horizon').innerHTML = study.horizons
      .map(
        (h) =>
          `<option value="${h}" ${!study.sample(h, studyQ).length ? 'disabled' : ''}>${h} sessions</option>`
      )
      .join('');
    $('#horizon').value = horizon;
    $('#group').value = grouping;
  }
  $('#grid').setAttribute('aria-label', analysis ? 'Returns after disclosure' : 'Electronics stocks');
  $('#context').textContent = analysis
    ? 'From the first close after disclosure · Changes in pp'
    : 'Δ Total = Δ FII + Δ DII · Percentage points (pp)' +
      (['latestPrice', 'latestPE', 'latestCap', 'change'].some((k) => enabled.has(k))
        ? ' · Latest prices ' + day(ends)
        : '');
  $('#footnote').textContent = analysis
    ? 'Each case represents one stock in one quarter. These comparisons cannot establish cause and effect.'
    : 'Quarter-end values use results released later. Open a company for dates, prices and filings.';
  renderRows();
  updateLink();
}
function smallTable(label, header, rows) {
  return `<div class="wide"><table aria-label="${label}"><thead><tr>${header.map((v) => '<th>' + v + '</th>').join('')}</tr></thead><tbody>${rows.map((row) => '<tr>' + row.map((v) => '<td>' + v + '</td>').join('') + '</tr>').join('')}</tbody></table></div>`;
}
const mark = (v, fmt = pct) => `<span class="${tone(v)}">${fmt(v)}</span>`;
function historyTables(s) {
  const data = calendar.history(s),
    datesAvailable = Object.keys(data).sort();
  const reports = datesAvailable
    .map((date, i) => {
      const curr = data[date],
        prev = data[datesAvailable[i - 1]],
        info = disclosures[s.ticker][date];
      const diff = (k) => (prev ? holding(curr, k) - holding(prev, k) : null);
      const extra = !calendar.quarters.some((q) => q.from === date || q.to === date);
      return [
        link(curr.src, day(date)) + (extra ? ' *' : ''),
        day(info.announced) + (info.revised ? ' (rev.)' : ''),
        share(holding(curr, 'fii')),
        mark(diff('fii'), pp),
        share(holding(curr, 'dii')),
        mark(diff('dii'), pp),
        mark(diff('total'), pp),
      ];
    })
    .reverse();
  const portfolio = activity.funds[s.ticker];
  const months = calendar.months
    .map((m, i) => {
      const r = calendar.monthly(s, i);
      const label =
        portfolio && r.fundEnd != null ? link(portfolio.url + '?month=' + m.id, m.label) : m.label;
      return [
        label,
        cash(r.monthEnd),
        mark(r.monthlyReturn),
        mark(m.nifty),
        cr(r.fundEnd),
        mark(r.fundChange, (v) => signed(v, 0)),
      ];
    })
    .reverse();
  return `<h3>All ownership filings</h3>
 ${smallTable('Reported institutional holdings', ['As of', 'Published', 'FII', 'Δ FII', 'DII', 'Δ DII', 'Δ Total'], reports)}
 <p class="sub">Changes here use the previous report, in pp. ${datesAvailable.length > 3 ? '* Additional reports appear here only. The screener compares quarter ends.' : ''}</p>
 <h3>Monthly returns and fund holdings</h3>
 ${smallTable('Monthly returns and fund balances', ['Month', 'Close', 'Return', 'Nifty 50', 'MF shares', 'Δ MF shares'], months)}
 <p class="sub">${portfolio ? 'Linked months open the fund portfolio source. Balances depend on the funds tracked.' : 'No matched fund history.'} December runs through ${day(ends)}.</p>`;
}
function ownershipTable(s) {
  const q = calendar.quarters.find((q) => q.id === s.quarter);
  const rows = [
    ['promoter', 'Promoter'],
    ['fii', 'Foreign institutions'],
    ['dii', 'Domestic institutions'],
    ['mf', 'Of which mutual funds'],
    ['total', 'FII + DII'],
  ].map(([k, l]) => {
    const a = holding(s.ownerFrom, k),
      b = holding(s.ownerTo, k);
    return [l, share(a), share(b), mark(b - a, pp)];
  });
  const shares = growth(s.ownerTo.shares, s.ownerFrom.shares);
  return `<h3>Ownership · ${quarterLabel(s.quarter)}</h3>
 ${smallTable('Ownership change', ['Holder', link(s.ownerFrom.src, day(q.from)), link(s.ownerTo.src, day(q.to)), 'Change (pp)'], rows)}
 <p class="sub">Issued shares changed from ${cr(s.ownerFrom.shares)} to ${cr(s.ownerTo.shares)} (${pct(shares)}). A change in the share count can affect ownership percentages. ${s.ownerFrom.mfDerived || s.ownerTo.mfDerived ? 'The other categories account for all domestic shares where the fund line is absent.' : ''}</p>`;
}
function returnTable(s) {
  const rows = study.horizons.map((h) => {
    const result = s.windows[h];
    return result
      ? [
          h,
          day(result.endDate),
          cash(result.endClose),
          mark(result.gain),
          mark(result.nifty),
          mark(result.excess, pp),
        ]
      : [h, 'Pending', '—', '—', '—', '—'];
  });
  return `<h3>Returns after disclosure</h3>
 <p class="sub">Both reports were available by ${day(s.available)}${s.before.revised || s.after.revised ? ' including revisions' : ''}. Returns start at ${cash(s.startClose)} on ${day(s.startDate)}, the next trading close.</p>
 ${smallTable('Returns since publication', ['Sessions', 'End date', 'Close', 'Stock', 'Nifty 50', 'Excess (pp)'], rows)}`;
}
function detail(s) {
  const notes = {
    HBLENGINE: `September 2025 revenue and profit use the half year less the ${link(hbl, 'June quarter')}.`,
    SBCL: `Quarter-end prices and EPS use their original basis. Returns and monthly prices reflect the ${link(sbcl, '2-for-1 bonus issue')} on 24 December 2026.`,
    DATAPATTNS:
      'The company began reporting consolidated figures in September 2026. This comparison uses standalone results throughout.',
    SYRMA: 'March 2026 EPS reconciles to annual EPS less the December nine-month total.',
    NETWEB: 'March 2026 EPS reconciles to annual EPS less the December nine-month total.',
  };
  const financials = s.results
    .filter((r) => r.period <= s.quarter)
    .reverse()
    .map((r) => [
      link(r.src, day(r.period + '-01').slice(2)),
      num(r.revenue),
      num(r.profit),
      share((100 * r.profit) / r.revenue),
      num(r.eps == null ? null : r.eps * s.factor),
    ]);
  const first = analysis ? dates.indexOf(s.startDate) : s.a;
  const end = analysis ? dates.indexOf(s.endDate) : s.b;
  const stockLine = returns(s.prices, first).slice(0, end - first + 1),
    reference = returns(benchmark, first).slice(0, end - first + 1);
  const span = analysis ? horizon + ' sessions' : fiscalLabel(s.quarter);
  show(
    s.name,
    `<div class="action"><span class="symbol">NSE · ${s.ticker} · ${s.isin}</span><button id="saveDetail"></button></div>
 <p>${s.description}</p>
 <h3>${s.segment}</h3>
 <div class="px">${cash(analysis ? s.prices[end] : s.price)}<small class="${tone(last(stockLine))}">${pct(last(stockLine))} · ${span}</small></div>
 <p class="sub">${day(dates[first])} to ${day(dates[end])} · ${s.ticker} in blue · Nifty 50 ${pct(last(reference))} dashed</p>
 <div class="chart" id="detailChart"></div>
 ${analysis ? returnTable(s) + ownershipTable(s) : ownershipTable(s) + returnTable(s)}
 <h3>Quarterly financials · ${fiscalLabel(s.quarter)}</h3>
 <p class="sub">${s.basis} · ₹ crore, except EPS in ₹. Select a period for its filing.</p>
 ${smallTable('Quarterly earnings', ['Period', 'Sales', 'PAT', 'Net margin', 'EPS'], financials)}
 <p class="sub">Quarter end · ${day(s.priceDate)} · Close ${cash(s.price)} · Market cap ₹${cr(s.cap)} cr · P/E ${ratio(s.pe)}</p>
 <details><summary>Latest price and historical data</summary><p class="sub">Latest price snapshot · ${day(ends)} · Close ${cash(s.latestPrice)} · Market cap ₹${cr(s.latestCap)} cr · P/E ${ratio(s.latestPE)}</p>
 ${notes[s.ticker] ? '<p class="sub">' + notes[s.ticker] + '</p>' : ''}
 ${historyTables(s)}</details>
 <div class="detailLinks">${link('https://www.nseindia.com/get-quotes/equity?symbol=' + s.ticker, 'NSE quote')} ${link(archive + 'BhavCopy_NSE_CM_0_0_0_' + s.priceDate.replaceAll('-', '') + '_F_0000.csv.zip', 'Quarter close (ZIP)')} ${link(s.ownerTo.src, 'Quarter share counts')}</div>`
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
  const chart = $('#detailChart');
  const draw = () => plot(chart, stockLine, s.ticker, reference, dates.slice(first, end + 1));
  draw();
  const observer = new ResizeObserver(draw);
  observer.observe(chart);
  sheet.addEventListener('close', () => observer.disconnect(), { once: true });
}
function methods() {
  show(
    'Data notes',
    `<div class="facts">
 <p>36 NSE-listed companies across six electronics segments. Prices end on ${day(ends)}. The stock list is a fixed sample, which can introduce selection bias.</p>
 <h3>How holdings change</h3>
 <p>For each ${link(nseCalendar, 'quarterly filing')}, we divide institutional shares by total shares. A rise from 4% to 5% is +1 percentage point (pp). Δ Total adds the unrounded changes in FII and DII. Domestic institutions include mutual funds, so we count them once. Capital changes or reclassification can also move a stake.</p>
 <h3>Returns after disclosure</h3>
 <p>Each case compares two consecutive quarter ends. The latest completed quarter is selected by default. Choose Both quarters to pool the two observations per stock. Additional reports appear in the company details. We use the later of the two NSE broadcast dates, including revisions, and start at the following trading day’s close. Choose a group in the summary to filter the stock table.</p>
 <p>For each completed window, we divide the ending close by the starting close and subtract one. A session is one trading day. We compare the Nifty 50 price index over exactly the same dates. “Avg vs Nifty” averages each stock return less its benchmark in pp. “Positive” counts gains above zero, and “Beat Nifty” counts returns above the index. Averages give each case equal weight.</p>
 <p>Increases and decreases use the full reported precision. Small moves can reflect dilution. The same stock can appear twice, and many dates overlap. A disabled holding period has no complete observations in the selected quarter. With two quarters, group differences may reflect the market or company news. These comparisons cannot establish causation or predict returns.</p>
 <h3>Prices and financials</h3>
 <p>Quarterly ownership, sales and profit after tax (PAT) compare the selected quarter with its immediate predecessor. QoQ growth uses a positive base. Where the previous quarter had a loss, see the rupee change under Δ PAT. YoY requires the corresponding quarter last year. Unavailable comparisons are blank in exports.</p>
 <p>The quarter close is the last trading price of that quarter. Market cap multiplies this close by the shares in that quarter’s filing. P/E uses this price and four quarters of basic EPS ending in the selected quarter. The results became public later, so this is a retrospective valuation. P/E is blank for unavailable or non-positive earnings.</p>
 <p>Returns exclude dividends, fees and taxes. For Shivalik Bimetal, returns use prices adjusted for the ${link(sbcl, 'bonus issue')}. Quarter-end prices and EPS use the original share basis. Optional latest prices and trailing returns end on ${day(ends)}. The company view links to filings and ${link('https://mfscanner.com/', 'monthly fund portfolios')} where available.</p>
 <h3>Sources</h3><div class="detailLinks">${link('https://www.nseindia.com/companies-listing/corporate-filings-shareholding-pattern', 'NSE shareholding filings')} ${link('https://www.nseindia.com/all-reports', 'NSE daily reports')} ${link(marketSource, '24 Dec close (ZIP)')} ${link(masterSource, 'Share master (GZ)')}</div>
 </div>`
  );
}
function flowHistory() {
  const rows = calendar.months
    .map((m) => [
      m.label,
      ...[m.fii, m.fiiChange, m.dii, m.diiChange].map((v) => mark(v, (x) => signed(x, 1))),
      mark(m.nifty),
    ])
    .reverse();
  show(
    'Market-wide flows',
    `<p>Monthly net cash purchases across the Indian market in ₹ crore. Each change compares net activity with the preceding full month.</p>
 ${smallTable('Market-wide flows', ['Month', 'FII net', 'Δ FII', 'DII net', 'Δ DII', 'Nifty 50'], rows)}
 <p class="sub">December runs through ${day(ends)}. ${link(cashSource, 'Provisional market data')}</p>
 <button class="primary" id="flowCSV">Export flows</button>`
  );
  $('#flowCSV').onclick = () =>
    saveFile(
      [
        'Month',
        'From',
        'To',
        'FII net INR cr',
        'FII MoM INR cr',
        'DII net INR cr',
        'DII MoM INR cr',
        'Nifty 50 %',
        'Source',
      ],
      calendar.months.map((m) => [
        m.label,
        m.from,
        m.to,
        m.fii,
        m.fiiChange,
        m.dii,
        m.diiChange,
        m.nifty,
        cashSource,
      ]),
      'market-flows'
    );
}
function download() {
  const columns = [
    'Symbol',
    'Company',
    'ISIN',
    'Segment',
    'Ownership from',
    'Ownership to',
    'Prior FII %',
    'FII %',
    'FII change pp',
    'Prior DII %',
    'DII %',
    'DII change pp',
    'Combined change pp',
    'FII + DII %',
    'Prior report public',
    'New report public',
    'Both public',
    'Prior filing',
    'New filing',
  ];
  const extra = analysis
    ? [
        'Grouped by',
        'Group',
        'Trading sessions',
        'Start date',
        'End date',
        'Adjusted start close INR',
        'Adjusted end close INR',
        'Return %',
        'Nifty 50 %',
        'Excess pp',
        'Positive',
        'Beat Nifty',
      ]
    : [
        'Price date',
        'Close INR',
        'Quarter final day %',
        'Market cap INR cr',
        'TTM EPS INR',
        'Trailing PE',
        'Quarter return from',
        'Quarter return to',
        'Results period',
        'Quarter EPS INR',
        'Prior quarter sales INR cr',
        'Sales QoQ %',
        'Prior quarter PAT INR cr',
        'PAT QoQ %',
        'PAT change INR cr',
        'Basis',
        'Sales INR cr',
        'Sales YoY %',
        'PAT INR cr',
        'PAT YoY %',
        'Net margin %',
        'Promoter %',
        'Prior MF %',
        'MF %',
        'MF change pp',
        'Quarter return %',
        'Prior results filing',
        'Results filing',
      ];
  const optionalExport = analysis
    ? []
    : [
        ['latestPrice', 'Latest close INR'],
        ['latestCap', 'Latest market cap INR cr'],
        ['latestPE', 'Latest PE'],
        ['change', period + ' trailing return %'],
      ].filter(([k]) => enabled.has(k));
  if (optionalExport.length) extra.push('Latest date', ...optionalExport.map((x) => x[1]));
  const rows = visible.map((s) => {
    const q = calendar.quarters.find((q) => q.id === s.quarter);
    const prior = (k) => holding(s.ownerFrom, k);
    const extras = analysis
      ? [
          grouping,
          study.bucket(s, grouping),
          horizon,
          s.startDate,
          s.endDate,
          s.startClose,
          s.endClose,
          s.gain,
          s.nifty,
          s.excess,
          s.gain > 0,
          s.excess > 0,
        ]
      : [
          s.priceDate,
          s.price,
          s.daily,
          s.cap,
          s.ttm,
          s.pe,
          dates[s.a],
          dates[s.b],
          s.result.period,
          s.eps,
          s.prior.revenue,
          s.salesQoQ,
          s.prior.profit,
          s.profitQoQ,
          s.deltaProfit,
          s.basis,
          s.revenue,
          s.salesGrowth,
          s.profit,
          s.profitGrowth,
          s.margin,
          s.promoter,
          prior('mf'),
          s.stake_mf,
          s.move_mf,
          s.quarterReturn,
          s.prior.src,
          s.result.src,
        ];
    if (optionalExport.length) extras.push(ends, ...optionalExport.map(([k]) => s[k]));
    return [
      s.ticker,
      s.name,
      s.isin,
      s.segment,
      q.from,
      q.to,
      prior('fii'),
      s.stake_fii,
      s.move_fii,
      prior('dii'),
      s.stake_dii,
      s.move_dii,
      s.move_total,
      s.stake_total,
      s.before.announced,
      s.after.announced,
      s.available,
      s.ownerFrom.src,
      s.ownerTo.src,
      ...extras,
    ];
  });
  saveFile(
    [...columns, ...extra],
    rows,
    analysis ? 'returns-' + studyQ + '-' + horizon + '-sessions' : 'stocks-' + stockQ
  );
}
$('#sector').innerHTML =
  '<option value="">All segments</option>' +
  [...new Set(stocks.map((s) => s.segment))]
    .sort()
    .map((n) => '<option>' + n + '</option>')
    .join('');
$('#watch').onclick = () => {
  saved = !saved;
  selected = '';
  renderRows();
};
$('#method').onclick = methods;
$('#flows').onclick = flowHistory;
$('#columns').onclick = chooseColumns;
$('#download').onclick = download;
$('#search').oninput = $('#sector').onchange = () => {
  selected = '';
  renderRows();
};
$('#quarter').onchange = (e) => {
  studyQ = e.target.value;
  stockQ = studyQ === 'all' ? latest : studyQ;
  selected = '';
  render();
};
$('#horizon').onchange = (e) => {
  horizon = +e.target.value;
  render();
};
$('#group').onchange = (e) => {
  grouping = e.target.value;
  selected = '';
  render();
};
$('#clear').onclick = () => {
  selected = '';
  renderRows();
};
$('#close').onclick = () => sheet.close();
sheet.onclick = (e) => {
  if (e.target !== sheet) return;
  const { left, right, top, bottom } = sheet.getBoundingClientRect();
  if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) sheet.close();
};
document.addEventListener('click', (e) => {
  if (sheet.open) return;
  const d = e.target.closest('button')?.dataset || {};
  const bucket = e.target.closest('[data-bucket]')?.dataset.bucket;
  const tr = e.target.closest('tr[data-row]');
  if (d.mode) {
    if (d.mode === 'analysis' && !analysis) studyQ = stockQ;
    analysis = d.mode === 'analysis';
    selected = '';
    render();
    $('#scroll').scrollLeft = $('#scroll').scrollTop = 0;
  } else if (d.sort) {
    const sort = sorts[+analysis];
    sort.dir = sort.key === d.sort ? -sort.dir : ['name', 'segment'].includes(d.sort) ? 1 : -1;
    sort.key = d.sort;
    renderRows();
    $('#scroll').scrollTop = 0;
    $(`[data-sort="${sort.key}"]`).focus({ preventScroll: true });
  } else if (d.save) {
    toggle(d.save);
    $(`[data-save="${d.save}"]`)?.focus({ preventScroll: true });
  } else if ('reset' in d) {
    $('#sector').value = $('#search').value = '';
    saved = false;
    selected = '';
    render();
  } else if (bucket) {
    selected = selected === bucket ? '' : bucket;
    renderRows();
    $('#scroll').scrollTop = 0;
    $(`[data-bucket="${bucket}"] button`)?.focus({ preventScroll: true });
  } else if (tr) detail(visible[+tr.dataset.row]);
});
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !sheet.open && !e.metaKey && !e.ctrlKey && document.activeElement !== $('#search')) {
    e.preventDefault();
    $('#search').focus();
  }
});
setPeriod(period);
render();
