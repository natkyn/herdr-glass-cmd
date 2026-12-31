// glass-cmd: the pomodoro. Focus, then a break; each part waits for you to start it.
// The state is shared ("glass-cmd.pomo") and saved to data/glass-cmd/pomodoro.json, so a reload or
// a restart goes on counting. The top bar runs the clock (tick); the card and the top bar show it.
// While a focus runs, finished agents are only counted (mods/glass-toast drops their notifications);
// the ones waiting on you still alert. The break lists both.
import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { appHome, readTextFile, shared, setShared, notify, playSound, run, window as appWindow } from "herdr";
import * as fs from "fs/promises";
import { agents, isDemo } from "./demo.js";
import { C, HEAD, label, card, ink } from "./kit.js";

const KEY = "glass-cmd.pomo", CONFIG = "glass-cmd.pomo-config";
const MIN = 60e3, ROWS = 3;
const DEFAULTS = { focus: 25, break: 5, long: 15, every: 4 };
// What the card's settings can change: [name, unit, step, least, most].
const FIELDS = { focus: ["Focus", "min", 5, 5, 120], break: ["Break", "min", 1, 1, 30], long: ["Long break", "min", 5, 5, 60], every: ["Long break after", "focuses", 1, 2, 8] };
const WORD = { focus: "FOCUS", break: "BREAK", long: "LONG BREAK" };
const visible = () => appWindow()?.visible !== false;
const file = () => `${appHome()}/data/glass-cmd/pomodoro.json`;
const dayOf = (ms) => new Date(ms).toDateString();
const fresh = () => ({ v: 1, phase: "focus", running: false, endsAt: 0, left: null, round: 0, day: dayOf(Date.now()), done: 0 });

/** The layout's own lengths, from the top bar's props ("pomodoro": {"focus": 50}). Your settings on the card win. */
export function configure(p) {
  const c = { ...DEFAULTS };
  for (const k of Object.keys(c)) if (Number.isFinite(p?.[k]) && p[k] >= 1) c[k] = p[k];
  if (JSON.stringify(shared(CONFIG)) !== JSON.stringify(c)) setShared(CONFIG, c);
}
const config = () => ({ ...DEFAULTS, ...shared(CONFIG), ...(isDemo() ? null : shared(KEY)?.set) });

/** The state now. A new day starts at zero done. */
export function pomo() {
  if (isDemo()) return { ...fresh(), running: true, endsAt: Date.now() + 17.7 * MIN, round: 2, done: 2 };
  const s = shared(KEY) ?? fresh();
  return s.day === dayOf(Date.now()) ? s : { ...s, day: dayOf(Date.now()), done: 0, round: 0 };
}
const full = (s) => config()[s.phase] * MIN;
export const remain = (s) => Math.max(0, s.running ? s.endsAt - Date.now() : s.left ?? full(s));

function commit(cx, s) {
  setShared(KEY, s);
  cx.spawn(async () => {
    try {
      await fs.mkdir(`${appHome()}/data/glass-cmd`, { recursive: true });
      await fs.writeFile(file(), JSON.stringify(s));
    } catch {}
  });
}

/** Read the saved state once per app run (the top bar does it). */
export function load(cx) {
  if (shared(KEY)) return;
  cx.spawn(async (cx) => {
    let s = null;
    try { s = JSON.parse(await readTextFile(file())); } catch {}
    if (!shared(KEY)) setShared(KEY, s?.v === 1 && WORD[s.phase] ? { ...fresh(), ...s } : fresh());
    cx.notify();
  });
}

/** Running from now. `total` keeps the part's length, so changing the settings meanwhile leaves it alone. */
const begin = (s, left) => ({ ...s, running: true, left: null, endsAt: Date.now() + left, total: s.left == null ? full(s) : s.total ?? full(s) });

/** One step up or down, kept in range and on the step (27 up by 5 is 30). */
export function adjust(cx, key, dir) {
  if (isDemo()) return;
  const [, , step, min, max] = FIELDS[key], now = config()[key];
  const to = dir > 0 ? (Math.floor(now / step) + 1) * step : (Math.ceil(now / step) - 1) * step;
  const s = pomo();
  commit(cx, { ...s, set: { ...s.set, [key]: Math.max(min, Math.min(max, to)) } });
}
/** Start the next part by itself, or wait for you. */
export function setAuto(cx) { if (!isDemo()) { const s = pomo(); commit(cx, { ...s, set: { ...s.set, auto: !s.set?.auto } }); } }
/** Back to the layout's lengths. */
export function defaults(cx) { if (!isDemo()) commit(cx, { ...pomo(), set: {} }); }

