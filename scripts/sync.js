// Copies the layout, its mods and theme from the Herdr home into this repo.
// Edit in Herdr (it reloads on save), then run: node scripts/sync.js
// Files Herdr writes itself (jsconfig.json, *.d.ts) are left out.
// Uses copyFileSync per file: fs.cpSync crashes on some Windows paths.
const fs = require("fs");
const path = require("path");
const os = require("os");

const home = process.env.HERDR_HOME || path.join(os.homedir(), ".config", "herdr-app");
const repo = path.resolve(__dirname, "..");
const skip = (name) => name === "jsconfig.json" || name.endsWith(".d.ts") || name.startsWith(".");

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const name of fs.readdirSync(from)) {
    if (skip(name)) continue;
    const a = path.join(from, name), b = path.join(to, name);
    if (fs.statSync(a).isDirectory()) copyDir(a, b);
    else fs.copyFileSync(a, b);
  }
}

function copyFile(rel) {
  const to = path.join(repo, rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(path.join(home, rel), to);
}

// Start clean so files deleted in Herdr disappear here too.
for (const dir of ["mods/glass-cmd", "mods/agent-inbox", "mods/glass-toast", "mods/cmd-tabs"]) fs.rmSync(path.join(repo, dir), { recursive: true, force: true });
copyDir(path.join(home, "mods/glass-cmd"), path.join(repo, "mods/glass-cmd"));
copyDir(path.join(home, "mods/agent-inbox"), path.join(repo, "mods/agent-inbox"));
copyDir(path.join(home, "mods/glass-toast"), path.join(repo, "mods/glass-toast"));
// The statusline tap only; mods/glass-usage's panel belongs to another layout.
copyFile("mods/glass-usage/tap.js");
copyFile("layouts/glass-cmd.json");
copyFile("layouts/glass-cmd.svg");
copyFile("layouts/glass-cmd-light.json");
copyFile("layouts/glass-cmd-light.svg");
copyFile("themes/glass-cmd.json");
copyFile("themes/glass-cmd-light.json");
console.log(`synced from ${home}`);
