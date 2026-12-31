// glass-cmd: the event log. The tracker (track.js, in the top bar) records agent
// status changes, level-ups and finished focuses in shared state; this shows them.
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { run, shared } from "herdr";
import { C, label, card, ink, live } from "./kit.js";
import { LOG } from "./track.js";
import { isDemo, demoLog } from "./demo.js";

const WORD = live(() => ({
  working: { text: "started", color: C.cyan },
  blocked: { text: "waiting on you", color: C.hot },
  done: { text: "finished", color: C.ok },
  idle: { text: "stopped", color: C.muted },
  joined: { text: "joined", color: C.muted },
  left: { text: "left", color: C.muted },
}));
const OWN = live(() => ({ focus: C.ok, level: C.ok }));
const hm = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

/** One row per turn: a "started" right before the same agent's "finished" folds into it, as how long it took. */
export function foldTurns(events) {
  const gone = new Set();
  return events.map((e, i) => {
    if (e.kind !== "done") return e;
    const j = events.findIndex((x, k) => k > i && x.who === e.who && x.addr === e.addr);
    if (j < 0 || events[j].kind !== "working") return e;
    gone.add(j);
    return { ...e, took: Math.max(1, Math.round((e.t - events[j].t) / 60e3)) };
  }).filter((_e, i) => !gone.has(i));
}
const span = (m) => (m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`);

export class Log {
  render() {
    const events = foldTurns(isDemo() ? demoLog() : Array.isArray(shared(LOG)) ? shared(LOG) : []);
    const rows = events.map((e, i) => {
      const own = OWN[e.kind];
      const w = WORD[e.kind] ?? WORD.idle;
      const row = h_flex().id(`cmd-log-${i}`).gap(8).text_size(12).line_height("18px")
        .when(Boolean(e.addr), (el) => el.cursor_pointer().hover((s) => s.bg(ink("#22d3ee14"))).on_click(() => run("agent.focus", { terminal: e.addr })))
        .child(div().flex_none().text_color(C.muted).child(hm(e.t)));
      if (own) return row.child(div().flex_1().min_w(0).truncate().text_color(own).child(`★ ${e.who}`));
      return row
        .child(div().flex_1().min_w(0).truncate().child(e.who))
        .child(div().flex_none().text_color(w.color).child(e.took ? `${w.text} · ${span(e.took)}` : w.text));
    });
    // The heading stays put; only the rows scroll.
    return card(v_flex().size_full().pl(14).pr(6).py(12).gap(8)
      .child(h_flex().flex_none().items_center().pr(8).child(label("EVENT LOG")).child(div().flex_1())
        .child(div().text_size(12).text_color(C.muted).child(events.length ? `${events.length}` : "")))
      .when(!rows.length, (e) => e.child(div().text_size(12).text_color(C.muted).child("Agent status changes show up here.")))
      .child(v_flex().id("cmd-log-rows").flex_1().min_h(0).gap(6).pr(8).overflow_y_scrollbar().children(rows)));
  }
}
