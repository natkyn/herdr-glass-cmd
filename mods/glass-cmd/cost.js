// glass-cmd cost: the "cost" card (today, seven days, the top project) and the "ledger" dialog it
// opens (per day, project and model). The numbers come from ledger.js, which reads token counts
// from Claude Code's transcripts. That only runs after you turn it on from the card.
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { appHome, exec, readTextFile, openOverlay, closeOverlay, props, shared, setShared, window as appWindow } from "herdr";
import * as fs from "fs/promises";
import { C, HEAD, MONO, label, card, corners, ink } from "./kit.js";
import { isDemo, demoBook } from "./demo.js";

const visible = () => appWindow()?.visible !== false;
const folder = () => `${appHome()}/data/glass-cmd/ledger`;
const mod = () => `${appHome()}/mods/glass-cmd`;
const ON = "glass-cmd.cost.on"; // true / false; undefined until the switch file is read
const AT = "glass-cmd.cost.at"; // when ledger.json last changed: open copies read it again
const json = async (path) => { try { return JSON.parse((await readTextFile(path)) ?? "null"); } catch { return null; } };

async function turn(on) {
  await fs.mkdir(folder(), { recursive: true });
  await fs.writeFile(`${folder()}/on`, on ? "1" : "0");
  setShared(ON, on);
}

/** The ledger dialog, over the window. */
export const openLedger = () => openOverlay({ mod: "glass-cmd", props: { role: "ledger" }, kind: "dialog", width: 0.72, height: 0.78, frame: "none" });

// ------------------------------------------------------------------ numbers

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n) => String(n).padStart(2, "0");
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dateOf = (key) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d); };
const short = (key) => { const d = dateOf(key); return `${MONTHS[d.getMonth()]} ${d.getDate()}`; };
const long = (key) => `${DAYS[dateOf(key).getDay()]} ${short(key)}`;
const commas = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ",");
export const usd = (v) => (v >= 1000 ? `$${commas(Math.round(v))}` : `$${v.toFixed(2)}`);
const many = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));
/** A project's name: its folder's last part (a repo you moved keeps one row). */
const nameOf = (path) => { const p = path.split(/[\\/]/).filter(Boolean).pop() ?? path; return /^[A-Z]:$/.test(p) ? `${p}\\` : p; };
const share = (v, all) => (all > 0 ? (v / all < 0.01 && v > 0 ? "<1%" : `${Math.round((v / all) * 100)}%`) : "--");

/** The last `n` day keys, oldest first. */
function lastDays(n) {
  const t = new Date();
  return Array.from({ length: n }, (_, i) => keyOf(new Date(t.getFullYear(), t.getMonth(), t.getDate() - (n - 1 - i))));
}
const cellsOf = (book, keys) => keys.flatMap((k) => book?.days?.[k]?.cells ?? []);
const sum = (cells) => cells.reduce((a, c) => a + c[2], 0);
/** Cells grouped by `by(cell)`: [{ name, usd, tokens, replies, from: Set }], dearest first. */
function group(cells, by) {
  const m = new Map();
  for (const c of cells) {
    const name = by(c);
    const g = m.get(name) ?? { name, usd: 0, tokens: 0, replies: 0, from: new Set() };
    g.usd += c[2]; g.tokens += c[3] + c[4] + c[5] + c[6]; g.replies += c[7]; g.from.add(c[0]);
    m.set(name, g);
  }
  return [...m.values()].sort((a, b) => b.usd - a.usd || b.tokens - a.tokens);
}
const byProject = (cells) => group(cells, (c) => nameOf(c[0]));

function csv(book, keys) {
  const q = (s) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const rows = [["day", "project", "model", "replies", "input", "output", "cache_read", "cache_write", "api_value_usd"].join(",")];
  for (const k of keys) for (const c of book?.days?.[k]?.cells ?? []) rows.push([k, q(nameOf(c[0])), c[1], c[7], c[3], c[4], c[5], c[6], c[2].toFixed(4)].join(","));
  return rows.join("\n");
}

