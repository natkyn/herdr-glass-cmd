// glass-cmd: shared look and parts. Palette, fonts, HUD corner brackets, glass cards,
// ring gauges, and the Claude plan limits saved by glass-usage/tap.js.
import { div, PathBuilder } from "gpui-kit";
import { appHome, readTextFile } from "herdr";
import * as fs from "fs/promises";

export const HEAD = "Orbitron"; // headings and big numbers (fonts/, OFL)
export const MONO = "Share Tech Mono"; // labels and data (fonts/, OFL)

export const C = {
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

export const tone = (used) => (used >= 90 ? C.hot : used >= 75 ? C.warn : C.cyan);

/** A small Orbitron label: "CLAUDE // QUOTA". */
export const label = (text, color = C.cyan) =>
  div().flex_none().font_family(HEAD).text_size(9.5).font_weight(600).text_color(color).child(text);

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
