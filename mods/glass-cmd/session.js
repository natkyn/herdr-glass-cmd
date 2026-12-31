// glass-cmd: the SESSION strip over the terminal. It shows the focused pane's Claude Code
// session: lines changed, time, API-priced cost and context use, as tap.js saved them.
// Terminal → claude process (hc get: foreground pid) → ~/.claude/sessions/<pid>.json → session id.
import { div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { focused, hc, home, appHome, readTextFile, window as appWindow } from "herdr";
import { C, label, tone, ink } from "./kit.js";
import { isDemo, demoSession } from "./demo.js";

const visible = () => appWindow()?.visible !== false;
const parse = (t) => { try { return JSON.parse(t ?? "null"); } catch { return null; } };

function hms(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export class Session {
  init(_p, cx) {
    this.terminal = null;
    this.info = null;
    this.busy = false;
    cx.timer.every(5000, (cx) => { if (visible()) this.poll(cx); });
    this.poll(cx);
  }

  poll(cx) {
    if (this.busy) return;
    this.busy = true;
    const terminal = focused()?.terminal ?? null;
    cx.spawn(async (cx) => {
      let info = null;
      try {
        if (terminal && !terminal.includes("/")) {
          const r = await hc(["get", terminal, "--json"]);
          const pid = parse(r.stdout)?.foreground?.pid;
          const sid = pid ? parse(await readTextFile(`${home()}/.claude/sessions/${pid}.json`).catch(() => null))?.sessionId : null;
          if (sid) info = parse(await readTextFile(`${appHome()}/data/glass-usage/sessions/${sid}.json`).catch(() => null)) ?? { pending: true };
        }
      } catch {}
      this.terminal = terminal;
      this.info = info;
      this.busy = false;
      cx.notify();
    });
  }

  render(cx) {
    // A focus change shows the new pane at once rather than after the next tick.
    if ((focused()?.terminal ?? null) !== this.terminal && !this.busy) this.poll(cx);
    const s = isDemo() ? demoSession() : this.info;
    const row = h_flex().size_full().items_center().gap(22).px(14).text_size(12)
      .bg(ink("#22d3ee0d")).border_b_1().border_color(ink("#22d3ee26"))
      .child(label("SESSION"));
    if (!s) return row.child(div().text_color(C.muted).child("Not a Claude Code session"));
    if (s.pending) return row.child(div().text_color(C.muted).child("Shows after this session replies once"));
    const ctx = s.context_pct;
    return row
      .when(Boolean(s.name), (e) => e.child(div().min_w(0).max_w(260).truncate().text_color(C.text).child(s.name)))
      .child(h_flex().flex_none().gap(6)
        .child(div().text_color(C.ok).child(`+${s.lines_added ?? 0}`))
        .child(div().text_color(C.hot).child(`−${s.lines_removed ?? 0}`))
        .child(div().text_color(C.muted).child("lines")))
      .when(s.duration_ms != null, (e) => e.child(h_flex().flex_none().gap(6)
        .child(div().text_color(C.muted).child("TIME")).child(div().child(hms(s.duration_ms)))))
      .when(s.cost != null, (e) => e.child(h_flex().flex_none().gap(6).id("cmd-cost")
        .tooltip("What this session would cost at API prices, not what a subscription charges")
        .child(div().text_color(C.muted).child("API $")).child(div().child(`$${s.cost.toFixed(2)}`))))
      .when(ctx != null, (e) => e.child(h_flex().flex_none().items_center().gap(8)
        .child(div().text_color(C.muted).child("CTX"))
        .child(div().w(80).h(5).rounded(3).bg(C.cyanTrack)
          .child(div().w(`${Math.max(0, Math.min(100, ctx))}%`).h(5).rounded(3).bg(tone(ctx))))
        .child(div().text_color(tone(ctx)).child(`${Math.round(ctx)}%`))));
  }
}
