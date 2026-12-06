"use strict";
const group = (k) =>
  all
    .filter((i) => S[i].kind === k);
const toneVector = (i) =>
  [S[i].negative, 1 - S[i].negative - S[i].positive, S[i].positive].map(
    (v) => 100 * v,
  );
const averageScores = E.labels.map(
  (_, j) => P.reduce((n, p, k) => n + p.n * E.scores[k][j], 0) / E.sentences,
);
const ranked = E.labels
  .map((_, j) => j)
  .filter((j) => E.labels[j] !== "neutral")
  .sort((a, b) => averageScores[b] - averageScores[a]);
const defaults = ranked.slice(0, 8),
  active = new Set(defaults);
const palette = {
  approval: "#287565",
  annoyance: "#bd5c32",
  curiosity: "#3979af",
  confusion: "#8b6a9e",
  realization: "#b48a25",
  disapproval: "#9d4055",
  admiration: "#438aa0",
  optimism: "#82903a",
  anger: "#a72c32",
  fear: "#535782",
  sadness: "#506f99",
  joy: "#ba8b16",
  caring: "#b56b86",
  gratitude: "#3c9187",
  love: "#bb5277",
};
const emotionColor = (j) => palette[E.labels[j]] || emColor(j);
const norm = (a) => {
  let sum = a.reduce((s, v) => s + v, 0);
  return a.map((v) => (sum ? (100 * v) / sum : 0));
};
function legend(parent, labels, colors) {
  const bar = element("div", parent, "strip");
  labels.forEach((n, j) => {
    let tag = element("span", bar);
    let dot = element("i", tag);
    dot.style.background = colors[j];
    tag.append(n);
  });
}
function spec(m, ems = defaults) {
  if (m === "topic") return [D.topics, D.tc, "Topic weight (%)"];
  if (m === "tone") return [tones, toneColors, "Sentence units (%)"];
  return [
    ems.map((j) => cap(E.labels[j])),
    ems.map(emotionColor),
    "Share of selected emotion scores (%)",
  ];
}
function vector(i, m, ems = defaults) {
  return m === "topic"
    ? S[i].topics.map((v) => 100 * v)
    : m === "tone"
      ? toneVector(i)
      : ems.map((j) => emSession[i][j]);
}
function stack(parent, x, rows, m, opts = {}, ems = defaults) {
  const [labels, colors, unit] = spec(m, ems),
    percent = rows.map((r) => (r && m === "em" ? norm(r) : r));
  const traces = labels.map((name, j) => ({
    type: "bar",
    name,
    x,
    y: percent.map((r) => r?.[j] ?? null),
    customdata: rows.map((r) => r?.[j] ?? null),
    marker: { color: colors[j], line: { width: 0 } },
    hovertemplate:
      "%{x}<br>%{y:.1f}%" +
      (m === "em" ? "<br>Mean score %{customdata:.3f}" : "") +
      "<extra>" +
      name +
      "</extra>",
  }));
  plot(element("div", parent, "plot"), traces, {
    barmode: "stack",
    showlegend: false,
    bargap: 0,
    height: 290,
    yaxis: { title: { text: unit }, range: [0, 100] },
    ...opts,
  });
}
function profiles() {
  let host = $("profilePlots");
  clearPlots(host);
  const ids = [+$("sessionA").value];
  if ($("sessionB").value !== "" && +$("sessionB").value !== ids[0])
    ids.push(+$("sessionB").value);
  const batches = ids.map(bins),
    ems = ranked.filter((j) => active.has(j));
  for (const [m, title] of [
    ["topic", "Topics"],
    ["tone", "Sentiment polarity"],
    ["em", "Emotions"],
  ]) {
    let card = element("article", host, "profile");
    element("h3", card, "", title);
    legend(card, ...spec(m, ems).slice(0, 2));
    for (let k = 0; k < ids.length; k++) {
      let b = batches[k];
      element("h4", card, "", nameOf(ids[k]));
      let end = Math.max(
        ...batches.filter((q) => q.timed === b.timed).map((q) => q.end),
      );
      let xs = vals(12, (j) => ((j + 0.5) * b.end) / 12),
        xaxis = {
          title: {
            text: b.timed
              ? "Recording time (min)"
              : "Position in transcript (%)",
          },
          range: [0, end],
        };
        stack(
          card,
          xs,
          b.rows.map((r) =>
            r ? (m === "em" ? ems.map((j) => r.em[j]) : m === "tone" ? r.polarity : r.v) : null,
          ),
          m,
          { xaxis, height: 215 },
          ems,
        );
    }
  }
  let bar = ids.map((i) => ({
    type: "bar",
    orientation: "h",
    name: nameOf(i),
    x: vector(i, "topic"),
    y: D.topics,
    marker: { color: S[i].paint },
  }));
  if (ids.length === 1)
    bar.push({
      type: "bar",
      orientation: "h",
      name: "Corpus mean",
      x: D.topics.map((_, j) => mean(S.map((s) => s.topics[j])) * 100),
      y: D.topics,
      marker: { color: "#829395" },
    });
  plot($("pair"), bar, {
    height: 420,
    barmode: "group",
    xaxis: { title: { text: "Topic weight (%)" } },
    yaxis: { autorange: "reversed" },
  });
  $("pairNote").textContent =
    ids.length === 2
      ? ["semantic", "lexical", "topics"]
          .map(
            (k, j) =>
              ["Semantic", "Vocabulary", "Topic"][j] +
              " similarity " +
              D.sim[k][ids[0]][ids[1]].toFixed(2),
          )
          .join(" · ")
      : "";
}
for (const i of all) {
  opt($("sessionA"), i, nameOf(i));
  opt($("sessionB"), i, nameOf(i));
}
$("sessionB").insertBefore(
  new Option("No second conversation", ""),
  $("sessionB").firstChild,
);
$("sessionB").value = "";
$("sessionA").onchange = $("sessionB").onchange = profiles;
for (const j of ranked) {
  const label = element("label", $("emotionChecks"));
  let c = element("input", label);
  c.type = "checkbox";
  c.checked = active.has(j);
  label.append(" " + cap(E.labels[j]));
  c.onchange = () => {
    if (!c.checked && active.size === 1) {
      c.checked = true;
      return;
    }
    c.checked ? active.add(j) : active.delete(j);
    profiles();
  };
}
function breakdown() {
  const box = $("sessionPlots"),
    m = $("sessionMeasure").value;
  clearPlots(box);
  legend(box, ...spec(m).slice(0, 2));
  for (const kind of ["Event", "Podcast"]) {
    if (!["all", kind].includes($("breakScope").value)) continue;
    let ids = group(kind),
      card = element("div", box, "compareBlock");
    element("h3", card, "", kind + "s");
    let viewport = element("div", card, "chartScroll"),
      canvas = element("div", viewport);
    canvas.style.minWidth = ids.length * 57 + "px";
    stack(
      canvas,
      ids.map(nameOf),
      ids.map((i) => vector(i, m)),
      m,
      {
        height: 395,
        bargap: 0.14,
        xaxis: { type: "category", tickangle: -40, tickfont: { size: 11 } },
      },
    );
  }
}
$("sessionMeasure").onchange = $("breakScope").onchange = breakdown;
const display = {
  topic: "Topic weights",
  tone: "Sentiment valence",
  em: "Emotion scores",
  topics: "Topics",
  semantic: "Semantic vectors",
  lexical: "Vocabulary",
  emotion: "Emotions",
  valence: "Sentiment valence",
};
function setMeasures() {
  const sel = $("measure");
  sel.closest("label").hidden = $("compareMode").value === "topicSentiment";
  sel.replaceChildren();
  for (const k of $("compareMode").value === "format"
    ? ["topic", "tone", "em"]
    : ["lexical", "topics", "semantic", "emotion", "valence"])
    opt(sel, k, display[k]);
  comparisons();
}
function jsSimilarity(a, b) {
  let p = norm(a).map((x) => x / 100),
    q = norm(b).map((x) => x / 100),
    div = 0;
  for (let i = 0; i < p.length; i++) {
    let m = (p[i] + q[i]) / 2;
    if (p[i]) div += (p[i] * Math.log2(p[i] / m)) / 2;
    if (q[i]) div += (q[i] * Math.log2(q[i] / m)) / 2;
  }
  return 1 - Math.sqrt(Math.max(0, div));
}
function comparisons() {
  const box = $("comparePlots");
  clearPlots(box);
  if ($("compareMode").value === "topicSentiment") {
    const valenceMean = mean(P.map(p => p.tone));
    const valenceSS = P.reduce((sum, p) => sum + (p.tone - valenceMean) ** 2, 0);
    const rows = D.topics.map((name, i) => {
      const topicMean = mean(P.map(p => p.t[i]));
      let cross = 0, topicSS = 0;
      for (const p of P) {
        const deviation = p.t[i] - topicMean;
        cross += deviation * (p.tone - valenceMean);
        topicSS += deviation ** 2;
      }
      return { name, r: cross / Math.sqrt(topicSS * valenceSS) };
    }).sort((a, b) => a.r - b.r);
    plot(element("div", box, "plot"), [{
      type: "bar", orientation: "h", y: rows.map(d => d.name), x: rows.map(d => d.r),
      marker: { color: rows.map(d => d.r < 0 ? "#ab532c" : "#147b83") },
      text: rows.map(d => d.r.toFixed(3)), textposition: "outside",
      textfont: { color: "#273c41" }, cliponaxis: false,
      hovertemplate: "%{y}<br>Pearson r = %{x:.3f}<extra></extra>"
    }], {
      height: 400, bargap: 0.36, showlegend: false,
      margin: { l: 12, r: 14, t: 14, b: 56 },
      xaxis: { title: { text: "Correlation with sentiment valence (Pearson r)" },
        range: [-0.2, 0.2], dtick: 0.1, zeroline: true, zerolinecolor: "#667478", fixedrange: true },
      yaxis: { autorange: "reversed", showgrid: false, fixedrange: true }
    });
    return;
  }
  let m = $("measure").value;
  if ($("compareMode").value === "format") {
    let labels = spec(m)[0];
    let scale =
      m === "em"
        ? "Mean classifier score"
        : m === "topic"
          ? "Mean topic weight (%)"
          : "Mean share of sentence units (%)";
    plot(
      element("div", box, "plot"),
      ["Event", "Podcast"].map((kind, k) => ({
        type: "bar",
        orientation: "h",
        name: kind + "s",
        y: labels,
        x: labels.map((_, j) => mean(group(kind).map((i) => vector(i, m)[j]))),
        marker: { color: ["#ad502a", "#236b89"][k] },
        hovertemplate: "%{y} · %{x:.3g}<extra>" + kind + "s</extra>",
      })),
      {
        height: Math.max(360, labels.length * 48 + 100),
        barmode: "group",
        xaxis: { title: { text: scale }, rangemode: "tozero" },
        yaxis: { autorange: "reversed" },
        legend: { orientation: "h", y: -0.13 },
      },
    );
    return;
  }
  const wrap = element("div", box, "chartScroll"),
    el = element("div", wrap, "plot");
  el.style.minWidth = "830px";
  const z = all.map((i) =>
    all.map((j) =>
      i === j
        ? null
        : D.sim[m]
          ? D.sim[m][i][j]
          : jsSimilarity(
              m === "emotion"
                ? ranked.map((k) => emSession[i][k])
                : toneVector(i),
              m === "emotion"
                ? ranked.map((k) => emSession[j][k])
                : toneVector(j),
            ),
    ),
  );
  const observed = z
    .flat()
    .filter((v) => v !== null)
    .sort((a, b) => a - b);
  let mid = observed[Math.floor(observed.length / 2)],
    lo = observed[0],
    hi = observed.at(-1),
    pivot = Math.max(0.01, Math.min(0.99, (mid - lo) / (hi - lo || 1)));
  plot(
    el,
    [
      {
        type: "heatmap",
        x: all.map(nameOf),
        y: all.map(nameOf),
        z,
        zmin: lo,
        zmax: hi,
        colorscale: [
          [0, "#244b85"],
          [pivot, "#fbf6e8"],
          [1, "#a73339"],
        ],
        hoverongaps: false,
        colorbar: { title: { text: "Similarity" } },
        hovertemplate: "%{y}<br>%{x}<br>Similarity %{z:.3f}<extra></extra>",
      },
    ],
    {
      height: 870,
      xaxis: { tickangle: -62, tickfont: { size: 11 } },
      yaxis: { autorange: "reversed", tickfont: { size: 11 } },
    },
  );
}
$("compareMode").onchange = setMeasures;
$("measure").onchange = comparisons;
function keywords() {
  let q = $("query").value.trim().toLowerCase().replaceAll("’", "'"),
    el = $("keywordPlot");
  let root = Object.hasOwn(features.aliases, q) ? features.aliases[q] : q,
    counts = Object.hasOwn(features.counts, root)
      ? features.counts[root]
      : null;
  if (!counts) {
    Plotly.purge(el);
    $("keywordSummary").textContent = q
      ? "No indexed matches. Enter one word."
      : "Enter one word.";
    return;
  }
  const rate = (i) => (1000 * counts[i]) / features.denoms[i],
    sorted = [...all].sort((a, b) => rate(b) - rate(a) || a - b);
  $("keywordSummary").textContent =
    root +
    " · " +
    counts.reduce((a, b) => a + b, 0).toLocaleString() +
    " occurrences";
  plot(
    el,
    [
      {
        type: "bar",
        orientation: "h",
        y: sorted.map(nameOf),
        x: sorted.map(rate),
        customdata: sorted.map((i) => [counts[i], features.denoms[i]]),
        marker: {
          color: sorted.map((i) =>
            S[i].kind === "Event" ? "#ad502a" : "#236b89",
          ),
        },
        hovertemplate:
          "%{y}<br>%{x:.2f} per 1,000<br>%{customdata[0]} of %{customdata[1]} indexed words<extra></extra>",
      },
    ],
    {
      height: 730,
      xaxis: { title: { text: "Occurrences per 1,000 indexed words" } },
      yaxis: { autorange: "reversed" },
    },
  );
}
$("query").oninput = keywords;
for (let [f, n] of [
  ["sessions.csv", "Session measures (CSV)"],
  ["passages.csv", "Passage measures (CSV)"],
  ["tables/network_edges.csv", "Network connections (CSV)"],
  ["atlas-rebuild.zip", "Rebuild the atlas (ZIP)"],
]) {
  let a = element("a", $("downloads"), "", n);
  a.href = f;
  a.download = f;
}
const views = {
  clouds,
  keywords,
  landscape: drawLand,
  network: drawNet,
  comparisons,
  sessions: breakdown,
  profiles,
  methods: () => {},
};
function openTab() {
  let key = location.hash.slice(1);
  if (!Object.hasOwn(views, key)) key = "clouds";
  document
    .querySelectorAll("main>section")
    .forEach((el) => (el.hidden = el.id !== key));
  document
    .querySelectorAll("nav a")
    .forEach((a) =>
      a.hash === "#" + key
        ? a.setAttribute("aria-current", "page")
        : a.removeAttribute("aria-current"),
    );
  views[key]();
}
for (const k of ["topic", "tone", "em"]) opt($("measure"), k, display[k]);
window.addEventListener("hashchange", openTab);
let timer;
window.addEventListener("resize", () => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (!document.querySelector(".expandedPlot, .plot:fullscreen, .stage:fullscreen, .instrument:fullscreen")) openTab();
  }, 120);
});
openTab();

const fullscreen = $("fullscreen");
fullscreen.hidden = !document.fullscreenEnabled;
fullscreen.onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    fullscreen.title = "Use your browser’s full-screen command";
    fullscreen.setAttribute("aria-label", fullscreen.title);
  }
};
document.addEventListener("fullscreenchange", () => {
  fullscreen.title = document.fullscreenElement ? "Exit full screen" : "Full screen";
  fullscreen.setAttribute("aria-label", fullscreen.title);
});
