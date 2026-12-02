// Drawing tools, rendered as a Lightweight Charts series primitive. Points are stored as
// { time (UTC seconds), price } so drawings stay put when you change timeframe.
import { tr } from "./i18n.js";
import { drawExtra } from "./draw-extra.js";
import { parseTf } from "../lib/series.js";

const tool = (id, label, points, icon, extra = {}) => ({ id, label, points, icon, hit: "poly", ...extra });

export const GROUPS = [
  {
    id: "cursors",
    label: "Cursors",
    tools: [
      tool("cursor", "Cursor", 0, '<path d="M5 3l14 7-6 2-2 6z"/>', { hit: "point", select: true }),
      tool("dot", "Dot", 0, '<circle cx="12" cy="12" r="3" fill="currentColor"/>', { hit: "point", select: true }),
      tool("pointer", "Arrow", 0, '<path d="M6 4l12 8-5 .5L11 18z"/>', { hit: "point", select: true }),
      tool("eraser", "Eraser", 0, '<path d="M4 14l7-8 7 7-4 4H8zM8 17h8"/>', { hit: "point" }),
    ],
  },
  {
    id: "lines",
    label: "Trend lines",
    tools: [
      tool("trend", "Trend line", 2, '<path d="M4 19L20 5"/><circle cx="4" cy="19" r="1.6"/><circle cx="20" cy="5" r="1.6"/>', { hit: "segment" }),
      tool("ray", "Ray", 2, '<path d="M4 19L21 4"/><circle cx="4" cy="19" r="1.6"/><circle cx="11" cy="13" r="1.6"/>', { hit: "ray" }),
      tool("info", "Info line", 2, '<path d="M4 19L20 5"/><path d="M14 4h6v6"/>', { hit: "segment" }),
      tool("extended", "Extended line", 2, '<path d="M2 21L22 3"/><circle cx="8" cy="16" r="1.6"/><circle cx="16" cy="9" r="1.6"/>', { hit: "extended" }),
      tool("angle", "Trend angle", 2, '<path d="M4 19h16M4 19L18 6"/>', { hit: "segment" }),
      tool("hline", "Horizontal line", 1, '<path d="M3 12h18"/><circle cx="12" cy="12" r="1.6"/>', { hit: "hline" }),
      tool("hray", "Horizontal ray", 1, '<path d="M8 12h13"/><circle cx="8" cy="12" r="1.6"/>', { hit: "hray" }),
      tool("vline", "Vertical line", 1, '<path d="M12 3v18"/><circle cx="12" cy="12" r="1.6"/>', { hit: "vline" }),
      tool("crossline", "Cross line", 1, '<path d="M12 3v18M3 12h18"/>', { hit: "cross" }),
      tool("channel", "Parallel channel", 3, '<path d="M3 15L15 5M9 21l12-10"/>', { hit: "channel" }),
      tool("regression", "Regression trend", 2, '<path d="M3 17l5-3 4 2 5-6 4 2"/>', { hit: "segment" }),
      tool("flattb", "Flat top/bottom", 2, '<path d="M4 8h16M4 16v-8"/>', { hit: "segment" }),
      tool("disjoint", "Disjoint channel", 3, '<path d="M3 16l10-8M8 20l10-8"/>', { hit: "channel" }),
      tool("pitchfork", "Pitchfork", 3, '<path d="M12 20V6M12 10L4 16M12 10l8 6"/>'),
      tool("schiff", "Schiff pitchfork", 3, '<path d="M8 18V6M8 10L3 16M8 10l8 6"/>'),
      tool("modschiff", "Modified Schiff pitchfork", 3, '<path d="M6 18V7M6 11L3 16M6 11l10 5"/>'),
      tool("insidefork", "Inside pitchfork", 3, '<path d="M12 16V6M12 10L6 15M12 10l6 5"/>'),
    ],
  },
  {
    id: "fib",
    label: "Fibonacci and Gann",
    tools: [
      tool("fib", "Fib retracement", 2, '<path d="M3 5h18M3 10h18M3 14h18M3 19h18"/>', { hit: "box" }),
      tool("fibext", "Trend-based Fib extension", 3, '<path d="M4 18l6-8 4 3 6-9M3 12h18"/>', { hit: "box" }),
      tool("fibchannel", "Fib channel", 3, '<path d="M3 16l12-8M6 20l12-8M9 22l12-8"/>', { hit: "channel" }),
      tool("fibtime", "Fib time zone", 2, '<path d="M6 4v16M10 4v16M14 4v16M19 4v16"/>', { hit: "box" }),
      tool("fibfan", "Fib speed resistance fan", 2, '<path d="M4 19L20 5M4 19L20 10M4 19L20 15"/>'),
      tool("fibtimex", "Trend-based Fib time", 3, '<path d="M5 19l6-6 4 3M12 4v16"/>', { hit: "box" }),
      tool("fibcircles", "Fib circles", 2, '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7"/>', { hit: "circle" }),
      tool("fibspiral", "Fib spiral", 2, '<path d="M12 12c4 0 6-2 6-5s-3-4-6-2-2 6 2 8 8 0 8-5"/>'),
      tool("fibarcs", "Fib speed resistance arcs", 2, '<path d="M5 18a8 8 0 0 1 14-6"/>', { hit: "circle" }),
      tool("fibwedge", "Fib wedge", 3, '<path d="M4 18L20 6M4 18L20 14"/>'),
      tool("pitchfan", "Pitchfan", 3, '<path d="M12 20L4 8M12 20L12 6M12 20L20 8"/>'),
      tool("gannbox", "Gann box", 2, '<rect x="4" y="5" width="16" height="14"/><path d="M4 12h16M12 5v14"/>', { hit: "box" }),
      tool("gannsq", "Gann square fixed", 2, '<rect x="5" y="5" width="14" height="14"/>', { hit: "box" }),
      tool("gannsquare", "Gann square", 2, '<rect x="4" y="4" width="16" height="16"/><path d="M4 20L20 4"/>', { hit: "box" }),
      tool("gannfan", "Gann fan", 2, '<path d="M4 19L20 5M4 19L20 10M4 19L20 15M4 19L14 5"/>'),
    ],
  },
  {
    id: "patterns",
    label: "Patterns",
    tools: [
      tool("xabcd", "XABCD pattern", 5, '<path d="M3 16l4-8 4 6 4-7 5 8"/>', { labels: ["X", "A", "B", "C", "D"] }),
      tool("cypher", "Cypher pattern", 5, '<path d="M3 14l5-7 3 8 5-9 4 7"/>', { labels: ["X", "A", "B", "C", "D"] }),
      tool("abcd", "ABCD pattern", 4, '<path d="M4 16l5-9 4 7 7-8"/>', { labels: ["A", "B", "C", "D"] }),
      tool("tripat", "Triangle pattern", 4, '<path d="M4 18l8-12 8 12M6 14h12"/>', { labels: ["A", "B", "C", "D"] }),
      tool("threedrives", "Three drives pattern", 7, '<path d="M2 16l3-6 3 5 3-7 3 5 3-6 3 5"/>', { labels: ["0", "1", "2", "3", "4", "5", "6"] }),
      tool("hs", "Head and shoulders", 7, '<path d="M2 16l3-5 2 4 3-9 3 9 2-4 3 5"/>', { labels: ["LS", "N", "H", "N", "RS", "N", "N"] }),
      tool("elliott5", "Elliott impulse (12345)", 6, '<path d="M3 18l3-6 2 3 3-8 2 4 4-7"/>', { labels: ["0", "1", "2", "3", "4", "5"] }),
      tool("elliotttri", "Elliott triangle (ABCDE)", 6, '<path d="M3 16l4-6 3 4 3-5 3 4 4-3"/>', { labels: ["0", "A", "B", "C", "D", "E"] }),
      tool("elliott3", "Elliott triple combo (WXYXZ)", 6, '<path d="M3 16l4-7 3 5 4-6 3 4 4-5"/>', { labels: ["0", "W", "X", "Y", "X", "Z"] }),
      tool("elliottabc", "Elliott correction (ABC)", 4, '<path d="M4 17l5-9 4 6 7-8"/>', { labels: ["0", "A", "B", "C"] }),
      tool("elliottwxy", "Elliott double combo (WXY)", 4, '<path d="M4 16l6-8 4 5 6-7"/>', { labels: ["0", "W", "X", "Y"] }),
      tool("cyclic", "Cyclic lines", 2, '<path d="M6 4v16M12 4v16M18 4v16"/>', { hit: "box" }),
      tool("timecycles", "Time cycles", 2, '<path d="M4 16a4 4 0 0 1 8 0a4 4 0 0 1 8 0"/>', { hit: "box" }),
      tool("sine", "Sine line", 2, '<path d="M3 12c2-6 4-6 6 0s4 6 6 0 4-6 6 0"/>'),
    ],
  },
  {
    id: "forecast",
    label: "Forecasting",
    tools: [
      tool("long", "Long position", 2, '<rect x="4" y="5" width="16" height="7" fill="currentColor" fill-opacity=".25"/><rect x="4" y="12" width="16" height="7"/>', { hit: "box" }),
      tool("short", "Short position", 2, '<rect x="4" y="5" width="16" height="7"/><rect x="4" y="12" width="16" height="7" fill="currentColor" fill-opacity=".25"/>', { hit: "box" }),
      tool("forecast", "Forecast", 2, '<path d="M4 16l8-8 3 3M15 8h5v5"/>', { hit: "segment" }),
      tool("barspattern", "Bars pattern", 2, '<path d="M6 16V9M10 17V7M14 15v-6M18 16V8"/>', { hit: "box" }),
      tool("ghost", "Ghost feed", 2, '<path d="M6 16V9M10 17V7M14 15v-6M18 16V8"/>', { hit: "box" }),
      tool("projection", "Projection", 3, '<path d="M4 16l6-8M12 14l6-8"/>'),
    ],
  },
  {
    id: "volume",
    label: "Volume tools",
    tools: [
      tool("avwap", "Anchored VWAP", 1, '<path d="M4 16c3-1 4-6 8-6s5 5 8 4"/>'),
      tool("fixedvp", "Fixed range volume profile", 2, '<path d="M6 18V6M10 18V8M14 18v-4"/>', { hit: "box" }),
      tool("anchoredvp", "Anchored volume profile", 1, '<path d="M8 18V7M12 18V6M16 18v-9"/>', { hit: "box" }),
    ],
  },
  {
    id: "shapes",
    label: "Shapes",
    tools: [
      tool("brush", "Brush", 0, '<path d="M4 16c2-1 3-4 5-4s2 3 4 3 3-5 7-6"/>', { freehand: true }),
      tool("highlighter", "Highlighter", 0, '<path d="M4 15c3-1 4-3 7-3s3 2 6 2 3-2 4-3"/>', { freehand: true }),
      tool("arrow", "Arrow", 2, '<path d="M5 18L18 6M11 6h7v7"/>', { hit: "segment" }),
      tool("arrowmarker", "Arrow marker", 1, '<path d="M12 19V7M8 11l4-5 4 5"/>', { hit: "point" }),
      tool("arrowup", "Arrow mark up", 1, '<path d="M12 19V6M7 11l5-6 5 6"/>', { hit: "point" }),
      tool("arrowdown", "Arrow mark down", 1, '<path d="M12 5v13M7 13l5 6 5-6"/>', { hit: "point" }),
      tool("rect", "Rectangle", 2, '<rect x="4" y="6" width="16" height="12" rx="1"/>', { hit: "box" }),
      tool("rotrect", "Rotated rectangle", 3, '<path d="M7 16l8-8 4 4-8 8z"/>'),
      tool("path", "Path", 0, '<path d="M4 16l5-3 3 4 8-9"/>'),
      tool("circle", "Circle", 2, '<circle cx="12" cy="12" r="7"/>', { hit: "circle" }),
      tool("ellipse", "Ellipse", 2, '<ellipse cx="12" cy="12" rx="8" ry="5"/>', { hit: "box" }),
      tool("polyline", "Polyline", 0, '<path d="M4 16l4-8 5 5 7-9"/>'),
      tool("triangle", "Triangle", 3, '<path d="M12 5L20 19H4z"/>'),
      tool("arc", "Arc", 3, '<path d="M5 17a8 8 0 0 1 14-4"/>'),
      tool("curve", "Curve", 3, '<path d="M4 17q8-14 16 0"/>'),
      tool("doublecurve", "Double curve", 4, '<path d="M3 16c4-8 6 8 9 0s6 6 9-2"/>'),
    ],
  },
  {
    id: "notes",
    label: "Annotation",
    tools: [
      tool("text", "Text", 1, '<path d="M5 6h14M12 6v13"/>', { hit: "point", asks: true }),
      tool("anchored", "Anchored text", 1, '<circle cx="8" cy="16" r="1.5" fill="currentColor"/><path d="M8 14V6h8"/>', { hit: "point", asks: true }),
      tool("note", "Note", 1, '<path d="M6 5h8l4 4v10H6z"/>', { hit: "point", asks: true }),
      tool("pricenote", "Price note", 1, '<path d="M5 8h9l3 4-3 4H5z"/>', { hit: "point", asks: true }),
      tool("pin", "Pin", 1, '<path d="M12 21s6-5.2 6-9a6 6 0 1 0-12 0c0 3.8 6 9 6 9z"/>', { hit: "point" }),
      tool("callout", "Callout", 2, '<path d="M5 16l4-4h9v-6H8v6"/>', { hit: "segment", asks: true }),
      tool("comment", "Comment", 1, '<path d="M5 6h14v9H9l-4 3z"/>', { hit: "point", asks: true }),
      tool("pricelabel", "Price label", 1, '<rect x="4" y="8" width="16" height="8" rx="2"/>', { hit: "point" }),
      tool("signpost", "Signpost", 1, '<path d="M12 21V8M7 8h10l-2-3H9z"/>', { hit: "point", asks: true }),
      tool("flagmark", "Flag mark", 1, '<path d="M7 20V4M7 4h9l-2 3 2 3H7"/>', { hit: "point", asks: true }),
    ],
  },
  {
    id: "icons",
    label: "Icons",
    tools: [
      ["icon_up", "Up", "▲"],
      ["icon_down", "Down", "▼"],
      ["icon_star", "Star", "★"],
      ["icon_dot", "Dot", "●"],
      ["icon_diamond", "Diamond", "◆"],
      ["icon_check", "Check", "✓"],
      ["icon_x", "Cross", "✕"],
      ["icon_alert", "Alert", "!"],
      ["icon_dollar", "Dollar", "$"],
      ["icon_flag", "Flag", "⚑"],
    ].map(([id, label, glyph]) =>
      tool(id, label, 1, `<text x="12" y="16" text-anchor="middle" font-size="13" fill="currentColor" stroke="none">${glyph}</text>`, { hit: "point", glyph }),
    ),
  },
  {
    id: "measure",
    label: "Measure",
    tools: [
      tool("measure", "Date and price range", 2, '<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4M4 12h16"/>', { hit: "box" }),
      tool("pricerange", "Price range", 2, '<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/>', { hit: "box" }),
      tool("daterange", "Date range", 2, '<path d="M4 12h16M8 8l-4 4 4 4M16 8l4 4-4 4"/>', { hit: "box" }),
    ],
  },
];

