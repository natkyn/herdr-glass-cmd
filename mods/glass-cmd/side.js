// glass-cmd left column: spaces with their git state, and the agents as a unit roster.
import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { panes, run, exec, hc, window as appWindow } from "herdr";
import { spaces, agents, isDemo, demoGit, demoGitAll, demoMsg } from "./demo.js";
import { C, HEAD, label, ink, live, topic } from "./kit.js";

const visible = () => appWindow()?.visible !== false;
const SPACE_DOT = ["#22d3ee", "#fbbf24", "#38bdf8", "#c084fc", "#4ade80", "#f472b6", "#a3e635"];

function ago(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  return `${m}m`;
}

/** Narrow (the folded rail): only marks, no words. */
function sized(view, el) {
  return el.on_size_change((size, cx) => {
    const narrow = size.width < 150, tight = size.width < 230;
    if (narrow !== view.narrow || tight !== view.tight) { view.narrow = narrow; view.tight = tight; cx.notify(); }
  });
}

// ------------------------------------------------------------------ spaces + git

/** The folder a space works in: its shown tab's first terminal, else any of its terminals.
 *  (`space.folder` is only where new terminals start, which can differ.) */
export function workFolder(s) {
  const all = panes().filter((p) => p.terminal && p.cwd);
  const shown = s.tabs.find((t) => t.active);
  const inTab = (t) => all.find((p) => p.tab === t.id);
  return (shown && inTab(shown))?.cwd ?? s.tabs.map(inTab).find(Boolean)?.cwd ?? s.folder ?? null;
}

/** `git status --porcelain=v2 --branch` → { branch, ahead, behind, dirty }. */
function parseGit(out) {
  const g = { branch: null, ahead: 0, behind: 0, dirty: 0 };
  for (const line of out.split("\n")) {
    if (line.startsWith("# branch.head ")) g.branch = line.slice(14).trim();
    else if (line.startsWith("# branch.ab ")) {
      const m = /\+(\d+) -(\d+)/.exec(line);
      if (m) { g.ahead = Number(m[1]); g.behind = Number(m[2]); }
    } else if (line.trim() && !line.startsWith("#")) g.dirty++;
  }
  return g;
}

export class Spaces {
  init(_p, cx) {
    this.git = new Map();
    this.busy = false;
    cx.timer.every(30000, (cx) => { if (visible()) this.poll(cx); });
    this.poll(cx);
  }

  poll(cx) {
    if (this.busy) return;
    this.busy = true;
    cx.spawn(async (cx) => {
      const byFolder = new Map();
      for (const s of spaces()) {
        const folder = s.machine ? null : workFolder(s);
        if (!folder) { this.git.set(s.id, null); continue; }
        if (!byFolder.has(folder)) {
          try {
            const r = await exec("git", ["-C", folder, "status", "--porcelain=v2", "--branch"], { timeout: 5000 });
            byFolder.set(folder, r.code === 0 ? { ...parseGit(r.stdout), folder } : null);
          } catch {
            byFolder.set(folder, null);
          }
        }
        this.git.set(s.id, byFolder.get(folder));
      }
      this.busy = false;
      cx.notify();
    });
  }

  row(s, i) {
    const g = isDemo() ? demoGit(s.id) : this.git.get(s.id);
    const dot = SPACE_DOT[i % SPACE_DOT.length];
    const branch = g?.branch ?? s.branch ?? "";
    const tip = g ? `${g.folder}\nBranch ${branch}${g.ahead ? `, ${g.ahead} commit(s) not pushed` : ""}${g.behind ? `, ${g.behind} behind` : ""}${g.dirty ? `, ${g.dirty} file(s) not committed` : ", nothing to commit"}` : s.folder || s.name;
    const el = h_flex().id(`cmd-space-${s.id}`).items_center().gap(10).px(8).py(6).rounded(4).cursor_pointer()
      .when(s.active, (e) => e.bg(ink("#22d3ee1f")))
      .hover((st) => st.bg(ink("#22d3ee14")))
      .tooltip(tip)
      .on_click(() => run("space.select", { id: s.id }))
      .child(div().w(7).h(7).rounded(2).flex_none().bg(s.status === "blocked" ? C.hot : ink(dot)));
    if (this.narrow) return el.justify_center().px(0);
    return el
      .child(div().flex_1().min_w(0).truncate().text_size(13).text_color(s.active ? C.text : C.muted).child(s.name))
      // The name comes first: a long branch is cut (the tooltip has it whole).
      .when(!this.tight && Boolean(branch), (e) => e.child(div().flex_none().max_w(84).truncate().text_size(12).text_color(C.muted).child(branch)))
      .when(Boolean(g?.ahead), (e) => e.child(div().flex_none().text_size(12).text_color(C.warn).child(`↑${g.ahead}`)))
      .when(Boolean(g?.dirty), (e) => e.child(div().flex_none().text_size(12).text_color(C.cyan).child(`●${g.dirty}`)));
  }

