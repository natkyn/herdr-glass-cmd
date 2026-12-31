// glass-cmd: the companion, daily quests and achievements. They show the snapshot the
// tracker (track.js) publishes in shared state; the companion also reads agents()
// live for its mood.
import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { props, shared, window as appWindow } from "herdr";
import { agents, isDemo, demoProgress, demoLog } from "./demo.js";
import { C, HEAD, label, card, widthOf, ink } from "./kit.js";
import { PROGRESS, LOG, BADGES, QUESTS, STAGES } from "./track.js";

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
  const fresh = last && ["quest", "badge", "level"].includes(last.kind) && now - last.t < FRESH_MS;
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

  figure(p, m) {
    const stage = p?.stage ?? 1;
    const [ew, eh] = m.eye;
    const body = div().absolute().left(0).top(0).w(120).h(110)
      .loop("top", { from: -3, to: 3, period: 2400 })
      // halo
      .child(div().absolute().left(16).top(8).w(88).h(88).rounded_full().bg(ink("#22d3ee14")))
      .child(svg(`${ART}/flame.svg`).absolute().left(0).top(0).w(120).h(110).text_color(C.cyan)
        .loop("opacity", { from: 0.35, to: 0.95, period: 360 }))
      .child(svg(`${ART}/core-${stage}.svg`).absolute().left(0).top(0).w(120).h(110).text_color(C.cyan))
      .child(div().absolute().left(60 - ew / 2).top(52 - eh / 2).w(ew).h(eh).rounded(eh / 2).bg(m.color)
        .loop("opacity", { from: 0.7, to: 1, period: 1800 }));
    if (stage >= 2) body.child(div().absolute().left(57).top(7).w(6).h(6).rounded_full().bg(m.color)
      .loop("opacity", { from: 0.3, to: 1, period: 1400 }));
    if (m.mark) body.child(div().absolute().left(98).top(4).font_family(HEAD).text_size(14).text_color(m.color).child(m.mark));
    return div().relative().w(120).h(110).flex_none().child(body);
  }

  /** The folded rail: the core and its mood, nothing to read. */
  rail(p, m) {
    return card(v_flex().id("cmd-companion-rail").size_full().items_center().justify_center().gap(4)
      .tooltip(`${String(props()?.name ?? "NOVA")} · ${m.key}\n"${m.say}"`)
      .child(svg(`${ART}/core-${p?.stage ?? 1}.svg`).w(26).h(24).text_color(C.cyan))
      .child(div().w(6).h(6).rounded_full().bg(m.color)));
  }

  /** width: the column's width. Below 150 the rail; below 250 the figure sits above the words. */
  render(_cx, width = 0) {
    const p = snap();
    const m = mood(p);
    if (width && width < 150) return this.rail(p, m);
    const stacked = width > 0 && width < 250;
    const name = String(props()?.name ?? "NOVA").slice(0, 12);
    const level = p?.level ?? 1;
    const pct = p ? Math.min(1, p.into / Math.max(1, p.need)) : 0;
    const stats = v_flex().flex_1().min_w(0).gap(6)
      .child(div().font_family(HEAD).text_size(15).truncate().child(name))
      .child(div().text_size(11).text_color(C.muted).truncate().child(stacked ? `Lv.${level} · stage ${p?.stage ?? 1}` : `Lv.${level} · stage ${p?.stage ?? 1} / ${STAGES.length}`))
      .child(div().h(6).rounded(3).bg(C.cyanTrack).child(div().h(6).rounded(3).w(`${Math.round(pct * 100)}%`).bg(C.cyan)))
      .child(div().text_size(10.5).text_color(C.muted).truncate().child(p ? `${p.into.toLocaleString("en-US")} / ${p.need.toLocaleString("en-US")} XP` : "starting up…"));
    const head = h_flex().items_center().gap(8).child(label("COMPANION")).child(div().flex_1())
      .child(div().min_w(0).truncate().text_size(11).text_color(m.color).child(stacked ? "●" : `● ${m.key}`));
    if (stacked) return card(v_flex().size_full().px(12).py(12).gap(8).overflow_hidden()
      .child(head)
      .child(h_flex().justify_center().child(this.figure(p, m)))
      .child(stats)
      .child(div().text_size(11).text_color(m.color).truncate().child(m.key)));
    return card(v_flex().size_full().px(14).py(12).gap(10)
      .child(head)
      .child(h_flex().items_center().gap(12)
        .child(this.figure(p, m))
        .child(v_flex().flex_1().min_w(0).gap(6)
          .child(div().font_family(HEAD).text_size(15).child(name))
          .child(div().text_size(11).text_color(C.muted).min_w(0).truncate().child(`Lv.${level} · stage ${p?.stage ?? 1} / ${STAGES.length}`))
          .child(div().h(6).rounded(3).bg(C.cyanTrack).child(div().h(6).rounded(3).w(`${Math.round(pct * 100)}%`).bg(C.cyan)))
          .child(div().text_size(10.5).text_color(C.muted).min_w(0).truncate().child(p ? `${p.into.toLocaleString("en-US")} / ${p.need.toLocaleString("en-US")} XP` : "starting up…"))))
      .child(div().px(9).py(6).rounded(4).border_1().border_color(`${m.color}73`).bg(`${m.color}14`)
        .text_size(12).text_color(C.text).child(`"${m.say}"`))
      .child(h_flex().text_size(11).text_color(C.muted)
        .child(div().flex_1().child(`Fed ${k(p?.today?.tokens ?? 0)} tok`))
        .child(div().flex_1().text_center().child(`Streak ${p?.streak ?? 0}d`))
        .child(div().flex_1().text_right().child(p?.next ? `Evolves Lv.${p.next}` : "Fully evolved"))));
  }
}

