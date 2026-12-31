# Glass Command

A command-center layout for people who run Claude Code agents in Herdr. It is frosted glass over a faint cyan grid, with HUD corner brackets on every panel. Agents, spaces and git state sit on the left, the terminal in the middle, and Claude plan limits, a pomodoro, system load and an event log on the right. A small original companion, NOVA, levels up as you work. It worries when an agent waits on you and dozes when nothing happens.

![Glass Command](preview.png)

## What you see

The window has 10 px padding and 10 px gaps, `window_blur` on, and `mods/glass-cmd/art/grid.png` as the root background. That image is a 40 px cyan grid at about 6% alpha, with a brighter line and a small + mark every fifth line. The terminal is 30% opaque, so the blur shows through. The UI font is Geist Mono and the terminal font is JetBrains Mono, both 600 weight. Small text in the panels is 12 px (headings: Orbitron 10.5 px). Panel headings use Orbitron and numbers use Share Tech Mono (both OFL, in `mods/glass-cmd/fonts/`).

The palette is: panel `#06101c73`, hairline `#22d3ee38`, accent cyan `#22d3ee`, text `#f4fbff`, muted `#b7d3e0`, warning `#fbbf24`, alert `#fb7a84`, good `#4ade80`. A gauge or bar is cyan below 75%, amber from 75% and red from 90%.

**Light version** (`layouts/glass-cmd-light.json`, theme `glass-cmd-light`, ![light](preview-light.png)): the same layout and panels in ice glass. The root image is `art/grid-light.png`: the same grid in `#0a728c` on `#deecf2` at 88%, opaque enough to stay light over a dark desktop. Panel `#ffffff8c`, hairline `#0a728c47`, accent `#0a728c`, text `#0b2230`, muted `#3d5c6c`, warning `#9a5200`, alert `#c22537`, good `#14743a`.

Every glass panel has four L-shaped cyan corner brackets (12 px, 2 px). The left and center columns themselves have no frame, only a faint `#050c1614` tint, so there is one layer of cards and not cards inside frames.

1. **Top bar** (46 px, full width, draggable). It holds:
   - a breathing dot and `HERDR // CMD` in Orbitron;
   - `SPACE` and the shown space's name;
   - `AGENTS` with `● n RUN` (cyan), `○ n IDLE` and `▲ n WAIT` (red when above zero);
   - `INBOX n`: the agent-inbox's unread count (red frame when one of them waits on you, cyan when only finishes); a click opens the inbox as a popup under it, right edges lined up;
   - when an agent waits on you, a red `▲ ALERT  <space> needs you · 3m →` pill whose border flashes;
   - while a pomodoro is on, `FOCUS 18m` or `BREAK 4m` (a click starts or pauses it);
   - an HH:MM clock;
   - the window buttons (minimize, maximize, close) when the OS needs them.
2. **Left column** (280 px):
   - Herdr's search bar.
   - **Companion** (a slim card, 92 px): NOVA's hexagonal core (four looks, one per stage), floating up and down, with a flickering thruster and a glowing eye; beside it the name, `Lv.n`, the mood, an XP bar and what NOVA says. The tooltip has the stage, XP, tokens fed today, the streak and the next evolution.
   - **SPACES // GIT** (a glass card, as tall as up to six rows): one row per space with its name and its branch (cut at 84 px, so the name stays readable; the tooltip has it whole), `↑n` commits to push (amber) and `●n` uncommitted files (cyan).
   - **UNITS** (a glass card, the rest of the column): one card per agent with the space, a status word, what it is doing now, the conversation's name (else the program and the tab) and `T+` time. The ones that need you come first: waiting (the longest first), done, working, idle. An idle agent is one line: the space and `Idle 1h 12m`; when another agent works in the same space, the conversation's name or the tab too.
   - A faint cyan scan line sweeps the companion, spaces and units, up and down, every 12 s.