  /** A small radar: the sweep turns; each repo with uncommitted changes is a blip. */
  radar() {
    const dirty = (isDemo() ? demoGitAll() : [...this.git.values()]).filter((g) => g?.dirty).length;
    const spots = [[22, 9], [8, 21], [24, 24]].slice(0, Math.min(3, dirty));
    return div().id("cmd-radar").relative().w(30).h(30).flex_none()
      .tooltip(dirty ? `${dirty} space(s) with uncommitted changes` : "Every space is committed")
      .child(svg("mods/glass-cmd/art/radar.svg").absolute().left(0).top(0).w(30).h(30).text_color(C.cyan))
      .child(svg("mods/glass-cmd/art/sweep.svg").absolute().left(0).top(0).w(30).h(30).text_color(C.cyan).spin(3000))
      .children(spots.map(([x, y], i) => div().absolute().left(x - 2).top(y - 2).w(4).h(4).rounded_full().bg(i ? C.cyan : C.warn)
        .loop("opacity", { from: 0.15, to: 1, period: 1500 + i * 400 })));
  }

  render() {
    const list = spaces();
    const head = h_flex().items_center().gap(10).px(8).pb(4)
      .child(label("SPACES // GIT")).child(div().flex_1())
      .child(this.radar())
      .child(div().id("cmd-space-new").text_size(15).text_color(C.muted).cursor_pointer().hover((s) => s.text_color(C.cyan))
        .tooltip("New space").on_click(() => run("space.new")).child("+"));
    // The heading stays put; only the rows scroll.
    return sized(this, v_flex().size_full().px(8).pt(8).pb(6).gap(2)
      .when(!this.narrow, (e) => e.child(head))
      .child(v_flex().id("cmd-space-rows").flex_1().min_h(0).gap(2).when(!this.narrow, (e) => e.pr(8)).overflow_y_scrollbar()
        .children(list.map((s, i) => this.row(s, i)))));
  }
}

// ------------------------------------------------------------------ unit roster

const STATE = live(() => ({
  working: { word: "RUNNING", color: C.cyan, pulse: true },
  blocked: { word: "WAITING", color: C.hot, pulse: true },
  done: { word: "DONE", color: C.ok, pulse: false },
  idle: { word: "IDLE", color: C.muted, pulse: false },
}));

/** Who needs you first: waiting (the longest first), finished, working, idle. Else Herdr's order. */
const RANK = { blocked: 0, done: 1, working: 2 };
const byNeed = (list) => list.map((a, i) => ({ a, i })).sort((x, y) => (RANK[x.a.status] ?? 3) - (RANK[y.a.status] ?? 3)
  || (x.a.status === "blocked" ? (x.a.since ?? 0) - (y.a.since ?? 0) : 0) || x.i - y.i).map((x) => x.a);

export class Units {
  init(_p, cx) {
    this.msg = new Map();
    this.busy = false;
    this.seen = new Map();   // address → last status
    this.flashAt = new Map(); // address → when its status changed
    // While a flash is fading, look again often enough to fade it out.
    cx.timer.every(400, (cx) => {
      const now = Date.now();
      if ([...this.flashAt.values()].some((t) => now - t < 2600)) cx.notify();
    });
    cx.timer.every(5000, (cx) => { if (visible()) this.poll(cx); });
    cx.timer.every(30000, (cx) => { if (visible()) cx.notify(); });
    this.poll(cx);
  }

  /** What each working or waiting agent says it is doing (`hc get`'s status message). */
  poll(cx) {
    if (this.busy) return;
    this.busy = true;
    cx.spawn(async (cx) => {
      const live = agents().filter((a) => (a.status === "working" || a.status === "blocked") && !a.address.includes("/"));
      for (const a of live) {
        try {
          const r = await hc(["get", a.address, "--json"]);
          this.msg.set(a.address, JSON.parse(r.stdout)?.status?.msg ?? null);
        } catch {}
      }
      this.busy = false;
      cx.notify();
    });
  }

