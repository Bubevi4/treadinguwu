// TradingView-style drawing settings. Tabs depend on the tool: lines get style and text,
// Fibonacci gets its levels, volume profiles get row and value-area inputs. Coordinates and
// timeframe visibility are shared.
import { tr } from "./i18n.js";
import { TOOL_BY_ID } from "./drawings.js";

export const FIB_PRESETS = [
  [0, "#787b86", true],
  [0.236, "#f23645", true],
  [0.382, "#ff9800", true],
  [0.5, "#4caf50", true],
  [0.618, "#089981", true],
  [0.786, "#00bcd4", true],
  [1, "#787b86", true],
  [1.272, "#9c27b0", false],
  [1.414, "#e91e63", false],
  [1.618, "#2962ff", true],
  [2, "#009688", false],
  [2.272, "#ff9800", false],
  [2.414, "#4caf50", false],
  [2.618, "#f23645", true],
  [3, "#00bcd4", false],
  [3.272, "#787b86", false],
  [3.414, "#2962ff", false],
  [3.618, "#9c27b0", true],
  [4, "#f23645", false],
  [4.236, "#e91e63", true],
  [4.272, "#9c27b0", false],
  [4.414, "#e91e63", false],
  [4.618, "#ff9800", false],
  [4.764, "#089981", false],
].map(([v, color, on]) => ({ v, color, on }));

const VP = new Set(["fixedvp", "anchoredvp", "avwap"]);
const FIB = new Set([
  "fib", "fibext", "fibchannel", "fibtime", "fibfan", "fibtimex", "fibcircles", "fibspiral", "fibarcs", "fibwedge",
]);
const NOTES = new Set(["text", "anchored", "note", "pricenote", "callout", "comment", "signpost", "flagmark", "pin", "pricelabel"]);
const VIS = [
  ["seconds", "Seconds", 1, 59],
  ["minutes", "Minutes", 1, 59],
  ["hours", "Hours", 1, 24],
  ["days", "Days", 1, 366],
  ["weeks", "Weeks", 1, 52],
  ["months", "Months", 1, 12],
];

