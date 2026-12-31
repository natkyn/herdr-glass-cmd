// glass-cmd: shared look and parts. Palette, fonts, HUD corner brackets, glass cards,
// ring gauges, and the Claude plan limits saved by glass-usage/tap.js.
import { div, PathBuilder } from "gpui-kit";
import { appHome, readTextFile, theme } from "herdr";
import * as fs from "fs/promises";

export const HEAD = "Orbitron"; // headings and big numbers (fonts/, OFL)
export const MONO = "Share Tech Mono"; // labels and data (fonts/, OFL)

const DARK = {
  panel: "#06101c73",
  line: "#22d3ee38",
  cyan: "#22d3ee",
  cyanTrack: "#22d3ee26",
  text: "#f4fbff",
  muted: "#b7d3e0",
  warn: "#fbbf24",
  hot: "#fb7a84",
  ok: "#4ade80",
};
const LIGHT = {
  panel: "#ffffff8c",
  line: "#0a728c47",
  cyan: "#0a728c",
  cyanTrack: "#0a728c26",
  text: "#0b2230",
  muted: "#3d5c6c",
  warn: "#9a5200",
  hot: "#c22537",
  ok: "#14743a",
};
// The dark literals the panels use (without alpha) and their light counterparts.
const INK = {
  "22d3ee": "0a728c", "a5f3fc": "0a728c", "fb7a84": "c22537", "ffb3b9": "a01c2c", "ffc7cc": "a01c2c",
  "4ade80": "14743a", "86efac": "14743a", "9cc0d0": "3d5c6c", "06101c": "ffffff", "0a1622": "f1f8fa", "0e2838": "d5ecf3",
  "fbbf24": "c77700", "38bdf8": "0369a1", "c084fc": "8b3fd9", "f472b6": "c82a7e", "a3e635": "5a8a00",
};

let light = false, checkedAt = 0;
/** The palette for the shown theme: read C.cyan while rendering, never keep it at module level. */
export const C = { ...DARK };
/** Light or dark, from the shown theme's text color. Every glass-cmd copy calls this first in render;
 *  reading the theme costs, so all copies together do it at most twice a second (`now`: at once). */
export function setSkin(now = false) {
  if (!now && Date.now() - checkedAt < 500) return;
  checkedAt = Date.now();
  const n = parseInt(String(theme()?.foreground ?? "").slice(1, 7), 16);
  if (Number.isNaN(n)) return;
  const is = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 128;
  if (is !== light) { light = is; Object.assign(C, light ? LIGHT : DARK); }
}
/** A dark-palette color as this theme draws it (alpha kept). */
export const ink = (hex) => (light && INK[hex.slice(1, 7)] ? `#${INK[hex.slice(1, 7)]}${hex.slice(7)}` : hex);
/** A table of colors that follows the theme: built once per palette. */
export const live = (make) => {
  let of = null, table = null;
  return new Proxy({}, { get: (_t, k) => { if (of !== light) { of = light; table = make(); } return table[k]; } });
};

export const tone = (used) => (used >= 90 ? C.hot : used >= 75 ? C.warn : C.cyan);

/** A small Orbitron label: "CLAUDE // QUOTA". */
export const label = (text, color = C.cyan) =>
  div().flex_none().font_family(HEAD).text_size(10.5).font_weight(600).text_color(color).child(text);

/** What a terminal says it is about (its title: for Claude Code the conversation's name), or null
 *  when that is only a path or the program's own name. */
export function topic(title, program) {
  const s = String(title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, "").trim();
  return s && s !== program && !/^[~/]|^[A-Za-z]:[\\/]|^t\d+$/.test(s) ? s : null;
}

/** Keep the element's width on view.w and re-render when it changes, so a card can fit narrow columns. */
export function widthOf(view, id, el) {
  return el.id(id).on_size_change((size, cx) => {
    if (Math.abs(size.width - (view.w ?? 0)) > 1) { view.w = size.width; cx.notify(); }
  });
}