/** Start, or pause. */
export function toggle(cx) {
  if (isDemo()) return;
  const s = pomo(), left = remain(s);
  commit(cx, s.running ? { ...s, running: false, left } : begin(s, left));
}
/** This part from its beginning, stopped. */
export function reset(cx) { if (!isDemo()) commit(cx, { ...pomo(), running: false, left: null }); }

/** On to the next part, stopped. A skipped focus doesn't count. */
function next(s, count) {
  if (s.phase !== "focus") return { ...s, phase: "focus", running: false, left: null };
  const round = s.round + (count ? 1 : 0);
  return { ...s, phase: count && round % config().every === 0 ? "long" : "break", running: false, left: null, round, done: s.done + (count ? 1 : 0) };
}
export function skip(cx) { if (!isDemo()) commit(cx, next(pomo(), false)); }

/** Once a second from the top bar. When a part is over: a notification, a sound, the next part ready.
 *  Returns the event log's line for a finished focus, else null. */
export function tick(cx) {
  if (isDemo() || !shared(KEY)) return null;
  const s = pomo();
  if (!s.running || Date.now() < s.endsAt) return null;
  // One that ended on an earlier day (Herdr was closed) doesn't count for today.
  let n = next(s, dayOf(s.endsAt) === s.day);
  // By itself only when it just ended, not when Herdr was closed meanwhile.
  const auto = Boolean(config().auto) && Date.now() - s.endsAt < MIN;
  if (auto) n = begin(n, full(n));
  commit(cx, n);
  const focus = s.phase === "focus";
  const { waiting, finished } = needs();
  const found = [waiting.length && `${waiting.length} waiting on you`, finished.length && `${finished.length} finished`].filter(Boolean).join(", ");
  notify(focus
    ? { title: "Focus done", body: `${auto ? "Break started: " : "Take "}${config()[n.phase]} min.${found ? ` ${found}.` : ""}`, level: "success" }
    : { title: "Break over", body: auto ? `Focus started: ${config().focus} min.` : "Ready for the next focus?", level: "info" });
  try { playSound("done"); } catch {}
  return focus && n.done > s.done ? `Focus done (${n.done} today)` : null;
}

/** Agents that need a look: waiting on you, and finished but not looked at yet. */
function needs() {
  const list = agents();
  return { waiting: list.filter((a) => a.status === "blocked"), finished: list.filter((a) => a.status === "done") };
}

