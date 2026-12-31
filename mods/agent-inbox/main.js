// agent-inbox: agents that need a look, in one list that remembers.
//
// Waits (blocked) and finishes (done while you were away) come in unread and stay unread
// until you open them here or mark them read: Herdr forgetting a "done" once you glance at
// it doesn't empty the inbox. Snooze one for later, or put any agent back with
// "Inbox: mark the focused agent unread". A wait clears itself once the agent moves on.
//
// Where it shows:
//   props.mini     a small draggable window ("INBOX n"), the default: opening the inbox from the
//                  palette also opens this window (unless the layout already shows the inbox),
//                  and Herdr brings it back on the next start. A click opens the list.
//   props.compact  the same button as a block or pane in a layout.
//   otherwise      the list (a panel, a pane, or a popup).
// Commands (keys.json or the palette): agent-inbox.next, agent-inbox.mark, agent-inbox.read-all.
import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, props, layout, nextCommand, openOverlay, closeOverlay, shared, setShared, notify, window as appWindow } from "herdr";
import { load, track, state, unread, snoozed, read, open, next, markFocused, markRead, markUnread, snooze, dismiss, readAll, setAutoRead } from "./inbox.js";

const visible = () => appWindow()?.visible !== false;
const ago = (ms) => {
  const m = Math.max(0, Math.floor((Date.now() - ms) / 60000));
  return m < 1 ? "now" : m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${Math.floor(m / 1440)}d`;
};
const left = (ms) => { const m = Math.max(1, Math.ceil((ms - Date.now()) / 60000)); return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`; };
const WORD = { blocked: "Waiting on you", done: "Finished", manual: "Marked to look at" };
const CMD_KEY = "agent-inbox.cmd";
const LIST = { mod: "agent-inbox", kind: "popup", width: 400, height: 520 };
// Mini windows open now (module state: shared by this mod's copies, never redrawn for).
let minis = 0;
// The layout shows the inbox already: a list or button block, or glass-cmd's top bar (INBOX n).
const hosted = () => {
  const has = (n) => !!n && ((n.content?.mod === "agent-inbox") || (n.content?.mod === "glass-cmd" && n.content?.props?.role === "top")
    || (n.children ?? []).some(has) || (n.floating ?? []).some(has));
  return has(layout());
};
// props.demo: sample items instead of yours, for a screenshot to share. Nothing is tracked or saved.
const DEMO = () => {
  const m = 60e3, now = Date.now();
  const item = (address, kind, name, where, ago, extra = {}) => ({ address, kind, name, where, at: now - ago * m, unread: true, snooze: 0, ...extra });
  const items = [
    item("d1", "blocked", "Run the database migration?", "api-server / auth", 2),
    item("d2", "done", "Refactor checkout form", "web-app / 1", 6),
    item("d3", "done", "Add offline cache", "mobile / sync", 18),
    item("d4", "manual", "Review the release notes", "docs / 1", 41, { manual: true }),
    item("d5", "done", "Write staging bucket config", "infra / 1", 55, { snooze: now + 25 * m }),
    item("d6", "done", "Fix flaky login test", "web-app / tests", 95, { unread: false }),
  ];
  return { items: Object.fromEntries(items.map((i) => [i.address, i])), autoRead: false };
};

export default class Inbox extends View {
  init(p, cx) {
    const p0 = p ?? props() ?? {};
    this.compact = p0.compact === true;
    this.mini = p0.mini === true;
    this.overlay = p0.overlay ?? null;
    if (this.mini) minis++;
    // Opened from the palette (an overlay list): put the mini window up too, so the inbox
    // keeps watching after this list closes.
    else if (this.overlay && !this.compact && !p0.demo && minis === 0 && !hosted()) {
      openOverlay({ mod: "agent-inbox", props: { mini: true }, kind: "window", key: "agent-inbox", keep: true, frame: "none", at: "pointer" });
    }
    this.tab = "unread";
    load(cx);
    // Snoozes run out and "12m" ages move on: once a minute is enough.
    // Track on a timer too: a hidden copy (a folded column) gets no renders.
    cx.timer.every(5000, (cx) => track(cx));
    cx.timer.every(60000, (cx) => { if (visible()) cx.notify(); });
    cx.spawn(async (cx) => {
      for (;;) {
        const c = await nextCommand();
        // Every shown copy hears a command: the first one acts.
        const last = shared(CMD_KEY);
        if (last && last.c === c && Date.now() - last.at < 400) continue;
        setShared(CMD_KEY, { c, at: Date.now() });
        if (c === "next") next(cx);
        else if (c === "read-all") readAll(cx);
        else if (c === "mark" && !markFocused(cx)) notify({ title: "Inbox", body: "The focused pane isn't an agent.", timeout: 3000 });
        cx.notify();
      }
    });
  }