3. **Center:**
   - The **tab strip** (64 px, draggable), in place of a tab bar: a small turning radar, `TABS` with `n open · n running`, then every tab as a chip (a status dot, the name — the one you gave the tab, else the terminal's title, which for Claude Code is the conversation's name, else the program ). The shown tab's chip is lit and has `▴`; it and the ones waiting on you (a red flashing frame) have a second line, `state · how long`. The tooltip has the program and the state of every tab. At the right: `+` (new tab), Files, Changes and `⇈` (collapse all); a sidebar button while the sidebar is hidden.
   - A 34 px **SESSION** strip for the focused pane's Claude Code session: lines added and removed, `TIME`, `API $` (cost at API prices) and a `CTX` bar.
   - The active tab's panes, with the Files and Changes side panel.
   - **STANDBY** (when every tab in the space is collapsed), in place of the strips and the panes:
     - the tabs as chips across the top, a red flashing frame on one that waits on you;
     - `+` (new tab) and `Expand all` at the top right;
     - in the middle a radar: a tick dial with 000/090/180/270, two segmented rings, and a sweep that turns every 4 s. Each tab is a dot placed by its state (working cyan, waiting red with a ping, done green, idle grey), labelled `name · RUN | WAIT 2m | DONE | IDLE`; the hexagon in the middle shows the count;
     - on the left `PLAN LIMITS` (5H and WEEK as ten-segment bars) and `UNITS` (running, waiting on you, done, idle); on the right `EVENT STREAM` (the last six events, fading) and `LINK` (statusline, agents);
     - at the bottom `◢ STANDBY ◤`, `n tabs collapsed · n need you · n running` and `Click a tab to open it`.
4. **Right column** (310 px), top to bottom:
   - **CLAUDE // QUOTA** (246 px): two 96 px ring gauges, 5H and WEEK, each with a dashed outer ring and `↻ time to reset`. Below them, `5H BURN` (%/h and whether it lasts to the reset) and `WEEK FORECAST` (≈ % at reset).
   - **COST // API VALUE** (118 px): `TODAY` with the amount in Orbitron, seven small bars (today's bright), then `7 DAYS $…` and `TOP <project>`. `LEDGER ›` at the right of the heading; the whole card is a button. Until it is turned on: `OFF`, one sentence on what it reads, and `Turn on`.
   - **POMODORO** (120 px, up to 164 px in a break): the time left in Orbitron, `FOCUS | BREAK | LONG BREAK | PAUSED`, `Start`/`Pause`/`Resume`, `↺` (start this part over) and `»` (skip), a progress bar, one dot per focus until the long break, `n today` and a gear that opens the settings in the card's place. While a focus runs the last line counts `n finished · n waiting on you`; in a break it lists those agents (three at most, then `+n`), and a click goes there.
   - **SYSTEM** (162 px): a CPU line for the last 5 minutes, then 20-segment bars for CPU and MEM (with `used / total GB`).
   - **EVENT LOG** (the rest; the heading stays put and the rows scroll): `HH:MM  space / tab  started | waiting on you | finished · 3m | stopped | joined | left`. A finished turn is one row with how long it took: the `started` before it folds in (`foldTurns` in `log.js`). Level-ups and finished focuses show in green with a ★.
5. **Ledger** (a dialog, 72% × 78% of the window, from the cost card, ![ledger](preview-ledger.png)), top to bottom:
   - `COST // LEDGER`, the ranges `7D` `30D` `ALL`, `COPY CSV` and `✕`;
   - four tiles: `TODAY` (sessions), `LAST 7 DAYS`, `LAST 30 DAYS` (active days), `PER ACTIVE DAY` (the highest day);
   - `PER DAY`: one bar per day with two or three money lines, today's bar bright; per week when the range is over 62 days;
   - `BY PROJECT` (name, bar, API value, share) and `BY MODEL` (tokens, API value, share);
   - a footer: that it is not a bill, `Covers n%`, the price list's month, `Turn off`.
