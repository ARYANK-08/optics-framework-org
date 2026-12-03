// /leaderboard: community contributors ranked by the impact and craft of their merged pull requests.
// Rows come from content/leaderboard/pull-requests.json; tier weights, multipliers, team and page size from settings.json.
// site/leaderboard.js pages the rows; without it every row shows.
// Each contributor shows as initials, not a GitHub photo: the privacy page promises nothing loads from other servers.
import { readFileSync } from "node:fs";
import { date, esc } from "./proof.mjs";

const DATA_FILE = "content/leaderboard/pull-requests.json";
const SETTINGS_FILE = "content/leaderboard/settings.json";
const PODIUM = 3;
const MEDALS = ["gold", "silver", "bronze"];
const CROWN_PATH = "M3 18h18l1.5-11-5.5 4.5L12 3 7 11.5 1.5 7z";
const NEW_TAB = ` target="_blank" rel="noopener"`;
const MEDAL_STOPS = {
  gold: ["#FFE680", "#F3BE00", "#B88A00"],
  silver: ["#FFFFFF", "#C9CED6", "#8A929E"],
  bronze: ["#F6C08E", "#CD7F32", "#8C4F1C"],
};

const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const own = (table, key) => (Object.hasOwn(table, key) ? table[key] : undefined);
const roundScore = (value) => Math.round(value * 100) / 100;
const formatScore = (value) => value.toLocaleString("en-US", { maximumFractionDigits: 2 });
const profileUrl = (user) => `https://github.com/${user}`;
const prUrl = (repo, pr) => `https://github.com/${repo}/pull/${pr}`;
const openPullsUrl = (repo, user) => `https://github.com/${repo}/pulls?q=is%3Apr+is%3Aopen+author%3A${encodeURIComponent(user)}`;

export function pullScore(pull, settings) {
  const weight = own(settings.tiers, pull.tier) ?? 0;
  const mult = own(settings.multipliers, pull.multiplier) ?? 1;
  return roundScore(weight * mult);
}

export function contributorScore(pulls, t0Cap = 3) {
  let t0 = 0;
  let rest = 0;
  for (const pull of pulls) {
    if (pull.tier === "T0") t0 += pull.score;
    else rest += pull.score;
  }
  return roundScore(Math.min(t0, t0Cap) + rest);
}

function groupByContributor(pullRequests, openCounts, craftSet, settings) {
  const byUser = new Map();
  for (const pull of pullRequests) {
    const person = byUser.get(pull.user) ?? { user: pull.user, pulls: [] };
    person.pulls.push(pull);
    byUser.set(pull.user, person);
  }
  const sorted = [...byUser.values()]
    .map((person) => {
      const pulls = person.pulls.sort((a, b) => b.score - a.score || b.pr - a.pr);
      const openInfo = own(openCounts, person.user) ?? {};
      return {
        user: person.user,
        pulls,
        score: contributorScore(pulls, settings.t0Cap),
        openCount: openInfo.open ?? 0,
        approvedCount: openInfo.approved ?? 0,
        craftStandout: craftSet.has(person.user),
      };
    })
    .sort((a, b) => b.score - a.score || b.pulls.length - a.pulls.length || a.user.localeCompare(b.user));
  // Equal scores share a rank and the next rank skips past them (1, 2, 3, 3, 5).
  return sorted.map((person) => ({ ...person, rank: sorted.findIndex((other) => other.score === person.score) + 1 }));
}

function withPrUrls(item, repo) {
  return {
    ...item,
    url: prUrl(repo, item.pr),
    stagedUrl: item.stagedIn ? prUrl(repo, item.stagedIn) : null,
  };
}

function hydrateMaintainer(member, repo) {
  return { ...member, pulls: member.pulls.map((pull) => withPrUrls(pull, repo)) };
}

