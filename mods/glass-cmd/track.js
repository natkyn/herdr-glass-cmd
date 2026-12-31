// glass-cmd progress tracker: XP, level, daily quests, achievements and the event log.
//
// One tracker runs, inside the top bar (always in the layout). It watches agents()
// on every render, polls git and the glass-usage daily ledger, keeps its state in
// <herdr home>/data/glass-cmd/progress.json and publishes a snapshot to the other
// panels through shared state ("glass-cmd.progress"; events in "glass-cmd.log").
import { agents, spaces, exec, appHome, readTextFile, shared, setShared, window as appWindow } from "herdr";
import * as fs from "fs/promises";
import { workFolder } from "./side.js";
import { readLimits } from "./kit.js";

export const PROGRESS = "glass-cmd.progress";
export const LOG = "glass-cmd.log";
const LOG_KEEP = 30;
const WAIT_OK = 5 * 60e3;
const visible = () => appWindow()?.visible !== false;
const pad = (n) => String(n).padStart(2, "0");
const dayOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const midnight = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };

// ------------------------------------------------------------------ rules

/** Total XP to reach level L is 80·(L−1)². */
export const levelOf = (xp) => Math.floor(Math.sqrt(Math.max(0, xp) / 80)) + 1;
export const xpFor = (level) => 80 * (level - 1) ** 2;
export const STAGES = [1, 5, 10, 20];
export const stageOf = (level) => STAGES.filter((l) => level >= l).length;

export const QUESTS = [
  { id: "turns", text: "Finish 3 agent turns", xp: 50, goal: 3, value: (d) => d.turns },
  { id: "quick", text: "Answer 2 waits within 5 min", xp: 80, goal: 2, value: (d) => d.quick },
  { id: "push", text: "Push every repo", xp: 60, goal: 1, value: (d, s) => (d.commits > 0 && s.unpushed === 0 ? 1 : 0) },
  { id: "commits", text: "Make 5 commits", xp: 40, goal: 5, value: (d) => d.commits },
];

const active = (d) => d && (d.commits > 0 || d.turns > 0);
function streak(days) {
  let n = 0;
  const t = new Date();
  if (!active(days[dayOf(t.getTime())])) t.setDate(t.getDate() - 1);
  for (; active(days[dayOf(t.getTime())]); t.setDate(t.getDate() - 1)) n++;
  return n;
}

export const BADGES = [
  { id: "boot", icon: "◆", name: "First Boot", how: "Open the command center" },
  { id: "streak5", icon: "⚡", name: "5-Day Streak", how: "Commit or finish a turn 5 days in a row" },
  { id: "zero", icon: "◎", name: "Zero Wait", how: "A day with 3+ waits, all answered within 5 min" },
  { id: "k_lines", icon: "✦", name: "Thousand-Line Day", how: "Change 1,000 lines in one day" },
  { id: "eco", icon: "❖", name: "Eco Master", how: "Finish a weekly limit window under 50%" },
  { id: "owl", icon: "☾", name: "Night Owl", how: "Commit between 2 and 5 AM" },
  { id: "bird", icon: "☀", name: "Early Bird", how: "Commit between 5 and 7 AM" },
  { id: "squad", icon: "▲", name: "Full Squad", how: "3 agents working at once" },
  { id: "century", icon: "Ⅽ", name: "Century", how: "100 commits in total" },
  { id: "evolve", icon: "⬡", name: "First Evolution", how: "Reach stage 2 (level 5)" },
  { id: "quests", icon: "✚", name: "Quest Master", how: "Clear all daily quests on 7 days" },
  { id: "streak30", icon: "✪", name: "30-Day Streak", how: "Commit or finish a turn 30 days in a row" },
];

const blank = () => ({ tokens: 0, added: 0, removed: 0, turns: 0, quick: 0, slow: 0, commits: 0, hashes: [], quests: [] });

// ------------------------------------------------------------------ tracker

export class Tracker {
  constructor() {
    this.state = null;
    this.prev = null;           // address → {status, since, who}
    this.waitStart = new Map(); // address → ms it started waiting
    this.unpushed = 0;
    this.five = null;
    this.email = new Map();     // folder → git user.email ("" = none)
    this.dirty = false;
    this.busy = false;
    this.events = Array.isArray(shared(LOG)) ? shared(LOG) : [];
  }

  file() { return `${appHome()}/data/glass-cmd/progress.json`; }

  start(cx) {
    cx.spawn(async (cx) => {
      let s = null;
      try { s = JSON.parse(await readTextFile(this.file())); } catch {}
      this.state = s && s.v === 1 ? s : { v: 1, born: Date.now(), days: {}, unlocked: {}, ecoSeen: [] };
      this.unlock("boot");
      this.publish();
      this.poll(cx);
    });
    cx.timer.every(60000, (cx) => { if (visible()) this.poll(cx); });
    // Save within a second: saving a mod file reloads it, and unsaved counts would be lost.
    cx.timer.every(1000, (cx) => { if (this.dirty) this.save(cx); });
  }

