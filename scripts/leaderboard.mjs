// Refreshes open counts, approved queue, maintainer PRs and live counters in
// content/leaderboard/pull-requests.json from GitHub through your own `gh` login.
// Audited rubric tiers and multipliers on already-scored merged PRs are preserved;
// newly merged community PRs are reported so they can be scored from their diff and patch.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const SETTINGS_FILE = "content/leaderboard/settings.json";
const DATA_FILE = "content/leaderboard/pull-requests.json";
const SEARCH_CAP = 1000;

const settings = JSON.parse(readFileSync(SETTINGS_FILE, "utf8"));
const existing = JSON.parse(readFileSync(DATA_FILE, "utf8"));
const team = new Set(settings.team);
const isPerson = ({ login = "", is_bot = false } = {}) => !is_bot && /^[A-Za-z0-9-]+$/.test(login);

const ghJson = (args) => JSON.parse(execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
const sincePulls = ghJson(["pr", "list", "-R", settings.repo, "--state", "all", "--search", `created:>=${settings.since}`, "--limit", String(SEARCH_CAP), "--json", "number,title,author,state,baseRefName,mergedAt"]);
if (sincePulls.length >= SEARCH_CAP) throw new Error(`GitHub search stopped at ${SEARCH_CAP} pull requests; move "since" in ${SETTINGS_FILE} later`);
const openPulls = ghJson(["pr", "list", "-R", settings.repo, "--state", "open", "--limit", "500", "--json", "number,title,author,reviewDecision"]);

const communitySince = sincePulls.filter((pull) => isPerson(pull.author) && !team.has(pull.author.login));
const communityOpen = openPulls.filter((pull) => isPerson(pull.author) && !team.has(pull.author.login));
const scoredByPr = new Map((existing.pullRequests ?? []).map((pull) => [pull.pr, pull]));

const unscoredMerged = [];
for (const pull of communitySince) {
  if (pull.state === "MERGED" && !scoredByPr.has(pull.number)) unscoredMerged.push(pull);
}

const mergedUsers = new Set((existing.pullRequests ?? []).map((pull) => pull.user));
const openCounts = {};
for (const pull of communityOpen) {
  const user = pull.author.login;
  if (!mergedUsers.has(user)) continue;
  const entry = openCounts[user] ?? { open: 0 };
  entry.open += 1;
  if (pull.reviewDecision === "APPROVED") entry.approved = (entry.approved ?? 0) + 1;
  openCounts[user] = entry;
}

const approvedQueue = communityOpen
  .filter((pull) => pull.reviewDecision === "APPROVED")
  .map((pull) => ({ pr: pull.number, user: pull.author.login, title: pull.title.trim() }))
  .sort((a, b) => b.pr - a.pr);

const updated = {
  ...existing,
  updated: new Date().toISOString().slice(0, 10),
  developers: new Set(communitySince.map((pull) => pull.author.login)).size,
  raised: communitySince.length,
  openTotal: communityOpen.length,
  openCounts,
  approvedQueue,
};
writeFileSync(DATA_FILE, `${JSON.stringify(updated, null, 2)}\n`);
console.log(`${updated.developers} developers, ${updated.raised} pull requests raised, ${updated.openTotal} open, ${approvedQueue.length} approved`);
if (unscoredMerged.length) {
  console.log(`New merged community PRs needing rubric scoring: ${unscoredMerged.map((p) => `#${p.number} (@${p.author.login})`).join(", ")}`);
}