/** The four L-shaped HUD brackets over a card's corners. Never clip a card that has them. */
export function corners(color = C.cyan, size = 12) {
  const b = (pos) => {
    let el = div().absolute().w(size).h(size).border_color(color);
    if (pos === "tl") el = el.top(0).left(0).border_t(2).border_l(2).rounded_tl(6);
    if (pos === "tr") el = el.top(0).right(0).border_t(2).border_r(2).rounded_tr(6);
    if (pos === "bl") el = el.bottom(0).left(0).border_b(2).border_l(2).rounded_bl(6);
    if (pos === "br") el = el.bottom(0).right(0).border_b(2).border_r(2).rounded_br(6);
    return el;
  };
  return ["tl", "tr", "bl", "br"].map(b);
}

/** A glass card filling its block, with HUD corners. `inner` is laid out inside. */
export function card(inner, { color = C.cyan, line = C.line } = {}) {
  return div().relative().size_full().rounded(6).bg(C.panel).border_1().border_color(line)
    .font_family(MONO).text_color(C.text)
    .child(inner)
    .children(corners(color));
}

/** A ring gauge: a dashed outer ring, a track, and the used arc from 12 o'clock. */
export function ring(pct, size, color) {
  const cx = size / 2, cy = size / 2, r = size / 2 - 8, ro = size / 2 - 1.5;
  const circle = (b, rad) => b.move_to(cx, cy - rad).arc_to(rad, rad, 0, false, true, cx, cy + rad).arc_to(rad, rad, 0, false, true, cx, cy - rad);
  const paint = globalThis.window.paint_path;
  const layer = (path, col) => paint(path, col).absolute().top(0).left(0).size(size);
  const out = [
    layer(circle(PathBuilder.stroke(1).dash_array([2, 4]), ro).build(), C.line),
    layer(circle(PathBuilder.stroke(6), r).build(), C.cyanTrack),
  ];
  const p = Math.max(0, Math.min(100, pct));
  if (p >= 99.9) out.push(layer(circle(PathBuilder.stroke(6), r).build(), color));
  else if (p > 0.5) {
    const a = (p / 100) * 2 * Math.PI;
    const path = PathBuilder.stroke(6).move_to(cx, cy - r)
      .arc_to(r, r, 0, a > Math.PI, true, cx + r * Math.sin(a), cy - r * Math.cos(a)).build();
    out.push(layer(path, color));
  }
  return div().relative().flex_none().size(size).children(out);
}

// ------------------------------------------------------------ Claude plan limits

export const WINDOWS = [
  { key: "five_hour", label: "5H", long: "5-hour limit" },
  { key: "seven_day", label: "WEEK", long: "Weekly limit" },
];
const sessionsDir = () => `${appHome()}/data/glass-usage/sessions`;

/** Per window: the latest resets_at, then the highest use, over every session's report. */
export async function readLimits() {
  let names = [];
  try {
    names = (await fs.readdir(sessionsDir())).filter((n) => n.endsWith(".json") && !n.startsWith("."));
  } catch {
    return { windows: {}, sessions: 0 };
  }
  const windows = {};
  for (const name of names) {
    let p = null;
    try { p = JSON.parse((await readTextFile(`${sessionsDir()}/${name}`)) ?? "null"); } catch {}
    for (const { key } of WINDOWS) {
      const w = p?.rate_limits?.[key];
      if (!w || typeof w.used_percentage !== "number") continue;
      const resets = typeof w.resets_at === "number" ? w.resets_at : 0;
      const best = windows[key];
      if (!best || resets > best.resets || (resets === best.resets && w.used_percentage > best.used)) {
        windows[key] = { used: w.used_percentage, resets };
      }
    }
  }
  return { windows, sessions: names.length };
}

/** "38m", "2h 41m", "2d 3h"; null once passed. */
export function left(sec) {
  const ms = sec * 1000 - Date.now();
  if (ms <= 0) return null;
  const m = Math.max(1, Math.round(ms / 60000));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${String(m % 60).padStart(2, "0")}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export function when(sec) {
  const d = new Date(sec * 1000);
  const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return d.toDateString() === new Date().toDateString() ? `today ${hm}` : `${DAYS[d.getDay()]} ${hm}`;
}