  today() {
    const key = dayOf(Date.now());
    const days = this.state.days;
    if (!days[key]) {
      // A new day: older days keep their totals, not their commit hashes.
      for (const d of Object.values(days)) d.hashes = [];
      days[key] = blank();
      this.dirty = true;
    }
    return days[key];
  }

  save(cx) {
    this.dirty = false;
    const text = JSON.stringify(this.state);
    cx.spawn(async () => {
      try {
        await fs.mkdir(`${appHome()}/data/glass-cmd`, { recursive: true });
        await fs.writeFile(this.file(), text);
      } catch { this.dirty = true; }
    });
  }

  event(kind, who, addr = null) {
    this.events = [{ t: Date.now(), kind, who, addr }, ...this.events].slice(0, LOG_KEEP);
    this.logDirty = true;
  }

  unlock(id) {
    if (this.state.unlocked[id]) return;
    this.state.unlocked[id] = Date.now();
    this.dirty = true;
    const b = BADGES.find((x) => x.id === id);
    if (this.prev || id !== "boot") this.event("badge", `Achievement: ${b?.name ?? id}`);
  }

  /** Call from the top bar's render: agents() changed or a timer fired. */
  observe() {
    if (!this.state) return;
    const d = this.today();
    const list = agents();
    const now = new Map(list.map((a) => [a.address, a]));
    if (this.prev) {
      for (const [addr, a] of now) {
        const who = `${a.space_name} / ${a.tab_name}`;
        const before = this.prev.get(addr);
        if (!before) { this.event("joined", who, addr); continue; }
        if (before.status === a.status) continue;
        if (before.status === "blocked") {
          const waited = Date.now() - (this.waitStart.get(addr) ?? Date.now());
          this.waitStart.delete(addr);
          if (waited <= WAIT_OK) d.quick++; else d.slow++;
          this.dirty = true;
        }
        if (a.status === "blocked") this.waitStart.set(addr, a.since ?? Date.now());
        if (before.status === "working" && (a.status === "done" || a.status === "idle")) { d.turns++; this.dirty = true; }
        if (before.status === "done" && a.status === "idle") continue; // you looked at it
        const kind = a.status === "idle" && before.status === "working" ? "done" : a.status;
        this.event(kind, who, addr);
      }
      for (const [addr, b] of this.prev) if (!now.has(addr)) { this.event("left", b.who); this.waitStart.delete(addr); }
    } else {
      for (const a of list) if (a.status === "blocked") this.waitStart.set(a.address, a.since ?? Date.now());
    }
    this.prev = new Map(list.map((a) => [a.address, { status: a.status, who: `${a.space_name} / ${a.tab_name}` }]));
    if (list.filter((a) => a.status === "working").length >= 3) this.unlock("squad");
    this.settle();
  }

  /** Git, the token ledger and the limits; then quests, badges and the snapshot. */
  poll(cx) {
    if (this.busy || !this.state) return;
    this.busy = true;
    cx.spawn(async (cx) => {
      try { await this.readLedger(); } catch {}
      try { await this.readGit(); } catch {}
      try { this.five = (await readLimits())?.windows?.five_hour?.used ?? null; } catch {}
      try { await this.checkEco(); } catch {}
      this.busy = false;
      this.settle();
      cx.notify();
    });
  }

  async readLedger() {
    const d = this.today();
    const text = await readTextFile(`${appHome()}/data/glass-usage/daily/${dayOf(Date.now())}.jsonl`).catch(() => "");
    const sum = { tokens: 0, added: 0, removed: 0 };
    for (const line of String(text).split("\n")) {
      if (!line.trim()) continue;
      try { const r = JSON.parse(line); sum.tokens += r.tokens || 0; sum.added += r.added || 0; sum.removed += r.removed || 0; } catch {}
    }
    if (sum.tokens !== d.tokens || sum.added !== d.added || sum.removed !== d.removed) { Object.assign(d, sum); this.dirty = true; }
  }