export const TOOLS = GROUPS.flatMap((g) => g.tools);
export const TOOL_BY_ID = Object.fromEntries(TOOLS.map((t) => [t.id, t]));
export const GROUP_OF = Object.fromEntries(GROUPS.flatMap((g) => g.tools.map((t) => [t.id, g.id])));
export const SELECT_TOOLS = new Set(TOOLS.filter((t) => t.select).map((t) => t.id));
export function isSelectTool(id) {
  return SELECT_TOOLS.has(id);
}

export const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618, 2.618];
const FIB_EXT = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.272, 1.618, 2.618];
const PITCH = { pitchfork: "andrews", schiff: "schiff", modschiff: "modschiff", insidefork: "inside" };

// Shift: the end point `b` locked to the nearest 45° step from `a` (pixels). axis says when the
// result is flat ("h") or upright ("v"), so callers can copy the anchor's price or time exactly.
export function constrain45(a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    r = Math.hypot(dx, dy);
  if (!r) return { x: b.x, y: b.y, axis: null };
  const k = ((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8;
  const ang = (k * Math.PI) / 4;
  return {
    x: a.x + r * Math.cos(ang),
    y: a.y + r * Math.sin(ang),
    axis: k % 4 === 0 ? "h" : k % 4 === 2 ? "v" : null,
  };
}

// Ctrl (Cmd on Mac): the bar's open, high, low or close nearest to `price`.
export function snapToOHLC(bar, price) {
  return [bar.open, bar.high, bar.low, bar.close].reduce((best, v) =>
    Math.abs(v - price) < Math.abs(best - price) ? v : best,
  );
}

const COLORS = {
  line: "#2962ff",
  fib: "#787b86",
  up: "rgba(8,153,129,",
  down: "rgba(242,54,69,",
};

export class DrawingLayer {
  constructor(pane) {
    this.pane = pane;
    this.items = [];
    this.temp = null;
    this.selected = null;
    this._view = {
      zOrder: () => "top",
      renderer: () => ({
        draw: (target) =>
          target.useMediaCoordinateSpace(({ context, mediaSize }) =>
            this.draw(context, mediaSize),
          ),
      }),
    };
  }

  // --- ISeriesPrimitive ---
  attached({ series, requestUpdate }) {
    this.series = series;
    this.requestUpdate = requestUpdate;
  }
  detached() {
    this.series = null;
  }
  updateAllViews() {}
  paneViews() {
    return [this._view];
  }
  update() {
    this.requestUpdate?.();
  }

  x(t) {
    return this.pane.timeToX(t);
  }
  y(p) {
    return this.series?.priceToCoordinate(p) ?? null;
  }

  setItems(items) {
    this.items = items || [];
    this.selected = null;
    this.update();
  }

  barsBetween(t1, t2) {
    const bars = this.pane.shown || this.pane.bars || [];
    const lo = Math.min(t1, t2),
      hi = Math.max(t1, t2);
    return bars.filter((bar) => bar.time >= lo && bar.time <= hi);
  }

  draw(ctx, size) {
    ctx.save();
    ctx.font = "11px -apple-system, Segoe UI, Roboto, sans-serif";
    for (const d of [...this.items, ...(this.temp ? [this.temp] : [])]) {
      try {
        if (!visibleOn(d, this.pane.cfg?.tf)) continue;
        this.drawOne(ctx, size, d, d === this.selected || d === this.temp);
      } catch {
        /* off-screen */
      }
    }
    ctx.restore();
  }

  drawOne(ctx, size, d, active) {
    const pts = d.points.map((p) => ({
      x: this.x(p.time),
      y: this.y(p.price),
      ...p,
    }));
    if (pts.some((p) => p.x == null || p.y == null)) return;
    const st = d.style || {};
    const color = st.color || d.color || COLORS.line;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = Number(st.width) || (active ? 2 : 1.5);
    ctx.setLineDash(st.dash === "dashed" ? [6, 4] : st.dash === "dotted" ? [1.5, 3] : []);
    if (st.fontSize || st.bold || st.italic) {
      ctx.font = `${st.bold ? "700 " : ""}${st.italic ? "italic " : ""}${st.fontSize || 13}px -apple-system, Segoe UI, Roboto, sans-serif`;
    }
    const [a, b, c] = pts;
    const line = (x1, y1, x2, y2) => {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };
    const label = (txt, x, y, align = "left", bg = null) => {
      ctx.textAlign = align;
      ctx.textBaseline = "middle";
      if (bg) {
        const w = ctx.measureText(txt).width + 10;
        ctx.fillStyle = bg;
        ctx.fillRect(
          align === "center" ? x - w / 2 : align === "right" ? x - w : x,
          y - 9,
          w,
          18,
        );
        ctx.fillStyle = "#fff";
        ctx.fillText(
          txt,
          align === "center" ? x : align === "right" ? x - 5 : x + 5,
          y,
        );
        ctx.fillStyle = color;
      } else ctx.fillText(txt, x, y);
    };
    const extend = (p, q, both) => {
      const dx = q.x - p.x,
        dy = q.y - p.y;
      if (dx === 0 && dy === 0) return [p, q];
      const far = 1e5;
      const len = Math.hypot(dx, dy);
      const e2 = { x: p.x + (dx / len) * far, y: p.y + (dy / len) * far };
      const e1 = both
        ? { x: p.x - (dx / len) * far, y: p.y - (dy / len) * far }
        : p;
      return [e1, e2];
    };
    const price = (v) => this.pane.formatPrice(v);

    switch (d.type) {
      case "trend":
      case "ray":
      case "extended": {
        const mode = st.extend || (d.type === "ray" ? "right" : d.type === "extended" ? "both" : "none");
        if (mode === "none") line(a.x, a.y, b.x, b.y);
        else if (mode === "right") {
          const [p, q] = extend(a, b, false);
          line(p.x, p.y, q.x, q.y);
        } else if (mode === "both") {
          const [p, q] = extend(a, b, true);
          line(p.x, p.y, q.x, q.y);
        } else {
          const [p] = extend(a, b, true);
          line(p.x, p.y, b.x, b.y);
        }
        if (st.mid && b) {
          ctx.beginPath();
          ctx.arc((a.x + b.x) / 2, (a.y + b.y) / 2, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        if (st.labels && b) {
          label(price(a.price), a.x, a.y - 10);
          label(price(b.price), b.x, b.y - 10);
        }
        if (st.stats && st.stats !== "off" && b) {
          const diff = b.price - a.price;
          const pct = a.price ? (diff / a.price) * 100 : 0;
          const bars = Math.round((this.pane.logicalOf?.(b.time) ?? 0) - (this.pane.logicalOf?.(a.time) ?? 0));
          const ang = (Math.atan2(-(b.y - a.y), b.x - a.x) * 180) / Math.PI;
          const txt = st.stats === "bars" ? `${bars}` : st.stats === "pct" ? `${pct.toFixed(2)}%` : st.stats === "angle" ? `${ang.toFixed(1)}°` : price(diff);
          label(txt, (a.x + b.x) / 2, (a.y + b.y) / 2 - 12, "center");
        }
        const note = st.text || d.text;
        if (note && b) {
          ctx.font = `${st.bold ? "700 " : ""}${st.italic ? "italic " : ""}${st.fontSize || 14}px -apple-system, Segoe UI, Roboto, sans-serif`;
          ctx.fillStyle = st.textColor || color;
          ctx.fillText(note, (a.x + b.x) / 2 + 6, (a.y + b.y) / 2 + 14);
          ctx.fillStyle = color;
        }
        break;
      }
      case "hline":
        line(0, a.y, size.width, a.y);
        if (st.labels !== false) label(price(a.price), size.width - 4, a.y - 10, "right");
        break;
      case "hray":
        line(a.x, a.y, size.width, a.y);
        label(price(a.price), size.width - 4, a.y - 10, "right");
        break;
      case "vline":
        line(a.x, 0, a.x, size.height);
        break;
      case "channel": {
        line(a.x, a.y, b.x, b.y);
        if (c) {
          const off =
            c.y - (a.y + ((b.y - a.y) * (c.x - a.x)) / (b.x - a.x || 1));
          line(a.x, a.y + off, b.x, b.y + off);
          ctx.globalAlpha = 0.08;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.lineTo(b.x, b.y + off);
          ctx.lineTo(a.x, a.y + off);
          ctx.closePath();
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        break;
      }
      case "rect": {
        ctx.globalAlpha = 0.12;
        ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
        ctx.globalAlpha = 1;
        ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
        break;
      }
      case "fib": {
        const levels = Array.isArray(st.levels) && st.levels.length
          ? st.levels.filter((l) => l.on !== false)
          : FIB_LEVELS.map((v) => ({ v, color: d.color || COLORS.fib }));
        const mode = st.extend || "none";
        let x1 = Math.min(a.x, b.x),
          x2 = Math.max(a.x, b.x);
        if (mode === "left" || mode === "both") x1 = 0;
        if (mode === "right" || mode === "both") x2 = size.width;
        if (st.bg && levels.length > 1) {
          const ys = levels.map((l) => this.y(b.price + (a.price - b.price) * l.v)).filter((y) => y != null);
          if (ys.length) {
            const top = Math.min(...ys), bot = Math.max(...ys);
            ctx.globalAlpha = (st.bgOpacity ?? 15) / 100;
            ctx.fillStyle = st.oneColor ? color : levels[0].color || color;
            ctx.fillRect(x1, top, x2 - x1, bot - top);
            ctx.globalAlpha = 1;
          }
        }
        for (const lv of levels) {
          const p = b.price + (a.price - b.price) * lv.v;
          const y = this.y(p);
          if (y == null) continue;
          ctx.strokeStyle = st.oneColor ? color : lv.color || color;
          ctx.fillStyle = ctx.strokeStyle;
          ctx.globalAlpha = lv.v === 0.5 || lv.v === 0.618 ? 1 : 0.7;
          line(x1, y, x2, y);
          ctx.globalAlpha = 1;
          if (st.showLevels !== false) {
            const txt = st.showPrices === false ? String(lv.v) : `${lv.v} (${price(p)})`;
            label(txt, x1 + 2, y - 8);
          }
        }
        if (st.showTrend !== false) {
          ctx.strokeStyle = color;
          ctx.setLineDash([3, 3]);
          line(a.x, a.y, b.x, b.y);
          ctx.setLineDash(st.dash === "dashed" ? [6, 4] : st.dash === "dotted" ? [1.5, 3] : []);
        }
        break;
      }
      case "measure": {
        const up = b.price >= a.price;
        ctx.fillStyle = (up ? COLORS.up : COLORS.down) + "0.15)";
        ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
        ctx.strokeStyle = (up ? COLORS.up : COLORS.down) + "1)";
        line((a.x + b.x) / 2, a.y, (a.x + b.x) / 2, b.y);
        const bars = Math.round(
          this.pane.logicalOf(b.time) - this.pane.logicalOf(a.time),
        );
        const diff = b.price - a.price,
          pct = (diff / a.price) * 100;
        ctx.fillStyle = (up ? COLORS.up : COLORS.down) + "1)";
        label(
          `${diff >= 0 ? "+" : ""}${price(diff)} (${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%)  ${bars} ${tr("draw.bars", "bars")}`,
          (a.x + b.x) / 2,
          b.y + (up ? -14 : 14),
          "center",
          (up ? COLORS.up : COLORS.down) + "0.9)",
        );
        break;
      }
      case "long":
      case "short": {
        // first point = entry, second point sets the stop (its price) and the width (its time); target = 2R
        const dir = d.type === "long" ? 1 : -1;
        const risk = Math.abs(a.price - b.price) || a.price * 0.01;
        const stop = a.price - dir * risk,
          target = a.price + dir * risk * (d.rr || 2);
        const ys = this.y(stop),
          yt = this.y(target);
        const x1 = Math.min(a.x, b.x),
          w = Math.max(Math.abs(b.x - a.x), 40);
        ctx.fillStyle = COLORS.up + "0.18)";
        ctx.fillRect(x1, a.y, w, yt - a.y);
        ctx.fillStyle = COLORS.down + "0.18)";
        ctx.fillRect(x1, a.y, w, ys - a.y);
        ctx.strokeStyle = "#787b86";
        line(x1, a.y, x1 + w, a.y);
        ctx.fillStyle = COLORS.up + "1)";
        label(
          `${tr("draw.target", "Target")} ${price(target)} (${(((target - a.price) / a.price) * 100 * dir).toFixed(2)}%)`,
          x1 + w / 2,
          yt + (dir > 0 ? 10 : -10),
          "center",
          COLORS.up + "0.9)",
        );
        label(
          `${tr("draw.stop", "Stop")} ${price(stop)} (${(((a.price - stop) / a.price) * 100 * dir).toFixed(2)}%)`,
          x1 + w / 2,
          ys + (dir > 0 ? -10 : 10),
          "center",
          COLORS.down + "0.9)",
        );
        ctx.fillStyle = "#787b86";
        label(
          `${tr("draw.entry", "Entry")} ${price(a.price)}  R:R ${(d.rr || 2).toFixed(1)}`,
          x1 + 4,
          a.y - 9,
        );
        break;
      }
      case "text": {
        ctx.font = "13px -apple-system, Segoe UI, Roboto, sans-serif";
        label(d.text || tr("draw.note", "Note"), a.x, a.y, "left", d.color || COLORS.line);
        break;
      }
      default:
        drawExtra(this, ctx, size, d, pts, color, TOOL_BY_ID[d.type]);
        break;
    }
    if (d.locked && pts[0]?.x != null) {
      ctx.font = "12px -apple-system, Segoe UI, Roboto, sans-serif";
      ctx.fillStyle = color;
      ctx.fillText("🔒", pts[0].x + 6, pts[0].y - 4);
    }
    if (active && !d.locked) {
      ctx.fillStyle = "#fff";
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      for (const p of pts) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  // Index of the drawing's point under (x, y), or -1, for resizing by its handles.
  handleAt(d, x, y) {
    return d.points.findIndex(
      (p) => Math.hypot(this.x(p.time) - x, this.y(p.price) - y) <= 7,
    );
  }

  // Nearest drawing within a few pixels of (x, y), for selecting.
  hitTest(x, y) {
    let best = null,
      bestD = 7;
    const segDist = (p, q) => {
      const dx = q.x - p.x,
        dy = q.y - p.y,
        l2 = dx * dx + dy * dy;
      const t = l2
        ? Math.max(0, Math.min(1, ((x - p.x) * dx + (y - p.y) * dy) / l2))
        : 0;
      return Math.hypot(x - (p.x + t * dx), y - (p.y + t * dy));
    };
    for (const d of this.items) {
      const pts = d.points.map((p) => ({
        x: this.x(p.time),
        y: this.y(p.price),
      }));
      if (pts.some((p) => p.x == null || p.y == null)) continue;
      const [a, b] = pts;
      const kind = TOOL_BY_ID[d.type]?.hit || (b ? "segment" : "point");
      let dist = Infinity;
      if (kind === "hline" || d.type === "hline") dist = Math.abs(y - a.y);
      else if (kind === "hray" || d.type === "hray") dist = x >= a.x - 4 ? Math.abs(y - a.y) : Infinity;
      else if (kind === "vline" || d.type === "vline") dist = Math.abs(x - a.x);
      else if (kind === "cross") dist = Math.min(Math.abs(y - a.y), Math.abs(x - a.x));
      else if (kind === "point" || d.type === "text")
        dist = Math.hypot(x - a.x, y - a.y) <= 16 ? 0 : Infinity;
      else if (kind === "circle" && b) dist = Math.abs(Math.hypot(x - a.x, y - a.y) - Math.hypot(b.x - a.x, b.y - a.y));
      else if (kind === "box" && b) {
        const inside =
          x >= Math.min(a.x, b.x) - 6 &&
          x <= Math.max(a.x, b.x) + 6 &&
          y >= Math.min(a.y, b.y) - 24 &&
          y <= Math.max(a.y, b.y) + 24;
        dist = inside ? 3 : Infinity;
      } else if (kind === "ray" && b) dist = segDist(...farEnds(a, b, false));
      else if (kind === "extended" && b) dist = segDist(...farEnds(a, b, true));
      else if (kind === "channel" && b) dist = segDist(a, b);
      else if (pts.length > 2) {
        for (let i = 1; i < pts.length; i++) dist = Math.min(dist, segDist(pts[i - 1], pts[i]));
      } else if (b) dist = segDist(a, b);
      else dist = Math.hypot(x - a.x, y - a.y);
      if (dist < bestD) {
        bestD = dist;
        best = d;
      }
    }
    return best;
  }
}

const VIS_UNIT = { s: "seconds", m: "minutes", h: "hours", D: "days", W: "weeks", M: "months" };
function visibleOn(d, tf) {
  const vis = d.style?.vis;
  if (!vis || !tf) return true;
  let spec;
  try {
    spec = parseTf(tf);
  } catch {
    return true;
  }
  const row = vis[VIS_UNIT[spec.unit]];
  if (!row) return true;
  if (row.on === false) return false;
  if (Number.isFinite(row.from) && spec.n < row.from) return false;
  if (Number.isFinite(row.to) && spec.n > row.to) return false;
  return true;
}

function farEnds(p, q, both) {
  const dx = q.x - p.x,
    dy = q.y - p.y,
    len = Math.hypot(dx, dy) || 1;
  return [
    both ? { x: p.x - (dx / len) * 1e5, y: p.y - (dy / len) * 1e5 } : p,
    { x: p.x + (dx / len) * 1e5, y: p.y + (dy / len) * 1e5 },
  ];
}
