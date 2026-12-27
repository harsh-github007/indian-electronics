'use strict';

// The two inputs can be published in reverse order when the earlier one is
// corrected. No window begins until both specific versions are available.
function returnStudy(snapshot, calendar, disclosures) {
  const { dates, stocks, benchmark } = snapshot;
  const horizons = [5, 21, 42, 63];
  const events = stocks.flatMap((s) =>
    calendar.quarters.map((q, i) => {
      const before = disclosures[s.ticker][q.from];
      const after = disclosures[s.ticker][q.to];
      const available = [before.announced, after.announced].sort()[1];
      const start = dates.findIndex((d) => d > available);
      const stake = calendar.quarterly(s, i);
      const combined = stake.move_fii + stake.move_dii;
      const windows = {};
      for (const h of horizons) {
        const end = start + h;
        if (start < 0 || !dates[end]) continue;
        const gain = 100 * (s.prices[end] / s.prices[start] - 1);
        const nifty = 100 * (benchmark[end] / benchmark[start] - 1);
        windows[h] = { endDate: dates[end], endClose: s.prices[end], gain, nifty, excess: gain - nifty };
      }
      return {
        ...stake,
        move_total: combined,
        ticker: s.ticker,
        quarter: q.id,
        before,
        after,
        available,
        startDate: dates[start] ?? null,
        startClose: s.prices[start] ?? null,
        windows,
      };
    })
  );
  const definitions = {
    pair: [
      ['bothUp', 'Both rose'],
      ['fiiUp', 'FII rose, DII fell'],
      ['diiUp', 'FII fell, DII rose'],
      ['bothDown', 'Both fell'],
      ['flat', 'One or both flat'],
    ],
    move_total: [
      ['up', 'Combined rose'],
      ['down', 'Combined fell'],
      ['flat', 'Combined flat'],
    ],
    move_fii: [
      ['up', 'FII rose'],
      ['down', 'FII fell'],
      ['flat', 'FII flat'],
    ],
    move_dii: [
      ['up', 'DII rose'],
      ['down', 'DII fell'],
      ['flat', 'DII flat'],
    ],
  };
  function bucket(event, key) {
    if (key !== 'pair') return event[key] > 0 ? 'up' : event[key] < 0 ? 'down' : 'flat';
    const { move_fii: f, move_dii: d } = event;
    if (!f || !d) return 'flat';
    if (f > 0) return d > 0 ? 'bothUp' : 'fiiUp';
    return d > 0 ? 'diiUp' : 'bothDown';
  }
  function groups(rows, key) {
    return definitions[key]
      .map(([id, label]) => {
        const subset = rows.filter((e) => bucket(e, key) === id);
        const n = subset.length;
        if (!n) return null;
        const values = subset.map((e) => e.gain).sort((a, b) => a - b);
        const mean = (k) => subset.reduce((t, e) => t + e[k], 0) / n;
        return {
          id,
          label,
          n,
          mean: mean('gain'),
          median: (values[Math.floor(n / 2)] + values[Math.floor((n - 1) / 2)]) / 2,
          excess: mean('excess'),
          positive: values.filter((v) => v > 0).length,
          beat: subset.filter((e) => e.excess > 0).length,
        };
      })
      .filter(Boolean);
  }
  function sample(horizon, quarter = calendar.latest.id) {
    return events
      .filter((e) => (quarter === 'all' || e.quarter === quarter) && e.windows[horizon])
      .map((e) => ({ ...e, ...e.windows[horizon] }));
  }
  return { events, horizons, sample, groups, bucket };
}
if (typeof module !== 'undefined') module.exports = returnStudy;