  async readGit() {
    const d = this.today();
    const since = new Date(midnight()).toISOString();
    const folders = [...new Set(spaces().filter((s) => !s.machine).map(workFolder).filter(Boolean))];
    let unpushed = 0;
    for (const f of folders) {
      const st = await exec("git", ["-C", f, "status", "--porcelain=v2", "--branch"], { timeout: 5000 }).catch(() => null);
      if (!st || st.code !== 0) continue;
      const ab = /# branch\.ab \+(\d+)/.exec(st.stdout);
      if (ab && Number(ab[1]) > 0) unpushed++;
      if (!this.email.has(f)) {
        const e = await exec("git", ["-C", f, "config", "user.email"], { timeout: 5000 }).catch(() => null);
        this.email.set(f, e?.code === 0 ? e.stdout.trim() : "");
      }
      const email = this.email.get(f);
      if (!email) continue;
      const log = await exec("git", ["-C", f, "log", "--all", `--since=${since}`, `--author=${email}`, "--format=%H %ct"], { timeout: 5000 }).catch(() => null);
      if (!log || log.code !== 0) continue;
      for (const line of log.stdout.split("\n")) {
        const [hash, ct] = line.trim().split(" ");
        if (!hash || d.hashes.includes(hash)) continue;
        d.hashes.push(hash);
        d.commits++;
        this.dirty = true;
        const h = new Date(Number(ct) * 1000).getHours();
        if (h >= 2 && h < 5) this.unlock("owl");
        if (h >= 5 && h < 7) this.unlock("bird");
      }
    }
    this.unpushed = unpushed;
  }

  /** Eco Master: a weekly window that has ended, watched for 3+ days, peaked under 50%. */
  async checkEco() {
    if (this.state.unlocked.eco) return;
    const text = await readTextFile(`${appHome()}/data/glass-usage/history.jsonl`).catch(() => "");
    const win = new Map();
    for (const line of String(text).split("\n")) {
      try {
        const r = JSON.parse(line);
        if (typeof r.week !== "number" || !r.weekReset) continue;
        const w = win.get(r.weekReset) ?? { first: r.at, max: 0 };
        w.first = Math.min(w.first, r.at); w.max = Math.max(w.max, r.week);
        win.set(r.weekReset, w);
      } catch {}
    }
    const now = Date.now() / 1000;
    for (const [reset, w] of win) if (reset < now && reset - w.first >= 3 * 86400 && w.max < 50) this.unlock("eco");
  }

  /** Quests, level-ups and badges from the state; publishes when anything changed. */
  settle() {
    const s = this.state;
    if (!s) return;
    const d = this.today();
    for (const q of QUESTS) {
      if (!d.quests.includes(q.id) && q.value(d, this) >= q.goal) {
        d.quests.push(q.id);
        this.dirty = true;
        this.event("quest", `Quest done: ${q.text} (+${q.xp} XP)`);
      }
    }
    const xp = this.xp(), level = levelOf(xp);
    if (this.lastLevel && level > this.lastLevel) this.event("level", `Reached level ${level}`);
    this.lastLevel = level;
    const days = Object.values(s.days);
    const st = streak(s.days);
    if (st >= 5) this.unlock("streak5");
    if (st >= 30) this.unlock("streak30");
    if (d.added + d.removed >= 1000) this.unlock("k_lines");
    if (days.reduce((n, x) => n + x.commits, 0) >= 100) this.unlock("century");
    if (level >= 5) this.unlock("evolve");
    if (days.filter((x) => x.quests.length >= QUESTS.length).length >= 7) this.unlock("quests");
    // Zero Wait counts a finished day only.
    for (const [key, x] of Object.entries(s.days)) if (key !== dayOf(Date.now()) && x.quick >= 3 && x.slow === 0) this.unlock("zero");
    this.publish();
  }

  xp() {
    let xp = 0;
    for (const d of Object.values(this.state.days)) {
      xp += Math.min(300, Math.floor(d.tokens / 1000)) + Math.floor((d.added + d.removed) / 10) + d.commits * 10 + d.turns * 5;
      xp += QUESTS.filter((q) => d.quests.includes(q.id)).reduce((n, q) => n + q.xp, 0);
    }
    return xp;
  }

  publish() {
    const s = this.state, d = this.today();
    const xp = this.xp(), level = levelOf(xp);
    const snap = {
      xp, level, stage: stageOf(level), into: xp - xpFor(level), need: xpFor(level + 1) - xpFor(level),
      next: STAGES.find((l) => l > level) ?? null,
      today: { tokens: d.tokens, lines: d.added + d.removed, commits: d.commits, turns: d.turns, quick: d.quick },
      streak: streak(s.days), unpushed: this.unpushed, five: this.five,
      quests: QUESTS.map((q) => {
        const v = Math.min(q.goal, q.value(d, this));
        const done = d.quests.includes(q.id);
        let text = q.text;
        if (q.id === "push" && !done) text = d.commits ? `Push every repo (${this.unpushed} left)` : "Push every repo (commit first)";
        else if (q.goal > 1 && !done) text = `${q.text} (${v}/${q.goal})`;
        return { id: q.id, text, xp: q.xp, done, pct: done ? 1 : v / q.goal };
      }),
      unlocked: s.unlocked,
    };
    const key = JSON.stringify(snap);
    if (key !== this.last) { this.last = key; setShared(PROGRESS, snap); }
    if (this.logDirty) { this.logDirty = false; setShared(LOG, this.events); }
    this.published = true;
  }
}
