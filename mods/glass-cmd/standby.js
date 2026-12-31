// glass-cmd: the tab strip and the STANDBY panel.
//   props.strip  the tab bar: a small radar, every tab as a chip (click to show it, right-click for the
//                tab menu, double-click to rename), then new tab, Files, Changes and collapse.
//   otherwise    STANDBY, in the sheet's place while every tab is put away (open.js): the tabs as
//                chips over a radar, plan limits on the left, the event stream on the right.
import { div, svg } from "gpui-kit";
import { h_flex, v_flex, ScrollHandle } from "gpui-base";
import { spaces as liveSpaces, panes, run, shared, layout, openOverlay, window as appWindow } from "herdr";
import { C, HEAD, MONO, label, corners, readLimits, WINDOWS, tone, ink, live, topic } from "./kit.js";
import { agents, isDemo, demoLimits, demoLog } from "./demo.js";
import { LOG } from "./track.js";
import { foldTurns } from "./log.js";
import { collapseAll, expandAll } from "./open.js";

const visible = () => appWindow()?.visible !== false;
const ART = "mods/glass-cmd/art";
const COLOR = live(() => ({ working: C.cyan, blocked: C.hot, done: C.ok, idle: C.muted }));
const WORD = { working: "RUN", blocked: "WAIT", done: "DONE", idle: "IDLE" };
// How far out a tab sits on the radar, by status (share of the inner disc).
const RADIUS = { working: 0.55, blocked: 0.8, done: 0.35, idle: 0.68 };
const LOG_WORD = live(() => ({ working: ["started", C.cyan], blocked: ["waiting", C.hot], done: ["done", C.ok], idle: ["stopped", C.muted], joined: ["joined", C.muted], left: ["left", C.muted] }));

