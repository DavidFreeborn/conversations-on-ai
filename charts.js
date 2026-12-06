"use strict";
const all = S.map((_, i) => i),
  E = emotionData,
  mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const tones = ["Negative", "Neutral", "Positive"],
  toneColors = ["#aa493b", "#c9c5b9", "#24746f"];
const emColor = (i) => "hsl(" + ((i * 137 + 14) % 360) + ",55%,37%)",
  cap = (x) => x[0].toUpperCase() + x.slice(1);
const vals = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const emSession = all.map((i) => {
  let a = P.flatMap((p, j) => (p.s === i ? [j] : [])),
    n = a.reduce((v, j) => v + P[j].n, 0);
  return E.labels.map(
    (_, k) => a.reduce((v, j) => v + P[j].n * E.scores[j][k], 0) / n,
  );
});
const layout = {
  paper_bgcolor: "#fff",
  plot_bgcolor: "#fff",
  font: { family: "Segoe UI, Arial, sans-serif", size: 12, color: "#243a40" },
  margin: { l: 64, r: 20, t: 12, b: 55 },
  legend: { orientation: "h", y: -0.26, x: 0 },
  hoverlabel: { namelength: -1 },
  xaxis: { gridcolor: "#e4eae8", automargin: true },
  yaxis: { gridcolor: "#e4eae8", automargin: true },
};
function plot(el, traces, opts = {}) {
  return Plotly.react(
    el,
    traces,
    {
      ...layout,
      ...opts,
      width: Math.floor(el.getBoundingClientRect().width) || undefined,
      xaxis: { ...layout.xaxis, ...opts.xaxis },
      yaxis: { ...layout.yaxis, ...opts.yaxis },
    },
    { responsive: true, displayModeBar: false, displaylogo: false },
  ).then(() => {
    if (el.querySelector(".expandPlot")) return;
    const normalHeight = el.layout.height;
    addPlotFullscreen(el, el, expanded => Plotly.relayout(el, {
      width: el.clientWidth, height: expanded ? window.innerHeight : normalHeight
    }));
  });
}
function clearPlots(el) {
  el.querySelectorAll(".js-plotly-plot").forEach((p) => Plotly.purge(p));
  el.replaceChildren();
}
function bins(i) {
  const a = P.flatMap((p, j) => (p.s === i ? [{ ...p, em: E.scores[j] }] : [])),
    timed = a.some((p) => p.min != null),
    end = timed ? Math.max(...a.map((p) => p.min ?? 0)) || 1 : 100,
    groups = vals(12, () => []),
    names = D.topics;
  a.forEach((p, index) => {
    if (timed && p.min == null) {
      let lo = a.slice(0, index).findLast((q) => q.min != null),
        hi = a.slice(index + 1).find((q) => q.min != null);
      p.min =
        lo && hi
          ? lo.min + ((hi.min - lo.min) * (p.pos - lo.pos)) / (hi.pos - lo.pos)
          : (lo?.min ?? hi.min);
    }
  });
  a.forEach((p) =>
    groups[
      Math.min(
        11,
        Math.max(0, Math.floor(((timed ? p.min : p.pos) * 12) / end)),
      )
    ].push(p),
  );
  let rows = groups.map((g, k) => {
    let pool = [];
    for (let j = 0; j < 12; j++) {
      let distance = Math.abs(k - j);
      if (distance > 2) continue;
      let weight = Math.exp(-0.5 * distance * distance);
      groups[j].forEach((p) => pool.push([p, weight]));
    }
    let sum = (f) => pool.reduce((s, [p, w]) => s + w * f(p), 0),
      n = sum((p) => p.n);
    if (!n) return null;
    let v = names.map((_, t) => sum((p) => p.t[t])),
      total = v.reduce((u, b) => u + b, 0);
    return {
      v: v.map((x) => (total ? (100 * x) / total : null)),
      polarity: tones.map((_, j) => 100 * sum(p => p.polarityCounts[j]) / n),
      em: E.labels.map((_, j) => sum((p) => p.em[j] * p.n) / n),
    };
  });
  return { rows, end, timed, names };
}

function clouds() {
  let box = $("gallery");
  box.replaceChildren();
  let mode = $("collection").value,
    size = $("wordSize").value,
    single = mode === "word";
  $("topWords").hidden = !single;
  box.hidden = single;
  $("wordSize").closest("label").hidden = single || mode === "topics";
  if (single) return;
  const items =
      mode === "overview"
        ? [
            ["all", "All conversations"],
            ["events", "Events"],
            ["podcasts", "Podcasts"],
          ]
        : mode === "topics"
          ? D.topics.map((n, i) => [D.clouds[i], n])
          : all
              .filter((i) => mode === "sessions" || S[i].kind === mode)
              .map((i) => [S[i].slug, nameOf(i)]);
  for (let [slug, label] of items) {
    let f = element("figure", box);
    element("figcaption", f, "", label);
    let img = element("img", f);
    img.alt = label + " · " + (mode === "topics" ? "topic weight" : size === "count" ? "word frequency" : "TF–IDF");
    const key = mode === "topics" ? slug : slug + "-" + size;
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(cloudGraphics[key]);
  }
}
$("collection").onchange = clouds;
$("wordSize").onchange = clouds;
const wordPanel = $("topWords");
for (const kind of ["Event", "Podcast"]) {
  element("h3", wordPanel, "", kind + "s");
  const list = element("div", wordPanel, "wordGrid");
  for (const [i, session] of S.entries()) {
    if (session.kind !== kind) continue;
    const card = element("article", list, "wordEntry");
    card.style.setProperty("--session-color", session.paint);
    element("h4", card, "", nameOf(i));
    for (const {word, count, score} of session.topWords) {
      element("strong", card, "", word);
      element("small", card, "", "TF–IDF " + score.toFixed(3) + " · " + count + (count === 1 ? " occurrence" : " occurrences"));
    }
  }
}