  async close() { if (this.mini) minis = Math.max(0, minis - 1); }

  /** The mini window: drag it anywhere (Herdr keeps the spot), click to open the list. */
  renderMini(t, s) {
    const list = unread(s);
    const n = list.length;
    const waiting = list.some((i) => i.kind === "blocked");
    const color = waiting ? t.blocked : n ? t.accent : t.muted;
    return h_flex().id("inbox-mini").gap(8).pl(12).pr(6).py(6).items_center().cursor_pointer()
      .bg(t.popover).rounded(8).border_1().border_color(waiting ? t.blocked : t.border)
      .text_size(12.5).text_color(t.foreground)
      .hover((st) => st.border_color(color))
      .tooltip(n ? `${n} unread: open the inbox (drag to move)` : "Inbox: nothing waiting (drag to move)")
      .on_click(() => openOverlay(LIST))
      .child(div().w(8).h(8).rounded_full().bg(color)
        .when(waiting, (d) => d.loop("opacity", { from: 0.35, to: 1, period: 900 })))
      .child(div().text_color(n ? t.foreground : t.muted).child(n ? `INBOX ${n}` : "INBOX"))
      .child(div().id("inbox-mini-close").px(5).rounded(4).text_size(11).text_color(t.dim)
        .hover((st) => st.bg(t.hover).text_color(t.foreground))
        .tooltip("Hide (Ctrl+Shift+P · Inbox brings it back)")
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click(() => closeOverlay(this.overlay))
        .child("✕"));
  }

