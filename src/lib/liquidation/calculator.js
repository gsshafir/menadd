import * as W from "./engine.js";
const $ = (i) => document.getElementById(i);
const PRE = [
  [
    "Higher valuation, harder terms",
    {
      raise: 3,
      founders: 85,
      earlier: 0,
      einv: 0,
      ded: 0,
      granted: 100,
      exit: 15,
      a: { pre: 9, mult: 1, type: "non", cap: 2, pool: 10, rank: "senior" },
      b: { pre: 12, mult: 1.5, type: "full", cap: 2, pool: 10, rank: "senior" },
    },
  ],
  [
    "Series A on top of a seed round",
    {
      raise: 10,
      founders: 62,
      earlier: 22,
      einv: 3,
      ded: 1,
      granted: 70,
      exit: 35,
      a: { pre: 30, mult: 1, type: "non", cap: 2, pool: 12, rank: "pari" },
      b: { pre: 36, mult: 1, type: "cap", cap: 3, pool: 12, rank: "senior" },
    },
  ],
  [
    "Same price, 1x against 2x",
    {
      raise: 5,
      founders: 80,
      earlier: 0,
      einv: 0,
      ded: 0,
      granted: 100,
      exit: 25,
      a: { pre: 15, mult: 1, type: "non", cap: 2, pool: 10, rank: "senior" },
      b: { pre: 15, mult: 2, type: "non", cap: 2, pool: 10, rank: "senior" },
    },
  ],
];
for (const o of "ab") {
  $(o + "-type").innerHTML =
    '<option value="non">Non-participating</option><option value="cap">Participating, cap</option><option value="full">Participating</option>';
  $(o + "-rank").innerHTML = '<option value="pari">Alongside</option><option value="senior">First</option>';
}
$("presets").innerHTML = PRE.map(
  (p, i) => `<button type="button" data-i="${i}" aria-pressed="false">${p[0]}</button>`,
).join("");
const money = (v) => {
    const s = v < 0 ? "-" : "";
    v = Math.abs(v);
    return v < 0.0005
      ? "$0"
      : v < 0.9995
        ? s + "$" + Math.round(v * 1000) + "K"
        : s +
          "$" +
          (v >= 999.5 ? Math.round(v).toLocaleString("en-US") : v.toFixed(1).replace(/\.0$/, "")) +
          "M";
  },
  pc = (v) => (v * 100).toFixed(1).replace(/\.0$/, "") + "%";
let S = null,
  max = 100,
  exit = 15;
