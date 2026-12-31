// glass-cmd: the "command center + HUD" layout's own panels. One mod, roles by props.role:
//   top    the full-width status bar: mark, shown space, agent counts, clock, window buttons
//   quota  Claude plan limits as two ring gauges (5H, WEEK)
//   edge   HUD corner brackets along the top or bottom of a framed column (props.side)
//   spaces spaces with their git state; units the agents as a roster (side.js)
//   session the focused pane's Claude session (session.js); log  agent status changes (log.js)
//   system CPU and memory load (system.js, probe.js)
//   companion  the XP companion (progress.js, track.js); pomodoro  focus and breaks (pomo.js)
//   left   companion + spaces + units in one block with a scan line; boot  the boot sequence (fx.js)
//   feed   pomodoro + system + log in one block, so the log takes what the others leave (fx.js)
//   standby  the radar panel shown in the sheet's place when every tab is put away (standby.js)
import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { props, run, appHome, setShared, nextCommand, openOverlay, window as appWindow } from "herdr";
import { spaces, agents, isDemo, demoLimits, DEMO } from "./demo.js";
import { C, HEAD, MONO, tone, label, card, corners, ring, widthOf, WINDOWS, readLimits, left, when, ink, setSkin } from "./kit.js";
import { Spaces, Units } from "./side.js";
import { Session } from "./session.js";
import { Log } from "./log.js";
import { System } from "./system.js";
import { readHistory, forecast } from "./burn.js";
import { Tracker } from "./track.js";
import { Companion } from "./progress.js";
import { Pomodoro, configure, load as pomoLoad, tick as pomoTick, toggle as pomoToggle, short as pomoShort } from "./pomo.js";
import { Boot, Left, Feed, Fade, FADE_AT } from "./fx.js";
import { Standby } from "./standby.js";
import { Cost, Ledger, openLedger } from "./cost.js";
import { syncStandby, collapseAll, expandAll } from "./open.js";
// agent-inbox's state module (an exact copy: mods may not import across folders); the top bar keeps the list up to date.
import { load as inboxLoad, track as inboxTrack, unread as inboxUnread } from "./inbox.js";

const pad2 = (n) => String(n).padStart(2, "0");
const visible = () => appWindow()?.visible !== false;

class Top {
  init(p, cx) {
    // Demo mode (props.demo): every part shows sample data, for a screenshot to share.
    if (isDemo() !== (p?.demo === true)) setShared(DEMO, p?.demo === true);
    // The one progress tracker (XP, event log) lives with the top bar.
    this.tracker = new Tracker();
    this.tracker.start(cx);
    inboxLoad(cx);
    configure(p?.pomodoro);
    pomoLoad(cx);
    cx.timer.every(1000, (cx) => {
      const line = pomoTick(cx);
      if (line) { this.tracker.event("focus", line); this.tracker.settle(); }
      // Redraw only when the minutes shown change.
      const t = pomoShort()?.text;
      if (t !== this.pomoText) { this.pomoText = t; cx.notify(); }
    });
    cx.timer.every(5000, (cx) => inboxTrack(cx));
    // Commands for keys or the CLI: glass-cmd.collapse (every tab away: STANDBY) / glass-cmd.expand (every tab back) / glass-cmd.ledger / glass-cmd.pomodoro (start or pause).
    const COMMANDS = { collapse: collapseAll, expand: expandAll, ledger: openLedger, pomodoro: pomoToggle };
    cx.spawn(async (cx) => { for (;;) { const c = await nextCommand(); COMMANDS[c]?.(cx); cx.notify(); } });
    cx.timer.every(15000, (cx) => { if (visible()) cx.notify(); });
  }

  winButton(id, icon, cmd) {
    return div().id(id).w(36).h(28).flex().items_center().justify_center().rounded(4).cursor_pointer()
      .text_color(C.muted).hover((s) => s.bg(ink("#22d3ee1f")).text_color(C.text))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click(() => run(cmd))
      .child(svg(icon).size(16));
  }