  button(id, text, tip, act, t, strong = false) {
    return div().id(id).flex_none().px(7).py(2).rounded(4).cursor_pointer().text_size(11.5)
      .text_color(strong ? t.accent : t.muted).border_1().border_color(strong ? t.accent : t.border)
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .tooltip(tip)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { act(cx); cx.notify(); })
      .child(text);
  }

  row(item, t) {
    const color = item.kind === "blocked" ? t.blocked : item.kind === "done" ? t.done : t.accent;
    const id = item.address.replace(/[^A-Za-z0-9]/g, "_");
    const dim = !item.unread || item.gone;
    const note = item.gone ? "Closed" : item.snooze ? `Back in ${left(item.snooze)}` : WORD[item.kind] ?? "";
    return h_flex().id(`row-${id}`).w_full().min_w(0).gap(10).px(12).py(8).items_start().cursor_pointer()
      .border_b_1().border_color(t.border)
      .when(item.unread && !item.snooze, (e) => e.bg(t.raised))
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => { if (item.gone) markRead(cx, item.address); else open(cx, item.address); if (this.overlay) closeOverlay(this.overlay); cx.notify(); })
      .child(div().mt(5).w(8).h(8).rounded_full().flex_none().bg(dim ? t.dim : color)
        .when(item.kind === "blocked" && item.unread && !item.snooze, (d) => d.loop("opacity", { from: 0.35, to: 1, period: 900 })))
      .child(v_flex().flex_1().min_w(0).gap(1)
        .child(h_flex().gap(6).min_w(0)
          .child(div().flex_1().min_w(0).truncate().text_size(13).text_color(dim ? t.muted : t.foreground).child(item.name))
          .child(div().flex_none().text_size(11).text_color(t.dim).child(ago(item.at))))
        .child(div().truncate().text_size(11.5).text_color(item.kind === "blocked" && !dim ? t.blocked : t.muted)
          .child([note, item.where].filter(Boolean).join(" · ")))
        .child(h_flex().gap(5).mt(4)
          .when(item.unread && !item.snooze, (e) => e
            .child(this.button(`read-${id}`, "Read", "Mark read", (cx) => markRead(cx, item.address), t))
            .child(this.button(`s15-${id}`, "15m", "Snooze 15 minutes", (cx) => snooze(cx, item.address, 15 * 60e3), t))
            .child(this.button(`s60-${id}`, "1h", "Snooze 1 hour", (cx) => snooze(cx, item.address, 60 * 60e3), t)))
          .when(!item.unread || item.snooze, (e) => e
            .child(this.button(`unread-${id}`, "Unread", "Mark unread", (cx) => markUnread(cx, item.address), t)))
          .child(this.button(`x-${id}`, "✕", "Remove from the inbox", (cx) => dismiss(cx, item.address), t))));
  }

  tabButton(key, text, n, t) {
    const on = this.tab === key;
    return div().id(`tab-${key}`).px(8).py(3).rounded(4).cursor_pointer().text_size(12)
      .text_color(on ? t.foreground : t.muted).when(on, (e) => e.bg(t.selected))
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => { this.tab = key; cx.notify(); })
      .child(n ? `${text} ${n}` : text);
  }

  renderCompact(t, s) {
    const list = unread(s);
    const n = list.length;
    const waiting = list.some((i) => i.kind === "blocked");
    const color = waiting ? t.blocked : n ? t.accent : t.muted;
    return h_flex().id("inbox-compact").size_full().items_center().justify_center()
      .child(h_flex().id("inbox-pill").gap(6).px(10).py(4).rounded(5).cursor_pointer().items_center()
        .border_1().border_color(n ? color : t.border).text_size(12).text_color(color)
        .hover((s) => s.bg(t.hover))
        .tooltip(n ? `${n} unread: open the inbox` : "Inbox: nothing waiting")
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click(() => openOverlay(LIST))
        .child(div().w(7).h(7).rounded_full().bg(color)
          .when(waiting, (d) => d.loop("opacity", { from: 0.35, to: 1, period: 900 })))
        .child(div().child(n ? `INBOX ${n}` : "INBOX")));
  }

  render(cx) {
    const p = props() ?? {};
    if (!p.demo) track(cx);
    const t = theme();
    this.compact = p.compact === true;
    const s = p.demo ? DEMO() : state();
    if (this.mini) return this.renderMini(t, s);
    if (this.compact) return this.renderCompact(t, s);
    const lists = { unread: unread(s), snoozed: snoozed(s), read: read(s) };
    const list = lists[this.tab];
    const empty = { unread: "Nothing needs you.", snoozed: "Nothing snoozed.", read: "Nothing read yet." }[this.tab];
    return v_flex().id("inbox").size_full().bg(this.overlay ? t.popover : t.surface).text_color(t.foreground)
      .child(h_flex().flex_none().gap(4).px(10).py(8).items_center().border_b_1().border_color(t.border)
        .child(this.tabButton("unread", "Unread", lists.unread.length, t))
        .child(this.tabButton("snoozed", "Snoozed", lists.snoozed.length, t))
        .child(this.tabButton("read", "Read", 0, t))
        .child(div().flex_1())
        .when(this.tab === "unread" && lists.unread.length > 0, (e) => e
          .child(this.button("read-all", "Read all", "Mark everything read", (cx) => readAll(cx), t))))
      .child(v_flex().id("inbox-list").flex_1().min_h(0).overflow_y_scroll()
        .when(list.length === 0, (e) => e.child(div().p(16).text_size(12.5).text_color(t.muted).child(empty)))
        .children(list.map((i) => this.row(i, t))))
      .child(h_flex().flex_none().gap(8).px(12).py(6).items_center().border_t_1().border_color(t.border).text_size(11).text_color(t.dim)
        .child(div().id("auto-read").cursor_pointer().hover((s) => s.text_color(t.foreground))
          .tooltip("When on, a finished agent counts as read once you look at it in Herdr")
          .on_click((_e, cx) => { setAutoRead(cx, !s.autoRead); cx.notify(); })
          .child(`${s.autoRead ? "☑" : "☐"} Auto-read when seen`))
        .child(div().flex_1())
        .child(div().child("Ctrl+Shift+P · Inbox")));
  }
}