function load(i) {
  const p = PRE[i][1];
  for (const k of ["raise", "founders", "earlier", "einv", "ded", "granted", "exit"]) $(k).value = p[k];
  for (const o of "ab") for (const k in p[o]) $(o + "-" + k).value = p[o][k];
  $("more").open = p.earlier > 0 || p.ded > 0;
  document.querySelectorAll("#presets button").forEach((b, j) => b.setAttribute("aria-pressed", j === i));
  run();
}
function numeric(value) {
  return value
    .trim()
    .replace(/[\s$%x]/gi, "")
    .replace(/,(?=\d{3}(\D|$))/g, "")
    .replace(",", ".");
}
function read() {
  let ok = true;
  const n = (id, lo, hi, skip) => {
    const e = $(id),
      t = numeric(e.value),
      v = Number(t),
      good = skip || (t !== "" && v >= lo && v <= hi);
    e.setAttribute("aria-invalid", !good);
    if (!good) ok = false;
    return good ? v : 0;
  };
  const co = {
    founders: n("founders", 0.1, 100) / 100,
    earlier: n("earlier", 0, 99) / 100,
    earlierInvested: n("einv", 0, 1e5),
    earlierType: "non",
    raise: n("raise", 0.01, 1e5),
    deductions: n("ded", 0, 1e5),
    granted: n("granted", 0, 100) / 100,
  };
  const of = (o) => {
    const type = $(o + "-type").value,
      mult = n(o + "-mult", 0, 20);
    return {
      pre: n(o + "-pre", 0.05, 1e6),
      mult,
      type,
      cap: n(o + "-cap", type === "cap" ? mult : 0, 50, type !== "cap") || 2,
      pool: n(o + "-pool", 0, 80) / 100,
      senior: $(o + "-rank").value === "senior",
    };
  };
  const A = of("a"),
    B = of("b");
  exit = n("exit", 0, 1e6);
  if (co.founders + co.earlier > 1.00001) {
    ok = false;
    $("earlier").setAttribute("aria-invalid", true);
  }
  for (const [o, k] of [
    ["a", A],
    ["b", B],
  ])
    if (ok && !W.ownership(co, k).valid) {
      ok = false;
      $(o + "-pool").setAttribute("aria-invalid", true);
    }
  return ok ? { co, A, B } : null;
}
const nice = (v) => {
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 1.5, 2, 3, 4, 5, 8, 10].find((k) => k * p >= v) * p;
};
function verdict() {
  const { co, A, B } = S,
    post = Math.max(A.pre, B.pre) + co.raise,
    c = W.crossovers(co, A, B, post * 60),
    N = (s) => (s > 0 ? "B" : "A");
  const cr = c.pts.filter((x) => x > 0);
  max = nice(
    Math.max(
      post * 2.2,
      (cr[0] || 0) * 1.6,
      cr.length > 1 ? Math.min(cr[cr.length - 1] * 1.2, post * 20) : 0,
      exit * 1.05,
    ),
  );
  const hi = A.pre === B.pre ? null : A.pre > B.pre ? "A" : "B",
    oA = W.ownership(co, A).founders,
    oB = W.ownership(co, B).founders;
  let t;
  if (!c.signs.length) t = "Both offers pay the founders the same at every sale price.";
  else if (!cr.length) t = `Offer ${N(c.signs[0])} pays the founders at least as much at every sale price.`;
  else if (cr.length === 1)
    t = `Below a ${money(cr[0])} sale, offer ${N(c.signs[0])} pays the founders more. Above it, offer ${N(c.signs[1])} does.`;
  else
    t = `The better offer changes ${cr.length === 2 ? "twice" : cr.length + " times"}: at a ${cr
      .map(money)
      .join(", ")
      .replace(/, ([^,]*)$/, " and a $1")} sale. Offer ${N(c.signs[0])} starts ahead.`;
  S.cr = cr;
  S.text = t;
  $("say").querySelector("strong").textContent = t;
  $("say").querySelector("span").textContent =
    `Founders own ${pc(oA)} after offer A and ${pc(oB)} after offer B.${hi ? ` Offer ${hi} has the higher valuation.` : ""}`;
}
function chart() {
  if (!S) return;
  const s = $("ch"),
    w = s.clientWidth,
    h = s.clientHeight;
  if (!w) return;
  const { co, A, B } = S,
    L = 8,
    Rr = 8,
    T = 30,
    Bt = 34,
    n = 360,
    d = [];
  for (let i = 0; i <= n; i++) {
    const x = (max * i) / n;
    d.push([x, W.founders(co, B, x) - W.founders(co, A, x)]);
  }
  let hiV = Math.max(...d.map((p) => p[1]), 0),
    loV = Math.min(...d.map((p) => p[1]), 0),
    sp = Math.max(hiV - loV, 0.01);
  hiV += sp * 0.22;
  loV -= sp * 0.36;
  const X = (x) => L + ((w - L - Rr) * x) / max,
    Y = (v) => T + ((h - T - Bt) * (hiV - v)) / (hiV - loV),
    y0 = Y(0),
    line = d.map((p, i) => (i ? "L" : "M") + X(p[0]).toFixed(1) + " " + Y(p[1]).toFixed(1)).join(""),
    area = line + `L${X(max)} ${y0}L${X(0)} ${y0}Z`;
  const step =
    [1, 2, 2.5, 5, 10]
      .map((k) => k * 10 ** Math.floor(Math.log10(max / 4)))
      .find((k) => max / k <= (w < 480 ? 4 : 6)) || max / 4;
  let ticks = "";
  for (let x = step; x < max * 0.97; x += step)
    ticks += `<text x="${X(x)}" y="${h - 10}" text-anchor="middle">${money(x)}</text><line x1="${X(x)}" x2="${X(x)}" y1="${h - Bt}" y2="${h - Bt + 5}" stroke="var(--muted)"/>`;
  const cr = S.cr
    .filter((x) => x < max)
    .map(
      (x) =>
        `<circle cx="${X(x)}" cy="${y0}" r="6" fill="var(--bg)" stroke="var(--ink)" stroke-width="2.5"/>`,
    )
    .join("");
  const v = W.founders(co, B, exit) - W.founders(co, A, exit),
    px = X(Math.min(exit, max)),
    py = Y(v),
    lab =
      Math.abs(v) < 0.0005 ? "No difference" : `Offer ${v > 0 ? "B" : "A"} pays ${money(Math.abs(v))} more`,
    end = px > w * 0.55,
    ly = v >= 0 ? Math.max(T + 12, py - 14) : Math.min(h - Bt - 28, py + 22);
  s.innerHTML = `<defs><clipPath id="u"><rect x="0" y="0" width="${w}" height="${y0}"/></clipPath><clipPath id="l"><rect x="0" y="${y0}" width="${w}" height="${h}"/></clipPath></defs><g font-family="ui-sans-serif,system-ui,sans-serif" font-size="13" fill="var(--muted)"><text x="${L}" y="16" fill="var(--b)" font-weight="600">Above the line: offer B is better for founders</text><text x="${end ? L : w - Rr}" y="${h - Bt - 6}" text-anchor="${end ? "start" : "end"}" fill="var(--a)" font-weight="600">Below the line: offer A is better</text>${ticks}</g><path d="${area}" fill="var(--b)" opacity=".2" clip-path="url(#u)"/><path d="${area}" fill="var(--a)" opacity=".2" clip-path="url(#l)"/><line x1="${L}" x2="${w - Rr}" y1="${y0}" y2="${y0}" stroke="var(--ink)" stroke-width="1.5"/><path d="${line}" fill="none" stroke="var(--b)" stroke-width="3" clip-path="url(#u)"/><path d="${line}" fill="none" stroke="var(--a)" stroke-width="3" clip-path="url(#l)"/><line x1="${px}" x2="${px}" y1="${T - 6}" y2="${h - Bt}" stroke="var(--ink)" stroke-dasharray="3 4"/>${cr}<circle cx="${px}" cy="${py}" r="6" fill="var(--ink)"/><text x="${px + (end ? -12 : 12)}" y="${ly}" text-anchor="${end ? "end" : "start"}" font-family="ui-sans-serif,system-ui,sans-serif" font-size="15" font-weight="700" fill="var(--ink)" stroke="var(--bg)" stroke-width="4" paint-order="stroke">${lab}</text>`;
}
function detail() {
  const { co, A, B } = S,
    a = W.payout(co, A, exit),
    b = W.payout(co, B, exit);
  $("whoh").textContent = `Who gets what at a ${money(exit)} sale`;
  const rows = [
    ["Founders", "founders"],
    ["New investor", "investor"],
    ...(co.earlier > 0 ? [["Earlier preferred investors", "earlier"]] : []),
    ["Angels and other common", "other"],
    ["Option holders", "pool"],
    ...(co.deductions ? [["Debt and deal costs", "deductions"]] : []),
  ].filter((r) => a[r[1]] + b[r[1]] > 0.0001);
  const bar = (k, v, c) =>
    `<div class="bar"><span class="${k}"><b>${k}</b></span><div><i style="width:${exit ? (v / exit) * 100 : 0}%;background:var(--${c})"></i></div><span>${money(v)} · ${exit ? Math.round((v / exit) * 100) : 0}%</span></div>`;
  $("who").innerHTML =
    rows
      .map((r) => `<div class="h"><b>${r[0]}</b>${bar("A", a[r[1]], "a")}${bar("B", b[r[1]], "b")}</div>`)
      .join("") || "<p>Move the sale price above zero.</p>";
  const asks = [];
  for (const [n, o] of [
    ["A", A],
    ["B", B],
  ]) {
    const f = W.founders(co, o, exit),
      g = (x) => W.founders(co, { ...o, ...x }, exit) - f;
    if (o.type !== "non")
      asks.push([
        n,
        "Non-participating",
        g({ type: "non" }),
        "The investor takes the preference or the percentage. Not both.",
      ]);
    if (o.type === "full")
      asks.push([
        n,
        "Fallback: cap participation at " + Math.max(2, o.mult) + "x",
        g({ type: "cap", cap: Math.max(2, o.mult) }),
        "If they will not drop participation, limit the total. Past the cap they gain only by converting to common.",
      ]);
    if (o.mult > 1)
      asks.push([
        n,
        "Preference down to 1x",
        g({ mult: 1 }),
        "Money back once is protection. More than that is price, and it belongs in the valuation.",
      ]);
    if (o.senior && co.earlier > 0 && co.earlierInvested > 0)
      asks.push([
        n,
        "Same rank as earlier investors",
        g({ senior: false }),
        "Seniority mostly costs your earlier investors. They will ask for the same in the next round.",
      ]);
  }
  asks.sort((x, y) => y[2] - x[2]);
  $("askn").textContent = asks.length
    ? `What each change alone is worth to the founders at a ${money(exit)} sale. The amounts do not add up.`
    : "";
  $("asks").innerHTML =
    asks
      .map(
        (x) =>
          `<div class="ask"><h3><span class="${x[0]}">Offer ${x[0]}.</span> ${x[1]}</h3><strong>${x[2] > 0.0005 ? "+" + money(x[2]) : x[2] < -0.0005 ? money(x[2]) : "No change"}</strong><p class="m">${x[3]}</p></div>`,
      )
      .join("") ||
    "<p>Both preferences are already standard: 1x, non-participating. The difference between these offers is valuation and control. Look at board seats, vetoes and drag-along next.</p>";
  const hard = [
    ["A", A],
    ["B", B],
  ].filter(([, o]) => o.type !== "non" || o.mult > 1);
  $("eq").hidden = !hard.length;
  $("eq").innerHTML = hard
    .map(([n, o]) => {
      const q = W.cleanEquivalent(co, o, exit);
      return q === null
        ? `<p><b class="${n}">Offer ${n}</b> at a ${money(exit)} sale is worse than any valuation on 1x non-participating terms.</p>`
        : q > o.pre - 0.05
          ? `<p><b class="${n}">Offer ${n}</b> at a ${money(exit)} sale: the harder preference costs the founders nothing here.</p>`
          : `<p><b class="${n}">Offer ${n}</b> says ${money(o.pre)} pre-money. At a ${money(exit)} sale it pays the founders the same as a 1x non-participating offer at <b>${money(q)}</b>.</p>`;
    })
    .join("");
}
function run() {
  S = read();
  if (!S) {
    $("say").querySelector("strong").textContent = "Check the highlighted field.";
    $("say").querySelector("span").textContent =
      "The stakes and the pool have to leave something for the founders, and a cap cannot be below the multiple.";
    return;
  }
  const { co } = S;
  $("capRow").hidden = S.A.type !== "cap" && S.B.type !== "cap";
  $("capRow").style.display = $("capRow").hidden ? "none" : "";
  for (const o of "ab")
    $(o + "-cap").parentNode.style.visibility = S[o.toUpperCase()].type === "cap" ? "" : "hidden";
  $("rest").textContent =
    `Angels and other common hold the remaining ${pc(Math.max(0, 1 - co.founders - co.earlier))} today.`;
  verdict();
  $("px").value = (exit / max) * 1000;
  chart();
  detail();
}
function setExit(x) {
  const st = max > 200 ? 5 : max > 60 ? 1 : 0.5;
  $("exit").value = Math.max(0, Math.round(x / st) * st);
  S = read() || S;
  exit = Number($("exit").value);
  if (S) {
    S.cr || verdict();
    chart();
    detail();
    $("px").value = (exit / max) * 1000;
  }
}
$("form").addEventListener("submit", (e) => e.preventDefault());
$("form").addEventListener("input", () => {
  document.querySelectorAll("#presets button").forEach((b) => b.setAttribute("aria-pressed", false));
  run();
});
$("presets").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (b) load(+b.dataset.i);
});
$("exit").addEventListener("input", () => run());
$("px").addEventListener("input", (e) => {
  const c = S && S.cr;
  setExit((e.target.value / 1000) * max);
  if (S && c) S.cr = c;
});
$("ch").addEventListener("click", (e) => {
  if (!S) return;
  const c = S.cr,
    t = S.text,
    r = $("ch").getBoundingClientRect();
  setExit(Math.min(1, Math.max(0, (e.clientX - r.left - 8) / (r.width - 16))) * max);
  S.cr = c;
  S.text = t;
  chart();
});
$("copy").addEventListener("click", async () => {
  const S2 = read();
  if (!S2) {
    $("copied").textContent = "Fix the highlighted field first.";
    return;
  }
  verdict();
  const { co, A, B } = S,
    f = (n, o) =>
      `Offer ${n}: ${money(o.pre)} pre-money, ${o.mult}x ${o.type === "non" ? "non-participating" : o.type === "cap" ? `participating, capped at ${o.cap}x` : "participating, no cap"}, ${pc(o.pool)} pool. Founders receive ${money(W.founders(co, o, exit))} at a ${money(exit)} sale.`;
  await copy(
    [
      S.text,
      `Raise: ${money(co.raise)}.`,
      f("A", A),
      f("B", B),
      "Calculated at menadd.com. Not legal, tax or investment advice.",
    ].join("\n"),
  );
});
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    $("copied").textContent = "Copied. Paste it to your co-founder or counsel.";
  } catch {
    $("copied").textContent = "The browser blocked copying.";
  }
}