export function loadLeaderboard() {
  const settings = readJson(SETTINGS_FILE);
  const data = readJson(DATA_FILE);
  const team = new Set(settings.team);
  const craftSet = new Set(data.craftLeaders.map((item) => item.user));
  const pullRequests = data.pullRequests
    .filter((pull) => !team.has(pull.user))
    .map((pull) => ({ ...withPrUrls(pull, settings.repo), score: pullScore(pull, settings) }));
  const people = groupByContributor(pullRequests, data.openCounts, craftSet, settings);
  const mergedCounts = new Map(people.map((person) => [person.user, person.pulls.length]));
  return {
    ...data,
    repo: settings.repo,
    pageSize: settings.pageSize,
    mergedCount: pullRequests.length,
    topScore: people[0]?.score ?? 1,
    people,
    spotlights: data.spotlights.map((item) => withPrUrls(item, settings.repo)),
    craftLeaders: data.craftLeaders.map((item) => ({ ...item, mergedCount: mergedCounts.get(item.user) ?? 0 })),
    approvedQueue: data.approvedQueue.map((item) => ({ ...item, url: prUrl(settings.repo, item.pr) })),
    maintainers: data.maintainers.map((member) => hydrateMaintainer(member, settings.repo)),
  };
}

const initials = (user) => {
  const parts = user.split(/[-_]/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : user.slice(0, 2)).toUpperCase();
};
// Four hues from the logo, picked by the handle so a contributor keeps the same colour.
const hue = (user) => [...user].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 4;

function avatar(user) {
  return `<span class="lb-avatar" data-hue="${hue(user)}" aria-hidden="true">${esc(initials(user))}</span>`;
}

function stagedPill(pull) {
  if (!pull.stagedIn) return "";
  return `<a class="lb-pill lb-staged" href="${esc(pull.stagedUrl)}" title="Merged to ${esc(pull.branch ?? "feature branch")}; staged in #${pull.stagedIn}"${NEW_TAB}>Staged in #${pull.stagedIn}</a>`;
}

function openPill(entry, repo) {
  if (!entry.openCount) return "";
  const extra = entry.approvedCount ? ` · ${entry.approvedCount} approved` : "";
  const label = `+ ${entry.openCount} open${extra}`;
  return `<a class="lb-pill lb-open" href="${esc(openPullsUrl(repo, entry.user))}" title="View open pull requests by @${esc(entry.user)} (unscored until merged)"${NEW_TAB}>${label}</a>`;
}

function singlePullItem(pull) {
  return `<a class="lb-single" href="${esc(pull.url)}"${NEW_TAB} data-merged><span class="lb-num">#${pull.pr}</span><span class="lb-title">${esc(pull.title)}</span></a>${stagedPill(pull)}`;
}

function multiPullChips(pulls) {
  return pulls
    .map((pull) => {
      const staged = pull.stagedIn ? ` <span class="lb-chip-tag">in #${pull.stagedIn}</span>` : "";
      const note = pull.stagedIn ? `${pull.title} (staged in #${pull.stagedIn})` : pull.title;
      return `<a class="lb-chip" href="${esc(pull.url)}" title="${esc(note)}"${NEW_TAB} data-merged>#${pull.pr}${staged}</a>`;
    })
    .join("");
}

function pullsCell(entry, repo) {
  const merged = entry.pulls.length === 1 ? singlePullItem(entry.pulls[0]) : multiPullChips(entry.pulls);
  const open = openPill(entry, repo);
  return `<span class="lb-pr-wrap">${merged}${open}</span>`;
}

function face(entry) {
  const medal = MEDALS[entry.rank - 1];
  if (!medal) return avatar(entry.user);
  const crown = `<svg class="lb-crown" viewBox="0 0 24 20" aria-hidden="true"><path d="${CROWN_PATH}" fill="url(#lb-${medal})"/><rect x="3" y="17" width="18" height="3" rx="1" fill="url(#lb-${medal})"/></svg>`;
  return `<span class="lb-face" title="${medal[0].toUpperCase()}${medal.slice(1)}">${avatar(entry.user)}${crown}</span>`;
}

