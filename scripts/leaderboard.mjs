// Refreshes content/leaderboard/pull-requests.json from GitHub through your own `gh` login,
// then fetches any new avatars. Which repo, since when and who is on the team come from
// content/leaderboard/settings.json; scores are worked out at build time, not stored.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const SETTINGS_FILE = "content/leaderboard/settings.json";
const DATA_FILE = "content/leaderboard/pull-requests.json";
const SCORED_STATES = new Set(["OPEN", "MERGED"]);
const FETCH_LIMIT = "2000";

const settings = JSON.parse(readFileSync(SETTINGS_FILE, "utf8"));
const team = new Set(settings.team);
const listArgs = ["pr", "list", "-R", settings.repo, "--state", "all", "--search", `created:>=${settings.since}`, "--limit", FETCH_LIMIT, "--json", "number,title,author,state"];
const pulls = JSON.parse(execFileSync("gh", listArgs, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })).filter((pull) => !team.has(pull.author.login));

function pullType(title) {
  const word = (/^\s*([a-z]+)/i.exec(title)?.[1] ?? "").toLowerCase();
  if (word.startsWith("feat")) return "feat";
  if (word.startsWith("fix")) return "fix";
  return word;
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