// ------------------------------------------------------------------ quests

function untilMidnight() {
  const d = new Date(); d.setHours(24, 0, 0, 0);
  const m = Math.max(0, Math.floor((d.getTime() - Date.now()) / 60e3));
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}

export class Quests {
  init(_p, cx) { cx.timer.every(60000, (cx) => { if (visible()) cx.notify(); }); }

  render() {
    const p = snap();
    const list = p?.quests ?? QUESTS.map((q) => ({ id: q.id, text: q.text, xp: q.xp, done: false, pct: 0 }));
    const done = list.filter((q) => q.done).length;
    return card(v_flex().size_full().px(14).py(12).gap(9)
      .child(h_flex().items_center().gap(8).child(label("DAILY QUESTS")).child(div().flex_1())
        .child(div().text_size(10.5).text_color(C.muted).min_w(0).truncate().child(`${done}/${list.length} · resets ${untilMidnight()}`)))
      .children(list.map((q) => {
        const c = q.done ? C.ok : C.cyan;
        return v_flex().gap(4)
          .child(h_flex().items_center().gap(8).text_size(12)
            .child(div().w(14).h(14).flex_none().rounded(3).border_1().border_color(c).flex().items_center().justify_center()
              .text_size(10).text_color(c).child(q.done ? "✓" : ""))
            .child(div().flex_1().min_w(0).truncate().text_color(q.done ? C.muted : C.text).child(q.text))
            .child(div().flex_none().text_size(11).text_color(C.ok).child(`+${q.xp}`)))
          .child(div().ml(22).h(3).rounded(2).bg(C.cyanTrack)
            .child(div().h(3).rounded(2).w(`${Math.round(q.pct * 100)}%`).bg(c)));
      })));
  }
}

// ------------------------------------------------------------------ achievements

const date = (ms) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export class Badges {
  init(_p, cx) { cx.timer.every(60000, (cx) => { if (visible()) cx.notify(); }); }

  render() {
    const got = snap()?.unlocked ?? {};
    const n = BADGES.filter((b) => got[b.id]).length;
    const newest = BADGES.filter((b) => got[b.id]).sort((a, b) => got[b.id] - got[a.id])[0];
    const recent = newest && Date.now() - got[newest.id] < 24 * 3600e3;
    const next = BADGES.find((b) => !got[b.id]);
    // Six cells a row: as big as the card allows, 40 px at most.
    const size = this.w ? Math.max(20, Math.min(40, Math.floor((this.w - 28 - 20) / 6))) : 40;
    const cell = (b) => {
      const on = Boolean(got[b.id]);
      const fresh = on && Date.now() - got[b.id] < FRESH_MS;
      const el = div().id(`cmd-badge-${b.id}`).relative().w(size).h(size).flex_none().rounded(4).border_1()
        .border_color(on ? ink("#4ade808c") : C.line).bg(on ? ink("#4ade8014") : ink("#00000000"))
        .flex().items_center().justify_center().text_size(Math.round(size * 0.42)).text_color(on ? C.ok : ink("#9cc0d073"))
        .tooltip(`${b.name}\n${b.how}${on ? `\nUnlocked ${date(got[b.id])}` : "\nLocked"}`)
        .child(on ? b.icon : "?");
      return fresh ? el.child(div().absolute().top(0).left(0).size_full().rounded(4).border_2().border_color(C.ok)
        .loop("opacity", { from: 0.1, to: 1, period: 1200 })) : el;
    };
    return widthOf(this, "cmd-badges", card(v_flex().size_full().px(14).py(12).gap(8)
      .child(h_flex().items_center().gap(8).child(label("ACHIEVEMENTS")).child(div().flex_1())
        .child(div().text_size(10.5).text_color(C.muted).min_w(0).truncate().child(`${n} / ${BADGES.length}`)))
      .child(h_flex().justify_between().children(BADGES.slice(0, 6).map(cell)))
      .child(h_flex().justify_between().children(BADGES.slice(6).map(cell)))
      .child(div().text_size(11.5).truncate().text_color(recent ? ink("#86efac") : C.muted)
        .child(recent ? `★ New: ${newest.name}` : next ? `Next: ${next.name}. ${next.how}` : "All unlocked!"))));
  }
}
