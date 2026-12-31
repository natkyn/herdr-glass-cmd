// glass-cmd: the event log. The tracker (track.js, in the top bar) records agent
// status changes, quests, level-ups and achievements in shared state; this shows them.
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
const OWN = live(() => ({ quest: C.ok, level: C.ok, badge: C.ok }));
const hm = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

export class Log {
  render() {
    const events = isDemo() ? demoLog() : Array.isArray(shared(LOG)) ? shared(LOG) : [];
    const rows = events.map((e, i) => {
      const own = OWN[e.kind];
      const w = WORD[e.kind] ?? WORD.idle;
      const row = h_flex().id(`cmd-log-${i}`).gap(8).text_size(12).line_height("18px")
        .when(Boolean(e.addr), (el) => el.cursor_pointer().hover((s) => s.bg(ink("#22d3ee14"))).on_click(() => run("agent.focus", { terminal: e.addr })))
        .child(div().flex_none().text_color(C.muted).child(hm(e.t)));
      if (own) return row.child(div().flex_1().min_w(0).truncate().text_color(own).child(`★ ${e.who}`));
      return row
        .child(div().flex_1().min_w(0).truncate().child(e.who))
        .child(div().flex_none().text_color(w.color).child(w.text));
    });
    return card(v_flex().size_full().px(14).py(12).gap(6).overflow_y_scrollbar()
      .child(h_flex().items_center().pb(2).child(label("EVENT LOG")).child(div().flex_1())
        .child(div().text_size(10.5).text_color(C.muted).child(events.length ? `${events.length}` : "")))
      .when(!rows.length, (e) => e.child(div().text_size(12).text_color(C.muted).child("Agent status changes show up here.")))
      .children(rows));
  }
}