// One gradient per medal, shared by every crown on the page.
const medalGradients = () =>
  `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${MEDALS.map(
    (medal) =>
      `<linearGradient id="lb-${medal}" x1="0" y1="0" x2="0" y2="1">${MEDAL_STOPS[medal]
        .map((color, index) => `<stop offset="${index / 2}" stop-color="${color}"/>`)
        .join("")}</linearGradient>`,
  ).join("")}</defs></svg>`;

function row(entry, top, repo) {
  const share = Math.round((entry.score / top) * 100);
  const medal = MEDALS[entry.rank - 1];
  const searchText = [entry.user, ...entry.pulls.map((pull) => pull.pr)].join(" ").toLowerCase();
  const badge = entry.craftStandout ? `<span class="lb-craft-tag" title="Recognised for exemplary PR craft">Craft</span>` : "";
  return `<tr data-search="${esc(searchText)}"${entry.rank <= PODIUM ? ` class="lb-podium" data-medal="${medal}"` : ""}>
            <td class="lb-rank">${String(entry.rank).padStart(2, "0")}</td>
            <td><span class="lb-user-cell"><a class="lb-user" href="${esc(profileUrl(entry.user))}"${NEW_TAB}>${face(entry)}<span>@${esc(entry.user)}</span></a>${badge}</span></td>
            <td class="lb-pr">${pullsCell(entry, repo)}</td>
            <td class="lb-score"><span class="lb-score-in"><span class="lb-bar" style="--share:${share}%" aria-hidden="true"></span><b>${formatScore(entry.score)}</b></span></td>
          </tr>`;
}

const stat = (value, label) => `<div class="lb-stat"><b>${value}</b><span class="label">${label}</span></div>`;

function spotlightSection(spotlights) {
  if (!spotlights.length) return "";
  const cards = spotlights
    .map((item) => {
      const staged = item.stagedIn
        ? `<a class="lb-pill lb-staged" href="${esc(item.stagedUrl)}"${NEW_TAB}>Staged in #${item.stagedIn}</a>`
        : `<span class="lb-pill lb-main">Main</span>`;
      return `<article class="lb-spot-card">
            <div class="lb-spot-top">
              <a class="lb-spot-pr" href="${esc(item.url)}"${NEW_TAB}>#${item.pr}</a>
              ${staged}
              <a class="lb-spot-author" href="${esc(profileUrl(item.user))}"${NEW_TAB}>${avatar(item.user)}<span>@${esc(item.user)}</span></a>
            </div>
            <h3><a href="${esc(item.url)}"${NEW_TAB}>${esc(item.headline)}</a></h3>
            <p class="lb-spot-solved">${esc(item.solved)}</p>
            <p class="lb-spot-daily"><strong>Why teams feel it:</strong> ${esc(item.daily)}</p>
          </article>`;
    })
    .join("\n          ");
  return `<section class="lb-section" id="impact" aria-labelledby="lb-impact-heading">
          <div class="lb-sec-head">
            <h2 id="lb-impact-heading" class="h3">Most impactful contributions</h2>
            <p class="label">Individual merged PRs that unlocked major workflows or closed high-severity gaps</p>
          </div>
          <div class="lb-spot-grid">
          ${cards}
          </div>
        </section>`;
}

function craftSection(craftLeaders) {
  if (!craftLeaders.length) return "";
  const cards = craftLeaders
    .map((item) => {
      const count = `${item.mergedCount} merged ${item.mergedCount === 1 ? "PR" : "PRs"}`;
      return `<article class="lb-craft-card">
            <div class="lb-craft-head">
              <a class="lb-user" href="${esc(profileUrl(item.user))}"${NEW_TAB}>${avatar(item.user)}<span>@${esc(item.user)}</span></a>
              <span class="label">${count}</span>
            </div>
            <p>${esc(item.note)}</p>
          </article>`;
    })
    .join("\n          ");
  return `<section class="lb-section" id="craft" aria-labelledby="lb-craft-heading">
          <div class="lb-sec-head">
            <h2 id="lb-craft-heading" class="h3">Craft standouts</h2>
            <p class="label">Root-cause fixes, real end-to-end tests and clean, self-contained PRs</p>
          </div>
          <div class="lb-craft-grid">
          ${cards}
          </div>
        </section>`;
}

