import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { contributorScore, loadLeaderboard, pullScore } from "../lib/leaderboard.mjs";

const read = (f) => readFileSync(`out/${f}`, "utf8");
const settings = JSON.parse(readFileSync("content/leaderboard/settings.json", "utf8"));
const data = JSON.parse(readFileSync("content/leaderboard/pull-requests.json", "utf8"));

test("every merged community PR has a valid user, pr number, title, tier and multiplier, and excludes team members", () => {
  for (const pull of data.pullRequests) {
    assert.match(pull.user, /^[A-Za-z0-9-]+$/, `bad user in #${pull.pr}`);
    assert.ok(Number.isInteger(pull.pr) && pull.pr > 0, `bad pr ${pull.pr}`);
    assert.ok(pull.title.trim(), `#${pull.pr} has no title`);
    assert.ok(pull.tier in settings.tiers, `#${pull.pr} has unknown tier ${pull.tier}`);
    assert.ok(pull.multiplier in settings.multipliers, `#${pull.pr} has unknown multiplier ${pull.multiplier}`);
  }
  assert.equal(new Set(data.pullRequests.map((pull) => pull.pr)).size, data.pullRequests.length, "a pull request is listed twice");
  assert.ok(data.pullRequests.every((pull) => !settings.team.includes(pull.user)), "a team member is on the community leaderboard");
});

test("pullScore multiplies tier weight by craft multiplier and contributorScore caps T0 chores", () => {
  assert.equal(pullScore({ tier: "T3", multiplier: "exemplary" }, settings), 12.5);
  assert.equal(pullScore({ tier: "T2", multiplier: "solid" }, settings), 6);
  assert.equal(pullScore({ tier: "T1", multiplier: "patchy" }, settings), 1.5);
  const fourChores = [
    { tier: "T0", score: 1.25 },
    { tier: "T0", score: 1.25 },
    { tier: "T0", score: 1.25 },
    { tier: "T2", score: 6 },
  ];
  assert.equal(contributorScore(fourChores, settings.t0Cap), 9);
});

test("contributors are ranked by merged score only, equal scores share a rank, and open-only users are excluded", () => {
  const { people } = loadLeaderboard();
  const mergedUsers = new Set(data.pullRequests.map((pull) => pull.user));
  assert.equal(people.length, mergedUsers.size);
  for (let i = 1; i < people.length; i++) {
    assert.ok(people[i - 1].score >= people[i].score, "rows are out of order");
    if (people[i - 1].score === people[i].score) assert.equal(people[i].rank, people[i - 1].rank);
    else assert.equal(people[i].rank, i + 1);
  }
  assert.ok(people.every((person) => person.pulls.length > 0));
});

test("the leaderboard page shows the merged-only note, links PRs in new tabs, renders + X open pills selectively, and has no images", () => {
  const html = read("leaderboard.html");
  assert.match(html, /merged pull requests/i);
  assert.match(html, /open PR|open pull request/i);
  assert.doesNotMatch(html, /<img /);
  assert.doesNotMatch(html, /\bbandage\b|0\.5×|\bpatchy\b/i);
  assert.match(html, new RegExp(`data-page-size="${settings.pageSize}"`));

  for (const pull of data.pullRequests) {
    const linkPattern = new RegExp(`<a [^>]*href="https://github\\.com/${settings.repo}/pull/${pull.pr}"[^>]*>`);
    const match = html.match(linkPattern);
    assert.ok(match, `missing link for merged PR #${pull.pr}`);
    assert.match(match[0], /target="_blank" rel="noopener"/);
  }

  for (const person of loadLeaderboard().people) {
    const openUrl = `https://github.com/${settings.repo}/pulls?q=is%3Apr+is%3Aopen+author%3A${person.user}`;
    if (person.openCount > 0) {
      assert.ok(html.includes(openUrl), `missing + open pill for @${person.user}`);
    } else {
      assert.ok(!html.includes(openUrl), `unexpected + open pill for @${person.user} with 0 open PRs`);
    }
  }
});

test("the leaderboard page shows the rankings first, then the merged-only note and spotlights, with no maintainers section", () => {
  const html = read("leaderboard.html");
  const order = ["lb-rank-heading", "Merged work only", "Most impactful contributions", "Craft standouts"].map((text) => html.indexOf(text));
  assert.ok(order.every((at, index) => at > 0 && (index === 0 || at > order[index - 1])), `sections out of order: ${order}`);
  assert.doesNotMatch(html, /Core maintainers|lb-stats/i);
  assert.match(html, /Staged in #811/);
});

test("each community row is searchable by username and merged PR number, and track.js reports the search", () => {
  const html = read("leaderboard.html");
  assert.match(html, /<input class="lb-search" type="search"/);
  const rows = [...html.matchAll(/<tr data-search="([^"]*)"/g)].map(([, text]) => text);
  assert.equal(rows.length, new Set(data.pullRequests.map((pull) => pull.user)).size);
  for (const pull of data.pullRequests) {
    assert.ok(
      rows.some((text) => text.split(" ").includes(String(pull.pr)) && text.startsWith(pull.user.toLowerCase())),
      `#${pull.pr} is not searchable`,
    );
  }
  assert.match(readFileSync("site/track.js", "utf8"), /querySelector\(".lb-search"\)[\s\S]*track\("search"/);
});

test("leaderboard.md stays in sync with the merged-only rankings and sections", () => {
  const md = read("leaderboard.md");
  assert.match(md, /^# Leaderboard/);
  assert.match(md, /merged pull requests/i);
  assert.match(md, /## Most impactful contributions/i);
  assert.match(md, /## Craft standouts/i);
  assert.doesNotMatch(md, /## Core maintainers/i);
  for (const person of loadLeaderboard().people) {
    assert.ok(md.includes(`[@${person.user}]`), `leaderboard.md missing @${person.user}`);
  }
});
