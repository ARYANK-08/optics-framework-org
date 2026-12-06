import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { contributorScore, leaderboardBody, loadLeaderboard, pullScore } from "../lib/leaderboard.mjs";
import { buildRefreshData, findUnjudged, formatWindow, isPerson } from "../scripts/leaderboard.mjs";

const read = (f) => readFileSync(`out/${f}`, "utf8");
const settings = JSON.parse(readFileSync("content/leaderboard/settings.json", "utf8"));
const data = JSON.parse(readFileSync("content/leaderboard/pull-requests.json", "utf8"));
const reviewsDoc = JSON.parse(readFileSync("content/leaderboard/reviews.json", "utf8"));

test("every merged community PR has objective fields including baseRefName, excludes team/bots, and matches reviews.json", () => {
  const byPr = new Map(reviewsDoc.reviews.map((review) => [review.number, review]));
  for (const pull of data.pullRequests) {
    assert.match(pull.user, /^[A-Za-z0-9-]+$/, `bad user in #${pull.pr}`);
    assert.ok(Number.isInteger(pull.pr) && pull.pr > 0, `bad pr ${pull.pr}`);
    assert.ok(pull.title.trim(), `#${pull.pr} has no title`);
    assert.ok(typeof pull.baseRefName === "string" && pull.baseRefName.length > 0, `#${pull.pr} missing baseRefName`);
    assert.ok(!settings.team.includes(pull.user), `team member @${pull.user} on community leaderboard`);
    assert.doesNotMatch(pull.user, /bot|dependabot|renovate/i, `bot @${pull.user} on leaderboard`);

    const review = byPr.get(pull.pr);
    assert.ok(review, `#${pull.pr} missing from content/leaderboard/reviews.json`);
    assert.equal(review.baseRefName, pull.baseRefName, `#${pull.pr} baseRefName mismatch`);
    assert.ok(review.impact.tier in settings.tiers, `#${pull.pr} unknown tier ${review.impact.tier}`);
    assert.ok(review.craft.multiplier in settings.multipliers, `#${pull.pr} unknown multiplier ${review.craft.multiplier}`);
    assert.equal(review.impact.sum, review.impact.q1 + review.impact.q2 + review.impact.q3 + review.impact.q4, `#${pull.pr} impact sum`);
    assert.equal(
      review.craft.sum,
      review.craft.c1_cause + review.craft.c2_core + review.craft.c3_tests + review.craft.c4_proof + review.craft.c5_autonomy + review.craft.c6_design_fit,
      `#${pull.pr} craft sum`,
    );
    assert.equal(review.score, pullScore(review, settings), `#${pull.pr} score mismatch`);
    for (const key of ["c1_cause", "c2_core", "c3_tests", "c4_proof", "c5_autonomy", "c6_design_fit"]) {
      if (review.craft[key] === 2) assert.ok(review.craft.evidence?.[key]?.trim(), `#${pull.pr} missing evidence for ${key}=2`);
    }
  }
  assert.equal(new Set(data.pullRequests.map((pull) => pull.pr)).size, data.pullRequests.length, "a pull request is listed twice");
  const exemplary = reviewsDoc.reviews.filter((review) => review.craft.multiplier === "exemplary").length;
  assert.ok(exemplary * 3 <= reviewsDoc.reviews.length, `exemplary calibration exceeded 1/3 (${exemplary}/${reviewsDoc.reviews.length})`);
});

test("pullScore multiplies tier weight by craft multiplier and contributorScore caps T0 chores", () => {
  assert.equal(pullScore({ impact: { tier: "T3" }, craft: { multiplier: "exemplary" } }, settings), 12.5);
  assert.equal(pullScore({ impact: { tier: "T2" }, craft: { multiplier: "solid" } }, settings), 6);
  assert.equal(pullScore({ impact: { tier: "T1" }, craft: { multiplier: "patchy" } }, settings), 1.5);
  const fourChores = [
    { tier: "T0", score: 1.25 },
    { tier: "T0", score: 1.25 },
    { tier: "T0", score: 1.25 },
    { tier: "T2", score: 6 },
  ];
  assert.equal(contributorScore(fourChores, settings.t0Cap), 9);
});

