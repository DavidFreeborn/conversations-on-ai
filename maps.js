"use strict";
const D = atlas,
  S = D.s,
  P = D.p,
  $ = (id) => document.getElementById(id),
  nameOf = (i) => S[i].code + " · " + S[i].short;
const opt = (el, value, label) => el.add(new Option(label, value));
function element(tag, parent, cls, content) {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (content != null) el.textContent = content;
  parent.append(el);
  return el;
}
function svgEl(tag, attrs, parent) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  parent.append(el);
  return el;
}
// Use one reference population so filtering never changes a passage's colour.
const toneMean = P.reduce((sum, p) => sum + p.tone, 0) / P.length;
const toneSD = Math.sqrt(P.reduce((sum, p) => sum + (p.tone - toneMean) ** 2, 0) / P.length);
const tonePalettes = [
  ["#b63808", "#ee7714", "#93928e", "#008fb3", "#005da6"],
  ["#ff762f", "#ffb136", "#a9acb5", "#22d6eb", "#54a7ff"],
];
function rgb(hex) {
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
}
const toneTables = tonePalettes.map(palette => {
  const stops = palette.map(rgb);
  return Array.from({ length: 257 }, (_, i) => {
    const k = Math.min(3, Math.floor(i / 64)), f = i / 64 - k;
    return "rgb(" + stops[k].map((v, j) => Math.round(v + (stops[k + 1][j] - v) * f)).join(",") + ")";
  });
});
function nightColour(hex) {
  const channels = rgb(hex);
  const factor = 167 / (Math.max(...channels) || 1);
  return "rgb(" + channels.map(v => Math.round(75 + v * factor)).join(",") + ")";
}
const nightColours = S.map(s => nightColour(s.paint));
const nightTopics = D.tc.map(nightColour);
const dominant = new Map(P.map(p => [p, p.t.indexOf(Math.max(...p.t))]));
function sessionColour(i, dark) { return dark ? nightColours[i] : S[i].paint; }
function passageColour(p, mode, dark) {
  if (mode === "session") return sessionColour(p.s, dark);
  if (mode === "topic") return (dark ? nightTopics : D.tc)[dominant.get(p)];
  const v = mode === "raw" ? p.tone : (p.tone - toneMean) / (2 * (toneSD || 1));
  return toneTables[Number(dark)][Math.round(128 * (1 + Math.max(-1, Math.min(1, v))))];
}
function passageHover(stage) {
  const tip = element("div", stage, "pointTip");
  tip.hidden = true;
  return {
    hide() { tip.hidden = true; },
    show(i, x, y, passage) {
      const topic = passage ? dominant.get(passage) : null;
      const label = S[i].code + " · " + S[i].name + (passage ? "\n" + D.topics[topic] : "");
      if (tip.textContent !== label) {
        tip.textContent = label;
        tip.classList.toggle("topicTip", !!passage);
        tip.style.color = passage ? nightTopics[topic] : "";
      }
      tip.hidden = false;
      tip.style.left = Math.max(2, Math.min(x + 10, stage.clientWidth - tip.offsetWidth - 4)) + "px";
      tip.style.top = (y > tip.offsetHeight + 12 ? y - tip.offsetHeight - 8 : y + 10) + "px";
    },
  };
}
function addPlotFullscreen(panel, toolbar, onResize) {
  const b = element("button", toolbar, "expandPlot", "Full screen");
  b.textContent = "⛶";
  b.title = "Full screen";
  b.setAttribute("aria-label", b.title);
  let expanded = false;
  const sync = () => {
    const next = panel === document.fullscreenElement || panel.classList.contains("expandedPlot");
    if (next === expanded) return;
    expanded = next;
    b.title = next ? "Exit full screen" : "Full screen";
    b.setAttribute("aria-label", b.title);
    b.setAttribute("aria-pressed", next);
    requestAnimationFrame(() => onResize(next));
  };
  b.onclick = async () => {
    if (panel.classList.contains("expandedPlot")) panel.classList.remove("expandedPlot");
    else if (document.fullscreenElement === panel) await document.exitFullscreen();
    else {
      try { await panel.requestFullscreen(); }
      catch { panel.classList.add("expandedPlot"); }
    }
    sync();
  };
  panel.addEventListener("fullscreenchange", sync);
  panel.addEventListener("keydown", e => {
    if (e.key === "Escape" && panel.classList.contains("expandedPlot")) {
      e.stopPropagation();
      panel.classList.remove("expandedPlot");
      sync();
    }
  });
}
function inside(x, y, poly) {
  let yes = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    let [a, b] = poly[i],
      [c, d] = poly[j];
    if (b > y != d > y && x < ((c - a) * (y - b)) / (d - b) + a) yes = !yes;
  }
  return yes;
}
function mapInstrument(prefix) {
  const land = prefix === "land",
    svg = $(prefix + "SVG"),
    legend = $(prefix + "Legend"),
    scope = $(prefix + "Scope"),
    labels = $(prefix + "Labels"),
    tools = $(prefix + "Tools"),
    selection = new Set();
  let zoom = 1,
    dx = 0,
    dy = 0,
    drag = null,
    points = [],
    polys = [],
    nodes = [],
    edges = [],
    visible = [];
  const stage = svg.closest(".stage");
  const hover = passageHover(stage);
  const settings = scope.closest(".controls");
  const darkLabel = element("label", settings);
  const dark = element("input", darkLabel);
  dark.type = "checkbox";
  dark.checked = land;
  stage.classList.toggle("darkPlot", dark.checked);
  darkLabel.append(" Black background");
  dark.onchange = () => {
    stage.classList.toggle("darkPlot", dark.checked);
    rebuildLegend();
    draw();
  };
  settings.append(tools);
  const orbitTools = land ? element("div", settings, "tools") : null;
  const draw3 = land ? spatialView($("three"), $("chooser"), toggle, selection, hover, orbitTools, dark) : null;
  const options = element("div", stage, "plotOptions");
  addPlotFullscreen(land ? stage.closest(".instrument") : stage, options, draw);
  if (land) {
    const key = $("topicKey").querySelector("div");
    D.topics.forEach((topic, t) => {
      const label = element("span", key, "", topic);
      label.style.setProperty("--day", D.tc[t]);
      label.style.setProperty("--night", nightTopics[t]);
    });
  }
  const is3 = () => land && $("dimension").value === "3";
  for (const [v, l] of [
    ["all", "All conversations"],
    ["Event", "Events"],
    ["Podcast", "Podcasts"],
  ])
    opt(scope, v, l);
  function toggle(i) {
    selection.has(i) ? selection.delete(i) : selection.add(i);
    draw();
  }
  function clear() {
    selection.clear();
    if (land) $("chooser").hidden = true;
    draw();
  }
  function filtered() {
    return S.map((_, i) => i).filter(
      (i) => scope.value === "all" || S[i].kind === scope.value,
    );
  }
  function rebuildLegend() {
    legend.replaceChildren();
    for (const kind of ["Event", "Podcast"]) {
      const ids = filtered().filter((i) => S[i].kind === kind);
      if (!ids.length) continue;
      element("h4", legend, "legendGroup", kind + "s");
      for (const i of ids) {
        let b = element("button", legend, "legendBtn");
        b.dataset.i = i;
        let sw = element("span", b, "swatch " + kind);
        sw.style.background = sessionColour(i, dark.checked);
        element("span", b, "", nameOf(i));
        b.onclick = () => toggle(i);
      }
    }
  }
  function pathOnGraph(a, b) {
    let q = [[a]],
      visited = new Set([a]);
    for (let h = 0; h < q.length; h++) {
      let path = q[h],
        last = path.at(-1);
      if (last === b) return path;
      for (let [i, j] of edges) {
        let n = i === last ? j : j === last ? i : null;
        if (n !== null && !visited.has(n)) {
          visited.add(n);
          q.push([...path, n]);
        }
      }
    }
    return [];
  }
  function networkDetail(chosen, path) {
    const box = $("netDetail");
    box.replaceChildren();
    if (!chosen.length) {
      box.textContent = "";
      return;
    }
    if (chosen.length === 1) {
      let i = chosen[0];
      element(
        "strong",
        box,
        "",
        nameOf(i) + " · neighbours by cosine similarity ",
      );
      let ns = edges
        .filter((e) => e.includes(i))
        .map((e) => e.find((j) => j !== i))
        .sort(
          (a, b) =>
            D.sim[$("metric").value][i][b] - D.sim[$("metric").value][i][a],
        );
      for (let j of ns) {
        let b = element(
          "button",
          box,
          "",
          nameOf(j) + " · " + D.sim[$("metric").value][i][j].toFixed(2),
        );
        b.onclick = () => toggle(j);
      }
      if (!ns.length) box.append("None in this view.");
    } else if (chosen.length === 2) {
      box.textContent = path.length
        ? "Shortest path (" +
          (path.length - 1) +
          (path.length === 2 ? " link) · " : " links) · ") +
          path.map(nameOf).join(" → ")
        : "These sessions have no connecting path in this view.";
    } else
      box.textContent =
        chosen.length + " sessions selected. Select two to trace a path.";
  }
  function draw() {
    hover.hide();
    visible = filtered();
    let chosen = visible.filter((i) => selection.has(i)),
      active = chosen.length > 0;
    legend
      .querySelectorAll("button")
      .forEach((b) =>
        b.setAttribute("aria-pressed", selection.has(+b.dataset.i)),
      );
    if (land)
      for (const kind of ["Event", "Podcast"]) {
        $("highlight" + kind).setAttribute(
          "aria-pressed",
          S.every((s, i) => s.kind !== kind || selection.has(i)),
        );
      }
    const mode = land ? $("landColour").value : "session";
    if (land) {
      $("spinLabel").hidden = orbitTools.hidden = !is3();
      const key = $("toneKey");
      key.hidden = mode !== "raw" && mode !== "normal";
      $("topicKey").hidden = mode !== "topic";
      if (!key.hidden) {
        key.querySelector(".ramp").style.background = "linear-gradient(to right," + tonePalettes[Number(dark.checked)].join(",") + ")";
        key.firstChild.textContent = mode === "raw" ? "Passage valence" : "Passage valence relative to corpus";
        key.querySelector(".ticks").textContent = mode === "raw" ? "−1                 0                 +1" : "≤ −2 SD         Mean         ≥ +2 SD";
      }
      legend.classList.toggle("toneMode", mode !== "session");
    }
    if (is3()) {
      svg.style.display = "none";
      tools.hidden = true;
      $("three").hidden = false;
      draw3(visible, labels.checked);
      return;
    }
    svg.style.display = "block";
    tools.hidden = false;
    if (land) $("three").hidden = true;
    let w = svg.clientWidth,
      h = svg.clientHeight;
    if (!w || !h) return;
    let metric = $("metric").value,
      net = D.net[metric],
      all = land ? P.map((p) => p.xy) : Object.values(net.pos);
    let xs = all.map((p) => p[0]),
      ys = all.map((p) => p[1]),
      xmin = Math.min(...xs),
      xmax = Math.max(...xs),
      ymin = Math.min(...ys),
      ymax = Math.max(...ys);
    const pad = land ? 15 : 30,
      insetX = land ? (w-2*pad)*0.035 : 0, insetY = land ? (h-2*pad)*0.035 : 0,
      project = ([x, y]) => [
        pad + insetX + ((w - 2 * (pad + insetX)) * (x - xmin)) / (xmax - xmin),
        h - pad - insetY - ((h - 2 * (pad + insetY)) * (y - ymin)) / (ymax - ymin),
      ];
    svg.replaceChildren();
    const g = svgEl(
      "g",
      { transform: "translate(" + dx + " " + dy + ") scale(" + zoom + ")" },
      svg,
    );
    const shape = (i, x, y, r, attrs) =>
      svgEl(
        S[i].kind === "Event" ? "rect" : "circle",
        Object.assign(
          S[i].kind === "Event"
            ? { x: x - r, y: y - r, width: 2 * r, height: 2 * r, rx: r * 0.17 }
            : { cx: x, cy: y, r },
          attrs,
        ),
        g,
      );
    const order = [...visible.filter((i) => !selection.has(i)), ...chosen];
    nodes = [];
    points = [];
    polys = [];
    if (land) {
      for (let i of order) {
        for (let poly of (mode === "session" ? S[i].regions : [])) {
          let arr = poly.map(project);
          polys.push([i, arr]);
          svgEl(
            "polygon",
            {
              points: arr.map((p) => p.join(",")).join(" "),
              fill: sessionColour(i, dark.checked),
              "fill-opacity": selection.has(i) ? 0.19 : active ? 0.029 : 0.065,
              stroke: sessionColour(i, dark.checked),
              "stroke-opacity": selection.has(i) ? 0.85 : 0.17,
              "stroke-width": selection.has(i) ? 1.8 : 0.7,
            },
            g,
          );
        }
      }
      for (let i of order) {
        for (const p of P) {
          if (p.s !== i) continue;
          let [x, y] = project(p.xy);
          points.push([i, x, y, p]);
          shape(i, x, y, selection.has(i) ? 3.8 : dark.checked ? 2.7 : 2.4, {
            fill: passageColour(p, mode, dark.checked),
            opacity: selection.has(i) ? 1 : active ? 0.26 : mode !== "session" || dark.checked ? 0.96 : 0.77,
          });
        }
        nodes[i] = project(S[i].center);
      }
    } else {
      nodes = S.map((_, i) => project(net.pos[i]));
      edges = net.edges.filter(
        ([i, j]) => visible.includes(i) && visible.includes(j),
      );
      let path = chosen.length === 2 ? pathOnGraph(...chosen) : [];
      const strengths = net.edges.map(([a, b]) => D.sim[metric][a][b]);
      const minimum = Math.min(...strengths);
      const span = Math.max(...strengths) - minimum || 1;
      let neighbors = new Set();
      for (let [i, j] of edges) {
        let touch =
          chosen.length === 1 && (selection.has(i) || selection.has(j));
        if (touch) {
          neighbors.add(i);
          neighbors.add(j);
        }
        let onPath = path.some(
          (a, n) =>
            n &&
            ((a === i && path[n - 1] === j) || (a === j && path[n - 1] === i)),
        );
        let [x1, y1] = nodes[i],
          [x2, y2] = nodes[j];
        const weight = (D.sim[metric][i][j] - minimum) / span;
        svgEl(
          "line",
          {
            x1,
            y1,
            x2,
            y2,
            stroke: onPath || touch ? "#2f555b" : "#66797d",
            "stroke-opacity": onPath || touch ? 0.92 : active ? 0.24 : 0.38 + weight * 0.52,
            "stroke-width": (onPath || touch ? 1.8 : 0.8) + weight * 5,
          },
          g,
        );
      }
      for (let i of order) {
        let [x, y] = nodes[i];
        const scores = net.centrality[$("central").value];
        const radius = scores
          ? 5.5 + 8 * Math.sqrt(scores[i] / (Math.max(...scores) || 1))
          : 7.7;
        shape(i, x, y, radius + (selection.has(i) ? 2 : 0), {
          fill: sessionColour(i, dark.checked),
          opacity:
            !active || selection.has(i) || neighbors.has(i) || path.includes(i)
              ? 1
              : 0.61,
          stroke: selection.has(i) ? "#172c33" : "white",
          "stroke-width": selection.has(i) ? 2.5 : 1.5,
          "data-node": i,
        });
      }
      networkDetail(chosen, path);
      const rank = $("centralRank");
      rank.replaceChildren();
      const scores = net.centrality[$("central").value];
      if (scores) {
        element("strong", rank, "", "Highest centrality in view ");
        for (const i of [...visible]
          .sort((a, b) => scores[b] - scores[a])
          .filter(
            (i, _, arr) =>
              scores[i] >= scores[arr[Math.min(2, arr.length - 1)]],
          )) {
          const b = element(
            "button",
            rank,
            "",
            nameOf(i) + " · " + Number(scores[i].toFixed(3)),
          );
          b.onclick = () => toggle(i);
        }
      }
    }
    if (labels.checked) {
      let placed = [];
      for (let i of [...chosen, ...visible.filter((i) => !selection.has(i))]) {
        let [x, y] = nodes[i],
          text = nameOf(i),
          width = Math.min(w - 10, text.length * 6.1);
        let tx = Math.max(3, Math.min(w - width - 3, x + 10)),
          ty = Math.max(14, Math.min(h - 5, y - 9));
        for (let attempt = 0; attempt < 26; attempt++) {
          let cy = Math.max(
            13,
            Math.min(
              h - 4,
              ty + (attempt % 2 ? 1 : -1) * Math.ceil(attempt / 2) * 13,
            ),
          );
          if (
            !placed.some(
              ([a, b, c]) =>
                Math.abs(b - cy) < 13 && tx < a + c && tx + width > a,
            )
          ) {
            ty = cy;
            break;
          }
        }
        placed.push([tx, ty, width]);
        if (Math.abs(ty - y) > 17)
          svgEl(
            "line",
            {
              x1: x,
              y1: y,
              x2: tx,
              y2: ty - 3,
              stroke: "#849492",
              "stroke-width": 0.6,
            },
            g,
          );
        svgEl(
          "text",
          {
            x: tx,
            y: ty,
            fill: "#1c3439",
            opacity: active && !selection.has(i) ? 0.66 : 1,
          },
          g,
        ).textContent = text;
      }
    }
  }
  function zoomAt(f, x, y) {
    let newZ = Math.max(0.45, Math.min(14, zoom * f));
    dx = x - ((x - dx) * newZ) / zoom;
    dy = y - ((y - dy) * newZ) / zoom;
    zoom = newZ;
    draw();
  }
  for (const [label, action] of [
    ["+", "Zoom in"],
    ["−", "Zoom out"],
    ["↺", "Reset view"],
  ]) {
    let b = element("button", tools, "", label);
    b.title = action;
    b.setAttribute("aria-label", action);
    b.onclick = () => {
      if (label === "↺") {
        zoom = 1;
        dx = dy = 0;
        draw();
      } else
        zoomAt(
          label === "+" ? 1.3 : 1 / 1.3,
          svg.clientWidth / 2,
          svg.clientHeight / 2,
        );
    };
  }
  svg.onwheel = (e) => {
    e.preventDefault();
    let r = svg.getBoundingClientRect();
    zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
  };
  svg.onpointerleave = () => hover.hide();
  svg.onpointerdown = (e) => {
    hover.hide();
    drag = { x: e.clientX, y: e.clientY, dx, dy, moved: false };
    svg.setPointerCapture(e.pointerId);
    if (land) $("chooser").hidden = true;
  };
  svg.onpointermove = (e) => {
    if (!drag) {
      const r = svg.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      let hit = null, passage = null, best = Infinity;
      if (land) {
        for (const [i, px, py, p] of points) {
          const d = Math.hypot(x - (dx + zoom * px), y - (dy + zoom * py));
          if (d <= Math.max(5, 3.8 * zoom) && d <= best) { hit = i; passage = p; best = d; }
        }
      } else if (e.target.hasAttribute("data-node")) hit = +e.target.dataset.node;
      if (hit === null) hover.hide(); else hover.show(hit, x, y, passage);
      return;
    }
    let x = e.clientX - drag.x,
      y = e.clientY - drag.y;
    if (drag.moved || Math.hypot(x, y) > 4) {
      drag.moved = true;
      dx = drag.dx + x;
      dy = drag.dy + y;
      svg.firstChild?.setAttribute(
        "transform",
        "translate(" + dx + " " + dy + ") scale(" + zoom + ")",
      );
    }
  };
  svg.onpointercancel = () => (drag = null);
  svg.onpointerup = (e) => {
    if (!drag) return;
    let moved = drag.moved;
    drag = null;
    if (moved) return;
    let r = svg.getBoundingClientRect(),
      sx = e.clientX - r.left,
      sy = e.clientY - r.top,
      x = (sx - dx) / zoom,
      y = (sy - dy) / zoom;
    let candidates = land
      ? [
          ...new Set(
            points
              .filter(([i, a, b]) => Math.hypot(a - x, b - y) < 7 / zoom)
              .map((p) => p[0]),
          ),
        ]
      : visible.filter(
          (i) => Math.hypot(nodes[i][0] - x, nodes[i][1] - y) < 13 / zoom,
        );
    if (land && !candidates.length)
      candidates = [
        ...new Set(polys.filter(([i, p]) => inside(x, y, p)).map((p) => p[0])),
      ];
    if (candidates.length === 1 || !land) {
      if (candidates.length) toggle(candidates[0]);
      return;
    }
    if (candidates.length) {
      let menu = $("chooser");
      menu.replaceChildren();
      menu.hidden = false;
      menu.style.left = Math.max(0, Math.min(sx, r.width - 235)) + "px";
      menu.style.top = Math.max(0, Math.min(sy, r.height - 210)) + "px";
      for (let i of candidates) {
        let b = element("button", menu, "", nameOf(i));
        b.setAttribute("aria-pressed", selection.has(i));
        b.onclick = () => {
          toggle(i);
          b.setAttribute("aria-pressed", selection.has(i));
        };
      }
    }
  };
  svg.onkeydown = (e) => {
    if (["+", "=", "-"].includes(e.key))
      zoomAt(
        e.key === "-" ? 0.8 : 1.25,
        svg.clientWidth / 2,
        svg.clientHeight / 2,
      );
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      dx += { ArrowLeft: 24, ArrowRight: -24 }[e.key] || 0;
      dy += { ArrowUp: 24, ArrowDown: -24 }[e.key] || 0;
      draw();
    }
  };
  scope.onchange = () => {
    if (land) $("chooser").hidden = true;
    rebuildLegend();
    draw();
  };
  if (land) {
    $("landColour").onchange = draw;
    $("spin").onchange = draw;
  }
  labels.onchange = draw;
  $(prefix + "Clear").onclick = clear;
  if (land)
    $("dimension").onchange = () => {
      $("chooser").hidden = true;
      draw();
    };
  else $("metric").onchange = draw;
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !svg.closest("section").hidden) clear();
  });
  if (land)
    for (const kind of ["Event", "Podcast"]) {
      $("highlight" + kind).onclick = () => {
        scope.value = "all";
        rebuildLegend();
        const ids = S.map((_, i) => i).filter((i) => S[i].kind === kind),
          remove = ids.every((i) => selection.has(i));
        for (const i of ids) remove ? selection.delete(i) : selection.add(i);
        $("chooser").hidden = true;
        draw();
      };
    }
  else $("central").onchange = draw;
  rebuildLegend();
  return draw;
}
const drawLand = mapInstrument("land"),
  drawNet = mapInstrument("net");
