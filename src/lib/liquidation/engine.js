// Exit waterfall engine. Money in $M, stakes as fractions. No DOM, no storage.

// prefs: {id, shares, invested, mult, type:'non'|'cap'|'full', cap, rank}; lower rank is paid first
function distribute(exit, common, prefs, conv) {
  const out = {}; let left = Math.max(0, exit);
  [...common, ...prefs].forEach(h => out[h.id] = 0);
  const live = prefs.filter(p => !conv[p.id]);
  [...new Set(live.map(p => p.rank))].sort((a, b) => a - b).forEach(r => {
    const g = live.filter(p => p.rank === r), due = g.reduce((s, p) => s + p.invested * p.mult, 0);
    const pay = Math.min(left, due);
    g.forEach(p => out[p.id] += due ? pay * p.invested * p.mult / due : 0);
    left -= pay;
  });
  let sharing = [
    ...common.map(h => ({ id: h.id, s: h.shares, room: Infinity })),
    ...prefs.filter(p => conv[p.id]).map(p => ({ id: p.id, s: p.shares, room: Infinity })),
    ...live.filter(p => p.type !== 'non').map(p => ({ id: p.id, s: p.shares,
      room: p.type === 'cap' ? Math.max(0, p.cap * p.invested - out[p.id]) : Infinity }))
  ].filter(h => h.s > 0 && h.room > 0);
  while (left > 1e-12 && sharing.length) {
    const tot = sharing.reduce((s, h) => s + h.s, 0);
    const step = Math.min(left / tot, ...sharing.map(h => h.room / h.s));
    sharing.forEach(h => { out[h.id] += step * h.s; h.room -= step * h.s; });
    left -= step * tot;
    sharing = sharing.filter(h => h.room > 1e-12);
  }
  return out;
}
// Each preferred class converts to common only when that pays it more.
function waterfall(exit, common, prefs) {
  const conv = {}; let out = distribute(exit, common, prefs, conv);
  for (let i = 0; i < 40; i++) {
    let moved = false;
    for (const p of prefs) {
      const alt = distribute(exit, common, prefs, { ...conv, [p.id]: !conv[p.id] });
      if (alt[p.id] > out[p.id] + 1e-9) { conv[p.id] = !conv[p.id]; out = alt; moved = true; }
    }
    if (!moved) break;
  }
  return { out, conv };
}
// co: {founders, earlier, earlierInvested, earlierType, raise, deductions, granted}
// offer: {pre, mult, type, cap, pool, senior}
function ownership(co, o) {
  const investor = co.raise / (o.pre + co.raise), rest = 1 - investor - o.pool;
  return { investor, pool: o.pool, founders: rest * co.founders, earlier: rest * co.earlier,
    other: rest * Math.max(0, 1 - co.founders - co.earlier), valid: rest > 0 };
}
function payout(co, o, price) {
  const w = ownership(co, o), net = Math.max(0, price - co.deductions);
  const common = [{ id: 'founders', shares: w.founders }, { id: 'other', shares: w.other }, { id: 'pool', shares: w.pool * co.granted }];
  const prefs = [{ id: 'investor', shares: w.investor, invested: co.raise, mult: o.mult, type: o.type, cap: Math.max(o.cap, o.mult), rank: 0 }];
  if (co.earlier > 0) prefs.push({ id: 'earlier', shares: w.earlier, invested: co.earlierInvested, mult: 1, type: co.earlierType, cap: 0, rank: o.senior ? 1 : 0 });
  const r = waterfall(net, common, prefs);
  return { ...r.out, deductions: Math.min(price, co.deductions), converted: !!r.conv.investor };
}
const founders = (co, o, x) => payout(co, o, x).founders;
// Prices where the better offer for founders changes. d(x) = B - A.
function crossovers(co, A, B, max) {
  const d = x => founders(co, B, x) - founders(co, A, x), pts = [], signs = [];
  const n = 1600; let last = 0, lx = 0;
  for (let i = 1; i <= n; i++) {
    const x = max * (i / n) ** 2, v = d(x), s = Math.abs(v) < 1e-5 ? 0 : Math.sign(v);
    if (!s) { if (!last) lx = x; continue; }
    if (last && s !== last) {
      let a = lx, b = x;
      for (let k = 0; k < 50; k++) { const m = (a + b) / 2; Math.sign(d(m)) === last ? a = m : b = m; }
      pts.push((a + b) / 2);
    }
    if (s !== last) signs.push(s);
    last = s; lx = x;
  }
  return { pts, signs };
}
// Pre-money of a clean 1x non-participating offer that pays founders the same at this price.
function cleanEquivalent(co, o, x) {
  const t = founders(co, o, x), f = p => founders(co, { ...o, pre: p, mult: 1, type: 'non' }, x);
  let a = co.raise * o.pool / Math.max(1e-6, 1 - o.pool) + 1e-4, b = o.pre;
  if (t < 1e-6) return null;
  if (f(b) - t < 1e-6) return b;
  if (f(a) > t) return null;
  for (let k = 0; k < 60; k++) { const m = (a + b) / 2; f(m) < t ? a = m : b = m; }
  return (a + b) / 2;
}

export { distribute, waterfall, ownership, payout, founders, crossovers, cleanEquivalent };