  /** The red alert for agents waiting on you: the one waiting longest, a click focuses it. */
  alert(waiting) {
    const first = [...waiting].sort((a, b) => (a.since ?? 0) - (b.since ?? 0))[0];
    const mins = first.since ? Math.max(0, Math.floor((Date.now() - first.since) / 60000)) : null;
    const more = waiting.length > 1 ? ` +${waiting.length - 1}` : "";
    return div().id("cmd-alert").relative().flex_none().cursor_pointer()
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click(() => run("agent.focus", { terminal: first.address }))
      .tooltip(waiting.map((a) => `${a.space_name} / ${a.tab_name}`).join("\n"))
      .child(h_flex().items_center().gap(10).px(12).py(5).rounded(4).bg(ink("#fb7a841f")).border_1().border_color(ink("#fb7a8459")).text_size(13)
        .child(div().font_family(HEAD).text_size(10).font_weight(700).text_color(C.hot).child("▲ ALERT"))
        .child(div().text_color(ink("#ffc7cc")).child(`${first.space_name} needs you${mins != null ? ` · ${mins}m` : ""}${more}`))
        .child(div().text_color(C.hot).child("→")))
      .child(div().absolute().top(0).left(0).size_full().rounded(4).border_1().border_color(C.hot)
        .loop("opacity", { from: 0.1, to: 1, period: 800 }));
  }

  /** FOCUS 18m, while a pomodoro is on: a click starts or pauses it. */
  pomodoro() {
    const p = pomoShort();
    if (!p) return null;
    const color = !p.running ? C.muted : p.focus ? C.cyan : C.ok;
    return h_flex().id("cmd-pomo").flex_none().items_center().gap(8).px(10).py(5).rounded(4).cursor_pointer().text_size(13)
      .hover((s) => s.bg(ink("#22d3ee1f"))).tooltip(p.running ? "Pause" : "Start")
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => { pomoToggle(cx); cx.notify(); })
      .child(div().font_family(HEAD).text_size(10).font_weight(700).text_color(color).child(p.word))
      .child(div().text_color(C.text).child(p.text));
  }

  /** INBOX n: agents that waited or finished and you haven't looked at yet (agent-inbox). */
  inbox() {
    const list = isDemo() ? [{ kind: "blocked" }, { kind: "done" }] : inboxUnread();
    const n = list.length;
    const hot = list.some((i) => i.kind === "blocked");
    const color = hot ? C.hot : n ? C.cyan : C.muted;
    return h_flex().id("cmd-inbox").flex_none().items_center().gap(8).px(10).py(5).rounded(4).cursor_pointer()
      .border_1().border_color(n ? (hot ? ink("#fb7a8459") : ink("#22d3ee59")) : ink("#22d3ee24")).text_size(13)
      .hover((s) => s.bg(ink("#22d3ee1f")))
      .tooltip(n ? `${n} unread: open the inbox` : "Inbox: nothing waiting")
      .on_size_change((size, _cx) => { this.inboxSize = size; })
      .on_mouse_down("left", (e, cx) => {
        cx.stop_propagation();
        // Where the button sits in the window (the press, less where in it), to hang the list under it.
        const l = e.local_position;
        if (l && this.inboxSize) this.inboxBox = { x: e.position.x - l.x, y: e.position.y - l.y, w: this.inboxSize.width, h: this.inboxSize.height };
      })
      .on_click(() => {
        const b = this.inboxBox;
        // Right edges lined up: the button sits near the window's right side.
        const at = b ? { x: Math.max(8, Math.round(b.x + b.w - 400)), y: Math.round(b.y + b.h + 12) } : "pointer";
        openOverlay({ mod: "agent-inbox", kind: "popup", width: 400, height: 520, at });
      })
      .child(div().font_family(HEAD).text_size(10).font_weight(700).text_color(color).child("INBOX"))
      .child(div().text_color(n ? C.text : C.muted).child(String(n)));
  }

  render(cx) {
    syncStandby();
    // Demo mode shows sample agents: they must not count toward your own progress.
    if (!isDemo()) { this.tracker.observe(); inboxTrack(cx); }
    const list = agents();
    const run_ = list.filter((a) => a.status === "working").length;
    const wait = list.filter((a) => a.status === "blocked").length;
    const idle = list.length - run_ - wait;
    const space = spaces().find((s) => s.active)?.name ?? "—";
    const now = new Date();
    const w = appWindow(), pomo = this.pomodoro();
    const sep = () => div().w(1).h(22).flex_none().bg(C.line);
    const bar = h_flex().size_full().items_center().gap(20).pl(16).pr(8)
      .child(h_flex().flex_none().items_center().gap(10)
        .child(div().w(8).h(8).rounded_full().bg(C.cyan).loop("opacity", { from: 0.35, to: 1, period: 1400 }))
        .child(h_flex().font_family(HEAD).font_weight(700).text_size(13).gap(6)
          .child(div().text_color(C.text).child("HERDR")).child(div().text_color(C.cyan).child("// CMD"))))
      .child(sep())
      .child(h_flex().min_w(0).items_center().gap(8)
        .child(label("SPACE")).child(div().min_w(0).truncate().text_size(14).child(space)))
      .child(h_flex().flex_none().items_center().gap(14).text_size(13)
        .child(label("AGENTS"))
        .child(div().text_color(C.cyan).child(`● ${run_} RUN`))
        .child(div().text_color(C.muted).child(`○ ${idle} IDLE`))
        .child(div().text_color(wait ? C.hot : C.muted).child(`▲ ${wait} WAIT`)))
      .child(div().flex_1())
      .child(this.inbox())
      .when(wait > 0, (el) => el.child(this.alert(list.filter((a) => a.status === "blocked"))))
      .child(sep())
      .when(Boolean(pomo), (el) => el.child(pomo))
      .child(div().flex_none().font_family(HEAD).text_size(16).child(`${pad2(now.getHours())}:${pad2(now.getMinutes())}`))
      .when(Boolean(w?.buttons), (el) => el.child(sep()).child(h_flex().flex_none().gap(2)
        .child(this.winButton("cmd-min", "mods/tabs/win-min.svg", "window.minimize"))
        .child(this.winButton("cmd-max", `mods/tabs/${w.maximized ? "win-restore" : "win-max"}.svg`, "window.maximize"))
        .child(this.winButton("cmd-close", "mods/tabs/win-close.svg", "window.close"))));
    return card(bar);
  }
}

