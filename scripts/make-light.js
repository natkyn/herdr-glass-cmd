// Builds layouts/glass-cmd-light.json (and its preview drawing) in the Herdr home from the dark
// layout: same tree and blocks, light look. Run it after changing layouts/glass-cmd.json, then sync.js.
const fs = require("fs");
const path = require("path");
const os = require("os");

const home = process.env.HERDR_HOME || path.join(os.homedir(), ".config", "herdr-app");
const at = (f) => path.join(home, "layouts", f);

const COLORS = {
  background: "#f7fbfdb3", border: "#0a728c4d", canvas: "#00000000", chrome: "#ffffff59",
  dim: "#547181", foreground: "#0b2230", hover: "#0a728c1a", input: "#0a728c66", muted: "#3d5c6c",
  popover: "#f8fcfdf7", raised: "#ffffffb3", selected: "#0a728c26", surface: "#ffffff66",
};
// Node backgrounds written as hex in the dark layout.
const NODE = { "#06101c73": "#ffffff8c", "#050c1614": "#ffffff29", "#06101c59": "#ffffff73" };

const L = JSON.parse(fs.readFileSync(at("glass-cmd.json"), "utf8"));
const walk = (n) => {
  if (typeof n.background === "string" && n.background.startsWith("#")) {
    if (!NODE[n.background]) throw new Error(`no light color for ${n.background} on ${n.id}`);
    n.background = NODE[n.background];
  }
  (n.children ?? []).forEach(walk);
};
L.children.forEach(walk);
Object.assign(L, {
  title: "Glass Command Light", preview: "layouts/glass-cmd-light.svg", theme: { light: "glass-cmd-light", dark: "glass-cmd-light" },
  colors: COLORS, background: { image: "mods/glass-cmd/art/grid-light.png", fit: "cover" },
});
fs.writeFileSync(at("glass-cmd-light.json"), JSON.stringify(L, null, 2) + "\n");

const INK = { "#123049": "#f4fafc", "#070f1b": "#cfe3ea", "#22d3ee": "#0a728c", "#06101c": "#ffffff", "#e6f6ff": "#0b2230", "#9cc0d0": "#3d5c6c", "#fbbf24": "#9a5200", "#4ade80": "#14743a", "#fb7a84": "#c22537" };
const svg = fs.readFileSync(at("glass-cmd.svg"), "utf8").replace(/#[0-9a-f]{6}/g, (h) => INK[h] ?? h);
fs.writeFileSync(at("glass-cmd-light.svg"), svg);
console.log("wrote layouts/glass-cmd-light.json and .svg");