test("contributors are ranked by merged score only, ties break by impact sum then surfaces, and open-only users are excluded", () => {
  const { people } = loadLeaderboard();
  const nonDupPrs = data.pullRequests.filter((pull) => {
    const review = reviewsDoc.reviews.find((r) => r.number === pull.pr);
    return !review?.duplicateOf;
  });
  const mergedUsers = new Set(nonDupPrs.map((pull) => pull.user));
  assert.equal(people.length, mergedUsers.size);
  for (let i = 1; i < people.length; i++) {
    assert.ok(people[i - 1].score >= people[i].score, "rows are out of order");
    if (people[i - 1].score === people[i].score) {
      assert.equal(people[i].rank, people[i - 1].rank);
      assert.ok(people[i - 1].impactSum >= people[i].impactSum, `tie break by impactSum failed for @${people[i - 1].user} vs @${people[i].user}`);
    } else {
      assert.equal(people[i].rank, i + 1);
    }
  }
  assert.ok(people.every((person) => person.pulls.length > 0));
});

test("the leaderboard page links PRs in new tabs, renders compact + X open pills without merge-queue strips, and has zero images or low-craft labels", () => {
  const html = read("leaderboard.html");
  assert.match(html, /merged pull requests/i);
  assert.match(html, /open PR|open pull request/i);
  assert.doesNotMatch(html, /<img /);
  assert.doesNotMatch(html, /\bbandage\b|0\.5×|\bpatchy\b/i);
  assert.doesNotMatch(html, /waiting to land|approvedQueue|· \d+ approved/i);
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
      assert.ok(html.includes(`+ ${person.openCount} open`), `missing compact + ${person.openCount} open label for @${person.user}`);
    } else {
      assert.ok(!html.includes(openUrl), `unexpected + open pill for @${person.user} with 0 open PRs`);
    }
  }
});