class Quota {
  init(_p, cx) {
    this.data = null;
    this.busy = false;
    cx.timer.every(10000, (cx) => { if (visible()) this.refresh(cx); });
    cx.timer.every(60000, (cx) => { if (visible()) cx.notify(); });
    this.refresh(cx);
  }

  refresh(cx) {
    if (this.busy) return;
    this.busy = true;
    cx.spawn(async (cx) => {
      try { this.data = await readLimits(); } catch { this.data = { windows: {} }; }
      try { this.burn = forecast(await readHistory(), this.data.windows); } catch { this.burn = {}; }
      this.busy = false;
      cx.notify();
    });
  }

  gauge(w, size = 96) {
    const v = this.data?.windows?.[w.key];
    const remain = v ? left(v.resets) : null;
    const live = Boolean(v && remain);
    const used = live ? v.used : 0;
    const tip = v ? (live ? `${w.long}: ${Math.round(v.used)}% used, resets ${when(v.resets)}` : `${w.long}: reset ${when(v.resets)}, waiting for the next reply`) : `${w.long}: no data yet. It shows after Claude Code replies once`;
    return v_flex().id(`cmd-ring-${w.key}`).items_center().gap(6).tooltip(tip)
      .child(div().relative().size(size)
        .child(ring(used, size, tone(used)))
        .child(v_flex().absolute().top(0).left(0).size(size).items_center().justify_center()
          .child(div().font_family(HEAD).text_size(size >= 80 ? 18 : 14).text_color(live ? tone(used) : C.muted).child(live ? `${Math.round(used)}%` : "--"))
          .child(div().text_size(12).text_color(C.muted).min_w(0).truncate().child(w.label))))
      .child(div().text_size(12).text_color(C.muted).min_w(0).truncate().child(live ? `↻ ${remain}` : v ? "↻ reset" : "↻ --"));
  }