/** Bars from the baseline up: [{ key, usd, tip, lit }] in `h` px, `max` at the top. */
function bars(list, h, max, { gap = 4, wide = 26, click = null, id = "bar" } = {}) {
  return h_flex().size_full().gap(gap).items_end().children(list.map((b) => {
    const tall = b.usd > 0 ? Math.max(3, Math.round((b.usd / Math.max(max, 1e-9)) * h)) : 1;
    let el = v_flex().id(`${id}-${b.key}`).flex_1().h(h).justify_end().items_center().tooltip(b.tip)
      .child(div().w_full().max_w(wide).h(tall).rounded_tl(b.usd > 0 ? 3 : 0).rounded_tr(b.usd > 0 ? 3 : 0).bg(b.lit ? C.cyan : ink("#22d3ee73")));
    if (click) el = el.cursor_pointer().hover((s) => s.bg(ink("#22d3ee14"))).on_click((_e, cx) => click(b, cx));
    return el;
  }));
}

// ------------------------------------------------------------------ the card

export class Cost {
  init(_p, cx) {
    this.book = null;
    this.error = null;
    this.busy = false;
    cx.spawn(async (cx) => {
      setShared(ON, (await readTextFile(`${folder()}/on`).catch(() => null))?.trim() === "1");
      this.book = await json(`${folder()}/ledger.json`);
      this.poll(cx);
      cx.notify();
    });
    cx.timer.every(60000, (cx) => { if (visible()) this.poll(cx); });
  }

  /** Read what is new in the transcripts (the first time: all of them), then the ledger. */
  poll(cx) {
    if (this.busy || shared(ON) !== true || isDemo()) return;
    this.busy = true;
    cx.spawn(async (cx) => {
      try {
        const r = await exec("node", [`${mod()}/ledger.js`, folder()], { timeout: 300000 });
        if (r.code !== 0) throw new Error(r.stderr);
        this.error = null;
        const news = JSON.parse(r.stdout).replies > 0;
        if (news || !this.book) { this.book = await json(`${folder()}/ledger.json`); setShared(AT, Date.now()); }
      } catch { this.error = "Can't read the transcripts (needs node)"; }
      this.busy = false;
      cx.notify();
    });
  }

  off() {
    return card(v_flex().size_full().px(14).py(11).gap(7)
      .child(h_flex().items_center().child(label("COST // API VALUE")).child(div().flex_1()).child(div().text_size(10).text_color(C.muted).child("OFF")))
      .child(div().text_size(11.5).line_height("16px").text_color(C.text).child("Adds up token counts from Claude Code's transcripts. Stays on this computer."))
      .child(h_flex().child(div().id("cmd-cost-on").px(10).py(3).rounded(4).border_1().border_color(C.cyan).cursor_pointer()
        .text_size(12).text_color(C.cyan).hover((s) => s.bg(ink("#22d3ee1f")))
        .tooltip("Reads time, folder, model and token counts from ~/.claude/projects. No text is kept, nothing is sent.")
        .on_click((_e, cx) => cx.spawn(async (cx) => { await turn(true); this.poll(cx); cx.notify(); })).child("Turn on"))));
  }

  render() {
    const demo = isDemo();
    if (!demo && shared(ON) !== true) return this.off();
    const book = demo ? demoBook() : this.book;
    const keys = lastDays(7);
    const list = keys.map((k) => ({ key: k, usd: sum(cellsOf(book, [k])), tip: "", lit: k === keys[6] }));
    for (const b of list) b.tip = `${long(b.key)}: ${usd(b.usd)}`;
    const top = byProject(cellsOf(book, keys))[0];
    const note = this.error ?? (book ? null : "Reading the transcripts…");
    const inner = v_flex().size_full().px(14).py(11).gap(7)
      .child(h_flex().items_center().child(label("COST // API VALUE")).child(div().flex_1()).child(div().text_size(10.5).text_color(C.cyan).child("LEDGER ›")));
    return card(inner.when(Boolean(note), (e) => e.child(div().text_size(12).text_color(this.error ? C.warn : C.muted).child(note ?? "")))
      .when(!note, (e) => e
        .child(h_flex().items_end().gap(16)
          .child(v_flex().flex_none().child(div().text_size(10.5).text_color(C.muted).child("TODAY"))
            .child(div().font_family(HEAD).text_size(21).line_height("26px").child(usd(list[6].usd))))
          .child(div().flex_1().h(38).child(bars(list, 38, Math.max(...list.map((b) => b.usd)), { wide: 20, id: "cmd-cost-bar" }))))
        .child(h_flex().text_size(11.5).gap(6)
          .child(div().flex_none().text_color(C.muted).child("7 DAYS")).child(div().flex_none().child(usd(sum(cellsOf(book, keys)))))
          .child(div().flex_1())
          .when(Boolean(top), (x) => x.child(div().flex_none().text_color(C.muted).child("TOP")).child(div().min_w(0).truncate().child(top?.name ?? ""))))))
      .id("cmd-cost").cursor_pointer().hover((s) => s.border_color(C.cyan))
      .on_click(openLedger);
  }
}

