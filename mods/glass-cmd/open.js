// glass-cmd: tab collapsing. The tab strip (standby.js, props.strip) is the tab bar; collapsing
// puts every tab away (tab.settle, they keep running) and the STANDBY panel takes the center.
// A click on a chip there shows that tab again (tab.select brings it back).
import { run, spaces, layout } from "herdr";

const shownSpace = () => spaces().find((s) => s.active);

/** Every tab in the shown space is put away. */
export const standbyNow = () => { const all = shownSpace()?.tabs ?? []; return all.length > 0 && all.every((t) => t.settled); };

/** Put every tab in the shown space away: the STANDBY panel. */
export function collapseAll() {
  for (const t of shownSpace()?.tabs ?? []) if (!t.settled) run("tab.settle", { id: t.id });
}

/** Bring every tab in the shown space back. */
export function expandAll() {
  for (const t of shownSpace()?.tabs ?? []) if (t.settled) run("tab.unsettle", { id: t.id });
}

const findNode = (n, id) => (!n ? null : n.id === id ? n : (n.children ?? []).map((c) => findNode(c, id)).find(Boolean) ?? null);

/** Show and hide the layout's parts: STANDBY when every tab is put away, else the strip, the
 *  SESSION strip and the sheet. Also the sheet's left margin while the sidebar is hidden.
 *  The top bar calls this on each render: it always runs, while a hidden block's mod stops. */
export function syncStandby() {
  const root = layout();
  if (!findNode(root, "standby")) return;
  const standby = standbyNow();
  const want = { standby, sheet: !standby, "standby-strip": !standby, session: !standby,
    "sheet-left-margin": Boolean(findNode(root, "sidebar")?.hidden) };
  for (const [id, on] of Object.entries(want)) {
    const node = findNode(root, id);
    if (node && Boolean(node.hidden) === on) run(on ? "layout.show" : "layout.hide", { id });
  }
}
