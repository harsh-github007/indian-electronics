const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const read = (name) => readFileSync(path.join(__dirname, 'docs', name), 'utf8');
const raw = read('snapshot.js').trim();
const { dates, stocks, benchmark } = JSON.parse(raw.replace(/^const snapshot = /, '').replace(/;$/, ''));
assert.equal(dates[0], '2025-12-24');
assert.equal(dates.at(-1), '2026-12-24');
assert.equal(dates.length, 248);
assert.ok(dates.every((d, i) => !i || d > dates[i - 1]));
assert.equal(stocks.length, 36);
assert.equal(new Set(stocks.map((s) => s.isin)).size, stocks.length);
assert.equal(new Set(stocks.map((s) => s.ticker)).size, stocks.length);
assert.equal(new Set(stocks.map((s) => s.segment)).size, 6);
const prices = (v) => {
  assert.equal(v.length, dates.length);
  assert.ok(v.every((x, i) => Number.isFinite(x) && x > 0 && (!i || Math.abs(x / v[i - 1] - 1) < 0.21)));
};
prices(benchmark);
for (const s of stocks) {
  prices(s.prices);
  assert.match(s.isin, /^INE[A-Z0-9]{9}$/);
  assert.ok(Number.isInteger(s.shares) && s.shares > 0);
  assert.deepEqual(
    s.results.map((r) => r.period),
    ['2025-09', '2025-12', '2026-03', '2026-06', '2026-09']
  );
  for (const [i, r] of s.results.entries()) {
    assert.ok(r.revenue > 0 && Number.isFinite(r.profit));
    assert.ok(Number.isFinite(r.eps) || (s.ticker === 'HBLENGINE' && i === 0 && r.eps === null));
  }
  for (const r of [s.jun, s.sep]) {
    assert.ok(r.shares > 0);
    assert.ok([r.mf, r.dii, r.fii, r.promoter].every((v) => Number.isInteger(v) && v >= 0));
    assert.ok(r.mf <= r.dii && r.fii + r.dii + r.promoter <= r.shares);
  }
  for (const r of [...s.results, s.jun, s.sep]) {
    assert.match(r.src, /^https:\/\/nsearchives\.nseindia\.(in|com)\/corporate\/xbrl\/\w+\.xml$/);
  }
}
for (const name of ['app.js', 'styles.css', 'snapshot.js', 'mark.svg']) {
  assert.ok(read('index.html').includes('./' + name));
  assert.ok(read(name).length > 0);
}
console.log('Verified 36 stocks, 248 sessions, 180 financial periods and 72 ownership records.');

const activity = JSON.parse(
  read('activity.js')
    .trim()
    .replace(/^const activity = /, '')
    .replace(/;$/, '')
);
const calendar = require('./docs/calendar.js')({ stocks, dates, benchmark }, activity);
const near = (v, expected) => assert.ok(Math.abs(v - expected) < 1e-6);
assert.equal(calendar.months.length, 12);
assert.equal(calendar.months[0].from, '2025-12-31');
assert.equal(calendar.months[10].to, '2026-11-30');
assert.equal(calendar.months[11].to, '2026-12-24');
assert.equal(calendar.months[11].fiiChange, null);
assert.equal(calendar.months[11].diiChange, null);
near(calendar.months[10].fiiChange, 181045.9);
near(calendar.months[10].diiChange, -119979.8);
assert.equal(stocks.filter((s) => calendar.monthly(s, 10).fundChange !== null).length, 33);
assert.equal(
  calendar.monthly(
    stocks.find((s) => s.ticker === 'DIXON'),
    10
  ).fundChange,
  577595
);
assert.equal(Object.values(activity.owners).flatMap((r) => Object.values(r)).length, 45);
for (const s of stocks) {
  for (const [d, r] of Object.entries(activity.owners[s.ticker])) {
    assert.match(d, /^2026-\d\d-\d\d$/);
    assert.ok(r.shares > 0 && r.mf <= r.dii && r.promoter + r.fii + r.dii <= r.shares);
    assert.match(r.src, /^https:\/\/nsearchives\.nseindia\.(in|com)\/corporate\/xbrl\/\w+\.xml$/);
  }
  for (const [i, m] of calendar.months.entries()) {
    const v = calendar.monthly(s, i);
    assert.ok(m.from < m.to && m.id === m.to.slice(0, 7));
    near(v.monthlyReturn, 100 * (s.prices[dates.indexOf(m.to)] / s.prices[dates.indexOf(m.from)] - 1));
    if (i === 11 || i === 0) {
      assert.equal(v.returnDelta, null);
      assert.equal(v.fundChange, null);
    }
    if (v.fundChange !== null) assert.equal(v.fundChange, v.fundEnd - v.fundStart);
  }
  for (const i of [0, 1]) {
    const v = calendar.quarterly(s, i);
    near(v.move_total, v.move_fii + v.move_dii);
    assert.ok(Number.isFinite(v.quarterReturn));
  }
}
for (const f of ['activity.js', 'calendar.js']) assert.ok(read('index.html').includes('./' + f));
console.log(
  'Verified 432 monthly returns, 72 quarterly comparisons, 45 further filings and 33 November fund changes.'
);

