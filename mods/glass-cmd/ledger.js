// glass-cmd cost ledger: run by the "cost" card with node, only after you turn it on.
//
//   node ledger.js <data folder> [<Claude folder>]
//
// Reads what is new in Claude Code's transcripts (<Claude folder>/projects/**/*.jsonl) and adds it
// up per day, project folder and model. From each reply it takes only: time, folder, session id,
// message id, model and token counts. It never keeps or prints any text of a conversation, and it
// makes no network requests. Writes to the data folder:
//   ledger.json  { v, at, prices, days: { "2026-12-31": { cells: [[project, model, usd, input,
//                output, cache read, cache write, replies]], sessions: [id] } }, sessions: { id: [usd, at] } }
//   state.json   how far each transcript was read, and which replies were counted
// A reply's value is worked out once, at the prices in prices.json that day.
const fs = require("fs");
const os = require("os");
const path = require("path");

const out = process.argv[2];
const claude = process.argv[3] || process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude");
const root = path.join(claude, "projects");
const PRICES = JSON.parse(fs.readFileSync(path.join(__dirname, "prices.json"), "utf8"));
const KEEP_SESSIONS_MS = 8 * 24 * 3600e3; // as long as the statusline's own totals, to compare
const KEEP_SEEN = 400000;

const read = (name, empty) => { try { return JSON.parse(fs.readFileSync(path.join(out, name), "utf8")); } catch { return empty; } };
const write = (name, value) => {
  const tmp = path.join(out, `.${name}.${process.pid}`);
  fs.writeFileSync(tmp, JSON.stringify(value));
  fs.renameSync(tmp, path.join(out, name));
};
const pad = (n) => String(n).padStart(2, "0");
const dayOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const n = (v) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);

/** A model id without its date: claude-haiku-4-5-20251001 → claude-haiku-4-5. */
const modelOf = (id) => String(id).replace(/-\d{8}$/, "").replace(/\[.*\]$/, "");

/** One reply's API value in USD, or null for a model without a price. */
function value(model, u) {
  const p = PRICES.models[model];
  if (!p) return null;
  const input = n(u.input_tokens), read = n(u.cache_read_input_tokens), wrote = n(u.cache_creation_input_tokens);
  const hour = Math.min(wrote, n(u.cache_creation?.ephemeral_1h_input_tokens));
  let [inp, outp, hit] = p.over && input + read + wrote > p.over.tokens ? p.over.card : p.card;
  if (u.speed === "fast" && p.fast) { hit *= p.fast[0] / inp; [inp, outp] = p.fast; }
  const geo = u.inference_geo === "us" ? PRICES.us_only : 1;
  return geo * (input * inp + (wrote - hour) * inp * 1.25 + hour * inp * 2 + read * hit + n(u.output_tokens) * outp) / 1e6
    + n(u.server_tool_use?.web_search_requests) * PRICES.web_search;
}

/** The repo a folder is in (the nearest one up with .git), else the folder itself. */
const roots = new Map();
function projectOf(cwd) {
  if (!cwd) return "?";
  if (roots.has(cwd)) return roots.get(cwd);
  let at = path.normalize(cwd).replace(/^[a-z]:/, (d) => d.toUpperCase());
  if (at.length > 3) at = at.replace(/[\\/]+$/, "");
  let found = at;
  if (fs.existsSync(at)) for (let d = at; ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, ".git"))) { found = d; break; }
    if (path.dirname(d) === d) break;
  }
  roots.set(cwd, found);
  return found;
}

function transcripts(dir, list = []) {
  let names = [];
  try { names = fs.readdirSync(dir, { withFileTypes: true }); } catch { return list; }
  for (const e of names) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) transcripts(p, list);
    else if (e.name.endsWith(".jsonl")) { try { const s = fs.statSync(p); list.push({ p, size: s.size, at: s.mtimeMs }); } catch {} }
  }
  return list;
}

