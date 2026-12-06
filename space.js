"use strict";
// Orthographic projection of the independent three-dimensional passage embedding.
function spatialView(box, menu, toggle, selected, hover, controls, dark) {
  const canvas = element("canvas", box, "spatialCanvas");
  const ctx = canvas.getContext("2d");
  const svg = svgEl(
    "svg",
    {
      tabindex: 0,
      role: "img",
      "aria-label":
        "3D semantic landscape. Drag to rotate, Shift-drag to pan. Use arrow keys to rotate.",
    },
    box,
  );
  const world = D.xyz,
    mid = [0, 1, 2].map(
      (j) =>
        (Math.min(...world.map((p) => p[j])) +
          Math.max(...world.map((p) => p[j]))) /
        2,
    );
  const vectors = world.map((p) => p.map((v, j) => v - mid[j]));
  const radius = Math.max(...vectors.map((p) => Math.hypot(...p)));
  const centroids = S.map((_, i) => {
    let a = vectors.filter((_, j) => P[j].s === i);
    return mid.map((_, j) => a.reduce((s, p) => s + p[j], 0) / a.length);
  });
  let yaw = 0.57,
    pitch = -0.26,
    k = 0.93,
    dx = 0,
    dy = 0,
    ids = [],
    labels = false,
    points = [],
    drag = null,
    pending = false;
  function changeZoom(f, x, y) {
    hover.hide();
    let next = Math.min(12, Math.max(0.4, k * f));
    dx = x - ((x - dx) * next) / k;
    dy = y - ((y - dy) * next) / k;
    k = next;
    draw();
  }
  for (let [symbol, action] of [
    ["+", "Zoom in"],
    ["−", "Zoom out"],
    ["↺", "Reset 3D view"],
  ]) {
    let b = element("button", controls, "", symbol);
    b.title = action;
    b.setAttribute("aria-label", action);
    b.onclick = () => {
      if (symbol === "↺") {
        k = 0.93;
        dx = dy = 0;
        yaw = 0.57;
        pitch = -0.26;
        draw();
      } else changeZoom(symbol === "+" ? 1.25 : 0.8, 0, 0);
    };
  }
  ctx.font = '600 11px "Segoe UI", sans-serif';
  const labelWidths = S.map((_, i) => ctx.measureText(nameOf(i)).width);
  let pointer = null;
  function updateHover() {
    if (!pointer) return;
    const rect = svg.getBoundingClientRect(), x = pointer[0] - rect.left, y = pointer[1] - rect.top;
    let nearest = null, best = 25;
    for (const [, px, py, , j] of points) {
      const distance = (px - x) ** 2 + (py - y) ** 2;
      if (distance <= best) { best = distance; nearest = P[j]; }
    }
    if (nearest) hover.show(nearest.s, x, y, nearest);
    else hover.hide();
  }
  function draw() {
    let w = svg.clientWidth,
      h = svg.clientHeight;
    if (!w || !h) return;
    let scale = (k * 0.52 * Math.min(w, h)) / radius,
      cy = Math.cos(yaw),
      sy = Math.sin(yaw),
      cp = Math.cos(pitch),
      sp = Math.sin(pitch);
    const project = ([x, y, z]) => {
      let horizontal = cy * x + sy * z,
        depth = cy * z - sy * x;
      return [
        w / 2 + dx + scale * horizontal,
        h / 2 + dy - scale * (cp * y - sp * depth),
        sp * y + cp * depth,
      ];
    };
    points = vectors
      .flatMap((p, j) =>
        ids.includes(P[j].s) ? [[P[j].s, ...project(p), j]] : [],
      )
      .sort((a, b) => a[3] - b[3]);
    let active = ids.some((i) => selected.has(i)),
      g = document.createDocumentFragment();
    const ratio = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const mode = $("landColour").value;
    for (const [i, x, y, z, j] of points) {
      const picked = selected.has(i), r = (picked ? 4.2 : 2.85) * (1 + 0.23 * z / radius);
      ctx.fillStyle = passageColour(P[j], mode, dark.checked);
      ctx.globalAlpha = picked ? 0.98 : active ? 0.24 : 0.95;
      if (S[i].kind === "Event") ctx.fillRect(x-r, y-r, 2*r, 2*r);
      else {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (labels && dark.checked) {
      const anchors = ids.map(i => ({ i, xy: project(centroids[i]) }));
      for (const left of [true, false]) {
        const column = anchors.filter(({ xy }) => (xy[0] < w / 2) === left)
          .sort((a, b) => a.xy[1] - b.xy[1]);
        const gap = Math.min(15, (h - 24) / Math.max(1, column.length - 1));
        let last = 12 - gap;
        for (const [n, { i, xy: [ax, ay] }] of column.entries()) {
          const title = nameOf(i);
          const width = labelWidths[i];
          const x = left ? Math.max(width + 4, Math.min(w / 2 - 3, ax - 9))
                         : Math.min(w - width - 4, Math.max(w / 2 + 3, ax + 9));
          const y = Math.min(h - 6 - (column.length - 1 - n) * gap, Math.max(last + gap, ay - 5));
          if (Math.abs(y - ay) > 12) {
            svgEl("line", { x1: ax, y1: ay, x2: x, y2: y - 3, opacity: 0.45, "stroke-width": 0.7 }, g);
          }
          svgEl("text", { x, y, "text-anchor": left ? "end" : "start" }, g).textContent = title;
          last = y;
        }
      }
    } else if (labels) {
      for (let i of ids) {
        let [x, y] = project(centroids[i]);
        svgEl("text", { x: x + 5, y: y - 6, fill: "#193437" }, g).textContent =
          nameOf(i);
      }
    }
    svg.replaceChildren(g);
    updateHover();
    svg.dataset.camera = [yaw, pitch, k, dx, dy].join(",");
  }
  function redraw() {
    if (!pending) {
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        draw();
      });
    }
  }
  svg.onpointerleave = () => { pointer = null; hover.hide(); };
  svg.onpointerdown = (e) => {
    pointer = null;
    hover.hide();
    menu.hidden = true;
    svg.setPointerCapture(e.pointerId);
    drag = {
      x: e.clientX,
      y: e.clientY,
      yaw,
      pitch,
      dx,
      dy,
      pan: e.shiftKey,
      moved: false,
    };
  };
  svg.onpointermove = (e) => {
    if (!drag) {
      pointer = [e.clientX, e.clientY];
      updateHover();
      return;
    }
    let x = e.clientX - drag.x,
      y = e.clientY - drag.y;
    if (drag.moved || Math.hypot(x, y) > 4) {
      drag.moved = true;
      if (drag.pan) {
        dx = drag.dx + x;
        dy = drag.dy + y;
      } else {
        yaw = drag.yaw + x * 0.008;
        pitch = Math.max(-1.55, Math.min(1.55, drag.pitch + y * 0.008));
      }
      redraw();
    }
  };
  svg.onpointercancel = () => (drag = null);
  svg.onpointerup = (e) => {
    if (!drag) return;
    let moved = drag.moved;
    drag = null;
    if (moved) return;
    let rect = svg.getBoundingClientRect(),
      x = e.clientX - rect.left,
      y = e.clientY - rect.top;
    const hits = [
      ...new Set(
        points
          .slice()
          .reverse()
          .filter((p) => Math.hypot(p[1] - x, p[2] - y) < 6.5)
          .map((p) => p[0]),
      ),
    ];
    if (hits.length === 1) toggle(hits[0]);
    if (hits.length > 1) {
      menu.replaceChildren();
      menu.hidden = false;
      menu.style.left = Math.max(0, Math.min(x, rect.width - 230)) + "px";
      menu.style.top = Math.max(0, Math.min(y, rect.height - 210)) + "px";
      for (const i of hits) {
        let b = element("button", menu, "", nameOf(i));
        b.setAttribute("aria-pressed", selected.has(i));
        b.onclick = () => {
          toggle(i);
          b.setAttribute("aria-pressed", selected.has(i));
        };
      }
    }
  };
  svg.onwheel = (e) => {
    e.preventDefault();
    let r = svg.getBoundingClientRect();
    changeZoom(
      Math.exp(-e.deltaY * 0.0015),
      e.clientX - r.left - r.width / 2,
      e.clientY - r.top - r.height / 2,
    );
  };
  svg.onkeydown = (e) => {
    hover.hide();
    if (e.key.startsWith("Arrow")) {
      e.preventDefault();
      yaw += { ArrowLeft: -0.13, ArrowRight: 0.13 }[e.key] || 0;
      pitch += { ArrowUp: -0.13, ArrowDown: 0.13 }[e.key] || 0;
      draw();
    }
    if (["+", "=", "-"].includes(e.key))
      changeZoom(e.key === "-" ? 0.8 : 1.25, 0, 0);
  };
  let animation = 0, previous = 0, inView = true;
  function animate(now) {
    animation = 0;
    if (!inView || document.hidden || !box.getClientRects().length || !$("spin").checked) {
      previous = 0;
      return;
    }
    if (!drag && menu.hidden && previous) {
      yaw += Math.min(now - previous, 80) * 0.00012;
      draw();
    }
    previous = now;
    animation = requestAnimationFrame(animate);
  }
  function start() {
    if (!animation && $("spin").checked) animation = requestAnimationFrame(animate);
  }
  new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; if (inView) start(); }).observe(box);
  document.addEventListener("visibilitychange", () => { previous = 0; if (!document.hidden) start(); });
  return (visible, showLabels) => {
    ids = visible;
    labels = showLabels;
    draw();
    start();
  };
}
