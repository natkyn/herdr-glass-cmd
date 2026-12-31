// glass-cmd progress tracker: XP, level, streak and the event log.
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
const LOG_KEEP = 60;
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

// Daily quests are gone; what they earned before still counts, so nobody loses a level.
const OLD_QUEST_XP = { turns: 50, quick: 80, push: 60, commits: 40 };

const active = (d) => d && (d.commits > 0 || d.turns > 0);
function streak(days) {
  let n = 0;
  const t = new Date();
  if (!active(days[dayOf(t.getTime())])) t.setDate(t.getDate() - 1);
  for (; active(days[dayOf(t.getTime())]); t.setDate(t.getDate() - 1)) n++;
  return n;
}

const blank = () => ({ tokens: 0, added: 0, removed: 0, turns: 0, commits: 0, hashes: [] });

// ------------------------------------------------------------------ tracker

export class Tracker {
  constructor() {
    this.state = null;
    this.prev = null;           // address → {status, since, who}
    this.five = null;
    this.email = new Map();     // folder → git user.email ("" = none)
    this.dirty = false;
    this.busy = false;
    this.events = (Array.isArray(shared(LOG)) ? shared(LOG) : []).filter((e) => e.kind !== "quest" && e.kind !== "badge");
  }

  file() { return `${appHome()}/data/glass-cmd/progress.json`; }

  start(cx) {
    cx.spawn(async (cx) => {
      let s = null;
      try { s = JSON.parse(await readTextFile(this.file())); } catch {}
      this.state = s && s.v === 1 ? s : { v: 1, born: Date.now(), days: {} };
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
        if (before.status === "working" && (a.status === "done" || a.status === "idle")) { d.turns++; this.dirty = true; }
        if (before.status === "done" && a.status === "idle") continue; // you looked at it
        const kind = a.status === "idle" && before.status === "working" ? "done" : a.status;
        this.event(kind, who, addr);
      }
      for (const [addr, b] of this.prev) if (!now.has(addr)) this.event("left", b.who);
    }
    this.prev = new Map(list.map((a) => [a.address, { status: a.status, who: `${a.space_name} / ${a.tab_name}` }]));
    this.settle();
  }

  /** Git, the token ledger and the limits; then the snapshot. */
  poll(cx) {
    if (this.busy || !this.state) return;
    this.busy = true;
    cx.spawn(async (cx) => {
      try { await this.readLedger(); } catch {}
      try { await this.readGit(); } catch {}
      try { this.five = (await readLimits())?.windows?.five_hour?.used ?? null; } catch {}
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
    for (const f of folders) {
      if (!this.email.has(f)) {
        const e = await exec("git", ["-C", f, "config", "user.email"], { timeout: 5000 }).catch(() => null);
        this.email.set(f, e?.code === 0 ? e.stdout.trim() : "");
      }
      const email = this.email.get(f);
      if (!email) continue;
      const log = await exec("git", ["-C", f, "log", "--all", `--since=${since}`, `--author=${email}`, "--format=%H"], { timeout: 5000 }).catch(() => null);
      if (!log || log.code !== 0) continue;
      for (const line of log.stdout.split("\n")) {
        const [hash] = line.trim().split(" ");
        if (!hash || d.hashes.includes(hash)) continue;
        d.hashes.push(hash);
        d.commits++;
        this.dirty = true;
      }
    }
  }

  /** Level-ups from the state; publishes when anything changed. */
  settle() {
    if (!this.state) return;
    const xp = this.xp(), level = levelOf(xp);
    if (this.lastLevel && level > this.lastLevel) this.event("level", `Reached level ${level}`);
    this.lastLevel = level;
    this.publish();
  }

  xp() {
    let xp = 0;
    for (const d of Object.values(this.state.days)) {
      xp += Math.min(300, Math.floor(d.tokens / 1000)) + Math.floor((d.added + d.removed) / 10) + d.commits * 10 + d.turns * 5;
      xp += (d.quests ?? []).reduce((n, id) => n + (OLD_QUEST_XP[id] ?? 0), 0);
    }
    return xp;
  }

  publish() {
    const s = this.state, d = this.today();
    const xp = this.xp(), level = levelOf(xp);
    const snap = {
      xp, level, stage: stageOf(level), into: xp - xpFor(level), need: xpFor(level + 1) - xpFor(level),
      next: STAGES.find((l) => l > level) ?? null,
      today: { tokens: d.tokens, lines: d.added + d.removed, commits: d.commits, turns: d.turns },
      streak: streak(s.days), five: this.five,
    };
    const key = JSON.stringify(snap);
    if (key !== this.last) { this.last = key; setShared(PROGRESS, snap); }
    if (this.logDirty) { this.logDirty = false; setShared(LOG, this.events); }
    this.published = true;
  }
}