test("the leaderboard leads with Community rankings, followed by Most impactful contributions and a Core team toggle", () => {
  const html = read("leaderboard.html");
  const rankIdx = html.indexOf("lb-rank-heading");
  const impactIdx = html.indexOf("lb-impact-heading");
  const teamIdx = html.indexOf("core-team");
  assert.ok(rankIdx > 0 && impactIdx > rankIdx, "Community rankings must come before Most impactful contributions");
  assert.ok(teamIdx > impactIdx, "Core team toggle must follow Most impactful contributions");
  assert.doesNotMatch(html, /lb-stats|Merged work only|Craft standouts|Core maintainers/i);
  assert.match(html, /Surfaces:/i);
  assert.match(html, /<strong>Core team<\/strong>/);
  for (const pull of data.pullRequests) {
    if (pull.stagedIn) assert.match(html, new RegExp(`staged in #${pull.stagedIn}`, "i"));
  }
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

test("leaderboard.md stays in sync with rankings first, then spotlights and Core team", () => {
  const md = read("leaderboard.md");
  assert.match(md, /^# Leaderboard/);
  assert.match(md, /merged pull requests/i);
  assert.ok(md.indexOf("## Community rankings") < md.indexOf("## Most impactful contributions"), "rankings must come before spotlights in leaderboard.md");
  assert.ok(md.indexOf("## Most impactful contributions") < md.indexOf("## Core team"), "spotlights must come before Core team in leaderboard.md");
  assert.doesNotMatch(md, /## Core maintainers|## Craft standouts|waiting to land|· \d+ approved/i);
  for (const person of loadLeaderboard().people) {
    assert.ok(md.includes(`[@${person.user}]`), `leaderboard.md missing @${person.user}`);
  }
});

test("refresh script records baseRefName and stagedIn, excludes bots/team, and detects unjudged or head-changed PRs", () => {
  assert.equal(isPerson({ login: "dependabot[bot]", is_bot: true }), false);
  assert.equal(isPerson({ login: "renovate-bot", is_bot: false }), false);
  assert.equal(isPerson({ login: "alice", is_bot: false }), true);
  assert.equal(formatWindow("2026-12-01T05:30:00Z", "2026-12-04"), "1–4 Dec 2026");
  assert.equal(formatWindow("2026-11-28T00:00:00Z", "2026-12-04"), "28 Nov 2026–4 Dec 2026");

  const built = buildRefreshData({
    settings: { since: "2026-12-01T05:30:00Z", team: ["lead"] },
    updated: "2026-12-04",
    sincePulls: [
      { number: 1, author: { login: "alice", is_bot: false } },
      { number: 2, author: { login: "lead", is_bot: false } },
      { number: 3, author: { login: "dependabot", is_bot: true } },
    ],
    mergedPulls: [
      { number: 10, title: "feat: staged work", author: { login: "alice", is_bot: false }, baseRefName: "feat/pool", headRefName: "feat/child", mergedAt: "2026-12-02T10:00:00Z", headRefOid: "aaa" },
      { number: 11, title: "fix: main work", author: { login: "bob", is_bot: false }, baseRefName: "main", headRefName: "fix/main", mergedAt: "2026-12-03T10:00:00Z", headRefOid: "bbb" },
      { number: 12, title: "ci: core work", author: { login: "lead", is_bot: false }, baseRefName: "main", headRefName: "ci/core", mergedAt: "2026-12-03T12:00:00Z", headRefOid: "ccc" },
      { number: 13, title: "feat: landed child", author: { login: "alice", is_bot: false }, baseRefName: "feat/landed", headRefName: "feat/l1", mergedAt: "2026-12-02T12:00:00Z", headRefOid: "ddd" },
      { number: 90, title: "feat: land branch", author: { login: "lead", is_bot: false }, baseRefName: "main", headRefName: "feat/landed", mergedAt: "2026-12-03T15:00:00Z", headRefOid: "eee" },
    ],
    openPulls: [
      { number: 811, author: { login: "lead", is_bot: false }, headRefName: "feat/pool" },
      { number: 20, author: { login: "alice", is_bot: false }, headRefName: "fix/next" },
      { number: 21, author: { login: "unmerged-dev", is_bot: false }, headRefName: "feat/new" },
    ],
  });

  assert.equal(built.developers, 1);
  assert.equal(built.pullRequests.length, 3);
  assert.deepEqual(built.pullRequests[0], {
    user: "alice", pr: 10, title: "feat: staged work", baseRefName: "feat/pool", mergedAt: "2026-12-02", headSha: "aaa", stagedIn: 811,
  });
  assert.equal(built.pullRequests[1].baseRefName, "main");
  assert.equal(built.pullRequests[1].stagedIn, undefined);
  assert.deepEqual(built.pullRequests[2], {
    user: "alice", pr: 13, title: "feat: landed child", baseRefName: "feat/landed", mergedAt: "2026-12-02", headSha: "ddd", landedIn: 90,
  });
  const html = leaderboardBody({
    repo: "org/repo",
    pageSize: 10,
    developers: 1,
    raised: 2,
    topScore: 10,
    spotlights: [],
    maintainers: [],
    people: [{
      rank: 1,
      user: "alice",
      score: 10,
      openCount: 0,
      craftStandout: false,
      pulls: [
        { ...built.pullRequests[0], url: "https://github.com/org/repo/pull/10", stagedUrl: "https://github.com/org/repo/pull/811" },
        { ...built.pullRequests[2], url: "https://github.com/org/repo/pull/13", stagedUrl: null },
      ],
    }],
  });
  assert.match(html, /#10 <span class="lb-chip-tag">staged in #811<\/span>/);
  assert.match(html, /pull\/13" title="feat: landed child \(merged to main via #90\)"[^>]*data-merged>#13<\/a>/);
  assert.deepEqual(built.openCounts, { alice: 1 });
  assert.equal(built.maintainers.length, 1);
  assert.equal(built.maintainers[0].user, "lead");

  const unjudged = findUnjudged(built.pullRequests, [{ number: 10, headSha: "old-sha" }]);
  assert.deepEqual(unjudged.map((p) => p.pr), [10, 11, 13]);
});
