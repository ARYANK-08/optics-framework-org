// Refreshes content/leaderboard/pull-requests.json from GitHub through your own `gh` login,
// then fetches any new avatars. Which repo, since when and who is on the team come from
// content/leaderboard/settings.json; scores are worked out at build time, not stored.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const SETTINGS_FILE = "content/leaderboard/settings.json";
const DATA_FILE = "content/leaderboard/pull-requests.json";
const SCORED_STATES = new Set(["OPEN", "MERGED"]);
// GitHub search returns at most this many results, so a fuller answer would be cut short without warning.
const SEARCH_CAP = 1000;
// Conventional-commit prefixes that mean the same type as a scored one.
const TYPE_ALIASES = { feature: "feat", fixes: "fix", bugfix: "fix", tests: "test", performance: "perf" };

const settings = JSON.parse(readFileSync(SETTINGS_FILE, "utf8"));
const team = new Set(settings.team);
const listArgs = ["pr", "list", "-R", settings.repo, "--state", "all", "--search", `created:>=${settings.since}`, "--limit", String(SEARCH_CAP), "--json", "number,title,author,state"];
const found = JSON.parse(execFileSync("gh", listArgs, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
if (found.length >= SEARCH_CAP) throw new Error(`GitHub search stopped at ${SEARCH_CAP} pull requests; move "since" in ${SETTINGS_FILE} later or fetch in date windows`);
const isPerson = (author) => Boolean(author?.login) && !author.is_bot && !author.login.includes("/");
const pulls = found.filter((pull) => isPerson(pull.author) && !team.has(pull.author.login));

// "fix(cli): …" and "feat!: …" give their prefix; a title with no prefix is "other".
function pullType(title) {
  const prefix = /^\s*([a-z]+)(?:\([^)]*\))?!?:/i.exec(title)?.[1]?.toLowerCase();
  if (!prefix) return "other";
  return TYPE_ALIASES[prefix] ?? prefix;
}

const pullRequests = pulls
  .filter((pull) => SCORED_STATES.has(pull.state))
  .map((pull) => ({ user: pull.author.login, pr: pull.number, title: pull.title.trim(), status: pull.state.toLowerCase(), type: pullType(pull.title) }))
  .sort((a, b) => a.pr - b.pr);

const data = {
  updated: new Date().toISOString().slice(0, 10),
  developers: new Set(pulls.map((pull) => pull.author.login)).size,
  raised: pulls.length,
  pullRequests,
};
writeFileSync(DATA_FILE, `${JSON.stringify(data, null, 2)}\n`);
console.log(`${data.developers} developers, ${data.raised} pull requests raised, ${pullRequests.length} open or merged`);
await import("./avatars.mjs");
