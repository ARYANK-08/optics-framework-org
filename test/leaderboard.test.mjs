import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadLeaderboard, pullScore } from "../lib/leaderboard.mjs";

const read = (f) => readFileSync(`out/${f}`, "utf8");
const settings = JSON.parse(readFileSync("content/leaderboard/settings.json", "utf8"));
const data = JSON.parse(readFileSync("content/leaderboard/pull-requests.json", "utf8"));

test("every leaderboard row names a user, a pull request, a title, a known status and a type", () => {
  for (const pull of data.pullRequests) {
    assert.match(pull.user, /^[A-Za-z0-9-]+$/, `bad user in #${pull.pr}`);
    assert.ok(Number.isInteger(pull.pr) && pull.pr > 0, `bad pr ${pull.pr}`);
    assert.ok(pull.title.trim(), `#${pull.pr} has no title`);
    assert.ok(pull.status in settings.points.status, `#${pull.pr} has unknown status ${pull.status}`);
    assert.equal(typeof pull.type, "string", `#${pull.pr} has no type`);
  }
  assert.equal(new Set(data.pullRequests.map((pull) => pull.pr)).size, data.pullRequests.length, "a pull request is listed twice");
  assert.ok(data.pullRequests.every((pull) => !settings.team.includes(pull.user)), "a team member is on the leaderboard");
});

test("a pull request scores its status points plus its type points", () => {
  const points = { status: { merged: 100, open: 25 }, type: { feat: 50 }, otherType: 10 };
  assert.equal(pullScore({ status: "merged", type: "feat" }, points), 150);
  assert.equal(pullScore({ status: "open", type: "chore" }, points), 35);
});

test("contributors are ranked by their total score and equal scores share a rank", () => {
  const { people } = loadLeaderboard();
  for (let i = 1; i < people.length; i++) {
    assert.ok(people[i - 1].score >= people[i].score, "rows are out of order");
    if (people[i - 1].score === people[i].score) assert.equal(people[i].rank, people[i - 1].rank);
    else assert.equal(people[i].rank, i + 1);
  }
});

test("the leaderboard page links each pull request in a new tab and loads avatars only from github.com, without a referrer", () => {
  const html = read("leaderboard.html");
  const pullLinks = [...html.matchAll(/<a [^>]*href="https:\/\/github\.com\/[^"]+\/pull\/\d+"[^>]*>/g)].map(([tag]) => tag);
  assert.equal(pullLinks.length, data.pullRequests.length);
  for (const tag of pullLinks) assert.match(tag, /target="_blank" rel="noopener"/);
  const images = [...html.matchAll(/<img [^>]*>/g)].map(([tag]) => tag);
  assert.equal(images.length, new Set(data.pullRequests.map((pull) => pull.user)).size);
  for (const tag of images) {
    assert.match(tag, /src="https:\/\/github\.com\/[^"/]+\.png\?size=\d+"/);
    assert.match(tag, /referrerpolicy="no-referrer"/);
    assert.match(tag, /onerror="this\.remove\(\)"/);
  }
  assert.match(html, new RegExp(`data-page-size="${settings.pageSize}"`));
});

test("each leaderboard row is searchable by username and pull request number, and track.js reports the search", () => {
  const html = read("leaderboard.html");
  assert.match(html, /<input class="lb-search" type="search"/);
  const rows = [...html.matchAll(/<tr data-search="([^"]*)"/g)].map(([, text]) => text);
  assert.equal(rows.length, new Set(data.pullRequests.map((pull) => pull.user)).size);
  for (const pull of data.pullRequests) assert.ok(rows.some((text) => text.split(" ").includes(String(pull.pr)) && text.startsWith(pull.user.toLowerCase())), `#${pull.pr} is not searchable`);
  assert.match(readFileSync("site/track.js", "utf8"), /querySelector\(".lb-search"\)[\s\S]*track\("search"/);
});
