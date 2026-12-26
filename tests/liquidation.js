import * as W from "../src/lib/liquidation/engine.js";
let bad = 0,
  n = 0;
const eq = (l, a, b, t = 0.051) => {
  n++;
  if (!(Math.abs(a - b) <= t)) {
    bad++;
    console.log("FAIL", l, a, b);
  }
};
const co = {
  founders: 0.85,
  earlier: 0,
  earlierInvested: 0,
  earlierType: "non",
  raise: 3,
  deductions: 0,
  granted: 1,
};
const A = { pre: 9, mult: 1, type: "non", cap: 2, pool: 0.1, senior: true },
  B = { pre: 12, mult: 1.5, type: "full", cap: 2, pool: 0.1, senior: true };
eq("ownA", W.ownership(co, A).founders * 100, 55.3);
eq("ownB", W.ownership(co, B).founders * 100, 59.5);
[
  [15, 8.3, 6.2],
  [40, 22.1, 21.1],
  [100, 55.3, 56.8],
].forEach(([x, a, b]) => {
  eq("A" + x, W.founders(co, A, x), a);
  eq("B" + x, W.founders(co, B, x), b);
});
eq("cross", W.crossovers(co, A, B, 300).pts[0], 63, 0.1);
eq("inv15", (W.payout(co, B, 15).investor / 15) * 100, 44, 0.5);
eq("cross102", W.crossovers(co, { ...A, pre: 10 }, B, 400).pts[0], 102.4, 0.2);
// hand cases: $5M for 25%, no pool, all else founders
const c2 = { ...co, founders: 1, raise: 5 },
  o = (t, m = 1, cap = 2) => ({
    pre: 15,
    mult: m,
    type: t,
    cap,
    pool: 0,
    senior: true,
  });
eq("non below", W.payout(c2, o("non"), 10).investor, 5, 1e-6);
eq("non at 20", W.payout(c2, o("non"), 20).investor, 5, 1e-6);
eq("non 40", W.payout(c2, o("non"), 40).investor, 10, 1e-6);
eq("full 40", W.payout(c2, o("full"), 40).investor, 13.75, 1e-6);
eq("cap 25=10", W.payout(c2, o("cap"), 30).investor, 10, 1e-6);
eq("cap flat", W.payout(c2, o("cap"), 38).investor, 10, 1e-6);
eq("cap conv", W.payout(c2, o("cap"), 60).investor, 15, 1e-6);
eq("short", W.payout(c2, o("non", 2), 6).founders, 0, 1e-9);
// random: money conserved, no negatives, nobody gains by changing the conversion choice, founders monotone in price
let r = 1;
const R = () => (r = (r * 16807) % 2147483647) / 2147483647,
  T = ["non", "cap", "full"];
for (let i = 0; i < 20000; i++) {
  const f = 0.3 + R() * 0.5,
    e = R() < 0.5 ? 0 : R() * 0.2;
  const c = {
    founders: f,
    earlier: e,
    earlierInvested: R() * 8,
    earlierType: R() < 0.5 ? "non" : "full",
    raise: 0.5 + R() * 20,
    deductions: R() * 3,
    granted: R(),
  };
  const k = {
    pre: 3 + R() * 60,
    mult: 1 + R() * 2,
    type: T[(R() * 3) | 0],
    cap: 1.5 + R() * 3,
    pool: R() * 0.2,
    senior: R() < 0.5,
  };
  if (!W.ownership(c, k).valid) continue;
  const x = R() * 150,
    p = W.payout(c, k, x);
  n++;
  const s =
    p.founders +
    p.other +
    p.pool +
    p.investor +
    (p.earlier || 0) +
    p.deductions;
  if (Math.abs(s - x) > 1e-6 || Object.values(p).some((v) => v < -1e-9)) {
    bad++;
    console.log("SUM", s, x);
  }
  const w = W.ownership(c, k),
    cm = [{ id: "f", shares: w.founders + w.other + w.pool * c.granted }],
    pr = [
      {
        id: "i",
        shares: w.investor,
        invested: c.raise,
        mult: k.mult,
        type: k.type,
        cap: Math.max(k.cap, k.mult),
        rank: 0,
      },
    ];
  if (e)
    pr.push({
      id: "e",
      shares: w.earlier,
      invested: c.earlierInvested,
      mult: 1,
      type: c.earlierType,
      cap: 0,
      rank: k.senior ? 1 : 0,
    });
  const q = W.waterfall(x, cm, pr);
  for (const h of pr) {
    if (
      W.distribute(x, cm, pr, { ...q.conv, [h.id]: !q.conv[h.id] })[h.id] >
      q.out[h.id] + 1e-7
    ) {
      bad++;
      console.log("NASH", i);
    }
  }
  if (W.founders(c, k, x + 0.5) < p.founders - 1e-6) {
    bad++;
    if (bad < 8) console.log("MONO", i, p.founders, W.founders(c, k, x + 0.5));
  }
}
console.log(
  "clean eq B @15,40,100",
  [15, 40, 100].map((x) => W.cleanEquivalent(co, B, x)),
);
console.log(n, "checks", bad, "failed");

if (bad) process.exitCode = 1;