6. **Boot box** (floating, top center): shown when the layout opens. Seven lines appear 280 ms apart:
   - `HERDR // CMD  BOOT SEQUENCE`
   - `CORE`, `QUOTA LINK`, `AGENT BUS`, `GIT SCAN` and `COMPANION`, each with a dashed leader to its value. The values come from the live state, such as `6 UNITS ONLINE`. `NOT CONNECTED` shows in amber.
   - `ALL SYSTEMS NOMINAL` (green)

   The box hides 0.9 s after the last line. The panels then fade in from left to right, from 2.3 s to 3.2 s after start.

## How it behaves

- **Agent status:**
  - Working is cyan with a pulsing dot: RUNNING, `Now: <its status message>` (or `Working…` before it reports one).
  - Blocked is red: WAITING, `Needs you: <message>`. The card border flashes, and the top bar shows the alert.
  - Done is green: DONE, `Done. Take a look`.
  - Idle is muted: `Idle 1h 12m`.

  A card whose status just changed lights up (bright frame) and fades over about 1.5 s.
- **Tabs:** a chip click shows that tab; a right-click opens Herdr's tab menu (rename, close, …); a double-click renames. Many tabs scroll sideways; the strip scrolls to the shown one by itself.
- **Collapsing:** `▴` on the lit chip, `⇈`, or the command `glass-cmd.collapse` puts every tab away (Herdr's `tab.settle`: they keep running, and Herdr keeps it across restarts). STANDBY then replaces the center. A chip click there shows that tab (`tab.select` brings it back) and the strip returns; the other tabs stay put away until you click them. `Expand all` or `glass-cmd.expand` brings every tab back.
  - A tab whose agent waits on you is brought back by Herdr, which leaves STANDBY.
  - Only the radar sweep moves (the rings are drawn but still): with every part moving, Herdr used about 27% of one core against 13–15% normally; sweep only about 21%; fully still about 18%.
  - Narrow: below 960 px STANDBY drops the side columns; below 420 px the chips stack as slim rows, the radar loses its labels and then hides, and the bottom lines shorten. The strip drops the Files/Changes words when room is short.
- **Narrow columns** (if someone sets other widths): below 230 px space rows drop the branch; on the folded rail (under 150 px) the companion is a small core with its mood dot, and spaces and units are dots. In the right column the rings shrink to as small as 56 px; header notes truncate instead of overlapping.
- **Demo mode:** with `"demo": true` in the top bar's props (`role: "top"`), every glass-cmd part shows sample data instead of yours: five spaces (web-app, api-server, mobile, docs, infra), five agents (two working, one waiting, one done, one idle), a sample session, limits, event log and progress (Lv.7, a focus running); the first three tab chips show working, waiting and done. The tracker records nothing while it is on. `preview.png` was taken this way.
- **Clicks:**
  - A unit card, an event log row or the alert pill → `agent.focus`.
  - A space row → `space.select`.
  - `+` → `space.new`.
  - The quota card's copy button copies the statusLine setting.
- **Hovers:** tooltips on rings (the exact reset time), spaces (folder, branch, ahead, behind, dirty), units, the pomodoro's buttons and the cost.
- **Cost card and ledger:**
  - Off until `Turn on` is pressed (`data/glass-cmd/ledger/on`). `Turn off` stops the reading and keeps what was added up.
  - The value is what the same tokens cost at Anthropic's API prices (`prices.json`: input, output, cache reads, 5-minute and 1-hour cache writes, fast mode, US-only, Haiku 5.5's long-prompt card, web searches), worked out once per reply. A model without a price counts its tokens and shows `no price`.
  - A project is the repo around the reply's folder, else the folder. Projects with the same folder name share a row; its tooltip lists the folders.
  - A click on a bar limits the two tables and the CSV to it; a second click clears it. A bar's tooltip has its five dearest projects.
  - `Covers n%` compares recent sessions with Claude Code's own cost (from the statusline). It is under 100% because some background requests are not in the transcripts.
  - Settings > Look > Cost card hides the card. The command `glass-cmd.ledger` opens the ledger.
