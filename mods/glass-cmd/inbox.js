// agent-inbox: the state. Every copy feeds agents() in on render; the list lives in shared
// state (one truth for every copy) and in <herdr home>/data/agent-inbox/inbox.json.
//
// An item is an agent that needs a look: it waited on you (blocked) or finished while you
// were away (done). It stays unread until you open it from the inbox or mark it read,
// even after Herdr has seen it (done turns idle when you look) - unless "auto-read" is on.
// A blocked item clears itself once the agent moves on (you answered it).
import { agents, focused, run, appHome, readTextFile, shared, setShared, setBadge } from "herdr";
import * as fs from "fs/promises";

const KEY = "agent-inbox.state";
export const UNREAD = "agent-inbox.unread";
const KEEP_READ = 30;
const file = () => `${appHome()}/data/agent-inbox/inbox.json`;
const empty = () => ({ items: {}, last: {}, autoRead: false });

export const state = () => shared(KEY) ?? empty();

let loading = null;
/** Read the saved list once per app run (the first copy to start does it). */
export function load(cx) {
  if (shared(KEY) || loading) return;
  loading = cx.spawn(async (cx) => {
    let saved = null;
    try { saved = JSON.parse((await readTextFile(file())) ?? "null"); } catch {}
    if (!shared(KEY)) setShared(KEY, { ...empty(), ...(saved ?? {}), last: {} });
    loading = null;
    cx.notify();
  });
}

let writing = false, again = false;
function save(cx, s) {
  if (writing) { again = true; return; }
  writing = true;
  cx.spawn(async () => {
    try {
      await fs.mkdir(`${appHome()}/data/agent-inbox`, { recursive: true });
      await fs.writeFile(file(), JSON.stringify({ items: s.items, autoRead: s.autoRead }, null, 1));
    } catch {}
    writing = false;
    if (again) { again = false; save(cx, state()); }
  });
}

function commit(cx, s, write = true) {
  setShared(KEY, s);
  if (!write) return;
  const n = unread(s).length;
  if (shared(UNREAD) !== n) { setShared(UNREAD, n); setBadge(n ? String(n) : null); }
  save(cx, s);
}

// Drop what an agent puts before its title: a status glyph or spinner and the separator after it.
const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}\p{Ps}\p{Pi}]+/u, "").trim();
// The title, unless it only names a folder or a program (a shell sets a path as its title).
const title = (a) => { const s = clean(a.title); const raw = (a.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""); return s && !/^[~/]|^[A-Za-z]:[\\/]/.test(raw) && s !== a.program?.name && s !== a.address ? s : ""; };
const about = (a) => ({
  address: a.address, pane: a.pane, space: a.space, tab: a.tab,
  where: [a.space_name, a.tab_name].filter(Boolean).join(" / "),
  name: a.pane_name || title(a) || a.program?.name || a.app || "agent",
  app: a.program?.name ?? a.app ?? "",
});

