// Geometry for the drawing tools that are not the original line / fib / position set.
import { tr } from "./i18n.js";
import { VolumeProfile } from "./volume-profile.js";

const FIB = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618, 2.618];
const FIB_EXT = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.272, 1.618, 2.618];
const PITCH = { pitchfork: "andrews", schiff: "schiff", modschiff: "modschiff", insidefork: "inside" };
const UP = "rgba(8,153,129,";
const DOWN = "rgba(242,54,69,";

export function drawExtra(layer, ctx, size, d, pts, color, def) {
  const [a, b, c] = pts;
  const line = (x1, y1, x2, y2) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  const ray = (p, q) => {
    const dx = q.x - p.x,
      dy = q.y - p.y,
      len = Math.hypot(dx, dy) || 1;
    line(p.x, p.y, p.x + (dx / len) * 1e5, p.y + (dy / len) * 1e5);
  };
  const poly = (list) => {
    if (!list || list.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(list[0].x, list[0].y);
    for (const p of list.slice(1)) if (p) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  };
  const tag = (txt, x, y) => {
    ctx.fillStyle = color;
    ctx.fillText(txt, x, y);
  };
  const price = (v) => layer.pane.formatPrice?.(v) ?? String(v);
  const nums = (fallback) => {
    const saved = d.style?.levels;
    if (!Array.isArray(saved) || !saved.length) return fallback;
    return saved.filter((l) => l.on !== false).map((l) => l.v);
  };
  const hlines = (x1, x2, rows) => {
    const left = Math.min(x1, x2),
      right = Math.max(x1, x2);
    for (const row of rows) {
      const y = layer.y(row.price);
      if (y == null) continue;
      ctx.globalAlpha = row.strong ? 1 : 0.65;
      line(left, y, right, y);
      ctx.globalAlpha = 1;
      tag(`${row.label} (${price(row.price)})`, left + 2, y - 8);
    }
  };
  const pitchfork = (mode) => {
    if (!c) return poly([a, b]);
    const mid = { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 };
    let origin = a;
    if (mode === "schiff") origin = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    if (mode === "modschiff") origin = { x: (a.x * 3 + b.x) / 4, y: (a.y * 3 + b.y) / 4 };
    if (mode === "inside") origin = { x: (a.x + mid.x) / 2, y: (a.y + mid.y) / 2 };
    const dx = mid.x - origin.x,
      dy = mid.y - origin.y;
    ray(origin, mid);
    ray(b, { x: b.x + dx, y: b.y + dy });
    ray(c, { x: c.x + dx, y: c.y + dy });
    return { origin, mid };
  };
  const stats = () => {
    const bars = Math.round((layer.pane.logicalOf?.(b.time) ?? 0) - (layer.pane.logicalOf?.(a.time) ?? 0));
    const diff = b.price - a.price;
    const pct = a.price ? (diff / a.price) * 100 : 0;
    const ang = (Math.atan2(-(b.y - a.y), b.x - a.x) * 180) / Math.PI;
    return { bars, diff, pct, ang };
  };
  const profile = (bars, x0) => {
    const st = d.style || {};
    if (st.showProfile === false) return;
    const prof = VolumeProfile.profile(bars, st.rows || 30, st.vaPct || 70);
    if (!prof) return;
    const maxW = Math.min(120, size.width * ((st.widthPct ?? 28) / 100));
    const growRight = st.place === "right";
    for (let k = 0; k < prof.total.length; k++) {
      const y1 = layer.y(prof.lo + k * prof.step);
      const y2 = layer.y(prof.lo + (k + 1) * prof.step);
      if (y1 == null || y2 == null) continue;
      const w = (prof.total[k] / prof.max) * maxW;
      const inVa = st.va !== false && k >= prof.vaLow && k <= prof.vaHigh;
      ctx.globalAlpha = st.poc !== false && k === prof.poc ? 0.9 : inVa ? 0.45 : 0.25;
      ctx.fillStyle = st.poc !== false && k === prof.poc ? "#f7a600" : color;
      ctx.fillRect(growRight ? x0 : x0 - w, Math.min(y1, y2), w, Math.max(1, Math.abs(y2 - y1) - 1));
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
  };

  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  if (d.type === "highlighter") {
    ctx.lineWidth = 14;
    ctx.globalAlpha = 0.35;
  }

  switch (d.type) {
    case "info":
    case "angle": {
      line(a.x, a.y, b.x, b.y);
      const s = stats();
      const txt = d.type === "angle"
        ? `${s.ang.toFixed(1)}°`
        : `${s.diff >= 0 ? "+" : ""}${price(s.diff)} (${s.pct >= 0 ? "+" : ""}${s.pct.toFixed(2)}%)  ${s.bars} ${tr("draw.bars", "bars")}  ${s.ang.toFixed(1)}°`;
      ctx.fillStyle = "#fff";
      const w = ctx.measureText(txt).width + 10;
      ctx.fillStyle = color;
      ctx.fillRect((a.x + b.x) / 2 - w / 2, (a.y + b.y) / 2 - 20, w, 16);
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      ctx.fillText(txt, (a.x + b.x) / 2, (a.y + b.y) / 2 - 12);
      ctx.textAlign = "left";
      ctx.fillStyle = color;
      break;
    }
    case "crossline":
      line(0, a.y, size.width, a.y);
      line(a.x, 0, a.x, size.height);
      tag(price(a.price), size.width - ctx.measureText(price(a.price)).width - 4, a.y - 10);
      break;
    case "regression": {
      const bars = layer.barsBetween(a.time, b.time);
      if (bars.length < 2) {
        line(a.x, a.y, b.x, b.y);
        break;
      }
      const n = bars.length;
      let sx = 0, sy = 0, sxx = 0, sxy = 0;
      bars.forEach((bar, i) => {
        sx += i;
        sy += bar.close;
        sxx += i * i;
        sxy += i * bar.close;
      });
      const den = n * sxx - sx * sx || 1;
      const slope = (n * sxy - sx * sy) / den;
      const intercept = (sy - slope * sx) / n;
      let ss = 0;
      bars.forEach((bar, i) => {
        const e = bar.close - (intercept + slope * i);
        ss += e * e;
      });
      const sd = Math.sqrt(ss / n) || 0;
      const x0 = layer.x(bars[0].time),
        x1 = layer.x(bars[n - 1].time);
      const yAt = (i, extra) => layer.y(intercept + slope * i + extra);
      if ([x0, x1, yAt(0, 0), yAt(n - 1, 0)].some((v) => v == null)) break;
      line(x0, yAt(0, 0), x1, yAt(n - 1, 0));
      line(x0, yAt(0, sd), x1, yAt(n - 1, sd));
      line(x0, yAt(0, -sd), x1, yAt(n - 1, -sd));
      break;
    }
    case "flattb":
      line(Math.min(a.x, b.x), b.y, Math.max(a.x, b.x), b.y);
      line(a.x, a.y, a.x, b.y);
      tag(price(b.price), Math.max(a.x, b.x) + 4, b.y);
      break;
    case "disjoint":
    case "fibchannel": {
      line(a.x, a.y, b.x, b.y);
      if (!c) break;
      const off = c.y - (a.y + ((b.y - a.y) * (c.x - a.x)) / (b.x - a.x || 1));
      const levels = d.type === "fibchannel" ? nums(FIB) : [1];
      for (const lv of levels) {
        ctx.globalAlpha = lv === 0.5 || lv === 0.618 || lv === 1 ? 1 : 0.65;
        if (lv !== 1 || d.type === "fibchannel") ctx.setLineDash(d.type === "disjoint" ? [4, 3] : []);
        line(a.x, a.y + off * lv, b.x, b.y + off * lv);
      }
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      break;
    }
    case "pitchfork":
    case "schiff":
    case "modschiff":
    case "insidefork":
      pitchfork(PITCH[d.type]);
      break;
    case "pitchfan": {
      const pf = pitchfork("andrews");
      if (!pf || !c) break;
      for (const lv of [0.236, 0.382, 0.5, 0.618, 0.786])
        ray(pf.origin, { x: b.x + (c.x - b.x) * lv, y: b.y + (c.y - b.y) * lv });
      break;
    }
    case "fibext": {
      const swing = b.price - a.price;
      const base = (c || b).price;
      hlines(a.x, (c || b).x, nums(FIB_EXT).map((lv) => ({
        price: base + swing * lv,
        label: String(lv),
        strong: lv === 1 || lv === 1.618,
      })));
      ctx.setLineDash([3, 3]);
      poly(pts.filter(Boolean));
      ctx.setLineDash([]);
      break;
    }
    case "fibtime":
    case "fibtimex": {
      const span = b.time - a.time || 1;
      const origin = d.type === "fibtimex" && c ? c.time : a.time;
      for (const lv of nums(FIB)) {
        const x = layer.x(origin + span * lv);
        if (x == null) continue;
        ctx.globalAlpha = lv === 1 || lv === 1.618 ? 1 : 0.55;
        line(x, 0, x, size.height);
        tag(String(lv), x + 3, 12);
      }
      ctx.globalAlpha = 1;
      break;
    }
    case "fibfan":
      for (const lv of nums(FIB)) {
        const y = layer.y(a.price + (b.price - a.price) * lv);
        if (y != null) ray(a, { x: b.x, y });
      }
      break;
    case "fibwedge":
      if (!c) ray(a, b);
      else {
        ray(a, b);
        ray(a, c);
        for (const lv of [0.236, 0.382, 0.5, 0.618, 0.786])
          ray(a, { x: b.x + (c.x - b.x) * lv, y: b.y + (c.y - b.y) * lv });
      }
      break;
    case "fibcircles":
    case "fibarcs": {
      const r0 = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const start = Math.atan2(b.y - a.y, b.x - a.x);
      for (const lv of nums(FIB)) {
        if (!lv) continue;
        ctx.beginPath();
        if (d.type === "fibarcs") ctx.arc(a.x, a.y, r0 * lv, start - Math.PI / 2, start + Math.PI / 2);
        else ctx.arc(a.x, a.y, r0 * lv, 0, Math.PI * 2);
        ctx.stroke();
      }
      line(a.x, a.y, b.x, b.y);
      break;
    }
    case "fibspiral": {
      const R = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const base = Math.atan2(b.y - a.y, b.x - a.x);
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) {
        const t = i / 80;
        const ang = base + t * Math.PI * 3;
        const rad = R * Math.pow(t, 1.15);
        const x = a.x + Math.cos(ang) * rad,
          y = a.y + Math.sin(ang) * rad;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
      break;
    }
    case "gannbox":
    case "gannsq":
    case "gannsquare": {
      let x2 = b.x, y2 = b.y;
      if (d.type === "gannsq") {
        const side = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y), 8);
        x2 = a.x + Math.sign(b.x - a.x || 1) * side;
        y2 = a.y + Math.sign(b.y - a.y || 1) * side;
      }
      ctx.strokeRect(Math.min(a.x, x2), Math.min(a.y, y2), Math.abs(x2 - a.x), Math.abs(y2 - a.y));
      ctx.globalAlpha = 0.65;
      for (const f of [0.25, 0.5, 0.75]) {
        line(a.x + (x2 - a.x) * f, a.y, a.x + (x2 - a.x) * f, y2);
        line(a.x, a.y + (y2 - a.y) * f, x2, a.y + (y2 - a.y) * f);
      }
      ctx.globalAlpha = 1;
      if (d.type === "gannsquare") {
        ctx.setLineDash([3, 3]);
        line(a.x, y2, x2, a.y);
        ctx.setLineDash([]);
      }
      break;
    }
    case "gannfan": {
      const sx = Math.sign(b.x - a.x) || 1;
      const sy = Math.sign(b.y - a.y) || 1;
      for (const ratio of [1 / 8, 1 / 4, 1 / 3, 1 / 2, 1, 2, 3, 4, 8]) {
        const ang = Math.atan(ratio);
        ray(a, { x: a.x + Math.cos(ang) * sx, y: a.y + Math.sin(ang) * sy });
      }
      break;
    }
    case "cyclic": {
      const dt = b.time - a.time || 1;
      for (let k = -12; k <= 30; k++) {
        const x = layer.x(a.time + dt * k);
        if (x == null || x < -20 || x > size.width + 20) continue;
        ctx.globalAlpha = k === 0 || k === 1 ? 1 : 0.4;
        line(x, 0, x, size.height);
      }
      ctx.globalAlpha = 1;
      break;
    }
    case "timecycles": {
      const x1 = layer.x(b.time) ?? b.x;
      const r = Math.abs(x1 - a.x) / 2 || 24;
      for (let x = a.x % (r * 2); x < size.width + r; x += r * 2) {
        ctx.beginPath();
        ctx.arc(x + r, a.y, r, Math.PI, 0);
        ctx.stroke();
      }
      break;
    }
    case "sine": {
      ctx.beginPath();
      for (let i = 0; i <= 64; i++) {
        const t = i / 64;
        const x = layer.x(a.time + (b.time - a.time) * t);
        const y = layer.y(a.price + (b.price - a.price) * Math.sin(t * Math.PI * 2));
        if (x == null || y == null) continue;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
      break;
    }
    case "forecast":
    case "arrow": {
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      line(a.x, a.y, b.x, b.y);
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - 12 * Math.cos(ang - 0.4), b.y - 12 * Math.sin(ang - 0.4));
      ctx.lineTo(b.x - 12 * Math.cos(ang + 0.4), b.y - 12 * Math.sin(ang + 0.4));
      ctx.closePath();
      ctx.fill();
      if (d.type === "forecast") {
        ctx.setLineDash([5, 4]);
        line(b.x, b.y, b.x + (b.x - a.x), b.y + (b.y - a.y));
        ctx.setLineDash([]);
      }
      break;
    }
    case "projection":
      line(a.x, a.y, b.x, b.y);
      if (c) {
        ctx.setLineDash([5, 4]);
        line(c.x, c.y, c.x + (b.x - a.x), c.y + (b.y - a.y));
        ctx.setLineDash([]);
      }
      break;
    case "brush":
    case "highlighter":
    case "path":
    case "polyline":
      poly(pts);
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1.5;
      break;
    case "rotrect":
    case "triangle": {
      if (!c) {
        line(a.x, a.y, b.x, b.y);
        break;
      }
      let corners = [a, b, c];
      if (d.type === "rotrect") {
        const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len;
        const w = (c.x - a.x) * nx + (c.y - a.y) * ny;
        corners = [a, b, { x: b.x + nx * w, y: b.y + ny * w }, { x: a.x + nx * w, y: a.y + ny * w }];
      }
      ctx.globalAlpha = 0.12;
      ctx.beginPath();
      ctx.moveTo(corners[0].x, corners[0].y);
      corners.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.stroke();
      break;
    }
    case "arc": {
      if (!c) {
        line(a.x, a.y, b.x, b.y);
        break;
      }
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(b.x, b.y, c.x, c.y);
      ctx.stroke();
      break;
    }
    case "curve":
      if (!c) line(a.x, a.y, b.x, b.y);
      else {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(b.x, b.y, c.x, c.y);
        ctx.stroke();
      }
      break;
    case "doublecurve": {
      const d4 = pts[3];
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      if (d4) ctx.bezierCurveTo(b.x, b.y, c.x, c.y, d4.x, d4.y);
      else if (c) ctx.quadraticCurveTo(b.x, b.y, c.x, c.y);
      else ctx.lineTo(b.x, b.y);
      ctx.stroke();
      break;
    }
    case "ellipse": {
      const w = b.x - a.x, h = b.y - a.y;
      ctx.beginPath();
      ctx.ellipse(a.x + w / 2, a.y + h / 2, Math.abs(w) / 2, Math.abs(h) / 2, 0, 0, Math.PI * 2);
      ctx.globalAlpha = 0.12;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.stroke();
      break;
    }
    case "pricerange":
    case "daterange": {
      const up = b.price >= a.price;
      const s = stats();
      ctx.strokeStyle = (up ? UP : DOWN) + "1)";
      if (d.type === "pricerange") line((a.x + b.x) / 2, a.y, (a.x + b.x) / 2, b.y);
      else line(a.x, (a.y + b.y) / 2, b.x, (a.y + b.y) / 2);
      const txt = d.type === "pricerange"
        ? `${s.diff >= 0 ? "+" : ""}${price(s.diff)} (${s.pct >= 0 ? "+" : ""}${s.pct.toFixed(2)}%)`
        : `${s.bars} ${tr("draw.bars", "bars")}`;
      ctx.fillStyle = (up ? UP : DOWN) + "0.9)";
      const w = ctx.measureText(txt).width + 10;
      const x = (a.x + b.x) / 2, y = d.type === "pricerange" ? b.y + (up ? -16 : 16) : (a.y + b.y) / 2 - 16;
      ctx.fillRect(x - w / 2, y - 8, w, 16);
      ctx.fillStyle = "#fff";
      ctx.textAlign = "center";
      ctx.fillText(txt, x, y);
      ctx.textAlign = "left";
      break;
    }
    case "barspattern":
    case "ghost": {
      const src = layer.barsBetween(a.time, b.time);
      const shift = b.time - a.time || 1;
      ctx.globalAlpha = d.type === "ghost" ? 0.4 : 0.85;
      for (const bar of src) {
        const x = layer.x(bar.time + shift);
        const yh = layer.y(bar.high), yl = layer.y(bar.low), yo = layer.y(bar.open), yc = layer.y(bar.close);
        if ([x, yh, yl, yo, yc].some((v) => v == null)) continue;
        ctx.strokeStyle = bar.close >= bar.open ? "#089981" : "#f23645";
        ctx.fillStyle = ctx.strokeStyle;
        line(x, yh, x, yl);
        ctx.fillRect(x - 3, Math.min(yo, yc), 6, Math.max(1, Math.abs(yc - yo)));
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = color;
      break;
    }
    case "avwap": {
      const bars = (layer.pane.shown || layer.pane.bars || []).filter((bar) => bar.time >= a.time);
      let pv = 0, vol = 0, started = false;
      ctx.beginPath();
      for (const bar of bars) {
        const tp = (bar.high + bar.low + bar.close) / 3;
        const v = bar.volume || 1;
        pv += tp * v;
        vol += v;
        const x = layer.x(bar.time), y = layer.y(pv / vol);
        if (x == null || y == null) continue;
        started ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        started = true;
      }
      if (started) ctx.stroke();
      tag("VWAP", a.x + 6, a.y - 10);
      break;
    }
    case "fixedvp": {
      const last = d.style?.extendRight ? (layer.pane.shown || layer.pane.bars || []).at(-1) : null;
      profile(layer.barsBetween(a.time, last?.time ?? b.time), Math.max(a.x, b.x));
      ctx.setLineDash([3, 3]);
      line(a.x, 0, a.x, size.height);
      line(b.x, 0, b.x, size.height);
      ctx.setLineDash([]);
      break;
    }
    case "anchoredvp": {
      const bars = (layer.pane.shown || layer.pane.bars || []).filter((bar) => bar.time >= a.time);
      const last = bars.at(-1);
      profile(bars, (last && layer.x(last.time)) || a.x);
      line(a.x, 0, a.x, size.height);
      break;
    }
    case "arrowup":
    case "arrowdown":
    case "arrowmarker": {
      const up = d.type !== "arrowdown";
      ctx.beginPath();
      if (up) {
        ctx.moveTo(a.x, a.y - 10);
        ctx.lineTo(a.x - 7, a.y + 6);
        ctx.lineTo(a.x + 7, a.y + 6);
      } else {
        ctx.moveTo(a.x, a.y + 10);
        ctx.lineTo(a.x - 7, a.y - 6);
        ctx.lineTo(a.x + 7, a.y - 6);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }
    case "anchored":
    case "note":
    case "pricenote":
    case "comment":
    case "signpost":
    case "flagmark":
    case "callout":
    case "pricelabel":
    case "pin": {
      const txt = d.type === "pricelabel" ? price(a.price) : d.text || tr("draw.note", "Note");
      if (d.type === "callout" && b) line(a.x, a.y, b.x, b.y);
      if (d.type === "signpost") line(a.x, a.y, a.x, Math.min(size.height - 4, a.y + 28));
      if (d.type === "pin" || d.type === "anchored") {
        ctx.beginPath();
        ctx.arc(a.x, a.y, d.type === "pin" ? 5 : 3, 0, Math.PI * 2);
        ctx.fill();
      }
      const at = d.type === "callout" && b ? b : a;
      ctx.font = "13px -apple-system, Segoe UI, Roboto, sans-serif";
      const w = ctx.measureText(txt).width + 10;
      ctx.fillStyle = color;
      ctx.fillRect(at.x, at.y - 18, w, 18);
      ctx.fillStyle = "#fff";
      ctx.fillText(txt, at.x + 5, at.y - 9);
      ctx.fillStyle = color;
      break;
    }
    default:
      if (def?.glyph) {
        ctx.font = "18px -apple-system, Segoe UI, Roboto, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(def.glyph, a.x, a.y);
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
        break;
      }
      if (def?.labels) {
        poly(pts);
        ctx.font = "11px -apple-system, Segoe UI, Roboto, sans-serif";
        pts.forEach((p, i) => def.labels[i] && tag(def.labels[i], p.x + 6, p.y - 8));
        break;
      }
      if (pts.length >= 2) poly(pts);
      break;
  }
}
