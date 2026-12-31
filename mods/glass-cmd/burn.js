// glass-cmd: how fast the Claude plan limits are being used, from the history
// glass-usage/tap.js appends (one line per change: at, five, fiveReset, week, weekReset).
import { appHome, readTextFile } from "herdr";

const HOUR = 3600;

export async function readHistory() {
  const text = await readTextFile(`${appHome()}/data/glass-usage/history.jsonl`).catch(() => null);
  const rows = [];
  for (const line of String(text ?? "").split("\n")) {
    if (!line.trim()) continue;
    try { rows.push(JSON.parse(line)); } catch {}
  }
  return rows;
}

const dur = (h) => {
  const m = Math.max(1, Math.round(h * 60));
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
};

/** Rate in %/h within one reset window, over the last `span` seconds (at least `min`). */
function rate(rows, key, resetKey, reset, span, min) {
  const now = Date.now() / 1000;
  // Use only goes up within a window, so a lower reading (a stale session) counts as the highest so far.
  let top = -Infinity;
  const same = rows.filter((r) => r[resetKey] === reset && typeof r[key] === "number")
    .map((r) => { top = Math.max(top, r[key]); return { ...r, [key]: top }; });
  if (!same.length) return null;
  const latest = same[same.length - 1];
  // The baseline: the last reading at or before the span's start, else the window's first.
  const before = same.filter((r) => r.at <= now - span);
  const base = before.length ? before[before.length - 1] : same[0];
  const secs = now - Math.max(base.at, now - span);
  if (secs < min) return null;
  return { used: latest[key], perHour: Math.max(0, latest[key] - base[key]) / (secs / HOUR) };
}

/** { five: {text, hot}, week: {text, hot} } for the quota card. */
export function forecast(rows, windows) {
  const now = Date.now() / 1000;
  const out = {};
  const f = windows?.five_hour;
  if (f && f.resets > now) {
    const r = rate(rows, "five", "fiveReset", f.resets, HOUR, 600);
    if (!r) out.five = { text: "gathering data", hot: false };
    else if (r.perHour < 0.5) out.five = { text: `${r.perHour.toFixed(1)}%/h · lasts to reset`, hot: false };
    else {
      const hoursLeft = (100 - f.used) / r.perHour;
      const resetIn = (f.resets - now) / HOUR;
      out.five = hoursLeft >= resetIn
        ? { text: `${Math.round(r.perHour)}%/h · lasts to reset`, hot: false }
        : { text: `${Math.round(r.perHour)}%/h · out in ~${dur(hoursLeft)}`, hot: true };
    }
  }
  const w = windows?.seven_day;
  if (w && w.resets > now) {
    const r = rate(rows, "week", "weekReset", w.resets, 24 * HOUR, HOUR);
    if (!r) out.week = { text: "gathering data", hot: false };
    else {
      const projected = w.used + r.perHour * ((w.resets - now) / HOUR);
      out.week = projected >= 100
        ? { text: `runs out before reset (≈ ${Math.round(projected)}%)`, hot: true }
        : { text: `≈ ${Math.round(projected)}% at reset`, hot: projected >= 80 };
    }
  }
  return out;
}