/** Feed the live agents in: new waits and finishes become unread items. Call from render. */
export function track(cx) {
  const s0 = shared(KEY);
  if (!s0) return;
  const s = { ...s0, items: { ...s0.items }, last: { ...s0.last } };
  let changed = false, seen = false; // the list changed / only the last statuses did (not saved)
  const live = agents();
  const here = new Set(live.map((a) => a.address));
  const now = Date.now();
  for (const a of live) {
    const prev = s.last[a.address];
    const item = s.items[a.address];
    if (prev !== a.status) { s.last[a.address] = a.status; seen = true; }
    if (a.status === "blocked" && (prev !== "blocked" || !item || item.kind !== "blocked")) {
      if (!item || item.kind !== "blocked" || !item.unread) {
        s.items[a.address] = { ...about(a), kind: "blocked", at: a.since ?? now, unread: true, snooze: 0 };
        changed = true;
      }
    } else if (a.status === "done" && prev !== "done" && !(item?.kind === "done" && item.at === (a.since ?? item.at))) {
      s.items[a.address] = { ...about(a), kind: "done", at: a.since ?? now, unread: true, snooze: 0 };
      changed = true;
    } else if (item && item.kind === "blocked" && a.status !== "blocked" && !item.manual) {
      // Answered: the wait is over.
      delete s.items[a.address];
      changed = true;
    } else if (item && item.unread && s.autoRead && item.kind === "done" && a.status === "idle" && !item.manual) {
      s.items[a.address] = { ...item, unread: false };
      changed = true;
    }
    // A renamed space or tab follows; the name stays as it was when the item came in
    // (an agent's title changes all the time: following it would redraw every few seconds).
    const where = about(a).where;
    const pathName = /^[~/]|^[A-Za-z]:[\\/]/.test(s.items[a.address]?.name ?? "");
    if (item && s.items[a.address] && (s.items[a.address].where !== where || pathName)) {
      s.items[a.address] = { ...s.items[a.address], where, ...(pathName ? { name: about(a).name } : {}) };
      changed = true;
    }
  }
  for (const [addr, item] of Object.entries(s.items)) {
    if (!here.has(addr) && !item.gone) { s.items[addr] = { ...item, gone: true }; changed = true; }
    if (here.has(addr) && item.gone) { s.items[addr] = { ...item, gone: false }; changed = true; }
  }
  for (const addr of Object.keys(s.last)) if (!here.has(addr)) { delete s.last[addr]; seen = true; }
  // Snoozes that ran out come back unread.
  for (const [addr, item] of Object.entries(s.items)) {
    if (item.snooze && item.snooze <= now) { s.items[addr] = { ...item, snooze: 0, unread: true }; changed = true; }
  }
  // Keep only the newest read items.
  const read = Object.values(s.items).filter((i) => !i.unread).sort((x, y) => y.at - x.at);
  for (const i of read.slice(KEEP_READ)) { delete s.items[i.address]; changed = true; }
  if (changed || seen) commit(cx, s, changed);
}

const RANK = { blocked: 0, done: 1, manual: 2 };
const order = (x, y) => (RANK[x.kind] ?? 3) - (RANK[y.kind] ?? 3) || y.at - x.at;
export const unread = (s = state()) => Object.values(s.items).filter((i) => i.unread && !i.snooze).sort(order);
export const snoozed = (s = state()) => Object.values(s.items).filter((i) => i.snooze).sort((x, y) => x.snooze - y.snooze);
export const read = (s = state()) => Object.values(s.items).filter((i) => !i.unread && !i.snooze).sort((x, y) => y.at - x.at);

function edit(cx, addr, change) {
  const s = state();
  const item = s.items[addr];
  if (!item) return;
  const items = { ...s.items };
  if (change === null) delete items[addr]; else items[addr] = { ...item, ...change };
  commit(cx, { ...s, items });
}

export const markRead = (cx, addr) => edit(cx, addr, { unread: false, snooze: 0 });
export const markUnread = (cx, addr) => edit(cx, addr, { unread: true, snooze: 0 });
export const snooze = (cx, addr, ms) => edit(cx, addr, { snooze: Date.now() + ms, unread: true });
export const dismiss = (cx, addr) => edit(cx, addr, null);
export const setAutoRead = (cx, on) => commit(cx, { ...state(), autoRead: on });
export function readAll(cx) {
  const s = state();
  const items = Object.fromEntries(Object.entries(s.items).map(([k, i]) => [k, i.snooze ? i : { ...i, unread: false }]));
  commit(cx, { ...s, items });
}

/** Show the agent: its space, its tab, its pane. Marks the item read. */
export function open(cx, addr) {
  const item = state().items[addr];
  const a = agents().find((x) => x.address === addr);
  if (a) {
    run("space.select", { id: a.space });
    run("tab.select", { id: a.tab });
    run("pane.focus", { pane: a.pane });
  }
  if (item) markRead(cx, addr);
}

/** Go to the top unread item. */
export function next(cx) {
  const top = unread().find((i) => !i.gone);
  if (top) open(cx, top.address);
}

/** Put the focused pane's agent in the inbox as unread ("look at it later"). */
export function markFocused(cx) {
  const f = focused();
  const a = agents().find((x) => (f?.pane && x.pane === f.pane) || (f?.terminal && x.address === f.terminal)) ?? agents().find((x) => x.focused);
  if (!a) return false;
  const s = state();
  commit(cx, { ...s, items: { ...s.items, [a.address]: { ...about(a), kind: "manual", manual: true, at: Date.now(), unread: true, snooze: 0 } } });
  return true;
}
