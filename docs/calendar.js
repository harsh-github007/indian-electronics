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

  const history = (s) => ({ ...activity.owners[s.ticker], '2026-06-30': s.jun, '2026-09-30': s.sep });
  // Keep event-driven disclosures separate from regular quarter-end snapshots.
  // A new quarter becomes the default only after the whole sample can be compared.
  const datesByStock = snapshot.stocks.map(history);
  const quarters = [];
  for (const to of Object.keys(datesByStock[0]).sort()) {
    if (!/-(03-31|06-30|09-30|12-31)$/.test(to) || to > dates.at(-1)) continue;
    const id = to.slice(0, 7);
    const [y, m] = id.split('-').map(Number);
    const from = new Date(Date.UTC(y, m - 3, 0)).toISOString().slice(0, 10);
    if (!monthEnds.has(id) || !monthEnds.has(from.slice(0, 7))) continue;
    if (
      !snapshot.stocks.every(
        (s, i) =>
          datesByStock[i][to] &&
          datesByStock[i][from] &&
          [id, from.slice(0, 7)].every((k) => s.results.some((r) => r.period === k))
      )
    )
      continue;
    const label = new Date(to + 'T12:00:00Z')
      .toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })
      .replace('Sept ', 'Sep ');
    quarters.push({ id, from, to, label });
  }
  if (!quarters.length) throw new Error('No complete ownership and results comparison.');
  const latest = quarters.at(-1);
  const growth = (a, b) => (b > 0 ? 100 * (a / b - 1) : null);
  function metrics(s, id = latest.id) {
    const q = quarters.find((item) => item.id === id);
    const index = s.results.findIndex((r) => r.period === id);
    const result = s.results[index],
      prior = s.results.find((r) => r.period === q.from.slice(0, 7));
    const yearAgo = s.results.find((r) => r.period === String(Number(id.slice(0, 4)) - 1) + id.slice(4));
    const a = monthEnds.get(q.from.slice(0, 7)),
      b = monthEnds.get(id);
    // Historical series are split/bonus adjusted. Use the original per-share
    // basis with the original quarter-end share count for market value and EPS.
    const factor = s.ticker === 'SBCL' && q.to < '2026-12-24' ? 3 : 1;
    const original = (value) => (value == null ? null : Math.round(100 * value * factor) / 100);
    const price = original(s.prices[b]);
    const eps = s.results.slice(Math.max(0, index - 3), index + 1).map((r) => original(r.eps));
    const ttm = eps.length === 4 && eps.every(Number.isFinite) ? eps.reduce((v, x) => v + x, 0) : null;
    const capital = history(s)[q.to].shares;
    return {
      q,
      result,
      prior,
      factor,
      a,
      b,
      priceDate: dates[b],
      price,
      cap: (price * capital) / 1e7,
      daily: priceReturn(s.prices, b - 1, b),
      ttm,
      pe: ttm > 0 ? price / ttm : null,
      eps: original(result.eps),
      revenue: result.revenue,
      profit: result.profit,
      margin: result.revenue > 0 ? (100 * result.profit) / result.revenue : null,
      salesQoQ: growth(result.revenue, prior.revenue),
      profitQoQ: growth(result.profit, prior.profit),
      deltaProfit: result.profit - prior.profit,
      salesGrowth: growth(result.revenue, yearAgo?.revenue),
      profitGrowth: growth(result.profit, yearAgo?.profit),
      line: s.prices.slice(a, b + 1).map((x) => 100 * (x / s.prices[a] - 1)),
    };
  }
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
  return { months, quarters, latest, monthly, quarterly, history, metrics };
}

if (typeof module !== 'undefined') module.exports = calendarModel;