const disclosures = JSON.parse(read('disclosures.js').split('const disclosures = ')[1].trim().slice(0, -1));
const study = require('./docs/analysis.js')({ stocks, dates, benchmark }, calendar, disclosures);
const allFilings = Object.values(disclosures).flatMap((r) => Object.values(r));
assert.equal(allFilings.length, 117);
assert.equal(allFilings.filter((x) => x.revised).length, 6);
for (const s of stocks) {
  const history = calendar.history(s);
  assert.deepEqual(Object.keys(disclosures[s.ticker]).sort(), Object.keys(history).sort());
  for (const [date, owner] of Object.entries(history)) {
    const pub = disclosures[s.ticker][date].announced;
    assert.ok(pub >= date && pub <= dates.at(-1));
    const [, dd, mm, yyyy] = owner.src.match(/SHP_\d+_(\d\d)(\d\d)(\d{4})/);
    assert.ok(yyyy + '-' + mm + '-' + dd <= pub);
  }
}
assert.equal(study.events.length, 72);
assert.equal(new Set(study.events.map((e) => e.ticker + e.quarter)).size, 72);
assert.deepEqual(
  study.horizons.map((h) => study.sample(h, 'all').length),
  [72, 72, 72, 36]
);
assert.equal(study.sample(63, '2026-09').length, 0);
let verified = 0;
for (const e of study.events) {
  const s = stocks.find((s) => s.ticker === e.ticker);
  const i = dates.indexOf(e.startDate);
  const q = calendar.quarters.find((q) => q.id === e.quarter);
  const [a, b] = [q.from, q.to].map((date) => calendar.history(s)[date]);
  const announced = [q.from, q.to].map((date) => disclosures[s.ticker][date].announced);
  assert.ok(announced.every((d) => d < e.startDate) && announced.some((d) => d >= dates[i - 1]));
  near(e.startClose, s.prices[i]);
  for (const k of ['fii', 'dii']) near(e['move_' + k], 100 * (b[k] / b.shares - a[k] / a.shares));
  near(e.move_total, 100 * ((b.fii + b.dii) / b.shares - (a.fii + a.dii) / a.shares));
  for (const h of study.horizons) {
    const w = e.windows[h];
    if (i + h >= dates.length) {
      assert.equal(w, undefined);
      continue;
    }
    assert.equal(w.endDate, dates[i + h]);
    near(w.endClose, s.prices[i + h]);
    near(w.gain, (100 * (w.endClose - e.startClose)) / e.startClose);
    near(w.nifty, (100 * (benchmark[i + h] - benchmark[i])) / benchmark[i]);
    near(w.excess, w.gain - w.nifty);
    verified++;
  }
}
assert.equal(verified, 252);
const blue = study.sample(21, '2026-06').find((s) => s.ticker === 'BLUESTARCO');
assert.ok(blue.before.announced > blue.after.announced);
assert.equal(blue.available, '2026-09-11');
assert.equal(blue.startDate, '2026-09-15');
const dixon = study.sample(21, '2026-09').find((s) => s.ticker === 'DIXON');
assert.equal(dixon.startDate, '2026-10-14');
assert.equal(dixon.endDate, '2026-11-13');
near(dixon.gain, 100 * (12798 / 12820 - 1));
for (const h of study.horizons)
  for (const q of ['2026-06', '2026-09', 'all']) {
    const sample = study.sample(h, q);
    for (const key of ['pair', 'move_fii', 'move_dii', 'move_total']) {
      const groups = study.groups(sample, key);
      assert.equal(
        groups.reduce((sum, g) => sum + g.n, 0),
        sample.length
      );
      assert.equal(
        groups.reduce((sum, g) => sum + g.beat, 0),
        sample.filter((e) => e.gain > e.nifty).length
      );
      assert.equal(
        groups.reduce((sum, g) => sum + g.positive, 0),
        sample.filter((e) => e.gain > 0).length
      );
      near(
        groups.reduce((sum, g) => sum + g.mean * g.n, 0),
        sample.reduce((sum, e) => sum + e.gain, 0)
      );
    }
  }
