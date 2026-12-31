// glass-cmd: system load (CPU, memory) as segmented bars. node runs probe.js every
// 15 s while the window is shown; there is no system-stats API inside the mod.
import { div, PathBuilder } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { exec, appHome, window as appWindow } from "herdr";
import { C, label, card, tone, ink } from "./kit.js";

const visible = () => appWindow()?.visible !== false;
const SEGS = 20;
const KEEP = 21; // 5 minutes of 15 s samples
const WAVE_H = 30;
const gb = (n) => (n / 1024 ** 3).toFixed(1);

function bar(name, pct, note) {
  const on = Math.round((Math.max(0, Math.min(100, pct ?? 0)) / 100) * SEGS);
  const color = pct == null ? C.muted : tone(pct);
  return v_flex().gap(5)
    .child(h_flex().items_center().gap(8).text_size(11.5)
      .child(div().flex_none().text_color(C.muted).child(name))
      .child(div().flex_1())
      .when(Boolean(note), (e) => e.child(div().min_w(0).truncate().text_color(C.muted).child(note)))
      .child(div().flex_none().text_color(color).child(pct == null ? "--" : `${Math.round(pct)}%`)))
    .child(h_flex().gap(2).children(Array.from({ length: SEGS }, (_, i) =>
      div().flex_1().h(6).rounded(1).bg(i < on ? color : C.cyanTrack))));
}

export class System {
  init(_p, cx) {
    this.s = null;
    this.error = null;
    this.busy = false;
    this.cpu = [];
    this.w = 0;
    cx.timer.every(15000, (cx) => { if (visible()) this.poll(cx); });
    this.poll(cx);
  }

  poll(cx) {
    if (this.busy) return;
    this.busy = true;
    cx.spawn(async (cx) => {
      try {
        const r = await exec("node", [`${appHome()}/mods/glass-cmd/probe.js`], { timeout: 5000 });
        this.s = JSON.parse(r.stdout);
        this.cpu = [...this.cpu, this.s.cpu].slice(-KEEP);
        this.error = null;
      } catch {
        this.error = "Can't read system load (needs node)";
      }
      this.busy = false;
      cx.notify();
    });
  }

  /** CPU over the last 5 minutes, newest on the right, redrawn at each sample. */
  wave() {
    const w = this.w, h = WAVE_H, pts = this.cpu;
    const paint = globalThis.window.paint_path;
    const box = div().id("cmd-wave").relative().w_full().h(h).flex_none().border_b_1().border_color(C.line)
      .on_size_change((size, cx) => { if (Math.abs(size.width - this.w) > 1) { this.w = size.width; cx.notify(); } });
    if (!w || pts.length < 2) return box.child(div().text_size(10.5).text_color(C.muted).min_w(0).truncate().child("sampling…"));
    const step = w / (KEEP - 1);
    const x0 = w - step * (pts.length - 1);
    const y = (v) => h - 2 - (Math.max(0, Math.min(100, v)) / 100) * (h - 4);
    let line = PathBuilder.stroke(1.4).move_to(x0, y(pts[0]));
    let area = PathBuilder.fill().move_to(x0, h).line_to(x0, y(pts[0]));
    pts.forEach((v, i) => { if (i) { line = line.line_to(x0 + step * i, y(v)); area = area.line_to(x0 + step * i, y(v)); } });
    area = area.line_to(w, h).close();
    return box
      .child(paint(area.build(), ink("#22d3ee1f")).absolute().top(0).left(0).w(w).h(h))
      .child(paint(line.build(), C.cyan).absolute().top(0).left(0).w(w).h(h));
  }

  render() {
    const s = this.s;
    return card(v_flex().size_full().px(14).py(12).gap(10)
      .child(h_flex().items_center().gap(8).child(label("SYSTEM")).child(div().flex_1())
        .child(div().text_size(10.5).text_color(C.muted).min_w(0).truncate().child(s ? `CPU · 5 MIN · ${s.cores} CORES` : "")))
      .when(Boolean(this.error), (e) => e.child(div().text_size(12).text_color(C.warn).child(this.error)))
      .when(!this.error, (e) => e
        .child(this.wave())
        .child(bar("CPU", s?.cpu, null))
        .child(bar("MEM", s?.mem, s ? `${gb(s.used)} / ${gb(s.total)} GB` : null))));
  }
}
