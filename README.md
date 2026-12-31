# Glass Command

A command-center layout for [Herdr](https://herdr.dev): frosted glass, HUD corner brackets and ring gauges. It shows your Claude Code plan limits, agents and git, and has a small companion with daily quests and achievements. What it looks like and how it behaves is in [RECIPE.md](RECIPE.md).

## Install

1. Copy `layouts/`, `mods/` and `themes/` into your Herdr home (`~/.config/herdr-app`). Keep any file you already have under the same name, and rename this one instead.
2. Check the mods and switch to the layout:
   ```
   herdr-app check mods/glass-cmd
   herdr-app check mods/cmd-tabs
   herdr-app do layout.switch '{"name":"glass-cmd"}'
   ```
   `ctrl-shift-l` switches back to your old layout.
3. Connect Claude Code. The quota card says `NOT CONNECTED` and has a button that copies the setting. Paste it into `~/.claude/settings.json`:
   ```json
   "statusLine": { "type": "command", "command": "node \"<herdr home>/mods/glass-usage/tap.js\"" }
   ```
   Already have a statusline? Keep it: add ` -- <your command>` after `tap.js`, and tap.js passes the same input to it and prints its output.

You need `node` and `git` on PATH.

## What it runs and reads

- `git status`, `git config user.email` and `git log` in the folders of your open spaces (every 30–60 s, paused while the window is hidden).
- `node mods/glass-cmd/probe.js` every 15 s for CPU and memory.
- `hc get <terminal>` for agents' status messages, and `~/.claude/sessions/<pid>.json` for the focused session's id. Nothing else in `~/.claude` is read.
- It writes only under `<herdr home>/data/glass-usage/` and `<herdr home>/data/glass-cmd/`. No network access, no login data.

## Development

Edit the files in your Herdr home (Herdr reloads on save), then copy them here:

```
node scripts/sync.js
```

## Credits

- Fonts: Orbitron and Share Tech Mono, both under the SIL Open Font License (`mods/glass-cmd/fonts/`).
- `mods/cmd-tabs` is a copy of Herdr's built-in `sheet-tabs` with one option added.
