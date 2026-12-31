// glass-cmd demo mode: sample spaces, agents and progress instead of your own, for a
// screenshot you can share. Turn it on with "demo": true in the top bar's props
// (role "top"); every other part follows through shared state.
import { agents as liveAgents, spaces as liveSpaces, shared } from "herdr";

export const DEMO = "glass-cmd.demo";
export const isDemo = () => shared(DEMO) === true;

const MIN = 60e3;
const CC = { name: "Claude Code" };

const SPACES = [
  { id: "demo-web", name: "web-app", active: true, branch: "main", folder: "", status: "working" },
  { id: "demo-api", name: "api-server", branch: "feat/auth", folder: "", status: "blocked" },
  { id: "demo-mobile", name: "mobile", branch: "dev", folder: "" },
  { id: "demo-docs", name: "docs", branch: "main", folder: "" },
  { id: "demo-infra", name: "infra", branch: "main", folder: "" },
];
const GIT = {
  "demo-web": { branch: "main", ahead: 0, behind: 0, dirty: 3, folder: "~/code/web-app" },
  "demo-api": { branch: "feat/auth", ahead: 2, behind: 0, dirty: 5, folder: "~/code/api-server" },
  "demo-mobile": { branch: "dev", ahead: 0, behind: 0, dirty: 0, folder: "~/code/mobile" },
  "demo-docs": { branch: "main", ahead: 0, behind: 0, dirty: 0, folder: "~/code/docs" },
  "demo-infra": { branch: "main", ahead: 1, behind: 0, dirty: 0, folder: "~/code/infra" },
};
const MSG = {
  "demo-1": "Refactoring the checkout form",
  "demo-2": "Run the database migration?",
  "demo-5": "Writing the staging bucket config",
};

/** Agents, with times counted from now so the picture never ages. */
function demoAgents() {
  const now = Date.now();
  return [
    { address: "demo-1", space_name: "web-app", tab_name: "1", status: "working", since: now - 4 * MIN, app: "claude-code", program: CC },
    { address: "demo-2", space_name: "api-server", tab_name: "auth", status: "blocked", since: now - 30e3, app: "claude-code", program: CC },
    { address: "demo-5", space_name: "infra", tab_name: "1", status: "working", since: now - 12 * MIN, app: "claude-code", program: CC },
    { address: "demo-3", space_name: "mobile", tab_name: "1", status: "done", since: now - 6 * MIN, app: "codex", program: { name: "Codex" } },
    { address: "demo-4", space_name: "docs", tab_name: "1", status: "idle", since: now - 48 * MIN, app: "claude-code", program: CC },
  ];
}

export const agents = () => (isDemo() ? demoAgents() : liveAgents());
export const spaces = () => (isDemo() ? SPACES : liveSpaces());
export const demoGit = (id) => GIT[id] ?? null;
export const demoGitAll = () => Object.values(GIT);
export const demoMsg = (address) => MSG[address] ?? null;

export function demoLog() {
  const now = Date.now();
  const e = (m, kind, who, addr = null) => ({ t: now - m * MIN, kind, who, addr });
  return [
    e(0.5, "blocked", "api-server / auth"),
    e(3, "quest", "Quest done: Make 5 commits (+40 XP)"),
    e(4, "working", "web-app / 1"),
    e(6, "done", "mobile / 1"),
    e(12, "working", "infra / 1"),
    e(19, "done", "web-app / 1"),
    e(26, "working", "mobile / 1"),
    e(48, "idle", "docs / 1"),
    e(64, "level", "Reached level 7"),
    e(70, "joined", "infra / 1"),
  ];
}

export function demoProgress() {
  const now = Date.now();
  const h = 3600e3;
  return {
    xp: 3400, level: 7, stage: 2, into: 520, need: 1040, next: 10,
    today: { tokens: 482000, lines: 1240, commits: 6, turns: 9, quick: 1 },
    streak: 12, unpushed: 3, five: 38,
    quests: [
      { id: "turns", text: "Finish 3 agent turns", xp: 50, done: true, pct: 1 },
      { id: "quick", text: "Answer 2 waits within 5 min", xp: 80, done: false, pct: 0.5 },
      { id: "push", text: "Push every repo (commit first)", xp: 60, done: false, pct: 0 },
      { id: "commits", text: "Make 5 commits", xp: 40, done: true, pct: 1 },
    ],
    unlocked: { boot: now - 20 * 24 * h, streak5: now - 8 * 24 * h, bird: now - 5 * 24 * h, evolve: now - 4 * 24 * h, k_lines: now - 2 * 24 * h, squad: now - 3 * h },
  };
}

export function demoSession() {
  return { name: "Refactor checkout form", lines_added: 412, lines_removed: 96, duration_ms: 47 * MIN, cost: 3.84, context_pct: 41 };
}

export function demoLimits() {
  const s = Math.floor(Date.now() / 1000);
  return {
    data: { sessions: 3, windows: { five_hour: { used: 38, resets: s + 2 * 3600 + 14 * 60 }, seven_day: { used: 61, resets: s + 3 * 86400 + 5 * 3600 } } },
    burn: { five: { text: "9%/h · lasts to reset" }, week: { text: "≈ 74% at reset" } },
  };
}

/** Thirty sample days for the cost card and ledger, ending today. */
export function demoBook() {
  const cents = [0, 0, 310, 745, 1220, 980, 1510, 0, 120, 860, 1340, 1105, 1790, 640, 0, 0, 930, 1460, 1875, 1240, 1020, 210, 0, 1130, 1690, 2235, 1420, 1985, 560, 842];
  const projects = [["web-app", 0.41], ["api-server", 0.27], ["mobile", 0.17], ["infra", 0.1], ["docs", 0.05]];
  const models = [["claude-opus-5-6", 0.72, 1.1e6], ["claude-sonnet-5-6", 0.25, 2.4e6], ["claude-haiku-5-5", 0.03, 2.1e7]];
  const t = new Date(), days = {};
  cents.forEach((c, i) => {
    if (!c) return;
    const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() - (29 - i));
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const cells = projects.flatMap(([p, a]) => models.map(([m, b, per]) => { const v = (c / 100) * a * b; return [`~/code/${p}`, m, v, 0, Math.round(v * per * 0.02), Math.round(v * per * 0.98), 0, Math.ceil(v * 9)]; }));
    days[key] = { cells, sessions: ["a", "b", "c", "d", "e", "f"] };
  });
  return { days, sessions: {} };
}
