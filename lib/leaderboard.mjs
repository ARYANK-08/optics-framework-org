// /leaderboard: contributors ranked by the total score of their pull requests.
// The rows come from content/leaderboard/pull-requests.json; points, team and page size from settings.json.
// site/leaderboard.js pages the rows; without it every row shows.
// Each contributor shows their GitHub profile picture, loaded by the visitor's browser from github.com (the privacy
// page says so), over coloured initials that stay when the picture is missing or blocked.
import { readFileSync } from "node:fs";
import { date, esc } from "./proof.mjs";

const DATA_FILE = "content/leaderboard/pull-requests.json";
const SETTINGS_FILE = "content/leaderboard/settings.json";
const PODIUM = 3;
const MEDALS = ["gold", "silver", "bronze"];
const CROWN_PATH = "M3 18h18l1.5-11-5.5 4.5L12 3 7 11.5 1.5 7z";

const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const own = (table, key) => (Object.hasOwn(table, key) ? table[key] : undefined);

export function pullScore(pull, points) {
  return (own(points.status, pull.status) ?? 0) + (own(points.type, pull.type) ?? points.otherType);
}

export function loadLeaderboard() {
  const settings = readJson(SETTINGS_FILE);
  const data = readJson(DATA_FILE);
  const team = new Set(settings.team);
  const pullRequests = data.pullRequests
    .filter((pull) => !team.has(pull.user))
    .map((pull) => ({ ...pull, url: `https://github.com/${settings.repo}/pull/${pull.pr}`, score: pullScore(pull, settings.points) }));
  const byUser = new Map();
  for (const pull of pullRequests) {
    const person = byUser.get(pull.user) ?? { user: pull.user, pulls: [], score: 0 };
    person.pulls.push(pull);
    person.score += pull.score;
    byUser.set(pull.user, person);
  }
  const sorted = [...byUser.values()]
    .map((person) => ({ ...person, pulls: person.pulls.sort((a, b) => b.score - a.score || a.pr - b.pr) }))
    .sort((a, b) => b.score - a.score || b.pulls.length - a.pulls.length || a.user.localeCompare(b.user));
  // Equal scores share a rank and the next rank skips past them (1, 1, 3).
  const people = sorted.map((person) => ({ ...person, rank: sorted.findIndex((other) => other.score === person.score) + 1 }));
  const mergedCount = pullRequests.filter((pull) => pull.status === "merged").length;
  return { ...data, pageSize: settings.pageSize, pullCount: pullRequests.length, mergedCount, people };
}

const profileUrl = (user) => `https://github.com/${user}`;
const AVATAR_PIXELS = 96;
const avatarUrl = (user) => `https://github.com/${encodeURIComponent(user)}.png?size=${AVATAR_PIXELS}`;
const initials = (user) => {
  const parts = user.split(/[-_]/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : user.slice(0, 2)).toUpperCase();
};
// Four hues from the logo, picked by the handle so a contributor keeps the same colour.
const hue = (user) => [...user].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 4;

function avatar(user) {
  const photo = `<img src="${esc(avatarUrl(user))}" alt="" width="34" height="34" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">`;
  return `<span class="lb-avatar" data-hue="${hue(user)}" aria-hidden="true">${initials(user)}${photo}</span>`;
}

const NEW_TAB = ` target="_blank" rel="noopener"`;
const mergedAttr = (pull) => (pull.status === "merged" ? ` data-merged` : "");

function pullsCell(pulls) {
  if (pulls.length === 1) {
    const [pull] = pulls;
    return `<a href="${esc(pull.url)}"${NEW_TAB}${mergedAttr(pull)}><span class="lb-num">#${pull.pr}</span><span class="lb-title">${esc(pull.title)}</span></a>`;
  }
  const links = pulls.map((pull) => `<a class="lb-chip" href="${esc(pull.url)}" title="${esc(pull.title)}"${NEW_TAB}${mergedAttr(pull)}>#${pull.pr}</a>`);
  return `<span class="lb-chips">${links.join("")}</span>`;
}

function face(entry) {
  const medal = MEDALS[entry.rank - 1];
  if (!medal) return avatar(entry.user);
  const crown = `<svg class="lb-crown" viewBox="0 0 24 20" aria-hidden="true"><path d="${CROWN_PATH}" fill="url(#lb-${medal})"/><rect x="3" y="17" width="18" height="3" rx="1" fill="url(#lb-${medal})"/></svg>`;
  return `<span class="lb-face" title="${medal[0].toUpperCase()}${medal.slice(1)}">${avatar(entry.user)}${crown}</span>`;
}