/** Reads a transcript from `start`, whole lines only. Resolves with where it stopped. */
function scan(file, start, onReply) {
  return new Promise((done) => {
    let end = start, rest = [];
    const line = (buf) => {
      // Cheap tests first: most lines (and most bytes) are not replies.
      if (!buf.includes('"usage"') || !buf.includes('"assistant"')) return;
      let j;
      try { j = JSON.parse(buf.toString("utf8")); } catch { return; }
      if (j.type === "assistant" && j.message?.usage && j.message.id) onReply(j);
    };
    const s = fs.createReadStream(file, { start });
    s.on("data", (chunk) => {
      let from = 0, at;
      while ((at = chunk.indexOf(10, from)) >= 0) {
        const part = chunk.subarray(from, at);
        const whole = rest.length ? Buffer.concat([...rest, part]) : part;
        rest = [];
        end += whole.length + 1;
        line(whole);
        from = at + 1;
      }
      if (from < chunk.length) rest.push(chunk.subarray(from));
    });
    s.on("close", () => done(end));
    s.on("error", () => done(end));
  });
}

async function main() {
  fs.mkdirSync(out, { recursive: true });
  const state = read("state.json", { v: 1, files: {}, seen: [] });
  const book = read("ledger.json", { v: 1, days: {}, sessions: {} });
  const seen = new Set(state.seen);
  const files = transcripts(root).filter((f) => f.size > (state.files[f.p] ?? 0) || f.size < (state.files[f.p] ?? 0)).sort((a, b) => a.at - b.at);

  // A reply is written once per content block, with the same id: the last line has its final counts.
  const fresh = new Map();
  let i = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (i < files.length) {
      const f = files[i++];
      const known = state.files[f.p] ?? 0;
      state.files[f.p] = await scan(f.p, f.size < known ? 0 : known, (j) => {
        const id = j.message.id.slice(-12);
        if (seen.has(id)) return;
        const before = fresh.get(id);
        fresh.set(id, { at: Date.parse(j.timestamp) || f.at, cwd: before?.cwd ?? j.cwd, session: before?.session ?? j.sessionId ?? "", model: modelOf(j.message.model), usage: j.message.usage });
      });
    }
  }));

  const now = Date.now();
  for (const [id, r] of fresh) {
    seen.add(id);
    if (r.model === "<synthetic>") continue;
    const usd = value(r.model, r.usage), u = r.usage;
    const day = (book.days[dayOf(r.at)] ??= { cells: [], sessions: [] });
    const project = projectOf(r.cwd);
    let c = day.cells.find((x) => x[0] === project && x[1] === r.model);
    if (!c) day.cells.push((c = [project, r.model, 0, 0, 0, 0, 0, 0]));
    c[2] = Math.round((c[2] + (usd ?? 0)) * 1e6) / 1e6;
    c[3] += n(u.input_tokens); c[4] += n(u.output_tokens); c[5] += n(u.cache_read_input_tokens); c[6] += n(u.cache_creation_input_tokens); c[7] += 1;
    if (r.session && !day.sessions.includes(r.session)) day.sessions.push(r.session);
    if (r.session && now - r.at < KEEP_SESSIONS_MS) {
      const s = (book.sessions[r.session] ??= [0, 0]);
      s[0] += usd ?? 0; s[1] = Math.max(s[1], r.at);
    }
  }
  for (const [id, s] of Object.entries(book.sessions)) if (now - s[1] > KEEP_SESSIONS_MS) delete book.sessions[id];
  // Transcripts Claude Code has deleted need no bookmark; their days stay in the ledger.
  for (const p of Object.keys(state.files)) if (!fs.existsSync(p)) delete state.files[p];
  state.seen = [...seen].slice(-KEEP_SEEN);
  book.at = now;
  book.prices = PRICES.as_of;
  if (fresh.size || files.length) write("state.json", state);
  write("ledger.json", book);
  process.stdout.write(JSON.stringify({ ok: true, files: files.length, replies: fresh.size, ms: Date.now() - now }));
}
main().catch((e) => { process.stderr.write(String(e?.message ?? e)); process.exit(1); });