  /** `twin`: another agent works in the same space, so the space's name alone doesn't tell them apart. */
  unit(a, twin = false) {
    const program = a.program?.name ?? a.app ?? "agent";
    const about = topic(a.title ?? panes().find((p) => p.terminal === a.address)?.title, program);
    const st = STATE[a.status] ?? STATE.idle;
    const blocked = a.status === "blocked";
    const msg = a.status === "working" || blocked ? (isDemo() ? demoMsg(a.address) : this.msg.get(a.address)) : null;
    const since = a.since ? ago(Date.now() - a.since) : "";
    const note = blocked ? `Needs you${msg ? `: ${msg}` : ""}` : msg ? `Now: ${msg}` : a.status === "working" ? "Working…" : a.status === "done" ? "Done. Take a look" : `Idle ${since}`;
    const el = div().id(`cmd-unit-${a.address}`).relative().flex_none().rounded(4).cursor_pointer()
      .border_1().border_color(blocked ? C.hot : a.status === "working" ? ink("#22d3ee73") : C.line)
      .bg(blocked ? ink("#fb7a8414") : ink("#22d3ee08"))
      .hover((s) => s.bg(ink("#22d3ee14")))
      .tooltip(`${a.space_name} / ${a.tab_name}${about ? `\n${about}` : ""}\n${program} · ${st.word}${since ? ` · ${since}` : ""}`)
      .on_click(() => run("agent.focus", { terminal: a.address }));
    const dot = div().w(8).h(8).rounded_full().flex_none().bg(st.color)
      .when(st.pulse, (d) => d.loop("opacity", { from: 0.3, to: 1, period: blocked ? 800 : 1400 }));
    if (this.narrow) return el.h(30).flex().items_center().justify_center().child(dot);
    // Nothing going on: one line.
    if (!RANK.hasOwnProperty(a.status)) return el.child(h_flex().px(10).py(6).gap(8).items_center()
      .child(dot)
      .child(div().flex_1().min_w(0).truncate().text_size(13).text_color(C.muted).child(twin ? `${a.space_name} / ${about ?? a.tab_name}` : a.space_name))
      .child(div().flex_none().text_size(12).text_color(C.muted).child(note)));
    return el.child(v_flex().px(10).py(8).gap(5)
      .child(h_flex().items_center().gap(8)
        .child(dot)
        .child(div().flex_1().min_w(0).truncate().text_size(13).child(a.space_name))
        .child(div().flex_none().text_size(12).text_color(st.color).child(st.word)))
      .child(div().text_size(12).line_height("16px").max_h(32).overflow_hidden().text_color(blocked ? ink("#ffb3b9") : C.muted).child(note))
      .child(h_flex().text_size(12).text_color(C.muted)
        .child(div().flex_1().min_w(0).truncate().child(about ?? `${program} · ${a.tab_name}`))
        .child(div().flex_none().child(since ? `T+${since}` : ""))))
      // A status change: the frame lights up, then fades.
      .when(this.flashAt.has(a.address) && Date.now() - this.flashAt.get(a.address) < 2600, (e) => {
        const lit = Date.now() - this.flashAt.get(a.address) < 900;
        return e.child(div().id(`cmd-flash-${a.address}`).absolute().top(0).left(0).size_full().rounded(4).border_2().border_color(ink("#a5f3fc"))
          .bg(ink("#22d3ee1f")).opacity(lit ? 1 : 0).transition("opacity", { duration: 1400, easing: "ease-out" }));
      })
      // A waiting unit's border flashes.
      .when(blocked, (e) => e.child(div().absolute().top(0).left(0).size_full().rounded(4).border_1().border_color(C.hot)
        .loop("opacity", { from: 0.1, to: 1, period: 800 })));
  }

  render() {
    const list = agents();
    const now = Date.now();
    for (const a of list) {
      const before = this.seen.get(a.address);
      if (before && before !== a.status && !(before === "done" && a.status === "idle")) this.flashAt.set(a.address, now);
      this.seen.set(a.address, a.status);
    }
    const head = h_flex().items_center().px(8).pb(4)
      .child(label("UNITS")).child(div().flex_1())
      .child(div().text_size(12).text_color(C.muted).child(`${String(list.length).padStart(2, "0")} ONLINE`));
    // The heading stays put; only the cards scroll.
    return sized(this, v_flex().size_full().px(8).pt(10).pb(8).gap(8)
      .when(!this.narrow, (e) => e.child(head))
      .child(v_flex().id("cmd-unit-cards").flex_1().min_h(0).gap(8).when(!this.narrow, (e) => e.pr(8)).overflow_y_scrollbar()
        .when(!list.length && !this.narrow, (e) => e.child(div().px(8).text_size(12).text_color(C.muted).child("No agents.")))
        .children(byNeed(list).map((a) => this.unit(a, list.some((b) => b !== a && b.space_name === a.space_name))))));
  }
}
