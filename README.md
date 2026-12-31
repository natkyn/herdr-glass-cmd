# Glass Command

A command-center layout for [Herdr](https://herdr.dev): frosted glass, HUD corner brackets and ring gauges. It shows your Claude Code plan limits, agents and git, and has a small companion with a pomodoro that knows your agents. Tabs show as chips on a HUD strip; collapse them all and the center becomes a STANDBY radar. An inbox keeps agents that waited on you or finished while you were away until you have looked at them. What it looks like and how it behaves is in [RECIPE.md](RECIPE.md).

## Install

1. Copy `layouts/`, `mods/` and `themes/` into your Herdr home (`~/.config/herdr-app`). Keep any file you already have under the same name, and rename this one instead.
2. Check the mods and switch to the layout:
   ```
   herdr-app check mods/glass-cmd
   herdr-app check mods/agent-inbox
   herdr-app check mods/glass-toast
   herdr-app do layout.switch '{"name":"glass-cmd"}'
   ```
   For the light version, use `"glass-cmd-light"` ([preview](preview-light.png)). `ctrl-shift-l` cycles through your layouts, back to your old one too.
3. Connect Claude Code. The quota card says `NOT CONNECTED` and has a button that copies the setting. Paste it into `~/.claude/settings.json`:
   ```json
   "statusLine": { "type": "command", "command": "node \"<herdr home>/mods/glass-usage/tap.js\"" }
   ```
   Already have a statusline? Keep it: add ` -- <your command>` after `tap.js`, and tap.js passes the same input to it and prints its output.

4. Optional: press **Turn on** in the cost card to see what your Claude Code use would cost at API prices, per day, project and model ([the ledger](preview-ledger.png)). It is off until you do, because it reads Claude Code's transcripts (see below). To hide the card: Settings > Look > Cost card.

You need `node` and `git` on PATH.

## Update

Herdr updates itself, but not the mods and layouts you copied in, and nothing tells you about a new version. What changed is in [CHANGELOG.md](CHANGELOG.md); on GitHub, **Watch** shows you new commits and releases.

1. Get the new files: `git pull` in your clone, or download the repo again (`git clone https://github.com/natkyn/herdr-glass-cmd`).
2. From the repo folder, copy them over the old ones.

   macOS, Linux or Git Bash:
   ```
   cp -r layouts mods themes ~/.config/herdr-app/
   ```
   PowerShell:
   ```
   Copy-Item layouts, mods, themes ~\.config\herdr-app\ -Recurse -Force
   ```
3. Herdr reloads on its own. Run `herdr-app check mods/glass-cmd` and `herdr-app check mods/agent-inbox` if something looks off.

This overwrites files of the same name, so save your own edits first (or if you renamed files when installing, copy those by hand). Your level, pomodoro, usage history and inbox live in `~/.config/herdr-app/data/` and stay.

## Sharing a screenshot

Add `"demo": true` to the top bar's props in `layouts/glass-cmd.json` (the node with `"role": "top"`). Every glass-cmd panel then shows sample spaces, agents and progress instead of yours, and nothing is recorded. Remove it to go back. The terminal and tab bar still show your shown space, so open a throwaway space for the picture.

## What it runs and reads

- `git status`, `git config user.email` and `git log` in the folders of your open spaces (every 30–60 s, paused while the window is hidden).
- `node mods/glass-cmd/probe.js` every 15 s for CPU and memory.
- `hc get <terminal>` for agents' status messages, and `~/.claude/sessions/<pid>.json` for the focused session's id. Nothing else in `~/.claude` is read, unless you turn on the cost card.
- **Cost card, only when turned on:** `node mods/glass-cmd/ledger.js` every minute. It reads what is new in `~/.claude/projects` and keeps, per reply, the time, folder, session id, model and token counts. Those files hold your conversations: no text from them is kept or shown. **Turn off** at the bottom of the ledger stops it.
- It writes only under `<herdr home>/data/`: `glass-usage/`, `glass-cmd/` and `agent-inbox/`. No network access, no login data.

## Development

Edit the files in your Herdr home (Herdr reloads on save), then copy them here:

```
node scripts/sync.js
```

## License

MIT (see `LICENSE`), except:

- `mods/glass-toast/` is a modified copy of Herdr's built-in `toast` mod and stays under the Apache License 2.0 (`mods/glass-toast/LICENSE`). The change is described at the top of its `main.js`.
- The fonts in `mods/glass-cmd/fonts/` (Orbitron, Share Tech Mono) are under the SIL Open Font License (the `*-OFL.txt` files beside them).