function approvedSection(approvedQueue) {
  if (!approvedQueue.length) return "";
  const items = approvedQueue
    .map(
      (item) =>
        `<li><a href="${esc(item.url)}"${NEW_TAB}><span class="lb-num">#${item.pr}</span><span class="lb-queue-title">${esc(item.title)}</span></a><a class="lb-queue-user" href="${esc(profileUrl(item.user))}"${NEW_TAB}>@${esc(item.user)}</a></li>`,
    )
    .join("\n            ");
  return `<section class="lb-section lb-queue" id="landing-soon" aria-label="Approved pull requests waiting to land">
          <details class="lb-queue-box">
            <summary><span class="lb-queue-dot" aria-hidden="true"></span><strong>${approvedQueue.length} approved pull requests waiting to land</strong><span class="label">Unscored until merged</span></summary>
            <ul class="lb-queue-list">
            ${items}
            </ul>
          </details>
        </section>`;
}

function maintainersSection(maintainers) {
  if (!maintainers.length) return "";
  const items = maintainers
    .map((member) => {
      const chips = multiPullChips(member.pulls);
      const count = `${member.pulls.length} merged ${member.pulls.length === 1 ? "PR" : "PRs"}`;
      return `<div class="lb-team-row">
            <div class="lb-team-who">
              <a class="lb-user" href="${esc(profileUrl(member.user))}"${NEW_TAB}>${avatar(member.user)}<span>@${esc(member.user)}</span></a>
              <span class="label">${count}</span>
            </div>
            <div class="lb-pr-wrap">${chips}</div>
          </div>`;
    })
    .join("\n          ");
  return `<section class="lb-section lb-team" id="maintainers" aria-labelledby="lb-team-heading">
          <div class="lb-sec-head">
            <h2 id="lb-team-heading" class="h3">Core maintainers</h2>
            <p class="label">Tracked separately so community contributors keep the spotlight</p>
          </div>
          <div class="lb-team-list">
          ${items}
          </div>
        </section>`;
}

export function leaderboardBody(board) {
  return `<h1>Leaderboard</h1>
      <p class="lede">Outside contributors moving Optics forward, ranked by the user impact and craft of their merged pull requests.</p>
      ${medalGradients()}
      <div class="lb">
        <div class="lb-note" role="note">
          <p><strong>Merged work only.</strong> Rankings count pull requests that have already landed. Still have an open PR? A maintainer will review it soon — hang tight.</p>
          <details class="lb-method">
            <summary class="label">How scores work</summary>
            <p>Each merged pull request is reviewed by its actual diff and tests, scored on user impact (T0 chore 1 pt, T1 targeted 3 pts, T2 daily-driver 6 pts, T3 flagship 10 pts; chores capped at 3 pts per contributor) and multiplied by craft (root cause, scope, real tests and proof). Open PRs stay unscored until merged.</p>
          </details>
        </div>
        <section class="lb-card" aria-label="Leaderboard at a glance">
          <p class="lb-live"><span class="lb-pulse" aria-hidden="true"></span><span class="label">Live</span><span class="lb-live-text">You're up against <b class="lb-count" data-count="${board.developers}">${board.developers}</b> developers and <b class="lb-count" data-count="${board.raised}">${board.raised}</b> pull requests. Make yours count.</span></p>
          <div class="lb-stats">
            ${stat(board.people.length, "Ranked")}
            ${stat(board.mergedCount, "Merged PRs")}
            ${stat(board.openTotal, "Open in review")}
            ${stat(date(board.updated, { day: "numeric", month: "short" }), "Updated")}
          </div>
        </section>
        ${spotlightSection(board.spotlights)}
        <section class="lb-section" id="rankings" aria-labelledby="lb-rank-heading">
          <div class="lb-sec-head">
            <h2 id="lb-rank-heading" class="h3">Community rankings</h2>
            <p class="label">${esc(board.window)} · Merged PRs scored, open PRs shown as unscored badges</p>
          </div>
          <div class="lb-tools">
            <p class="lb-legend label"><span class="lb-key" data-merged aria-hidden="true"></span>Merged<span class="lb-key lb-key-staged" aria-hidden="true"></span>Staged on branch<span class="lb-key" aria-hidden="true"></span>Open (unscored)</p>
            <input class="lb-search" type="search" placeholder="Search username or PR #" aria-label="Search the leaderboard by GitHub username or pull request number" autocomplete="off" spellcheck="false" hidden>
          </div>
          <table class="lb-table" data-page-size="${board.pageSize}">
            <thead>
              <tr><th scope="col" class="lb-rank">#</th><th scope="col">GitHub profile</th><th scope="col">Merged pull requests</th><th scope="col" class="lb-score">Score</th></tr>
            </thead>
            <tbody>
            ${board.people.map((person) => row(person, board.topScore, board.repo)).join("\n            ")}
            </tbody>
          </table>
          <p class="lb-empty" hidden>No ranked contributor or merged pull request matches that. Open PRs appear here once merged.</p>
          <nav class="lb-pager" aria-label="Leaderboard pages" hidden></nav>
        </section>
        ${craftSection(board.craftLeaders)}
        ${approvedSection(board.approvedQueue)}
        ${maintainersSection(board.maintainers)}
      </div>`;
}