const DEMO_TABS = [
  { program: "Claude Code", status: "working", ago: 47 * 60e3 },
  { program: "Claude Code", status: "blocked", ago: 2 * 60e3 },
  { program: "Codex", status: "done", ago: 6 * 60e3 },
];
const mins = (ms) => Math.max(0, Math.floor((Date.now() - ms) / 60000));
const age = (ms) => { const m = mins(ms); return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`; };
const hm = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

export class Standby {
  init(p, cx) {
    this.strip = p?.strip === true;
    this.w = 0; this.h = 0;
    this.limits = null;
    this.scroll = ScrollHandle.new();
    const load = (cx) => cx.spawn(async (cx) => { try { this.limits = await readLimits(); } catch {} cx.notify(); });
    load(cx);
    cx.timer.every(30000, (cx) => { if (visible()) load(cx); });
    cx.timer.every(30000, (cx) => { if (visible()) cx.notify(); });
  }

  /** The shown space's tabs, each with its lead pane's program and a name to show. */
  tabs() {
    const space = liveSpaces().find((s) => s.active);
    const all = panes();
    return (space?.tabs ?? []).map((t) => {
      const lead = all.find((p) => p.tab === t.id && p.program?.agent) ?? all.find((p) => p.tab === t.id);
      const tab = { ...t, program: lead?.program?.name ?? "Terminal", label: t.named ? t.name : (isDemo() ? null : topic(lead?.title, lead?.program?.name)) ?? lead?.program?.name ?? `Tab ${t.index}` };
      // Demo mode: sample programs and states, so a screenshot shows what the chips can say.
      const d = isDemo() ? DEMO_TABS[t.index - 1] : null;
      return d ? { ...tab, ...d, working_since: Date.now() - d.ago, changed_at: Date.now() - d.ago } : tab;
    });
  }

  chip(t) {
    const st = t.status ?? "idle";
    const isOpen = this.strip && t.active && !t.settled;
    const blocked = st === "blocked";
    const since = st === "working" ? t.working_since : t.changed_at;
    const note = blocked ? "Needs you" : st === "working" ? "Working" : st === "done" ? "Done" : "Idle";
    // On the strip only the shown tab and the ones waiting on you say more than their name.
    const brief = this.strip && !isOpen && !blocked;
    const status = `${note}${since ? ` · ${age(since)}` : ""}`;
    const slim = !this.strip && this.w > 0 && this.w < 420;
    return h_flex().id(`standby-chip-${t.id}`).relative().h(this.strip ? 40 : slim ? 32 : 44).px(slim || this.strip ? 10 : 14).gap(slim || this.strip ? 8 : 10).min_w(0).items_center().cursor_pointer()
      .when(!slim, (e) => e.flex_none()).when(slim, (e) => e.w_full())
      .bg(isOpen ? ink("#0e2838eb") : ink("#06101cd1")).border_1().border_color(blocked ? C.hot : isOpen ? C.cyan : ink("#22d3ee4d")).rounded(4)
      .hover((s) => s.bg(ink("#0e2838eb")).border_color(C.cyan))
      .tooltip(`${t.label}\n${t.program} · ${status}${isOpen ? "\nClick: collapse all tabs" : ""}`)
      .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); if (this.strip && e.click_count === 2) run("tab.rename", { id: t.id }); })
      .on_mouse_down("right", (_e, cx) => {
        cx.stop_propagation();
        const space = liveSpaces().find((s) => s.active);
        openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: t.id, space: space?.id } } });
      })
      .on_click(() => (isOpen ? collapseAll() : run("tab.select", { id: t.id })))
      .child(div().w(8).h(8).rounded_full().flex_none().bg(COLOR[st])
        .when(st === "working" || blocked, (d) => d.loop("opacity", { from: 0.3, to: 1, period: blocked ? 800 : 1400 })))
      .child(v_flex().min_w(0).flex_1().max_w(brief ? 120 : 190)
        .child(div().truncate().text_size(13).line_height("17px").text_color(C.text).child(t.label))
        .when(!slim && !brief, (e) => e.child(div().truncate().text_size(12).line_height("16px").text_color(blocked ? ink("#ffb3b9") : C.muted)
          .child(this.strip ? status : `${t.program} · ${status}`))))
      .when(!this.strip || isOpen, (e) => e.child(div().flex_none().px(5).py(1).border_1().border_color(ink("#22d3ee59")).text_size(10).text_color(C.cyan).child(isOpen ? "▴" : "▾")))
      .when(blocked, (e) => e.child(div().absolute().top(0).left(0).size_full().rounded(4).border_1().border_color(C.hot)
        .loop("opacity", { from: 0.1, to: 1, period: 800 })));
  }

  radar(tabs, size) {
    const k = size / 520, inner = 160 * k, mid = size / 2;
    const art = (name, color = C.cyan) => svg(`${ART}/${name}.svg`).absolute().left(0).top(0).size(size).text_color(color);
    const blips = tabs.map((t, i) => {
      const st = t.status ?? "idle";
      const a = ((40 + (i * 360) / Math.max(1, tabs.length)) - 90) * (Math.PI / 180);
      const r = inner * (RADIUS[st] ?? 0.6);
      const x = mid + r * Math.cos(a), y = mid + r * Math.sin(a);
      const right = Math.cos(a) >= -0.2;
      if (size < 300) return div().absolute().left(x - 4).top(y - 4).w(8).h(8).rounded_full().bg(COLOR[st]);
      const text = `${t.label} · ${WORD[st]}${st === "blocked" && t.changed_at ? ` ${age(t.changed_at)}` : ""}`;
      return div().absolute().left(0).top(0).size_full()
        .child(div().absolute().left(x - 4).top(y - 4).w(8).h(8).rounded_full().bg(COLOR[st]))
        .when(st !== "idle", (e) => e.child(div().absolute().left(x - 9).top(y - 9).w(18).h(18).rounded_full().border_1().border_color(COLOR[st])
          .loop("opacity", { from: 0.1, to: 1, period: st === "blocked" ? 700 : 1600 })))
        .child(div().absolute().top(y - 8).when(right, (d) => d.left(x + 14)).when(!right, (d) => d.right(size - x + 14))
          .text_size(12).text_color(st === "blocked" ? ink("#ffb3b9") : st === "done" ? ink("#86efac") : C.text).child(text));
    });
    const hex = Math.round(48 * Math.max(0.8, k * 1.1));
    return div().relative().flex_none().size(size)
      .child(art("standby-dial"))
      .child(art("standby-ring1"))
      .child(art("standby-ring2"))
      .child(art("standby-sweep", ink("#22d3ee99")).spin(4000))
      .children(blips)
      .child(div().absolute().left(mid - hex / 2).top(mid - hex / 2).size(hex).flex().items_center().justify_center()
        .child(svg(`${ART}/hex.svg`).absolute().left(0).top(0).size(hex).text_color(C.cyan))
        .child(div().font_family(HEAD).text_size(Math.round(hex * 0.36)).text_color(C.cyan).child(String(tabs.length))));
  }

  /** Ten segments, lit up to pct. */
  segs(pct, color) {
    const on = Math.round(Math.max(0, Math.min(100, pct)) / 10);
    return h_flex().gap(2).flex_none().children(Array.from({ length: 10 }, (_, i) => div().w(7).h(9).bg(i < on ? color : C.cyanTrack)));
  }

  row(key, value, color = C.text) {
    return h_flex().items_center().gap(8).text_size(12).child(div().flex_none().text_color(C.muted).child(key))
      .child(div().flex_1()).child(div().min_w(0).truncate().text_color(color).child(value));
  }

  telemetry() {
    const data = isDemo() ? demoLimits().data : this.limits;
    const list = agents();
    const count = (s) => list.filter((a) => a.status === s).length;
    const limits = WINDOWS.map((w) => {
      const v = data?.windows?.[w.key];
      return h_flex().items_center().gap(8).text_size(12)
        .child(div().w(36).flex_none().text_color(C.muted).child(w.label))
        .child(v ? this.segs(v.used, tone(v.used)) : div().flex_1().text_color(C.muted).child("--"))
        .child(div().flex_1())
        .when(Boolean(v), (e) => e.child(div().flex_none().text_color(tone(v.used)).child(`${Math.round(v.used)}%`)));
    });
    return v_flex().w(210).flex_none().gap(22)
      .child(v_flex().gap(8).child(label("PLAN LIMITS")).children(limits))
      .child(v_flex().gap(6).child(label("UNITS"))
        .child(this.row("running", `${count("working")}`, C.cyan))
        .child(this.row("waiting on you", `${count("blocked")}`, count("blocked") ? C.hot : C.text))
        .child(this.row("done", `${count("done")}`, C.ok))
        .child(this.row("idle", `${count("idle")}`, C.muted)));
  }

  stream() {
    const events = foldTurns(isDemo() ? demoLog() : Array.isArray(shared(LOG)) ? shared(LOG) : []).slice(0, 6);
    const data = isDemo() ? demoLimits().data : this.limits;
    return v_flex().w(220).flex_none().gap(8)
      .child(label("EVENT STREAM"))
      .when(!events.length, (e) => e.child(div().text_size(12).text_color(C.muted).child("Nothing yet.")))
      .children(events.map((ev, i) => {
        const own = ev.kind === "focus" || ev.kind === "level";
        const [word, color] = LOG_WORD[ev.kind] ?? LOG_WORD.idle;
        return h_flex().id(`standby-ev-${i}`).gap(8).text_size(12).opacity(1 - i * 0.12)
          .child(div().flex_none().text_color(C.muted).child(hm(ev.t)))
          .child(div().flex_1().min_w(0).truncate().text_color(own ? C.ok : C.text).child(own ? `★ ${ev.who}` : ev.who))
          .when(!own, (e) => e.child(div().flex_none().text_color(color).child(word)));
      }))
      .child(div().h(14))
      .child(label("LINK"))
      .child(this.row("statusline", data?.sessions ? "● live" : "○ not connected", data?.sessions ? C.ok : C.muted))
      .child(this.row("agents", `${agents().length} online`));
  }

  /** A small button on the strip: an icon, and its label when there is room. */
  tool(id, icon, text, tip, action, on = false) {
    return h_flex().id(id).h(30).px(9).gap(6).flex_none().items_center().rounded(4).cursor_pointer()
      .border_1().border_color(on ? C.cyan : ink("#22d3ee33")).bg(on ? ink("#22d3ee1f") : ink("#00000000"))
      .text_size(12).text_color(on ? C.text : C.muted).hover((s) => s.bg(ink("#22d3ee1f")).text_color(C.text))
      .tooltip(tip).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click(action)
      .child(svg(icon).size(14)).when(Boolean(text), (e) => e.child(text));
  }

  /** The Files / Changes side panel, as the tab row toggles it (the row is hidden under the strip). */
  panelTool(id, text, icon, wide) {
    const find = (n, k) => (!n ? null : n.id === k ? n : (n.children ?? []).map((c) => find(c, k)).find(Boolean) ?? null);
    const root = layout(), panel = find(root, "panel"), body = find(root, "panel-body");
    const on = Boolean(panel && !panel.hidden && body?.active === id);
    return this.tool(`strip-${id}`, icon, wide ? text : null, text, () => {
      if (on) run("layout.hide", { id: "panel" });
      else { run("layout.select", { stack: "panel-body", child: id }); run("layout.show", { id: "panel" }); }
    }, on);
  }

  /** The slim strip over a tab opened from standby: a small radar, the count, every tab as a chip. */
  renderStrip(tabs) {
    const enabled = shared("workspace.panels") ?? ["files", "changes"];
    const find = (n, k) => (!n ? null : n.id === k ? n : (n.children ?? []).map((c) => find(c, k)).find(Boolean) ?? null);
    const sidebarHidden = find(layout(), "sidebar")?.hidden;
    const wide = this.w === 0 || this.w > 260 + tabs.length * 160 + 260;
    // Keep the shown tab in sight: when it changes, and when tabs or the room for them do.
    const at = tabs.findIndex((t) => t.active), key = `${tabs[at]?.id} ${tabs.length} ${Math.round(this.w)}`;
    if (at >= 0 && key !== this.shownKey) { this.shownKey = key; this.scroll.scroll_to_item(at); }
    return h_flex().id("cmd-standby-strip").relative().size_full()
      .on_size_change((s, cx) => { if (Math.abs(s.width - this.w) > 1) { this.w = s.width; cx.notify(); } }).items_center().gap(10).px(14).font_family(MONO).text_color(C.text)
      .bg(ink("#06101c99")).rounded(6).border_1().border_color(ink("#22d3ee2e"))
      .children(corners(C.cyan, 10))
      .child(div().relative().size(40).flex_none()
        .child(svg(`${ART}/radar.svg`).absolute().left(0).top(0).size(40).text_color(C.cyan))
        .child(svg(`${ART}/sweep.svg`).absolute().left(0).top(0).size(40).text_color(C.cyan).spin(4000)))
      .child(v_flex().flex_none().mr(6).child(label("TABS"))
        .child(div().text_size(12).text_color(C.muted).child(`${tabs.length} open · ${tabs.filter((t) => t.status === "working").length} running`)))
      .child(h_flex().id("cmd-strip-chips").flex_1().min_w(0).gap(8).overflow_x_scroll().track_scroll(this.scroll).children(tabs.map((t) => this.chip(t))))
      .child(h_flex().flex_none().gap(6).items_center()
        .when(Boolean(sidebarHidden), (e) => e.child(this.tool("strip-sidebar", "mods/workspace-chrome/sidebar.svg", null, "Show sidebar",
          () => run("layout.show", { id: "sidebar" }))))
        .child(this.tool("strip-new", "mods/workspace-chrome/plus.svg", null, "New tab",
          () => openOverlay({ mod: "new-menu", kind: "popup", width: 250, height: 512 })))
        .when(enabled.includes("files"), (e) => e.child(this.panelTool("files", "Files", "mods/files/file.svg", wide)))
        .when(enabled.includes("changes"), (e) => e.child(this.panelTool("changes", "Changes", "mods/changes/changes.svg", wide)))
        .child(this.tool("strip-collapse", "mods/glass-cmd/art/collapse-all.svg", null, "Collapse all tabs: STANDBY", () => collapseAll())));
  }

  render() {
    const tabs = this.tabs();
    if (this.strip) return this.renderStrip(tabs);
    const blocked = tabs.filter((t) => t.status === "blocked").length;
    const running = tabs.filter((t) => t.status === "working").length;
    const side = this.w >= 960;
    const narrow = this.w > 0 && this.w < 420;
    const size = Math.round(Math.max(0, Math.min(600, (side ? this.w - 520 : this.w - 60), this.h - (narrow ? 120 + tabs.length * 40 : 190))));
    return div().id("cmd-standby").relative().size_full().overflow_hidden().font_family(MONO).text_color(C.text)
      .on_size_change((s, cx) => {
        if (Math.abs(s.width - this.w) > 1 || Math.abs(s.height - this.h) > 1) { this.w = s.width; this.h = s.height; cx.notify(); }
      })
      .child(div().absolute().left(0).top(0).size_full().rounded(6).border_1().border_color(ink("#22d3ee24")).children(corners(C.cyan, 14)))
      // A new tab, and every tab back.
      .child(h_flex().gap(6).when(!narrow, (e) => e.absolute().top(14).right(16)).when(narrow, (e) => e.absolute().top(10).right(10))
        .when(this.w === 0 || this.w >= 160, (e) => e.child(this.tool("standby-new", "mods/workspace-chrome/plus.svg", null, "New tab",
          () => openOverlay({ mod: "new-menu", kind: "popup", width: 250, height: 512 }))))
        .child(this.tool("standby-expand", "mods/glass-cmd/art/expand-all.svg", this.w >= 700 ? "Expand all" : null, "Bring every tab back", () => expandAll())))
      .child(v_flex().size_full().items_center().pt(narrow ? 52 : 18).pb(18).px(narrow ? 12 : 28)
        .child(narrow
          ? v_flex().flex_none().w_full().gap(6).children(tabs.map((t) => this.chip(t)))
          : h_flex().flex_none().gap(10).flex_wrap().justify_center().children(tabs.map((t) => this.chip(t))))
        .child(h_flex().flex_1().min_h(0).w_full().items_center().justify_between()
          .when(side, (e) => e.child(this.telemetry()))
          .child(div().flex_1().min_w(0).flex().items_center().justify_center().when(size >= 120, (e) => e.child(this.radar(tabs, size))))
          .when(side, (e) => e.child(this.stream())))
        .child(v_flex().flex_none().w_full().items_center().gap(5)
          .child(div().max_w_full().truncate().font_family(HEAD).text_size(14).text_color(C.cyan).child(narrow ? "STANDBY" : "◢  S T A N D B Y  ◤"))
          .child(div().max_w_full().truncate().text_size(12).text_color(C.muted).child(
            `${tabs.length} tab${tabs.length === 1 ? "" : "s"} collapsed${blocked ? ` · ${blocked} need${blocked === 1 ? "s" : ""} you` : ""} · ${running} running`))
          .when(!narrow, (e) => e.child(div().text_size(12).text_color(C.muted).child("Click a tab to open it")))));
  }
}