// ------------------------------------------------------------------ the ledger

const RANGES = [["7D", 7], ["30D", 30], ["ALL", 0]];

/** Round steps for the money axis: two or three lines under `max`. */
function steps(max) {
  if (!(max > 0)) return [0];
  const p = 10 ** Math.floor(Math.log10(max));
  const s = [0.2, 0.5, 1, 2, 5].map((k) => k * p).find((k) => max / k <= 3.5) ?? p * 5;
  return Array.from({ length: Math.floor(max / s) + 1 }, (_, i) => i * s);
}

export class Ledger {
  init(_p, cx) {
    this.book = null;
    this.range = 30;
    this.day = null; // a clicked bar's key: the tables show only it
    this.h = 0;
    this.names = {};
    this.read(cx);
  }

  read(cx) {
    this.at = shared(AT);
    cx.spawn(async (cx) => {
      this.book = await json(`${folder()}/ledger.json`);
      const p = await json(`${mod()}/prices.json`);
      this.names = Object.fromEntries(Object.entries(p?.models ?? {}).map(([id, m]) => [id, m.name]));
      this.prices = p?.as_of ?? "";
      this.check = await this.compare();
      this.loaded = true;
      cx.notify();
    });
  }

  /** How much of Claude Code's own session totals (saved by the statusline) the ledger holds. */
  async compare() {
    const dir = `${appHome()}/data/glass-usage/sessions`;
    let own = 0, ours = 0, n = 0;
    for (const name of await fs.readdir(dir).catch(() => [])) {
      if (!name.endsWith(".json") || name.startsWith(".")) continue;
      const s = await json(`${dir}/${name}`), mine = this.book?.sessions?.[s?.session_id];
      if (!mine || !(s.cost > 0)) continue;
      own += s.cost; ours += mine[0]; n++;
    }
    const pct = own > 0 ? Math.round((ours / own) * 100) : null;
    return pct != null && pct >= 50 && pct <= 110 ? { pct: Math.min(100, pct), n } : null;
  }

  tile(name, value, note) {
    return v_flex().flex_1().min_w(0).px(14).py(10).gap(3).rounded(6).bg(C.panel).border_1().border_color(C.line)
      .child(div().text_size(11).text_color(C.muted).truncate().child(name))
      .child(div().font_family(HEAD).text_size(22).line_height("27px").truncate().child(value))
      .child(div().text_size(11).text_color(C.muted).truncate().child(note));
  }

  button(id, text, on, act, tip = "") {
    return div().id(id).flex_none().px(11).py(5).rounded(4).border_1().cursor_pointer().text_size(12)
      .border_color(on ? C.cyan : C.line).bg(on ? ink("#22d3ee26") : ink("#00000000")).text_color(on ? C.text : C.muted)
      .hover((s) => s.border_color(C.cyan).text_color(C.text)).when(Boolean(tip), (e) => e.tooltip(tip)).on_click((_e, cx) => { act(cx); cx.notify(); }).child(text);
  }

  /** The range's bars: one per day, or per week when there are more than 62 days. */
  list(book, keys) {
    const size = keys.length > 62 ? 7 : 1;
    const out = [];
    for (let end = keys.length; end > 0; end -= size) {
      const ks = keys.slice(Math.max(0, end - size), end), cells = cellsOf(book, ks), v = sum(cells);
      const tops = byProject(cells).slice(0, 5).map((g) => `${g.name}  ${usd(g.usd)}`);
      const when = ks.length > 1 ? `${short(ks[0])} – ${short(ks[ks.length - 1])}` : long(ks[0]);
      out.unshift({ key: ks[0], keys: ks, when, usd: v, tip: [`${when}: ${usd(v)}`, ...tops].join("\n"), lit: this.day ? this.day === ks[0] : end === keys.length });
    }
    return out;
  }