// Contributors write the titles: keep a "|" from splitting the row and markup from rendering.
const markdownCell = (text) => text.replace(/[\\`*_[\]|]/g, "\\$&").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function markdownPulls(entry, repo) {
  const merged = entry.pulls.map((pull) => {
    const staged = pull.stagedIn ? ` (staged in [#${pull.stagedIn}](${pull.stagedUrl}))` : "";
    return `[#${pull.pr}](${pull.url}) ${markdownCell(pull.title)}${staged}`;
  });
  if (entry.openCount) {
    const extra = entry.approvedCount ? ` · ${entry.approvedCount} approved` : "";
    merged.push(`[+ ${entry.openCount} open${extra}](${openPullsUrl(repo, entry.user)})`);
  }
  return merged.join("<br>");
}

export function leaderboardMarkdown(board) {
  const lines = board.people.map(
    (person) => `| ${person.rank} | [@${person.user}](${profileUrl(person.user)}) | ${markdownPulls(person, board.repo)} | ${formatScore(person.score)} |`,
  );
  const spotlights = board.spotlights
    .map((item) => `- **[#${item.pr}](${item.url}) — ${markdownCell(item.headline)}** by [@${item.user}](${profileUrl(item.user)}) (${item.where}): ${markdownCell(item.solved)} ${markdownCell(item.daily)}`)
    .join("\n");
  const craft = board.craftLeaders
    .map((item) => `- **[@${item.user}](${profileUrl(item.user)})** (${item.mergedCount} merged): ${markdownCell(item.note)}`)
    .join("\n");
  const team = board.maintainers
    .map((member) => {
      const prs = member.pulls.map((pull) => `[#${pull.pr}](${pull.url})`).join(", ");
      return `- **[@${member.user}](${profileUrl(member.user)})** (${member.pulls.length} merged): ${prs}`;
    })
    .join("\n");
  return `# Leaderboard

Outside contributors moving Optics forward, ranked by the user impact and craft of their merged pull requests. ${board.developers} developers have raised ${board.raised} pull requests (${board.mergedCount} merged in ${board.window ?? "this cycle"}). Updated ${date(board.updated)}.

> **Merged work only.** Rankings count pull requests that have already landed. Still have an open PR? A maintainer will review it soon — hang tight.

## Most impactful contributions

${spotlights}

## Community rankings

| Rank | GitHub profile | Merged pull requests | Score |
| --- | --- | --- | --- |
${lines.join("\n")}

## Craft standouts

${craft}

## Core maintainers

${team}
`;
}