- **Companion mood**, the first one that applies:

  | Mood | When | Eye |
  | --- | --- | --- |
  | WORRIED | an agent has waited over 1 min | amber, with a `!` |
  | TIRED | 5h quota at 80% or more | half-closed, muted |
  | HAPPY | a level or a finished focus in the last 10 min | green, with `♪` |
  | FOCUSED | agents working | cyan |
  | SLEEPY | before 6 AM, or nothing for 30 min | a slit, with `z` |
  | CALM | none of the above | cyan |

  Each mood has its own line in the bubble.
- **XP:**
  - Each day earns min(300, tokens ÷ 1,000), + (lines changed ÷ 10), + 10 per commit, + 5 per finished turn. (Days from before the quests were removed keep what those earned.)
  - Reaching level L takes 80·(L−1)² XP in total.
  - The stages start at levels 1, 5, 10 and 20.
- **Pomodoro:**
  - 25 min focus, 5 min break, 15 min after every fourth focus. The gear changes them with `−` / `+`: focus 5–120 min, break 1–30, long break 5–60, after 2–8 focuses. A part already started keeps its length. `Defaults` goes back to the layout's lengths, which are `"pomodoro": {"focus": 50, "break": 10, "long": 20, "every": 3}` in the top bar's props (any of them).
  - Each part waits for you to start it, unless `Start the next part by itself` is on (it still waits when Herdr was closed as the part ended). When one is over: a notification, Herdr's "done" sound, and the next part ready. A skipped focus doesn't count; the counts start over each day.
  - During a focus, `<agent> finished` notifications are dropped (`mods/glass-toast`, the layout's `"toast"`) and only counted on the card. Agents waiting on you notify and alert as always. Herdr plays its own sounds, which a layout can't hold back.
  - "Finished" means Herdr's `done`: finished and not looked at yet.
  - The state and your settings are in `data/glass-cmd/pomodoro.json`, so a reload or a restart goes on counting. The clock runs in the top bar: in another layout nothing notifies until you come back.
  - The command `glass-cmd.pomodoro` starts or pauses it.
- **Polling** (paused while the window is hidden):

  | What | How often |
  | --- | --- |
  | git status | every 30 s |
  | commits | every 60 s |
  | plan limits | every 10 s |
  | agents' status messages | every 5 s |
  | system load | every 15 s |
  | transcripts, when the cost card is on | every 60 s |

## Built from

- **Layout `layouts/glass-cmd.json`:**
  - `root` column: `cmd-top` (46) and `body`.
  - `body` row:
    - `sidebar` (280, background `#050c1614`, no border, gap 8): sheet-side `top` and `foot` on strips of the card color `#06101c73` with radius 6 (so they stay readable over a bright desktop). The top strip is 57 px: the stock search row keeps 11 px above itself, so an 11 px empty row below centers it, and `glass-cmd {role:"left", name:"NOVA"}` between them.
    - `work` (background `#050c1614`, no border): `standby-strip` = `glass-cmd {role:"standby", strip:true}` (64, padding 6 8, `window_drag`), `session` = `glass-cmd {role:"session"}` (34), and `work-body`: the stock sheet (the active tab's panes and the files/changes panel) followed by `standby` = `glass-cmd {role:"standby"}` (hidden, background `#06101c59`, radius 6).
    - `right` (310): `quota`, `cost`, and `feed` = `glass-cmd {role:"feed"}` (min 96): the pomodoro, system and the log in one block, so the log takes what the others leave.
  - `floating`: `glass-cmd {role:"boot"}` at top center.
  - Theme `themes/glass-cmd.json`.
- **Layout `layouts/glass-cmd-light.json`:** built from the dark one by `scripts/make-light.js` (same tree; other `theme`, `colors`, root image and hex node backgrounds). Change the dark layout, then run the script; don't edit the light file.
- **Mod `glass-cmd`** (`place: none`). It is one View, and `props.role` picks the part:

  | Role | File | Shows |
  | --- | --- | --- |
  | `top` | `main.js` | the top bar |
  | `quota` | `main.js` | the plan limits |
  | `edge` | `main.js` | corner brackets for a frame (not used by this layout) |
  | `left` | `fx.js` | companion, spaces and units, plus the scan line |
  | `session` | `session.js` | the SESSION strip |
  | `companion` | `progress.js` | the companion |
  | `pomodoro` | `pomo.js` | the pomodoro |
  | `system` | `system.js` | system load |
  | `log` | `log.js` | the event log |
  | `feed` | `fx.js` | the pomodoro, system and the event log, stacked |
  | `cost`, `ledger` | `cost.js` | the cost card and its dialog |
  | `boot` | `fx.js` | the boot box |
  | `standby` | `standby.js` | the STANDBY panel; with `strip: true` the tab strip |

  - The other roles fade in through `fx.js` `Fade` (opacity transition, `cx.timer.after`).
  - `demo.js` wraps `agents()` and `spaces()` and holds the sample data; the other files read agents and spaces through it, so demo mode switches everything at once.
  - `kit.js` holds both palettes. Every copy calls `setSkin()` first in `render`: a dark `theme().foreground` means the light palette. All copies together read the theme at most twice a second: reading it on every render cost about 3% of a core. `C.<name>` reads the current palette, `ink("#22d3ee1f")` turns a dark-palette literal into its light counterpart with the same alpha, and `live(() => ({…}))` wraps color tables kept at module level.
  - `ledger.js` (plain Node) reads `<Claude folder>/projects/**/*.jsonl` from where it stopped last time, whole lines only, and adds up `usage` per day, project and model. It counts a message id once (a reply is written once per content block, and a forked session repeats old ones) and takes the last line's numbers. It writes `ledger.json` (the totals) and `state.json` (positions and counted ids), and prints only counts. About 5 s for 2.5 GB the first time, under a second after.
  - `open.js` collapses and expands the shown space's tabs and has `syncStandby()`, which the top bar calls on every render to show and hide `session`, `sheet`, `standby`, `standby-strip` and `sheet-left-margin` (`layout.show`/`layout.hide`, only when a node is wrong). The top bar also takes the commands `glass-cmd.collapse`, `glass-cmd.expand`, `glass-cmd.ledger` and `glass-cmd.pomodoro`.
  - `inbox.js` is an exact copy of `mods/agent-inbox/inbox.js` (a mod may not import from another mod's folder). The top bar calls its `track()` on each render and every 5 s, so the inbox is kept even when its panel is not on screen.
  - `track.js` is the one progress tracker. It lives in the top bar, watches `agents()` on each render and polls git and the token ledger. It saves `data/glass-cmd/progress.json` and publishes `shared("glass-cmd.progress")` and `shared("glass-cmd.log")` for the other parts.
  - Drawing: rings and the CPU line use `window.paint_path` with `PathBuilder`. The companion is `art/core-1..4.svg` and `flame.svg` (single color, tinted), with `div` layers for the halo, eye and antenna. The tab strip's radar is `art/radar.svg`, plus `art/sweep.svg` with `.spin(4000)`. STANDBY's radar is `art/standby-dial.svg`, `standby-ring1.svg`, `standby-ring2.svg`, `standby-sweep.svg` (520 px viewBox, tinted, the sweep at `#22d3ee99` with `.spin(4000)`) and `hex.svg`; the strip's buttons use `art/collapse-all.svg` and `art/expand-all.svg`.
  - Animation is native only: `.loop("opacity" | "top")`, `.transition("opacity")` and `.spin`.
  - `herdr` calls: `agents`, `spaces`, `panes`, `focused`, `props`, `layout`, `openOverlay` (the new-tab and tab menus), `shared`/`setShared`, `run` (`agent.focus`, `space.select`, `space.new`, `tab.select`/`settle`/`unsettle`/`rename`, `layout.show`/`hide`/`select`, window commands), `exec`, `hc` (`get <terminal> --json` for status messages and the foreground pid), `readTextFile`, `appHome`, `home` and `window`.
  - Programs it runs: `git` (`status --porcelain=v2 --branch`, `config user.email`, `log --all --since=<midnight> --author=<email>`) `node mods/glass-cmd/ledger.js <data folder>` (only with the cost card on) and `node mods/glass-cmd/probe.js` (CPU over 0.5 s, memory, as JSON).
  - Files outside its folder:
    - It reads `~/.claude/sessions/<pid>.json` for the session id only (never the other files there), and, only with the cost card on, `~/.claude/projects/**/*.jsonl` for times, folders, ids, models and token counts (never keeping text).
    - It reads and writes under `<herdr home>/data/glass-usage/` and `<herdr home>/data/glass-cmd/`.
- **Mod `agent-inbox`** (`place: none`; in other layouts it is pinned over the title bar; colors from `theme()`; its own repo is herdr-agent-inbox): agents that need a look, in one list that remembers.
  - An item comes in **unread** when an agent starts waiting on you (`blocked`) or finishes while you are away (`done`). A wait clears itself once the agent moves on (you answered). A finish stays unread until you open it from the inbox or mark it read, even after Herdr turns `done` into `idle` because you looked; the footer toggle `Auto-read when seen` changes that.
  - Each row: a status dot (red and pulsing for a wait, green for a finish, accent for one you marked), the pane name or title, how long ago, `Waiting on you | Finished | Marked to look at · <space> / <tab>`, and buttons `Read`, `15m`, `1h` (snooze: it comes back unread), `Unread` and `✕`. A click on the row goes to the agent (`space.select`, `tab.select`, `pane.focus`) and marks it read. A closed agent's row says `Closed`.
  - Tabs `Unread n` (waits first, then newest), `Snoozed n` and `Read` (the last 30), and `Read all`.
  - `props.compact`: an `INBOX n` button. In other layouts the list's `Pin to title bar` adds it as a floating block over the tab bar (in a `<name>-inbox` copy of Herdr's own layouts). This layout doesn't need it: the top bar has its own button.
  - Commands, in the palette as `Inbox: …` and for `keys.json`: `agent-inbox.next` (go to the top unread agent), `agent-inbox.mark` (put the focused pane's agent in the inbox as unread: "look at it later"), `agent-inbox.read-all`.
  - State: `shared("agent-inbox.state")` for every copy, saved to `<herdr home>/data/agent-inbox/inbox.json`; the unread count is `shared("agent-inbox.unread")` and the app badge (`setBadge`, macOS only).
- **Mod `glass-toast`** (`place: none`): a copy of Herdr's `toast` that closes `<program> finished` at once while a focus runs. The layouts name it as `"toast"`.
- **`mods/glass-usage/tap.js`:** the Claude Code statusline (plain Node, not a Herdr mod). After each reply it:
  - saves the session's totals to `data/glass-usage/sessions/<id>.json`;
  - appends rising plan limits to `history.jsonl`;
  - appends each reply's tokens and lines to `daily/<date>.jsonl`. A session's first report only sets the baseline.

  It prints `model · 5h x% · wk y%`. With `-- <command>` it runs an existing statusline on the same JSON and prints that instead.

## Watch out

- Claude Code must use `tap.js` as its statusline, or there are no limits, session strip, tokens or burn rate. Until it reports, the quota card says `NOT CONNECTED` and offers a copy button. The setting is `"statusLine": {"type": "command", "command": "node \"<herdr home>/mods/glass-usage/tap.js\""}` in `~/.claude/settings.json`. It needs `node` on PATH, as does the system panel.
- Plan limits only exist for subscription logins. With an API key the rings stay `--`.
- `.loop` swings there and back, and a negative `from` keeps it from moving at all. The scan line therefore runs 0 → height−30 and back.
- Save the tracker's state within a second: saving a mod file reloads it, and counts kept only in memory are lost. Never start a tracker from a role that can show twice.
- Commits count only with a `git config user.email` in that repo, and only in folders of open spaces. Hashes are de-duplicated per day.
- The Session strip finds the session through the focused terminal's foreground pid. It shows nothing for other agents.
- A hidden block's mod stops running. So STANDBY's blocks are shown and hidden by the top bar, which is always on screen (a block cannot hide itself and come back). A command sent to a hidden mod (`glass-cmd.<command>`) is not received either.
- A mod may not import from another mod's folder (`../agent-inbox/inbox.js` fails the check), and a hidden block's copy never starts. So the inbox is tracked from glass-cmd's top bar through its own copy of `inbox.js`: change `mods/agent-inbox/inbox.js`, then copy it over.
- The transcripts hold whole conversations. `ledger.js` must never write, print or log anything from them but the fields above. Claude Code deletes them after about a month: the ledger keeps the days, so never rebuild `ledger.json` from scratch.
- Never keep a color from `C` at module level: module code runs once and is shared by both layouts, so it would keep the first palette. Use `live()`.
- Name the layout's theme for both appearances (`"theme": { "light": "glass-cmd", "dark": "glass-cmd" }`, the light layout likewise). With a single name, once someone changes Appearance in Settings Herdr saves a pair for the layout and fills the other half with its own theme (`paper` or `ink`): the terminal then gets dark text on dark glass. A pair saved earlier in `layouts/.state/<layout>.json` still wins over the file.
- Herdr draws tooltips on the theme's `surface`. Keep that color opaque in the layout's `colors`: a see-through one lets the text below show through the tip.
- `window_blur` turns off `corners`. Keep `sheet-left-margin` in the tree: `syncStandby()` shows it while the sidebar is hidden.

## Done when

- `herdr-app check mods/glass-cmd` and `herdr-app check mods/agent-inbox` pass, and `herdr-app status` shows no errors after `layout.switch {"name":"glass-cmd"}`.
- Opening the layout shows the boot box, with seven lines then hidden, and the panels fade in.
- With no statusline set, the quota card shows `NOT CONNECTED`. After pasting the copied setting and one Claude Code reply, the rings show the 5H and WEEK percentages that Claude Code's `/usage` shows.
- The SESSION strip shows the focused Claude Code session's lines, time, cost and CTX, and follows focus within 5 s.
- `layout.switch {"name":"glass-cmd-light"}` shows the light version, with no light text left on light glass in the panels, STANDBY, the alert and the inbox; switching back shows the dark one unchanged.
- With the cost card on, `Covers` in the ledger is 90% or more, and running `ledger.js` twice in a row adds nothing the second time.
- The tab strip lists every tab and switches on click; `⇈` shows STANDBY with a chip and a radar dot per tab; a chip there shows that tab with the strip back, and `Expand all` restores every tab.
- An agent waiting on you turns its unit card red, puts `▲ ALERT` in the top bar and makes NOVA WORRIED after a minute. Clicking the alert focuses that agent.
- When an agent finishes a turn, the event log adds `finished`.
- A focus that ends notifies, adds `★ Focus done` to the log and gets the break ready. While it runs, a finished agent shows no notification and one waiting on you does.
- An agent that waits or finishes while you are elsewhere raises `INBOX n`; it stays after you glance at its pane, a click on its row goes there and clears it, and a wait you answer clears on its own.
- The space rows' `↑`/`●` counts match `git status` in each space's terminal folder.
- The CPU line gains a point every 15 s.
