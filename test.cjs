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
  assert.deepEqual(s.results.map((r) => r.period), ['2025-09', '2025-12', '2026-03', '2026-06', '2026-09']);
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