// The slider mirrors the sale price. Only the exact sale price is shared.
const fields = document.querySelectorAll("#form input, #form select, #exit");
function restore() {
  const params = new URLSearchParams(location.hash.slice(1));
  for (const field of fields) {
    const values = params.getAll(field.id);
    if (values.length !== 1) return load(0);
    const value = values[0];
    if (field instanceof HTMLSelectElement) {
      if (![...field.options].some((option) => option.value === value)) return load(0);
      field.value = value;
    } else {
      if (!/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value) || !Number.isFinite(Number(value)))
        return load(0);
      if (field.id.endsWith("-cap") && Number(value) > 50) return load(0);
      field.value = Number(value);
    }
  }
  if (!read()) return load(0);
  $("more").open = +$("earlier").value > 0 || +$("ded").value > 0 || +$("granted").value !== 100;
  document.querySelectorAll("#presets button").forEach((b) => b.setAttribute("aria-pressed", false));
  run();
}
$("share").addEventListener("click", async () => {
  if (!read()) {
    $("copied").textContent = "Fix the highlighted field first.";
    return;
  }
  const url = new URL(location.pathname, location.origin);
  const params = new URLSearchParams();
  for (const field of fields) {
    const value = field instanceof HTMLSelectElement ? field.value : Number(numeric(field.value));
    params.set(field.id, field.id.endsWith("-cap") && !(value >= 0 && value <= 50) ? 2 : value);
  }
  url.hash = params.toString();
  await copy(url.href);
});
addEventListener("hashchange", restore);
restore();
new ResizeObserver(chart).observe($("ch"));