const both = study.groups(study.sample(21, 'all'), 'pair').find((g) => g.id === 'bothUp');
assert.deepEqual([both.n, both.positive, both.beat], [15, 8, 6]);
near(both.mean, 0.979397832);
near(both.median, 2.168466129);
near(both.excess, -3.395452914);
const net = study.groups(study.sample(21, 'all'), 'move_total').find((g) => g.id === 'up');
assert.deepEqual([net.n, net.positive, net.beat], [40, 20, 11]);
near(net.mean, -0.214961138);
for (const f of ['analysis.js', 'disclosures.js']) assert.ok(read('index.html').includes('./' + f));
console.log('Verified all 117 disclosure dates, 72 cases, 252 forward windows and four grouping methods.');

assert.equal(calendar.latest.id, '2026-09');
assert.deepEqual(
  study.horizons.map((h) => study.sample(h).length),
  [36, 36, 36, 0]
);
const current = study.sample(21);
assert.ok(current.every((e) => e.quarter === '2026-09'));
assert.equal(new Set(current.map((e) => e.ticker)).size, 36);
const up = study.groups(current, 'pair').find((g) => g.id === 'bothUp');
assert.deepEqual([up.n, up.positive, up.beat], [6, 3, 1]);
near(up.mean, 0.2701651207);
near(up.median, 2.88212086);
const rising = study.groups(current, 'move_total').find((g) => g.id === 'up');
assert.deepEqual([rising.n, rising.positive, rising.beat], [22, 11, 2]);
near(rising.mean, -2.0139295);
for (const s of stocks) {
  for (const [index, q] of calendar.quarters.entries()) {
    const v = calendar.metrics(s, q.id),
      ownership = calendar.quarterly(s, index);
    assert.equal(v.priceDate, q.to);
    assert.equal(v.result.period, q.id);
    assert.equal(v.prior.period, q.from.slice(0, 7));
    assert.equal(v.revenue, s.results[index + 3].revenue);
    assert.equal(v.profit, s.results[index + 3].profit);
    near(v.salesQoQ, 100 * (v.revenue / v.prior.revenue - 1));
    if (v.prior.profit > 0) near(v.profitQoQ, 100 * (v.profit / v.prior.profit - 1));
    else assert.equal(v.profitQoQ, null);
    near(v.deltaProfit, v.profit - v.prior.profit);
    near(v.line.at(-1), ownership.quarterReturn);
    const price = s.prices[dates.indexOf(q.to)] * (s.ticker === 'SBCL' ? 3 : 1);
    assert.ok(Math.abs(price - v.price) < 0.0001);
    near(v.cap, (v.price * ownership.ownerTo.shares) / 1e7);
    if (s.ticker === 'HBLENGINE' && !index) assert.equal(v.ttm, null);
    else {
      const eps = s.results.slice(index, index + 4).map((r) => r.eps * (s.ticker === 'SBCL' ? 3 : 1));
      assert.ok(Math.abs(v.ttm - eps.reduce((x, y) => x + y, 0)) < 0.0001);
    }
    if (v.ttm > 0) near(v.pe, v.price / v.ttm);
    else assert.equal(v.pe, null);
  }
  assert.equal(calendar.metrics(s).priceDate, '2026-09-30');
}
const noSept = structuredClone(stocks);
noSept[0].results.pop();
assert.equal(
  require('./docs/calendar.js')({ stocks: noSept, dates, benchmark }, activity).latest.id,
  '2026-06'
);
console.log(
  'Verified default quarter, 36 unique latest comparisons and period-specific metrics in both quarters.'
);
