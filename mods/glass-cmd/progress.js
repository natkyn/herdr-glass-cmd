// glass-cmd: the companion. It shows the snapshot the tracker (track.js) publishes in
// shared state, and reads agents() live for its mood.
import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { props, shared, window as appWindow } from "herdr";
import { agents, isDemo, demoProgress, demoLog } from "./demo.js";
import { C, HEAD, card, ink } from "./kit.js";
import { PROGRESS, LOG, STAGES } from "./track.js";

const visible = () => appWindow()?.visible !== false;
const ART = "mods/glass-cmd/art";
const FRESH_MS = 10 * 60e3;
const snap = () => (isDemo() ? demoProgress() : shared(PROGRESS) ?? null);
const events = () => (isDemo() ? demoLog() : Array.isArray(shared(LOG)) ? shared(LOG) : []);
const k = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n));

// ------------------------------------------------------------------ companion

/** The mood, most urgent first. */
function mood(p) {
  const list = agents();
  const now = Date.now();
  const waiting = list.filter((a) => a.status === "blocked").sort((a, b) => (a.since ?? now) - (b.since ?? now))[0];
  const waited = waiting ? now - (waiting.since ?? now) : 0;
  if (waiting && waited > 60e3) {
    const m = Math.floor(waited / 60e3);
    return { key: "WORRIED", color: C.warn, eye: [26, 12], mark: "!", say: `${waiting.space_name} is waiting on you. ${m} min now!` };
  }
  if (p?.five != null && p.five >= 80) {
    return { key: "TIRED", color: C.muted, eye: [26, 6], say: `5h quota at ${Math.round(p.five)}%. Let's pace ourselves.` };
  }
  const working = list.filter((a) => a.status === "working").length;
  const last = events()[0];
  const fresh = last && ["focus", "level"].includes(last.kind) && now - last.t < FRESH_MS;
  if (fresh) return { key: "HAPPY", color: C.ok, eye: [26, 12], mark: "♪", say: `${last.who}!` };
  if (working) return { key: "FOCUSED", color: C.cyan, eye: [26, 12], say: working === 1 ? "One agent at work. I'm watching." : `${working} agents at work. I'm watching.` };
  const h = new Date().getHours();
  const quiet = !last || now - last.t > 30 * 60e3;
  if (h < 6 || quiet) return { key: "SLEEPY", color: C.muted, eye: [26, 3], mark: "z", say: "Zzz… wake me when something happens." };
  return { key: "CALM", color: C.cyan, eye: [26, 12], say: "All quiet. Ready when you are." };
}

export class Companion {
  init(_p, cx) {
    // Mood depends on time (waiting minutes, quiet spells): look again now and then.
    cx.timer.every(30000, (cx) => { if (visible()) cx.notify(); });
  }

  /** NOVA's core, drawn on a 120 x 110 box and scaled by `z`. */
  figure(p, m, z = 0.6) {
    const stage = p?.stage ?? 1;
    const [ew, eh] = [m.eye[0] * z, Math.max(2, m.eye[1] * z)];
    const W = 120 * z, H = 110 * z;
    const body = div().absolute().left(0).top(0).w(W).h(H)
      .loop("top", { from: -2, to: 2, period: 2400 })
      // halo
      .child(div().absolute().left(16 * z).top(8 * z).w(88 * z).h(88 * z).rounded_full().bg(ink("#22d3ee14")))
      .child(svg(`${ART}/flame.svg`).absolute().left(0).top(0).w(W).h(H).text_color(C.cyan)
        .loop("opacity", { from: 0.35, to: 0.95, period: 360 }))
      .child(svg(`${ART}/core-${stage}.svg`).absolute().left(0).top(0).w(W).h(H).text_color(C.cyan))
      .child(div().absolute().left(60 * z - ew / 2).top(52 * z - eh / 2).w(ew).h(eh).rounded(eh / 2).bg(m.color)
        .loop("opacity", { from: 0.7, to: 1, period: 1800 }));
    if (stage >= 2) body.child(div().absolute().left(60 * z - 2).top(7 * z).w(4).h(4).rounded_full().bg(m.color)
      .loop("opacity", { from: 0.3, to: 1, period: 1400 }));
    if (m.mark) body.child(div().absolute().right(0).top(0).font_family(HEAD).text_size(12).text_color(m.color).child(m.mark));
    return div().relative().w(W).h(H).flex_none().child(body);
  }

  /** The folded rail: the core and its mood, nothing to read. */
  rail(p, m) {
    return card(v_flex().id("cmd-companion-rail").size_full().items_center().justify_center().gap(4)
      .tooltip(`${String(props()?.name ?? "NOVA")} · ${m.key}\n"${m.say}"`)
      .child(svg(`${ART}/core-${p?.stage ?? 1}.svg`).w(26).h(24).text_color(C.cyan))
      .child(div().w(6).h(6).rounded_full().bg(m.color)));
  }

  /** A slim card: the core, name and level, mood, XP bar and one line. The rest is in the tooltip.
   *  width: the column's width; below 150 the rail. */
  render(_cx, width = 0) {
    const p = snap();
    const m = mood(p);
    if (width && width < 150) return this.rail(p, m);
    const name = String(props()?.name ?? "NOVA").slice(0, 12);
    const pct = p ? Math.min(1, p.into / Math.max(1, p.need)) : 0;
    const n = (v) => v.toLocaleString("en-US");
    const tip = [p ? `Level ${p.level}, stage ${p.stage} of ${STAGES.length} · ${n(p.into)} / ${n(p.need)} XP` : "Starting up…",
      `Fed ${k(p?.today?.tokens ?? 0)} tokens today · ${p?.streak ?? 0}-day streak`,
      p?.next ? `Evolves at level ${p.next}` : "Fully evolved"].join("\n");
    return card(h_flex().id("cmd-companion").size_full().items_center().px(12).gap(10).tooltip(tip)
      .child(this.figure(p, m))
      .child(v_flex().flex_1().min_w(0).gap(6)
        .child(h_flex().items_center().gap(8)
          .child(div().flex_none().font_family(HEAD).text_size(13).child(name))
          .child(div().flex_none().text_size(12).text_color(C.muted).child(`Lv.${p?.level ?? 1}`))
          .child(div().flex_1())
          .child(div().min_w(0).truncate().text_size(12).text_color(m.color).child(`● ${m.key}`)))
        .child(div().h(4).rounded(2).bg(C.cyanTrack).child(div().h(4).rounded(2).w(`${Math.round(pct * 100)}%`).bg(C.cyan)))
        .child(div().text_size(12).line_height("16px").max_h(32).overflow_hidden().text_color(C.text).child(m.say))));
  }
}

