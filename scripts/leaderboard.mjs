// Refreshes objective GitHub PR data in content/leaderboard/pull-requests.json via `gh`.
// Keeps AI rubric judgments separate in content/leaderboard/reviews.json and flags any
// newly merged or head-changed community PRs that need scoring.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const SETTINGS_FILE = "content/leaderboard/settings.json";
const DATA_FILE = "content/leaderboard/pull-requests.json";
const REVIEWS_FILE = "content/leaderboard/reviews.json";
const SEARCH_CAP = 1000;
const BOT_NAME = /dependabot|renovate|\[bot\]/i;

const ghJson = (args) => JSON.parse(execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
export const isPerson = ({ login = "", is_bot = false } = {}) => !is_bot && !BOT_NAME.test(login) && /^[A-Za-z0-9-]+$/.test(login);

export function formatWindow(sinceIso, updatedIso) {
  const start = new Date(sinceIso);
  const end = new Date(`${updatedIso}T00:00:00Z`);
  const month = (d) => d.toLocaleString("en-GB", { month: "short", timeZone: "UTC" });
  if (start.getUTCFullYear() === end.getUTCFullYear() && start.getUTCMonth() === end.getUTCMonth()) {
    return `${start.getUTCDate()}\u2013${end.getUTCDate()} ${month(end)} ${end.getUTCFullYear()}`;
  }
  return `${start.getUTCDate()} ${month(start)} ${start.getUTCFullYear()}\u2013${end.getUTCDate()} ${month(end)} ${end.getUTCFullYear()}`;
}

function indexLandedBranches(mergedPulls) {
  const landed = new Map();
  for (const pull of mergedPulls) {
    if (pull.baseRefName !== "main" || !pull.headRefName) continue;
    const prev = landed.get(pull.headRefName);
    if (!prev || pull.mergedAt > prev.mergedAt) landed.set(pull.headRefName, { number: pull.number, mergedAt: pull.mergedAt });
  }
  return landed;
}

export function toMergedRecord(pull, openByHead, landedByHead = new Map()) {
  const onBranch = pull.baseRefName !== "main";
  const parent = onBranch ? landedByHead.get(pull.baseRefName) : undefined;
  const landedIn = parent && parent.mergedAt >= pull.mergedAt ? parent.number : undefined;
  const stagedIn = onBranch && !landedIn ? openByHead.get(pull.baseRefName) : undefined;
  const record = {
    user: pull.author.login,
    pr: pull.number,
    title: pull.title.trim(),
    baseRefName: pull.baseRefName,
    mergedAt: pull.mergedAt.slice(0, 10),
    headSha: pull.headRefOid,
  };
  if (landedIn) record.landedIn = landedIn;
  if (stagedIn) record.stagedIn = stagedIn;
  return record;
}

export function groupMaintainers(pulls, teamOrder, openByHead, landedByHead = new Map()) {
  const byUser = new Map(teamOrder.map((user) => [user, []]));
  for (const pull of pulls) {
    const bucket = byUser.get(pull.author.login);
    if (!bucket) continue;
    const { user: _u, headSha: _h, ...rest } = toMergedRecord(pull, openByHead, landedByHead);
    bucket.push(rest);
  }
  return teamOrder
    .map((user) => ({ user, pulls: byUser.get(user).sort((a, b) => b.pr - a.pr) }))
    .filter((member) => member.pulls.length > 0);
}

export function countOpenByUser(openPulls, mergedUsers) {
  const counts = {};
  for (const pull of openPulls) {
    const user = pull.author.login;
    if (!mergedUsers.has(user)) continue;
    counts[user] = (counts[user] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
}

export function findUnjudged(pullRequests, reviews) {
  const byPr = new Map(reviews.map((review) => [review.number, review]));
  return pullRequests.filter((pull) => {
    const review = byPr.get(pull.pr);
    return !review || (review.headSha && review.headSha !== pull.headSha);
  });
}

export function buildRefreshData({ sincePulls, mergedPulls, openPulls, settings, updated }) {
  const team = new Set(settings.team);
  const isCommunity = (pull) => isPerson(pull.author) && !team.has(pull.author.login);
  const openByHead = new Map(openPulls.map((pull) => [pull.headRefName, pull.number]));
  const landedByHead = indexLandedBranches(mergedPulls);
  const communitySince = sincePulls.filter(isCommunity);
  const communityOpen = openPulls.filter(isCommunity);
  const pullRequests = mergedPulls.filter(isCommunity).map((pull) => toMergedRecord(pull, openByHead, landedByHead)).sort((a, b) => a.pr - b.pr);
  const mergedUsers = new Set(pullRequests.map((pull) => pull.user));
  return {
    updated,
    window: formatWindow(settings.since, updated),
    developers: new Set(communitySince.map((pull) => pull.author.login)).size,
    raised: communitySince.length,
    openTotal: communityOpen.length,
    pullRequests,
    openCounts: countOpenByUser(communityOpen, mergedUsers),
    maintainers: groupMaintainers(mergedPulls, settings.team, openByHead, landedByHead),
  };
}

function logRefreshSummary(data, openPulls, reviews) {
  const approvedCount = openPulls.filter((pull) => pull.reviewDecision === "APPROVED").length;
  console.log(`${data.developers} developers, ${data.raised} pull requests raised, ${data.pullRequests.length} merged, ${data.openTotal} open (${approvedCount} approved in review)`);
  const unjudged = findUnjudged(data.pullRequests, reviews);
  if (unjudged.length) console.log(`Merged community PRs needing rubric review: ${unjudged.map((p) => `#${p.pr} (@${p.user})`).join(", ")}`);
}

const readReviews = () => (existsSync(REVIEWS_FILE) ? JSON.parse(readFileSync(REVIEWS_FILE, "utf8")).reviews : []);

function main() {
  const settings = JSON.parse(readFileSync(SETTINGS_FILE, "utf8"));
  const sincePulls = ghJson(["pr", "list", "-R", settings.repo, "--state", "all", "--search", `created:>=${settings.since}`, "--limit", String(SEARCH_CAP), "--json", "number,author"]);
  if (sincePulls.length >= SEARCH_CAP) throw new Error(`GitHub search stopped at ${SEARCH_CAP} pull requests; move "since" in ${SETTINGS_FILE} later`);
  const mergedPulls = ghJson(["pr", "list", "-R", settings.repo, "--state", "merged", "--search", `merged:>=${settings.since}`, "--limit", "500", "--json", "number,title,author,baseRefName,headRefName,mergedAt,headRefOid"]);
  const openPulls = ghJson(["pr", "list", "-R", settings.repo, "--state", "open", "--limit", "500", "--json", "number,author,headRefName,reviewDecision"]);
  const updated = new Date().toISOString().slice(0, 10);
  const data = buildRefreshData({ sincePulls, mergedPulls, openPulls, settings, updated });
  writeFileSync(DATA_FILE, `${JSON.stringify(data, null, 2)}\n`);
  logRefreshSummary(data, openPulls, readReviews());
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