  chart(list) {
    const max = Math.max(...list.map((b) => b.usd), 0), lines = steps(max), top = max * 1.04 || 1;
    const h = this.h, y = (v) => Math.round(h - (v / top) * h);
    const every = Math.max(1, Math.ceil(list.length / 6));
    return v_flex().size_full().gap(4)
      .child(h_flex().flex_1().min_h(0).gap(8)
        .child(div().relative().w(44).h_full().flex_none().children(h ? lines.map((v) => div().absolute().right(0).top(y(v) - 7).text_size(11).line_height("14px").text_color(C.muted).child(`$${commas(v >= 1 || v === 0 ? Math.round(v) : v.toFixed(1))}`)) : []))
        .child(div().id("ledger-plot").relative().flex_1().h_full()
          .on_size_change((s, cx) => { if (Math.abs(s.height - this.h) > 1) { this.h = s.height; cx.notify(); } })
          .children(h ? lines.map((v) => div().absolute().left(0).right(0).top(Math.min(h - 1, y(v))).h(1).bg(v ? C.cyanTrack : C.line)) : [])
          .when(h > 0, (e) => e.child(div().absolute().left(0).top(0).size_full()
            .child(bars(list, h, top, { gap: list.length > 40 ? 2 : 4, id: "ledger-bar", click: (b) => { this.day = this.day === b.key ? null : b.key; } }))))))
      .child(h_flex().h(14).flex_none().pl(52).gap(list.length > 40 ? 2 : 4).children(list.map((b, i) => {
        const last = i === list.length - 1, on = last || ((list.length - 1 - i) % every === 0);
        // A label is wider than its bar: it hangs over it, centered.
        return div().relative().flex_1().h(14).when(on, (e) => e.child(h_flex().absolute().top(0).left(-30).right(-30).justify_center()
          .text_size(11).line_height("14px").text_color(last ? C.cyan : C.muted).child(last && b.keys.length === 1 ? "Today" : short(b.key))));
      })));
  }

  head(cells) {
    return h_flex().h(22).flex_none().items_center().gap(10).text_size(11).text_color(C.muted).border_b_1().border_color(C.line)
      .children(cells.map(([text, w]) => (w ? div().w(w).flex_none().text_right().child(text) : div().flex_1().min_w(0).child(text))));
  }

  panel(title, body) {
    return div().relative().h_full().rounded(6).bg(C.panel).border_1().border_color(C.line)
      .child(v_flex().size_full().px(16).py(12).gap(6).child(label(title)).child(body)).children(corners(C.cyan));
  }