// One gradient per medal, shared by every crown on the page.
const MEDAL_STOPS = { gold: ["#FFE680", "#F3BE00", "#B88A00"], silver: ["#FFFFFF", "#C9CED6", "#8A929E"], bronze: ["#F6C08E", "#CD7F32", "#8C4F1C"] };
const medalGradients = () =>
  `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${MEDALS.map(
    (medal) => `<linearGradient id="lb-${medal}" x1="0" y1="0" x2="0" y2="1">${MEDAL_STOPS[medal].map((color, index) => `<stop offset="${index / 2}" stop-color="${color}"/>`).join("")}</linearGradient>`,
  ).join("")}</defs></svg>`;

function row(entry, top) {
  const share = Math.round((entry.score / top) * 100);
  const medal = MEDALS[entry.rank - 1];
  const searchText = [entry.user, ...entry.pulls.map((pull) => pull.pr)].join(" ").toLowerCase();
  return `<tr data-search="${esc(searchText)}"${entry.rank <= PODIUM ? ` class="lb-podium" data-medal="${medal}"` : ""}>
            <td class="lb-rank">${String(entry.rank).padStart(2, "0")}</td>
            <td><a class="lb-user" href="${profileUrl(esc(entry.user))}">${face(entry)}<span>@${esc(entry.user)}</span></a></td>
            <td class="lb-pr">${pullsCell(entry.pulls)}</td>
            <td class="lb-score"><span class="lb-score-in"><span class="lb-bar" style="--share:${share}%" aria-hidden="true"></span><b>${entry.score.toLocaleString("en-US")}</b></span></td>
          </tr>`;
}

const stat = (value, label) => `<div class="lb-stat"><b>${value}</b><span class="label">${label}</span></div>`;

export function leaderboardBody(board) {
  const top = board.people[0]?.score || 1;
  return `<h1>Leaderboard</h1>
      <p class="lede">The people moving Optics forward, ranked by the score of their pull requests.</p>
      ${medalGradients()}
      <div class="lb">
        <section class="lb-card" aria-label="Leaderboard at a glance">
          <p class="lb-live"><span class="lb-pulse" aria-hidden="true"></span><span class="label">Live</span><span class="lb-live-text">You're up against <b class="lb-count" data-count="${board.developers}">${board.developers}</b> developers and <b class="lb-count" data-count="${board.raised}">${board.raised}</b> pull requests. Make yours count.</span></p>
          <div class="lb-stats">
            ${stat(board.people.length, "Ranked")}
            ${stat(board.pullCount, "Open + merged")}
            ${stat(board.mergedCount, "Merged")}
            ${stat(date(board.updated, { day: "numeric", month: "short" }), "Updated")}
          </div>
        </section>
        <div class="lb-tools">
          <p class="lb-legend label"><span class="lb-key" data-merged aria-hidden="true"></span>Merged<span class="lb-key" aria-hidden="true"></span>Open</p>
          <input class="lb-search" type="search" placeholder="Search username or PR #" aria-label="Search the leaderboard by GitHub username or pull request number" autocomplete="off" spellcheck="false" hidden>
        </div>
        <table class="lb-table" data-page-size="${board.pageSize}">
          <thead>
            <tr><th scope="col" class="lb-rank">#</th><th scope="col">GitHub profile</th><th scope="col">Pull requests</th><th scope="col" class="lb-score">Score</th></tr>
          </thead>
          <tbody>
          ${board.people.map((person) => row(person, top)).join("\n          ")}
          </tbody>
        </table>
        <p class="lb-empty" hidden>No contributor or pull request matches that. Check the spelling of the GitHub username.</p>
        <nav class="lb-pager" aria-label="Leaderboard pages" hidden></nav>
      </div>`;
}

// Contributors write the titles: keep a "|" from splitting the row and markup from rendering.
const markdownCell = (text) => text.replace(/[\\`*_[\]|]/g, "\\$&").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function leaderboardMarkdown(board) {
  const pullLinks = (pulls) => pulls.map((pull) => `[#${pull.pr}](${pull.url}) ${markdownCell(pull.title)}${pull.status === "merged" ? " (merged)" : ""}`).join("<br>");
  const lines = board.people.map((person) => `| ${person.rank} | [@${person.user}](${profileUrl(person.user)}) | ${pullLinks(person.pulls)} | ${person.score} |`);
  return `# Leaderboard

The people moving Optics forward, ranked by the score of their pull requests. ${board.developers} developers have raised ${board.raised} pull requests. Updated ${date(board.updated)}.

| Rank | GitHub profile | Pull requests | Score |
| --- | --- | --- | --- |
${lines.join("\n")}
`;
}
