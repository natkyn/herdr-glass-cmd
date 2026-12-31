# Glass Command

A command-center layout for [Herdr](https://herdr.dev): frosted glass, HUD corner brackets and ring gauges. It shows your Claude Code plan limits, agents and git, and has a small companion with daily quests and achievements. Tabs show as chips on a HUD strip; collapse them all and the center becomes a STANDBY radar. An inbox keeps agents that waited on you or finished while you were away until you have looked at them. What it looks like and how it behaves is in [RECIPE.md](RECIPE.md).

## Install

1. Copy `layouts/`, `mods/` and `themes/` into your Herdr home (`~/.config/herdr-app`). Keep any file you already have under the same name, and rename this one instead.
2. Check the mods and switch to the layout:
   ```
   herdr-app check mods/glass-cmd
   herdr-app check mods/agent-inbox
   herdr-app do layout.switch '{"name":"glass-cmd"}'
   ```
   For the light version, use `"glass-cmd-light"` ([preview](preview-light.png)). `ctrl-shift-l` cycles through your layouts, back to your old one too.
3. Connect Claude Code. The quota card says `NOT CONNECTED` and has a button that copies the setting. Paste it into `~/.claude/settings.json`:
   ```json
   "statusLine": { "type": "command", "command": "node \"<herdr home>/mods/glass-usage/tap.js\"" }
   ```
   Already have a statusline? Keep it: add ` -- <your command>` after `tap.js`, and tap.js passes the same input to it and prints its output.

You need `node` and `git` on PATH.

## Sharing a screenshot

Add `"demo": true` to the top bar's props in `layouts/glass-cmd.json` (the node with `"role": "top"`). Every glass-cmd panel then shows sample spaces, agents and progress instead of yours, and nothing is recorded. Remove it to go back. The terminal and tab bar still show your shown space, so open a throwaway space for the picture.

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

## License

MIT (see `LICENSE`), except:

- The fonts in `mods/glass-cmd/fonts/` (Orbitron, Share Tech Mono) are under the SIL Open Font License (the `*-OFL.txt` files beside them).