  render(cx) {
    if (!isDemo() && this.loaded && shared(AT) !== this.at) this.read(cx);
    const book = isDemo() ? demoBook() : this.book;
    const all = Object.keys(book?.days ?? {}).sort();
    const first = all[0] ?? lastDays(1)[0];
    const span = Math.max(1, Math.round((dateOf(lastDays(1)[0]) - dateOf(first)) / 86400e3) + 1);
    const keys = lastDays(this.range || Math.max(7, span));
    const list = this.list(book, keys);
    const picked = this.day ? list.find((b) => b.key === this.day) : null;
    const cells = cellsOf(book, picked ? picked.keys : keys), total = sum(cells);
    const today = lastDays(1), week = lastDays(7), month = lastDays(30);
    const active = month.filter((k) => cellsOf(book, [k]).length), best = [...month].sort((a, b) => sum(cellsOf(book, [b])) - sum(cellsOf(book, [a])))[0];
    const spent = sum(cellsOf(book, month));
    const projects = byProject(cells), models = group(cells, (c) => c[1]);
    const unpriced = models.filter((m) => m.usd === 0 && m.tokens > 0 && !this.names[m.name]);
    const sessions = book?.days?.[today[0]]?.sessions?.length ?? 0;
    const close = () => closeOverlay(props()?.overlay);
    const check = isDemo() ? { pct: 94, n: 6 } : this.check;
    return div().relative().size_full().rounded(8).bg(ink("#0a1622fa")).border_1().border_color(C.line).font_family(MONO).text_color(C.text)
      .child(v_flex().size_full().p(20).gap(12)
        .child(h_flex().flex_none().items_center().gap(8)
          .child(div().mr(10).font_family(HEAD).font_weight(700).text_size(14).text_color(C.cyan).child("COST // LEDGER"))
          .children(RANGES.map(([t, n]) => this.button(`ledger-${t}`, t, this.range === n, () => { this.range = n; this.day = null; })))
          .child(div().flex_1())
          .child(this.button("ledger-csv", this.copied ? "✓ COPIED" : "COPY CSV", false, (cx) => { cx.write_to_clipboard(csv(book, picked ? picked.keys : keys)); this.copied = true; cx.timer.after(2000, (cx) => { this.copied = false; cx.notify(); }); }, "The shown days, one row per day, project and model"))
          .child(this.button("ledger-close", "✕", false, close)))
        .child(h_flex().flex_none().gap(12)
          .child(this.tile("TODAY", usd(sum(cellsOf(book, today))), `${sessions} session${sessions === 1 ? "" : "s"}`))
          .child(this.tile("LAST 7 DAYS", usd(sum(cellsOf(book, week))), `since ${long(week[0])}`))
          .child(this.tile("LAST 30 DAYS", usd(spent), `${active.length} active days`))
          .child(this.tile("PER ACTIVE DAY", usd(active.length ? spent / active.length : 0), active.length ? `highest ${usd(sum(cellsOf(book, [best])))} on ${short(best)}` : "")))
        .child(div().relative().flex_1().min_h(150).rounded(6).bg(C.panel).border_1().border_color(C.line)
          .child(v_flex().size_full().px(16).pt(12).pb(10).gap(8)
            .child(h_flex().flex_none().child(label(list.some((b) => b.keys.length > 1) ? "PER WEEK" : "PER DAY")).child(div().flex_1())
              .child(div().text_size(11).text_color(C.muted).child(this.loaded || isDemo() ? "Click a bar to see only that day below" : "Reading…")))
            .child(div().flex_1().min_h(0).child(this.chart(list))))
          .children(corners(C.cyan)))
        .child(h_flex().h(236).flex_none().gap(12)
          .child(div().flex_1().min_w(0).h_full().child(this.panel(`BY PROJECT${picked ? ` · ${picked.when.toUpperCase()}` : ""}`,
            v_flex().flex_1().min_h(0).child(this.head([["Folder", 0], ["API value", 76], ["Share", 44]]))
              .child(v_flex().id("ledger-projects").flex_1().min_h(0).overflow_y_scrollbar()
                .when(!projects.length, (e) => e.child(div().py(8).text_size(12.5).text_color(C.muted).child("Nothing on these days.")))
                .children(projects.map((g, i) => h_flex().id(`ledger-p-${i}`).h(29).flex_none().items_center().gap(10).text_size(13).tooltip([...g.from].join("\n"))
                  .child(div().w("32%").flex_none().truncate().child(g.name))
                  .child(div().flex_1().child(div().h(7).rounded_tr(3).rounded_br(3).w(`${Math.max(0.5, (g.usd / Math.max(projects[0].usd, 1e-9)) * 100)}%`).bg(ink("#22d3ee99"))))
                  .child(div().w(76).flex_none().text_right().child(usd(g.usd)))
                  .child(div().w(44).flex_none().text_right().text_color(C.muted).child(share(g.usd, total)))))))))
          .child(div().w("42%").flex_none().h_full().child(this.panel("BY MODEL",
            v_flex().flex_1().min_h(0).child(this.head([["Model", 0], ["Tokens", 64], ["API value", 76], ["Share", 44]]))
              .child(v_flex().id("ledger-models").flex_1().min_h(0).overflow_y_scrollbar()
                .children(models.map((g, i) => h_flex().id(`ledger-m-${i}`).h(29).flex_none().items_center().gap(10).text_size(13).tooltip(`${commas(g.replies)} replies, ${commas(g.tokens)} tokens (cached ones included)`)
                  .child(div().flex_1().min_w(0).truncate().child(this.names[g.name] ?? g.name))
                  .child(div().w(64).flex_none().text_right().text_color(C.muted).child(many(g.tokens)))
                  .child(div().w(76).flex_none().text_right().child(unpriced.includes(g) ? "no price" : usd(g.usd)))
                  .child(div().w(44).flex_none().text_right().text_color(C.muted).child(share(g.usd, total))))))))))
        .child(h_flex().flex_none().gap(14).text_size(11).text_color(C.muted)
          .child(div().min_w(0).truncate().child("What this use would cost at API prices. Not a bill: subscriptions are not charged per use."))
          .child(div().flex_1())
          .when(Boolean(check), (e) => e.child(div().id("ledger-check").flex_none()
            .tooltip(`Compared with Claude Code's own totals for ${check?.n} recent session(s).\nSome of its background requests are not in the transcripts.`).child(`Covers ${check?.pct}%`)))
          .child(div().flex_none().child(`Prices ${this.prices ?? ""}`))
          .when(!isDemo(), (e) => e.child(div().id("ledger-off").flex_none().cursor_pointer().hover((s) => s.text_color(C.text))
            .tooltip("Stop reading the transcripts. What was added up stays in data/glass-cmd/ledger.")
            .on_click((_e, cx) => { close(); cx.spawn(() => turn(false)); }).child("Turn off")))));
  }
}
