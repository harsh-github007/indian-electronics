'use strict';

// The last exchange session can precede a calendar month-end. Returns use
// adjacent trading closes. Ownership percentages use each filing's own capital.
function calendarModel(snapshot, activity) {
  const { dates, benchmark } = snapshot;
  const monthEnds = new Map(dates.map((d, i) => [d.slice(0, 7), i]));
  const keys = [...monthEnds.keys()];
  const priceReturn = (xs, a, b) => (xs[b] / xs[a] - 1) * 100;
  const diff = (a, b) => (a == null || b == null ? null : a - b);
  const months = keys.slice(1).map((id, i) => {
    const a = monthEnds.get(keys[i]),
      b = monthEnds.get(id);
    const current = activity.flows[i + 1],
      prior = activity.flows[i];
    const partial = id === '2026-12';
    return {
      id,
      a,
      b,
      from: dates[a],
      to: dates[b],
      label: current.month + (partial ? ' MTD' : ''),
      partial,
      fii: current.fii,
      dii: current.dii,
      fiiChange: partial ? null : diff(current.fii, prior.fii),
      diiChange: partial ? null : diff(current.dii, prior.dii),
      nifty: priceReturn(benchmark, a, b),
    };
  });
  function monthly(s, i) {
    const m = months[i],
      prev = months[i - 1],
      qty = activity.funds[s.ticker]?.balances;
    const begin = qty?.[m.from.slice(0, 7)] ?? null;
    const end = qty?.[m.id] ?? null;
    const monthlyReturn = priceReturn(s.prices, m.a, m.b);
    const priorReturn = prev ? priceReturn(s.prices, prev.a, prev.b) : null;
    return {
      monthStart: s.prices[m.a],
      monthEnd: s.prices[m.b],
      monthlyReturn,
      priorReturn,
      returnDelta: m.partial ? null : diff(monthlyReturn, priorReturn),
      excess: monthlyReturn - m.nifty,
      fundStart: begin,
      fundEnd: end,
      fundChange: diff(end, begin),
      fundRate: begin > 0 && end != null ? (end / begin - 1) * 100 : null,
    };
  }

  const quarters = [
    { id: '2026-06', from: '2026-03-31', to: '2026-06-30', label: 'Jun 2026' },
    { id: '2026-09', from: '2026-06-30', to: '2026-09-30', label: 'Sep 2026' },
  ];
  const history = (s) => ({ ...activity.owners[s.ticker], '2026-06-30': s.jun, '2026-09-30': s.sep });
  function quarterly(s, i) {
    const q = quarters[i],
      data = history(s),
      prev = data[q.from],
      cur = data[q.to];
    const a = monthEnds.get(q.from.slice(0, 7)),
      b = monthEnds.get(q.id);
    const changes = { ownerFrom: prev, ownerTo: cur, quarterReturn: priceReturn(s.prices, a, b) };
    for (const k of ['fii', 'dii', 'mf', 'total']) {
      const shares = (o) => (k === 'total' ? o.fii + o.dii : o[k]);
      changes['stake_' + k] = (100 * shares(cur)) / cur.shares;
      changes['move_' + k] = changes['stake_' + k] - (100 * shares(prev)) / prev.shares;
    }
    return changes;
  }
  return { months, quarters, monthly, quarterly, history };
}

if (typeof module !== 'undefined') module.exports = calendarModel;
