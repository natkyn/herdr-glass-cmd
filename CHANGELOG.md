# Changelog

Newest first. How to update: [README](README.md#update).

## 2026-12-31 (4)

- New cost card and ledger: what your Claude Code use would cost at API prices, per day, project and model, with a CSV copy. Off until you press **Turn on**. It goes back as far as Claude Code still has transcripts (about a month), and keeps counting from there.
- New command: `glass-cmd.ledger`. New option: Settings > Look > Cost card.
- The event log is shorter to make room.

## 2026-12-31 (3)

- Fixed: terminal text was unreadable (dark on dark, or light on light) after switching layouts when Settings > Appearance didn't match the layout. If you still see it after updating, Herdr has saved the old theme choice: switch to another layout, delete `~/.config/herdr-app/layouts/.state/glass-cmd.json` (and `glass-cmd-light.json`), and switch back. That also resets the sizes you dragged in that layout.

## 2026-12-31 (2)

- New light version of the layout, `glass-cmd-light`. The dark one looks the same as before.
- New inbox (`mods/agent-inbox`): agents that waited on you or finished while you were away stay listed until you look. `INBOX n` is in the top bar.
- Tabs are now chips on a HUD strip. Collapse them all for the STANDBY radar.
- New commands: `glass-cmd.collapse` and `glass-cmd.expand`.
- Removed `mods/cmd-tabs`. If you have it from the first version, you can delete it unless another layout of yours uses it.

## 2026-12-31 (1)

- First public version.