const clock = (ms) => { const s = Math.ceil(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };
/** The top bar's words: "FOCUS 18m"; null before a focus is started. By the minute, so the bar needn't redraw each second. */
export function short() {
  const s = pomo();
  if (s.phase === "focus" && !s.running && s.left == null) return null;
  const ready = !s.running && s.left == null;
  return { word: s.phase === "focus" ? "FOCUS" : "BREAK", focus: s.phase === "focus", running: s.running,
    text: ready ? "start ▸" : `${Math.ceil(remain(s) / MIN)}m${s.running ? "" : " paused"}` };
}

// ------------------------------------------------------------------ the card

const rowsOf = (s) => { if (s.phase === "focus") return []; const n = needs(); return [...n.waiting, ...n.finished]; };

export class Pomodoro {
  init(_p, cx) { cx.timer.every(1000, (cx) => { if (visible() && pomo().running) cx.notify(); }); }

  /** One line under the bar, or a row per agent in a break. */
  height() { if (this.open) return 224; const n = Math.min(ROWS, rowsOf(pomo()).length); return 98 + Math.max(1, n) * 22; }

  button(id, text, tip, act, main = false) {
    return div().id(id).flex_none().px(9).py(4).rounded(4).border_1().cursor_pointer().text_size(12).tooltip(tip)
      .border_color(main ? C.cyan : ink("#22d3ee33")).text_color(main ? C.cyan : C.muted)
      .hover((s) => s.bg(ink("#22d3ee1f")).text_color(C.text)).on_click((_e, cx) => { act(cx); cx.notify(); }).child(text);
  }

  /** The settings, in the card's place: a row per length, then auto-start. */
  settings() {
    const c = config();
    const step = (key, dir) => {
      const [name, , , min, max] = FIELDS[key], end = dir > 0 ? c[key] >= max : c[key] <= min;
      return div().id(`cmd-pomo-${key}-${dir > 0 ? "up" : "down"}`).w(26).h(24).flex_none().flex().items_center().justify_center().rounded(4).border_1()
        .border_color(ink("#22d3ee33")).text_size(14).text_color(end ? ink("#9cc0d073") : C.cyan)
        .when(!end, (e) => e.cursor_pointer().hover((s) => s.bg(ink("#22d3ee1f"))).tooltip(`${name}: ${dir > 0 ? "more" : "less"}`)
          .on_click((_e, cx) => { adjust(cx, key, dir); cx.notify(); })).child(dir > 0 ? "+" : "−");
    };
    const row = (name) => h_flex().h(24).items_center().gap(6).text_size(12).child(div().flex_1().min_w(0).truncate().text_color(C.muted).child(name));
    return card(v_flex().size_full().px(14).py(12).gap(8)
      .child(h_flex().items_center().gap(8).child(label("POMODORO // SETUP")).child(div().flex_1())
        .child(this.button("cmd-pomo-defaults", "Defaults", `${shared(CONFIG)?.focus ?? DEFAULTS.focus} / ${shared(CONFIG)?.break ?? DEFAULTS.break} / ${shared(CONFIG)?.long ?? DEFAULTS.long} min`, defaults))
        .child(this.button("cmd-pomo-close", "Done", "Back to the timer", () => { this.open = false; }, true)))
      .children(Object.entries(FIELDS).map(([key, [name, unit]]) => row(name)
        .child(step(key, -1)).child(div().w(78).flex_none().text_center().text_color(C.text).child(`${c[key]} ${unit}`)).child(step(key, 1))))
      .child(row("Start the next part by itself")
        .child(this.button("cmd-pomo-auto", c.auto ? "On" : "Off", c.auto ? "Wait for me instead" : "No need to press Start", setAuto, Boolean(c.auto)))));
  }

  render() {
    if (this.open) return this.settings();
    const s = pomo(), left = remain(s), focus = s.phase === "focus", every = config().every;
    const color = focus ? C.cyan : C.ok;
    const { waiting, finished } = needs();
    const rows = rowsOf(s), started = s.running || s.left != null;
    const lit = s.phase === "long" ? every : s.round % every;
    const line = (text, c = C.muted) => div().h(22).flex().items_center().text_size(12).min_w(0).truncate().text_color(c).child(text);
    const note = !focus ? "Nobody needs you. Stretch a bit."
      : !started ? `${config().focus} min focus, then a break`
      : `${finished.length} finished · ${waiting.length} waiting on you`;
    return card(v_flex().size_full().px(14).pt(12).pb(8).gap(8)
      .child(h_flex().items_center().gap(8).child(label("POMODORO")).child(div().flex_1())
        .child(h_flex().id("cmd-pomo-rounds").gap(4).items_center().tooltip(`A long break after ${every} focuses`)
          .children(Array.from({ length: every }, (_, i) => div().w(7).h(7).rounded_full().border_1().border_color(C.cyan).bg(i < lit ? C.cyan : ink("#00000000")))))
        .child(div().text_size(12).text_color(C.muted).child(`${s.done} today`))
        .child(div().id("cmd-pomo-setup").flex_none().cursor_pointer().text_color(C.muted)
          .hover((x) => x.text_color(C.cyan)).tooltip("Lengths and auto-start").on_click((_e, cx) => { this.open = true; cx.notify(); }).child(svg("mods/workspace-chrome/settings.svg").size(14))))
      .child(h_flex().h(30).items_center().gap(6)
        .child(div().flex_none().font_family(HEAD).text_size(22).text_color(s.running ? color : C.text).child(clock(left)))
        .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(color).child(started && !s.running ? "PAUSED" : WORD[s.phase]))
        .child(this.button("cmd-pomo-go", s.running ? "Pause" : started ? "Resume" : "Start", s.running ? "Pause" : `Start the ${focus ? "focus" : "break"}`, toggle, true))
        .when(started, (e) => e.child(this.button("cmd-pomo-reset", "↺", "Start this part over", reset)))
        .child(this.button("cmd-pomo-skip", "»", focus ? "Skip to the break (doesn't count)" : "Skip the break", skip)))
      .child(div().h(4).flex_none().rounded(2).bg(C.cyanTrack)
        .child(div().h(4).rounded(2).bg(color).w(`${Math.round(Math.min(1, Math.max(0, 1 - left / ((started && s.total) || full(s)))) * 100)}%`)))
      .child(v_flex()
        .when(!rows.length, (e) => e.child(line(note, focus && started && waiting.length ? C.hot : C.muted)))
        .children(rows.slice(0, ROWS).map((a, i) => {
          const hot = a.status === "blocked", more = i === ROWS - 1 && rows.length > ROWS ? ` +${rows.length - ROWS}` : "";
          return h_flex().id(`cmd-pomo-a-${a.address}`).h(22).px(4).gap(8).items_center().rounded(4).cursor_pointer().text_size(12)
            .hover((x) => x.bg(ink("#22d3ee14"))).on_click(() => run("agent.focus", { terminal: a.address }))
            .child(div().w(7).h(7).flex_none().rounded_full().bg(hot ? C.hot : C.ok))
            .child(div().flex_1().min_w(0).truncate().child(`${a.space_name} / ${a.tab_name}`))
            .child(div().flex_none().text_color(hot ? C.hot : C.ok).child(`${hot ? "waiting" : "finished"}${more}`));
        }))));
  }
}
