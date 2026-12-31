// Claude Code statusline for the glass-usage and glass-cmd mods.
//
// Claude Code passes its status as JSON on stdin after each reply. This script:
//   1. saves the session's totals (limits, cost, time, lines, context, tokens) to
//      <herdr home>/data/glass-usage/sessions/<session id>.json,
//   2. appends the plan limits to history.jsonl when they rise (for burn rate),
//   3. appends what this reply added (tokens, lines) to daily/<local date>.jsonl,
//   4. prints a short statusline.
// It never reads or stores a login.
//
// Already have a statusline? Put its command after "--" and this script passes the
// same JSON to it and prints its output instead of its own:
//   node ".../tap.js" -- node ~/my-statusline.js
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const data = path.join(__dirname, "..", "..", "data", "glass-usage");
const dir = path.join(data, "sessions");
const daily = path.join(data, "daily");
const history = path.join(data, "history.jsonl");
const KEEP_MS = 8 * 24 * 3600e3;
const KEEP_DAYS = 400;
const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const pad = (n) => String(n).padStart(2, "0");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

/** One line per rise of the plan limits: {at, five, fiveReset, week, weekReset}. */
function remember(r) {
  const five = num(r?.five_hour?.used_percentage), week = num(r?.seven_day?.used_percentage);
  if (five == null && week == null) return;
  const row = { five, fiveReset: num(r?.five_hour?.resets_at), week, weekReset: num(r?.seven_day?.resets_at) };
  let text = "";
  try { text = fs.readFileSync(history, "utf8"); } catch {}
  const lines = text.split("\n").filter(Boolean);
  let last = null;
  try { last = JSON.parse(lines[lines.length - 1] ?? "null"); } catch {}
  // Within the same reset windows use only goes up: an older session's stale reading is skipped.
  if (last && last.fiveReset === row.fiveReset && last.weekReset === row.weekReset
    && (row.five ?? 0) <= (last.five ?? 0) && (row.week ?? 0) <= (last.week ?? 0)) return;
  const at = Math.floor(Date.now() / 1000);
  if (lines.length > 3000) {
    const keep = lines.filter((l) => { try { return at - JSON.parse(l).at < KEEP_MS / 1000; } catch { return false; } });
    fs.writeFileSync(history, keep.map((l) => l + "\n").join(""));
  }
  fs.appendFileSync(history, JSON.stringify({ at, ...row }) + "\n");
}

/** What this reply added since the session's last report. The first report of a
 *  session only sets the baseline, so an old resumed session is not counted twice. */
function tally(before, now) {
  if (!before) return;
  const d = (k) => Math.max(0, (now[k] ?? 0) - (before[k] ?? 0));
  const row = { at: Math.floor(Date.now() / 1000), tokens: d("tokens"), added: d("lines_added"), removed: d("lines_removed") };
  if (!row.tokens && !row.added && !row.removed) return;
  fs.mkdirSync(daily, { recursive: true });
  fs.appendFileSync(path.join(daily, `${today()}.jsonl`), JSON.stringify(row) + "\n");
}

function prune(folder, keepMs) {
  for (const name of fs.readdirSync(folder)) {
    const p = path.join(folder, name);
    try { if (Date.now() - fs.statSync(p).mtimeMs > keepMs) fs.unlinkSync(p); } catch {}
  }
}

function save(s) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${s.session_id}.json`);
  let before = null;
  try { before = JSON.parse(fs.readFileSync(file, "utf8")); } catch {}
  const cw = s.context_window ?? {};
  const tokens = (num(cw.total_input_tokens) ?? 0) + (num(cw.total_output_tokens) ?? 0);
  const keep = {
    session_id: s.session_id,
    at: Math.floor(Date.now() / 1000),
    model: s.model?.display_name ?? null,
    name: s.session_name ?? null,
    cost: num(s.cost?.total_cost_usd),
    duration_ms: num(s.cost?.total_duration_ms),
    lines_added: num(s.cost?.total_lines_added),
    lines_removed: num(s.cost?.total_lines_removed),
    context_pct: num(cw.used_percentage),
    tokens: tokens || null,
    rate_limits: s.rate_limits ?? null,
  };
  const tmp = path.join(dir, `.${s.session_id}.${process.pid}.${Date.now()}`);
  fs.writeFileSync(tmp, JSON.stringify(keep));
  fs.renameSync(tmp, file);
  try { remember(s.rate_limits); } catch {}
  try { tally(before, keep); } catch {}
  prune(dir, KEEP_MS);
  try { prune(daily, KEEP_DAYS * 24 * 3600e3); } catch {}
}

function line(s) {
  const parts = [];
  if (s?.model?.display_name) parts.push(s.model.display_name);
  const r = s?.rate_limits ?? {};
  if (typeof r.five_hour?.used_percentage === "number") parts.push(`5h ${Math.round(r.five_hour.used_percentage)}%`);
  if (typeof r.seven_day?.used_percentage === "number") parts.push(`wk ${Math.round(r.seven_day.used_percentage)}%`);
  return parts.join(" · ");
}

let input = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => (input += c));
process.stdin.on("end", () => {
  let s = null;
  try { s = JSON.parse(input); } catch {}
  if (s && /^[A-Za-z0-9_-]+$/.test(String(s.session_id ?? ""))) {
    try { save(s); } catch {}
  }
  const at = process.argv.indexOf("--");
  const next = at >= 0 ? process.argv.slice(at + 1).join(" ").trim() : "";
  if (next) {
    try {
      process.stdout.write(execSync(next, { input, encoding: "utf8", timeout: 10000, windowsHide: true }));
      return;
    } catch {}
  }
  process.stdout.write(line(s));
});