export function settingsKind(type) {
  if (VP.has(type)) return "vp";
  if (FIB.has(type)) return "fib";
  if (type === "long" || type === "short") return "position";
  if (NOTES.has(type) || TOOL_BY_ID[type]?.asks) return "note";
  return "line";
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function styleOf(item) {
  return item.style || {};
}

function levelsOf(item) {
  const saved = item.style?.levels;
  if (Array.isArray(saved) && saved.length) return saved;
  return FIB_PRESETS.map((p) => ({ ...p }));
}

function barOf(pane, time) {
  const l = pane.logicalOf?.(time);
  return l == null || Number.isNaN(l) ? "" : String(Math.round(l));
}

export function drawingSettingsBody(item, pane) {
  const kind = settingsKind(item.type);
  const st = styleOf(item);
  const color = (st.color || item.color || "#2962ff").slice(0, 7);
  const tabs = [];
  if (kind === "vp") tabs.push(["args", tr("ds.args", "Arguments")], ["style", tr("ds.style", "Style")]);
  else tabs.push(["style", tr("ds.style", "Style")]);
  if (kind === "line" || kind === "note") tabs.push(["text", tr("ds.text", "Text")]);
  tabs.push(["coords", tr("ds.coords", "Coordinates")], ["vis", tr("ds.vis", "Visibility")]);

  const tabBar = `<div class="dset-tabs">${tabs.map(([id, label], i) => `<button type="button" data-tab="${id}" class="${i ? "" : "on"}">${esc(label)}</button>`).join("")}</div>`;

  const lineStyle = `<div class="dset-row"><span>${esc(tr("ds.line", "Line"))}</span><input data-f="color" type="color" value="${esc(color)}"><select data-f="width">${[1, 2, 3, 4].map((n) => `<option ${Number(st.width) === n || (!st.width && n === 2) ? "selected" : ""}>${n}</option>`).join("")}</select><select data-f="dash">${[["solid", tr("ds.solid", "Solid")], ["dashed", tr("ds.dashed", "Dashed")], ["dotted", tr("ds.dotted", "Dotted")]].map(([v, t]) => `<option value="${v}" ${(st.dash || "solid") === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></div>`;

  const extend = `<div class="dset-row"><span>${esc(tr("ds.extend", "Extend"))}</span><select data-f="extend">${[["none", tr("ds.extNone", "Don't extend")], ["left", tr("ds.extLeft", "Left")], ["right", tr("ds.extRight", "Right")], ["both", tr("ds.extBoth", "Both")]].map(([v, t]) => `<option value="${v}" ${(st.extend || (item.type === "ray" ? "right" : item.type === "extended" ? "both" : "none")) === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></div>`;

  let stylePage = lineStyle;
  if (kind === "line") {
    stylePage += extend;
    stylePage += `<label class="dset-row"><input data-f="mid" type="checkbox" ${st.mid ? "checked" : ""}> ${esc(tr("ds.mid", "Middle point"))}</label>`;
    stylePage += `<label class="dset-row"><input data-f="labels" type="checkbox" ${(st.labels ?? (item.type === "hline" || item.type === "hray")) ? "checked" : ""}> ${esc(tr("ds.labels", "Price labels"))}</label>`;
    stylePage += `<div class="dset-row"><span>${esc(tr("ds.stats", "Stats"))}</span><select data-f="stats">${[["off", tr("ds.statsOff", "Hidden")], ["price", tr("ds.statsPrice", "Price change")], ["bars", tr("ds.statsBars", "Bars")], ["pct", tr("ds.statsPct", "Percent")], ["angle", tr("ds.statsAng", "Angle")]].map(([v, t]) => `<option value="${v}" ${(st.stats || "off") === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></div>`;
  } else if (kind === "fib") {
    const lv = levelsOf(item);
    stylePage += `<label class="dset-row"><input data-f="showTrend" type="checkbox" ${st.showTrend !== false ? "checked" : ""}> ${esc(tr("ds.trend", "Trend line"))}</label>`;
    stylePage += extend;
    stylePage += `<div class="dset-levels">${lv.map((p) => `<label class="dset-lv"><input type="checkbox" data-lv="${p.v}" ${p.on !== false ? "checked" : ""}><span>${p.v}</span><input type="color" data-lvc="${p.v}" value="${esc(String(p.color).slice(0, 7))}"></label>`).join("")}</div>`;
    stylePage += `<label class="dset-row"><input data-f="oneColor" type="checkbox" ${st.oneColor ? "checked" : ""}> ${esc(tr("ds.oneColor", "Use one color"))}</label>`;
    stylePage += `<label class="dset-row"><input data-f="bg" type="checkbox" ${st.bg ? "checked" : ""}> ${esc(tr("ds.bg", "Background"))}</label><label class="dset-row">${esc(tr("ds.opacity", "Opacity"))} <input data-f="bgOpacity" type="range" min="0" max="100" value="${st.bgOpacity ?? 15}"></label>`;
    stylePage += `<label class="dset-row"><input data-f="showPrices" type="checkbox" ${st.showPrices !== false ? "checked" : ""}> ${esc(tr("ds.prices", "Prices"))}</label>`;
    stylePage += `<label class="dset-row"><input data-f="showLevels" type="checkbox" ${st.showLevels !== false ? "checked" : ""}> ${esc(tr("ds.levelLabels", "Levels"))}</label>`;
  } else if (kind === "vp") {
    stylePage = `<label class="dset-row"><input data-f="showProfile" type="checkbox" ${st.showProfile !== false ? "checked" : ""}> ${esc(tr("ds.profile", "Volume profile"))}</label>`;
    stylePage += `<div class="dset-row"><span>${esc(tr("ds.width", "Width (% of the range)"))}</span><input data-f="widthPct" type="number" min="5" max="100" value="${st.widthPct ?? 28}"></div>`;
    stylePage += `<div class="dset-row"><span>${esc(tr("ds.place", "Placement"))}</span><select data-f="place">${[["left", tr("ds.left", "Left")], ["right", tr("ds.right", "Right")]].map(([v, t]) => `<option value="${v}" ${(st.place || "left") === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></div>`;
    stylePage += `<div class="dset-row"><span>${esc(tr("ds.upVol", "Up volume"))}</span><input data-f="upColor" type="color" value="${esc((st.upColor || "#089981").slice(0, 7))}"></div>`;
    stylePage += `<div class="dset-row"><span>${esc(tr("ds.downVol", "Down volume"))}</span><input data-f="downColor" type="color" value="${esc((st.downColor || "#f23645").slice(0, 7))}"></div>`;
    stylePage += `<label class="dset-row"><input data-f="poc" type="checkbox" ${st.poc !== false ? "checked" : ""}> ${esc(tr("ds.poc", "POC"))}</label>`;
    stylePage += `<label class="dset-row"><input data-f="va" type="checkbox" ${st.va !== false ? "checked" : ""}> ${esc(tr("ds.va", "Value area"))}</label>`;
  } else if (kind === "position") {
    stylePage += `<div class="dset-row"><span>${esc(tr("ds.rr", "Risk/reward"))}</span><input data-f="rr" type="number" min="0.1" step="0.1" value="${item.rr || 2}"></div>`;
  }

  const argsPage = kind === "vp"
    ? `<div class="dset-row"><span>${esc(tr("ds.rows", "Row size"))}</span><input data-f="rows" type="number" min="4" max="200" value="${st.rows ?? (item.type === "avwap" ? 1 : 30)}"></div><div class="dset-row"><span>${esc(tr("ds.vaPct", "Value area volume"))}</span><input data-f="vaPct" type="number" min="1" max="100" value="${st.vaPct ?? 70}"></div><label class="dset-row"><input data-f="extendRight" type="checkbox" ${st.extendRight ? "checked" : ""}> ${esc(tr("ds.extendRight", "Extend right"))}</label>`
    : "";

  const textPage = `<div class="dset-row"><input data-f="textColor" type="color" value="${esc((st.textColor || color).slice(0, 7))}"><select data-f="fontSize">${[10, 12, 13, 14, 16, 18, 20, 24].map((n) => `<option ${Number(st.fontSize) === n || (!st.fontSize && n === 14) ? "selected" : ""}>${n}</option>`).join("")}</select><label><input data-f="bold" type="checkbox" ${st.bold ? "checked" : ""}> <b>B</b></label><label><input data-f="italic" type="checkbox" ${st.italic ? "checked" : ""}> <i>I</i></label></div><textarea data-f="text" rows="4" placeholder="${esc(tr("ds.textPh", "Add text"))}">${esc(st.text ?? item.text ?? "")}</textarea>`;

  const coords = item.points.map((p, i) => `<div class="dset-row"><span>#${i + 1}</span><input data-price="${i}" type="number" step="any" value="${esc(p.price)}"><input data-bar="${i}" type="number" step="1" value="${esc(barOf(pane, p.time))}" placeholder="${esc(tr("ds.bar", "bar"))}"></div>`).join("");

  const vis = VIS.map(([key, en, from, to]) => {
    const row = st.vis?.[key] || { on: true, from, to };
    return `<div class="dset-row"><label><input data-vis="${key}" type="checkbox" ${row.on !== false ? "checked" : ""}> ${esc(tr(`ds.tf.${key}`, en))}</label><input data-vis-from="${key}" type="number" value="${row.from ?? from}"><input data-vis-to="${key}" type="number" value="${row.to ?? to}"></div>`;
  }).join("");

  const pages = [
    kind === "vp" ? `<div class="dset-page" data-page="args">${argsPage}</div>` : "",
    `<div class="dset-page${kind === "vp" ? " hidden" : ""}" data-page="style">${stylePage}</div>`,
    kind === "line" || kind === "note" ? `<div class="dset-page hidden" data-page="text">${textPage}</div>` : "",
    `<div class="dset-page hidden" data-page="coords">${coords}</div>`,
    `<div class="dset-page hidden" data-page="vis">${vis}</div>`,
  ].join("");

  return `<div class="dset">${tabBar}${pages}</div>`;
}

export function bindDrawingSettings(card) {
  card.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.onclick = () => {
      card.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("on", b === btn));
      card.querySelectorAll("[data-page]").forEach((p) => p.classList.toggle("hidden", p.dataset.page !== btn.dataset.tab));
    };
  });
}

const val = (card, name) => card.querySelector(`[data-f="${name}"]`);
const checked = (el) => (el ? el.checked : undefined);
const num = (el) => (el && el.value !== "" ? Number(el.value) : undefined);

export function readDrawingSettings(card, item, pane) {
  const kind = settingsKind(item.type);
  const st = { ...(item.style || {}) };
  const put = (name, read) => {
    const el = val(card, name);
    if (!el) return;
    const v = read(el);
    if (v !== undefined) st[name] = v;
  };
  put("color", (el) => el.value);
  put("width", (el) => Number(el.value));
  put("dash", (el) => el.value);
  put("extend", (el) => el.value);
  put("mid", checked);
  put("labels", checked);
  put("stats", (el) => el.value);
  put("showTrend", checked);
  put("oneColor", checked);
  put("bg", checked);
  put("bgOpacity", (el) => Number(el.value));
  put("showPrices", checked);
  put("showLevels", checked);
  put("showProfile", checked);
  put("widthPct", num);
  put("place", (el) => el.value);
  put("upColor", (el) => el.value);
  put("downColor", (el) => el.value);
  put("poc", checked);
  put("va", checked);
  put("rows", num);
  put("vaPct", num);
  put("extendRight", checked);
  put("textColor", (el) => el.value);
  put("fontSize", (el) => Number(el.value));
  put("bold", checked);
  put("italic", checked);
  put("text", (el) => el.value);
  put("rr", num);
  if (kind === "fib") {
    st.levels = levelsOf(item).map((p) => ({
      v: p.v,
      on: card.querySelector(`[data-lv="${p.v}"]`)?.checked !== false,
      color: card.querySelector(`[data-lvc="${p.v}"]`)?.value || p.color,
    }));
  }
  st.vis = {};
  for (const [key] of VIS) {
    st.vis[key] = {
      on: card.querySelector(`[data-vis="${key}"]`)?.checked !== false,
      from: Number(card.querySelector(`[data-vis-from="${key}"]`)?.value),
      to: Number(card.querySelector(`[data-vis-to="${key}"]`)?.value),
    };
  }
  item.style = st;
  if (st.color) item.color = st.color;
  if (st.text != null && (kind === "line" || kind === "note")) item.text = st.text;
  if (st.rr) item.rr = st.rr;
  item.points = item.points.map((p, i) => {
    const price = Number(card.querySelector(`[data-price="${i}"]`)?.value);
    const bar = Number(card.querySelector(`[data-bar="${i}"]`)?.value);
    const time = Number.isFinite(bar) ? pane.timeOfLogical(bar) : null;
    return {
      ...p,
      price: Number.isFinite(price) ? price : p.price,
      time: time == null || Number.isNaN(time) ? p.time : time,
    };
  });
}
