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