  /** Nothing has reported yet: how to connect Claude Code's statusline to tap.js. */
  connect() {
    const tap = `${appHome().replace(/\\/g, "/")}/mods/glass-usage/tap.js`;
    const setting = `"statusLine": { "type": "command", "command": "node \\"${tap}\\"" }`;
    return card(v_flex().size_full().px(14).py(12).gap(9)
      .child(h_flex().items_center().gap(8).child(label("CLAUDE // QUOTA")).child(div().flex_1())
        .child(div().text_size(12).text_color(C.warn).min_w(0).truncate().child("NOT CONNECTED")))
      .child(div().text_size(12).line_height("17px").text_color(C.text)
        .child("Add this statusLine to ~/.claude/settings.json, then send Claude Code a message."))
      .child(div().id("cmd-connect-copy").px(10).py(6).rounded(4).border_1().border_color(C.cyan).cursor_pointer()
        .text_size(12).text_color(C.cyan).hover((s) => s.bg(ink("#22d3ee1f")))
        .on_click((_e, cx) => { cx.write_to_clipboard(setting); this.copied = true; cx.notify(); })
        .child(this.copied ? "✓ Copied. Paste it into settings.json" : "Copy the statusLine setting"))
      .child(div().text_size(12).line_height("16px").text_color(C.muted)
        .child("Already have a statusline? Keep it: put -- and its command after tap.js.")));
  }

  render() {
    if (isDemo()) { const d = demoLimits(); this.data = d.data; this.burn = d.burn; }
    if (this.data && !this.data.sessions) return this.connect();
    // Two rings side by side: as big as the card allows, 96 px at most.
    const size = this.w ? Math.max(56, Math.min(96, Math.floor((this.w - 44) / 2))) : 96;
    return widthOf(this, "cmd-quota", card(v_flex().size_full().px(14).pt(12).pb(12).gap(10)
      .child(h_flex().items_center().gap(8).child(label("CLAUDE // QUOTA")).child(div().flex_1())
        .child(div().text_size(12).text_color(C.muted).min_w(0).truncate().child(this.data && Object.keys(this.data.windows).length ? "LIVE" : "STANDBY")))
      .child(h_flex().flex_1().items_center().justify_around().children(WINDOWS.map((w) => this.gauge(w, size))))
      .child(div().h(1).bg(C.line))
      .child(this.burnRow("5H BURN", this.burn?.five))
      .child(this.burnRow("WEEK FORECAST", this.burn?.week))));
  }

  burnRow(name, f) {
    return h_flex().items_center().gap(8).text_size(12)
      .child(div().flex_none().text_color(C.muted).child(name))
      .child(div().flex_1())
      .child(div().min_w(0).truncate().text_color(f?.hot ? C.warn : C.text).child(f?.text ?? "--"));
  }
}

class Edge {
  init(p) { this.side = p.side === "bottom" ? "bottom" : "top"; }
  render() {
    const top = this.side === "top";
    const pick = corners().filter((_, i) => (top ? i < 2 : i >= 2));
    return div().relative().size_full().children(pick);
  }
}

const ROLES = { top: Top, quota: Quota, edge: Edge, spaces: Spaces, units: Units, session: Session, log: Log, system: System, companion: Companion, pomodoro: Pomodoro, boot: Boot, left: Left, feed: Feed, standby: Standby, cost: Cost, ledger: Ledger };

export default class GlassCmd extends View {
  init(p, cx) {
    const pr = props() ?? p ?? {};
    setSkin(true);
    const R = ROLES[pr.role];
    this.role = R ? new R() : null;
    this.role?.init?.(pr, cx);
    // Every panel but the boot box fades in after the boot sequence (the ledger opens at once).
    if (this.role && pr.role !== "boot" && pr.role !== "ledger") { this.fade = new Fade(FADE_AT[pr.role] ?? 2500); this.fade.init(cx); }
    // No role (herdr-app check): every role at once, so the check covers them all.
    if (!this.role) this.all = Object.values(ROLES).map((K) => { const r = new K(); r.init?.(pr, cx); return r; });
  }

  render(cx) {
    setSkin();
    if (!this.role) return v_flex().size_full().children(this.all.map((r) => div().h(200).child(r.render(cx))));
    const el = this.role.render(cx);
    return this.fade ? this.fade.wrap(el) : el;
  }
}
