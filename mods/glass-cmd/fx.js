// glass-cmd effects: the boot sequence, the panels' fade-in, and the left column
// (companion, spaces, units in one block, so one scan line can sweep all three).
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { spaces, agents } from "./demo.js";
import { C, HEAD, corners, card, readLimits, ink } from "./kit.js";
import { Companion } from "./progress.js";
import { Pomodoro } from "./pomo.js";
import { Spaces, Units } from "./side.js";
import { System } from "./system.js";
import { Log } from "./log.js";

/** When each role fades in (ms after it starts): after the boot box, left to right. */
export const FADE_AT = { top: 2300, edge: 2500, companion: 2500, left: 2500, session: 2700, quota: 2800, cost: 2850, pomodoro: 2900, system: 3100, log: 3200, feed: 3000 };
const LINE_MS = 280;

/** Fades a role's panel in once, `at` ms after it starts. */
export class Fade {
  constructor(at) { this.at = at; this.shown = false; }
  init(cx) { cx.timer.after(this.at, (cx) => { this.shown = true; cx.notify(); }); }
  wrap(el) {
    return div().id("fx-fade").size_full().opacity(this.shown ? 1 : 0)
      .transition("opacity", { duration: 600, easing: "ease-out" }).child(el);
  }
}

// ------------------------------------------------------------------ boot

/** A floating block: self-test lines one by one, then it hides (renders nothing). */
export class Boot {
  init(_p, cx) {
    this.step = 0;
    this.done = false;
    this.quota = "...";
    cx.spawn(async (cx) => {
      try { this.quota = (await readLimits()).sessions ? "OK" : "NOT CONNECTED"; } catch { this.quota = "NOT CONNECTED"; }
      cx.notify();
    });
    const n = this.lines().length;
    for (let i = 1; i <= n; i++) cx.timer.after(i * LINE_MS, (cx) => { this.step = i; cx.notify(); });
    cx.timer.after(n * LINE_MS + 900, (cx) => { this.done = true; cx.notify(); });
  }

  lines() {
    const list = agents();
    const repos = spaces().filter((s) => s.folder && !s.machine).length;
    const dots = (k, v) => ({ key: k, value: v });
    return [
      { text: "HERDR // CMD  BOOT SEQUENCE", head: true },
      { ...dots("CORE", "OK") },
      { ...dots("QUOTA LINK", this.quota), warn: this.quota === "NOT CONNECTED" },
      { ...dots("AGENT BUS", `${list.length} UNITS ONLINE`) },
      { ...dots("GIT SCAN", `${repos} SPACES`) },
      { ...dots("COMPANION", "AWAKE") },
      { text: "ALL SYSTEMS NOMINAL", ok: true },
    ];
  }

  render() {
    if (this.done) return div();
    const rows = this.lines().map((l, i) => div().id(`boot-${i}`)
      .opacity(i < this.step ? 1 : 0).transition("opacity", { duration: 160 })
      .when(Boolean(l.head), (e) => e.font_family(HEAD).text_size(13).mb(6))
      .text_size(l.head ? 13 : 13.5).line_height("24px")
      .text_color(l.head ? C.cyan : l.ok ? C.ok : l.warn ? C.warn : C.text)
      .child(l.key ? h_flex().gap(10).items_center()
        .child(div().w(120).flex_none().child(l.key))
        .child(div().flex_1().h(1).border_b_1().border_dashed().border_color(ink("#22d3ee59")))
        .child(div().flex_none().child(l.value)) : div().child(l.text)));
    return div().relative().w(460).px(26).py(20).children(corners(C.cyan, 12)).child(v_flex().children(rows));
  }
}

// ------------------------------------------------------------------ left column

/** Companion, spaces and units stacked in one block, with a scan line sweeping all three. */
export class Left {
  init(p, cx) {
    this.companion = new Companion(); this.companion.init?.(p, cx);
    this.spaces = new Spaces(); this.spaces.init?.(p, cx);
    this.units = new Units(); this.units.init?.(p, cx);
    this.h = 0;
  }

  render(cx) {
    const scan = this.h > 0 ? div().absolute().left(0).top(0).w_full().h(30)
      // A loop goes there and back; it takes no negative "from" (it would not move at all).
      .loop("top", { from: 0, to: Math.max(0, this.h - 30), period: 12000 })
      .child(div().h(14).bg(ink("#22d3ee0a")))
      .child(div().h(2).bg(ink("#22d3ee73")))
      .child(div().h(14).bg(ink("#22d3ee0a"))) : null;
    return div().id("fx-left").relative().size_full().overflow_hidden()
      .on_size_change((size, cx) => {
        if (Math.abs(size.height - this.h) > 1 || Math.abs(size.width - (this.w ?? 0)) > 1) { this.h = size.height; this.w = size.width; cx.notify(); }
      })
      .when(Boolean(scan), (e) => e.child(scan))
      .child(v_flex().size_full().gap(10)
        .child(div().h(this.w && this.w < 150 ? 64 : 92).flex_none().child(this.companion.render(cx, this.w ?? 0)))
        // Spaces as tall as their rows (up to 6), units take the rest.
        .child(div().h(Math.min(6, Math.max(1, spaces().length)) * 36 + 46).flex_none().child(card(this.spaces.render(cx))))
        .child(div().flex_1().min_h(0).child(card(this.units.render(cx)))));
  }
}

// ------------------------------------------------------------------ right column

/** The pomodoro, system and the event log in one block: the log takes what the others leave. */
export class Feed {
  init(p, cx) {
    this.pomodoro = new Pomodoro(); this.pomodoro.init?.(p, cx);
    this.system = new System(); this.system.init?.(p, cx);
    this.log = new Log(); this.log.init?.(p, cx);
  }

  render(cx) {
    return v_flex().size_full().gap(10).overflow_hidden()
      .child(div().h(this.pomodoro.height()).flex_none().child(this.pomodoro.render(cx)))
      .child(div().h(162).flex_none().child(this.system.render(cx)))
      .child(div().flex_1().min_h(96).child(this.log.render(cx)));
  }
}
