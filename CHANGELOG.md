# Changelog

Newest first. How to update: [README](README.md#update).

## 2026-12-31 (6)

- Tab chips are narrower, so more fit: only the shown tab and the ones waiting on you have a second line. The program moved to the tooltip.
- The tab strip scrolls to the shown tab by itself.
- Removed the small radar in SPACES // GIT; the one by the tabs stays.

## 2026-12-31 (5)

- New pomodoro card. While a focus runs, finished agents are only counted; the ones waiting on you still alert. The break lists both. Command: `glass-cmd.pomodoro`. The gear on the card sets the lengths and whether the next part starts by itself.
- Removed daily quests and achievements. NOVA and your level stay, with the XP you had.
- New `mods/glass-toast`: copy it too, the layouts use it for notifications.
- The event log is taller, and its heading stays put while the rows scroll.
- Agents that need you come first in UNITS (waiting, done, working, idle), and idle ones take one line.
- Tabs and agents show the conversation's name (the terminal's title), so several Claude Code tabs can be told apart. A name you gave a tab still wins.
- In the event log a finished turn is one row with how long it took.
- Small text in the panels is larger (12 px).
- NOVA's card is slimmer. XP, streak and tokens are in its tooltip.
- Fixed: the `STATE →` note no longer covers a card's time when its status changes.
- Fixed: tooltips were see-through and hard to read.
- Fixed: a long branch name no longer hides the space's name.
- The layouts changed too: copy `layouts/` along with `mods/`.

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
