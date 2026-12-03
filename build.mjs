// Static build: copy the hand-written site and the installers into out/, render the text
// pages into the shared layout, and write the sitemap.
// Every URL in site/ is relative, so the same build works at optics-framework.org/
// and under a branch preview path like optics-framework.org/<branch>/.
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { buildDocs } from "./lib/docs.mjs";
import { loadProof, proofBand, proofMarkdown } from "./lib/proof.mjs";
import { releasesBody, releasesMarkdown } from "./lib/releases.mjs";
import { leaderboardBody, leaderboardMarkdown, loadLeaderboard } from "./lib/leaderboard.mjs";
import { loadRun, runBody, runCard, runMarkdown } from "./lib/run.mjs";
import { nested, playTabs, playUrl } from "./lib/play.mjs";
import { STAR_NOTE, siteFooter } from "./lib/footer.mjs";
import { buildEngine } from "./lib/engine.mjs";
import { blogArticle, blogBand, blogFeed, blogJsonLd, blogLlmsLines, blogMarkdown, blogMarkdownBand, blogPage, loadBlog } from "./lib/blog.mjs";
import { explainBody, explainMarkdown, loadCatalogue, loadExamples } from "./lib/explain.mjs";

const ORIGIN = "https://optics-framework.org";

// GitHub Pages serves `/about` from about.html, so each page is published as <path>.html.
const PAGES = [
  { src: "pages/about.html", path: "about", title: "About Optics", description: "What Optics is, how it works and how it is licensed." },
  { src: "pages/contact.html", path: "contact", title: "Contact the Optics team", description: "Where to report bugs, ask questions and disclose security issues." },
  { src: "pages/privacy.html", path: "privacy", title: "Privacy at Optics", description: "What optics-framework.org, the install scripts and the framework collect: no cookies and nothing loaded from other servers." },
];

// GitHub Pages answers every missing path with the root 404.html, at any depth, so its
// asset URLs are absolute from the deploy's base path rather than relative.
const NOT_FOUND = { src: "pages/404.html", title: "Page not found · Optics", description: "This page does not exist on optics-framework.org." };

function render(page, { root, home, canonical }) {
  const layout = readFileSync("pages/_layout.html", "utf8");
  const values = {
    title: page.title,
    description: page.description,
    canonical: canonical ? `<link rel="canonical" href="${canonical}">` : "",
    head: page.head ?? "",
    root,
    home,
    footer: footer(root, home),
  };
  return layout
    .replace("{{body}}", () => (page.body ?? readFileSync(page.src, "utf8")).trimEnd())
    .replace(/\{\{(\w+)\}\}/g, (_, key) => values[key]);
}

// The last commit to touch a file, so lastmod moves only when the page does.
function lastModified(file) {
  try {
    const date = execFileSync("git", ["log", "-1", "--format=%cs", "--", file], { encoding: "utf8" }).trim();
    if (date) return date;
  } catch {}
  return statSync(file).mtime.toISOString().slice(0, 10);
}

function sitemap(entries) {
  const urls = entries
    .map(({ loc, lastmod }) => `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

// The Markdown twin of a text page. Those pages use only headings, paragraphs, links,
// bold and inline code; any other tag stops the build rather than being dropped from the twin.
// Links become absolute so the text still works inside llms-full.txt.
function pageMarkdown(html) {
  const md = html
    .replace(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g, (_, href, text) => `[${text}](${new URL(href, `${ORIGIN}/`).href})`)
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/g, "`$1`")
    .replace(/<strong>([\s\S]*?)<\/strong>/g, "**$1**")
    .replace(/\s*<h([1-6])[^>]*>([\s\S]*?)<\/h\1>\s*/g, (_, level, text) => `\n\n${"#".repeat(level)} ${text}\n\n`)
    .replace(/\s*<p[^>]*>([\s\S]*?)<\/p>\s*/g, "\n\n$1\n\n");
  const leftover = /<\/?[a-z][^>]*>/i.exec(md);
  if (leftover) throw new Error(`pageMarkdown cannot convert ${leftover[0]}`);
  return `${md.replace(/\n{3,}/g, "\n\n").trim()}\n`;
}

const base = process.env.PAGES_BASE_PATH ?? "";
const proof = loadProof();
const footer = (root, home, night) => siteFooter({ root, home, night, latest: proof.github.releases[0] });

rmSync("out", { recursive: true, force: true });
cpSync("site", "out", { recursive: true });
cpSync("public", "out", { recursive: true });
cpSync("out/install.sh", "out/install");

for (const page of PAGES) {
  const head = `<link rel="alternate" type="text/markdown" href="${page.path}.md" title="${page.title}, as Markdown">`;
  writeFileSync(`out/${page.path}.html`, render({ ...page, head }, { root: "", home: "./", canonical: `${ORIGIN}/${page.path}` }));
  writeFileSync(`out/${page.path}.md`, pageMarkdown(readFileSync(page.src, "utf8")));
}
writeFileSync("out/404.html", render(NOT_FOUND, { root: `${base}/`, home: `${base}/` }));

// Every playground but the engine lives at playground/<path>; its old address forwards there.
mkdirSync("out/playground", { recursive: true });
function writePlay(page, body, markdown) {
  const head = [
    `<link rel="alternate" type="text/markdown" href="${page.path}.md" title="${page.title}, as Markdown">`,
    ...page.styles.map((f) => `<link rel="stylesheet" href="../${f}">`),
  ].join("\n  ");
  const html = render({ ...page, head, body: playTabs(page.path) + nested(body) }, { root: "../", home: "../", canonical: `${ORIGIN}/${playUrl(page.path)}` });
  writeFileSync(`out/playground/${page.path}.html`, html);
  writeFileSync(`out/playground/${page.path}.md`, markdown);
}
function forward(page) {
  const to = playUrl(page.path);
  const head = `<link rel="alternate" type="text/markdown" href="${page.path}.md" title="${page.title}, as Markdown">\n  <meta name="robots" content="noindex">\n  <script>location.replace("${to}" + location.search + location.hash);</script>\n  <noscript><meta http-equiv="refresh" content="0; url=${to}"></noscript>`;
  const body = `      <h1 class="h2">${page.title}</h1>\n      <p class="lede">This page moved to <a href="${to}">optics-framework.org/${to}</a>.</p>\n`;
  writeFileSync(`out/${page.path}.html`, render({ ...page, head, body }, { root: "", home: "./", canonical: `${ORIGIN}/${to}` }));
  writeFileSync(`out/${page.path}.md`, `# ${page.title}\n\nThis page moved to ${ORIGIN}/${to}. Its Markdown is at ${ORIGIN}/${to}.md.\n`);
}

// A real run of the Birch suite against the real Birch app, replayed from the files Optics wrote.
const run = loadRun();
const RUN_PAGE = {
  path: "run",
  title: "A real Optics run against Birch",
  description: "Optics ran the Birch suite against two releases of the Birch web app. Step through what it saw, how it found each element, how long each step took and why one run failed, then run it yourself.",
  styles: ["replay.css"],
};
writePlay(RUN_PAGE, runBody(readFileSync("pages/run.html", "utf8"), run, ORIGIN), runMarkdown(run, ORIGIN));
// The playground runs the real engine in the page, loaded from out/engine/ when asked.
const PLAYGROUND = {
  src: "pages/playground.html",
  path: "playground",
  title: "Optics playground: run the real engine in your browser",
  description: "Edit a YAML suite and run it with optics-framework 1.11.5 on Python in WebAssembly, against a demo shop app in the page.",
};
const engine = await buildEngine();
writeFileSync(
  "out/playground.html",
  render(
    {
      ...PLAYGROUND,
      body: playTabs("playground") + readFileSync(PLAYGROUND.src, "utf8").replace("{{engine}}", () => JSON.stringify(engine)),
      head: `<link rel="alternate" type="text/markdown" href="playground.md" title="${PLAYGROUND.title}, as Markdown">\n  <link rel="stylesheet" href="playground.css">\n  <link rel="stylesheet" href="engine.css">`,
    },
    { root: "", home: "./", canonical: `${ORIGIN}/playground` },
  ),
);
cpSync("pages/playground.md", "out/playground.md");
const POPUPS_PAGE = {
  src: "pages/popups.html",
  path: "popups",
  title: "Optics popups playground: rules that close the popups that block a step",
  description: "Throw cookie banners, permission prompts, a session timeout and a clingy spin wheel at a demo shop app, then watch the real Optics popup guard close each one with a rule.",
  styles: ["playground.css", "engine.css", "popups.css"],
};
writePlay(POPUPS_PAGE, readFileSync(POPUPS_PAGE.src, "utf8").replace("{{engine}}", () => JSON.stringify(engine)), readFileSync("pages/popups.md", "utf8"));

// The playgrounds that left the homepage, each a tab beside the engine, the run and /explain.
const PLAY_PAGES = [
  {
    src: "pages/ship.html",
    path: "ship",
    title: "Ship a release: break an Optics test, then ship a hundred",
    description: "Change the sign-in button of a demo shop app and watch Optics climb its locator ladder, then simulate release after release and count the false failures.",
    styles: ["playground.css", "sim.css"],
  },
  {
    src: "pages/hard-targets.html",
    path: "hard-targets",
    title: "Hard targets: locked phones, TVs, games and more with Optics",
    description: "A locked phone through Bluetooth and a camera, a TV through its remote, a game through OCR: each hard flow, with the suite lines that drive it.",
    styles: ["playground.css", "wild.css"],
  },
];
for (const page of PLAY_PAGES) writePlay(page, readFileSync(page.src, "utf8"), readFileSync(page.src.replace(/\.html$/, ".md"), "utf8"));

// The blog lists articles, videos and posts, hosted here or elsewhere, from any author:
// /blog, its Markdown twin, an RSS feed, and the latest four on the homepage
// (both the HTML and the Markdown twin).
const blog = loadBlog();
const BLOG_PAGE = {
  path: "blog",
  title: "Optics blog: articles, videos and posts",
  description: "Articles, videos and posts about Optics, the open-source test automation framework. Guides and announcements from the Optics team, plus posts from the community.",
  body: blogPage(blog),
  head: `<link rel="alternate" type="application/rss+xml" href="feed.xml" title="Optics blog">\n  <link rel="alternate" type="text/markdown" href="blog.md" title="Optics blog, as Markdown">\n  <script type="application/ld+json">\n${blogJsonLd(blog, ORIGIN)}\n  </script>`,
};
writeFileSync("out/blog.html", render(BLOG_PAGE, { root: "", home: "./", canonical: `${ORIGIN}/blog` }));
writeFileSync("out/blog.md", blogMarkdown(blog, ORIGIN));
writeFileSync("out/feed.xml", blogFeed(blog, ORIGIN));

// /explain: a suite editor that explains each row and predicts optics dry_run in the browser.
const catalogue = loadCatalogue();
const explainExamples = loadExamples();
const EXPLAIN_PAGE = {
  src: "pages/explain.html",
  path: "explain",
  title: "Explain an Optics suite, row by row",
  description: "Edit an Optics test suite in CSV or YAML and see what each row does, how each element is found and what optics dry_run reports, live in your browser.",
  styles: ["explain.css"],
};
writePlay(EXPLAIN_PAGE, explainBody(catalogue, explainExamples), explainMarkdown(catalogue, explainExamples, ORIGIN));
for (const page of [RUN_PAGE, ...PLAY_PAGES, EXPLAIN_PAGE]) forward(page);
// out/playground/ exists for the playgrounds, so Pages would answer /playground/ with a 404 instead of playground.html.
writeFileSync(
  "out/playground/index.html",
  `<!doctype html>\n<meta charset="utf-8">\n<title>Optics playground</title>\n<link rel="canonical" href="${ORIGIN}/playground">\n<meta name="robots" content="noindex">\n<meta http-equiv="refresh" content="0; url=../playground">\n<a href="../playground">Optics playground</a>\n`,
);
cpSync("pages/playground.md", "out/playground/index.md");

// Articles hosted here: blog/<slug>.html and its Markdown twin, canonical to this site.
const articles = blog.items.filter((item) => item.slug);
const articleSrc = (item) => `content/blog/${item.slug}.md`;
mkdirSync("out/blog", { recursive: true });
for (const item of articles) {
  const { body, head, markdown, description } = blogArticle(item, { origin: ORIGIN, modified: lastModified(articleSrc(item)) });
  const page = { title: `${item.title} · Optics blog`, description, body, head };
  writeFileSync(`out/blog/${item.slug}.html`, render(page, { root: "../", home: "../", canonical: `${ORIGIN}/blog/${item.slug}` }));
  writeFileSync(`out/blog/${item.slug}.md`, markdown);
}
// out/blog/ exists for the articles, so Pages would answer /blog/ with a 404 instead of blog.html.
writeFileSync(
  "out/blog/index.html",
  `<!doctype html>\n<meta charset="utf-8">\n<title>Optics blog</title>\n<link rel="canonical" href="${ORIGIN}/blog">\n<meta name="robots" content="noindex">\n<meta http-equiv="refresh" content="0; url=../blog">\n<a href="../blog">Optics blog</a>\n`,
);
writeFileSync("out/blog/index.md", blogMarkdown(blog, ORIGIN));
const fill = (file, marker, text) => {
  const page = readFileSync(file, "utf8");
  if (!page.includes(marker)) throw new Error(`${file} lost its ${marker} marker`);
  writeFileSync(file, page.replace(marker, () => text));
};
fill("out/index.html", "<!-- blog:latest -->", blogBand(blog));
fill("out/index.md", "<!-- blog:latest -->", blogMarkdownBand(blog, ORIGIN));
const headlines = JSON.parse(readFileSync("site/release.json", "utf8")).releases;
fill("out/index.html", "<!-- proof -->", proofBand(proof, headlines));
// The release history. Old links to the simulator, which used to live here, carry ?sim= or #simulator.
const RELEASES_PAGE = {
  path: "releases",
  title: "Optics releases: what each version added",
  description: "Every published release of optics-framework, newest first, with the features each one added and how many fixes it shipped.",
  body: releasesBody(proof, headlines, ORIGIN),
  head: `<link rel="alternate" type="text/markdown" href="releases.md" title="Optics releases, as Markdown">\n  <link rel="stylesheet" href="proof.css">\n  <script>if (/[?&]sim=/.test(location.search) || location.hash === "#simulator") location.replace("playground/ship" + location.search + location.hash);</script>`,
};
writeFileSync("out/releases.html", render(RELEASES_PAGE, { root: "", home: "./", canonical: `${ORIGIN}/releases` }));
writeFileSync("out/releases.md", releasesMarkdown(proof, headlines));
// Contributors ranked by the score of their pull requests, from content/leaderboard.json.
const leaderboard = loadLeaderboard();
const LEADERBOARD_PAGE = {
  path: "leaderboard",
  title: "Optics leaderboard: top contributors",
  description: "Contributors to Optics ranked by the score of their pull requests, with each GitHub profile and pull request.",
  body: leaderboardBody(leaderboard),
  head: `<link rel="alternate" type="text/markdown" href="leaderboard.md" title="Optics leaderboard, as Markdown">\n  <link rel="stylesheet" href="leaderboard.css">\n  <script src="leaderboard.js" defer></script>`,
};
writeFileSync("out/leaderboard.html", render(LEADERBOARD_PAGE, { root: "", home: "./", canonical: `${ORIGIN}/leaderboard` }));
writeFileSync("out/leaderboard.md", leaderboardMarkdown(leaderboard));
fill("out/index.html", "<!-- footer -->", footer("", "", true));
fill("out/index.html", "<!-- run:card -->", `<div class="run-card">${runCard(run)}</div>`);
const filmChapters = readFileSync("site/media/optics-film-chapters.vtt", "utf8")
  .split(/\n\n+/)
  .map((cue) => cue.match(/(\d+):(\d+):([\d.]+) --> [^\n]+\n(.+)/))
  .filter(Boolean)
  .map(([, h, m, s, title]) => {
    const t = +h * 3600 + +m * 60 + +s;
    const stamp = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
    return `<li><button type="button" data-t="${t}"><span>${stamp}</span>${title.trim()}</button></li>`;
  });
fill("out/index.html", "<!-- film:chapters -->", `<ol aria-label="Chapters">${filmChapters.join("")}</ol>`);

fill("out/index.md", "<!-- proof -->", proofMarkdown(proof, headlines, ORIGIN));
fill("out/llms.txt", "<!-- blog:articles -->", blogLlmsLines(blog, ORIGIN));
fill("out/ai.txt", "{{lastmod}}", lastModified("site/ai.txt"));

// Agent Skills discovery index (v0.2.0), one entry per <name>/SKILL.md, so each digest
// always matches the file as published.
const SKILLS = ".well-known/agent-skills";
const skills = readdirSync(`site/${SKILLS}`, { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map(({ name }) => {
    const file = readFileSync(`site/${SKILLS}/${name}/SKILL.md`);
    const front = file.toString("utf8");
    if (/^name: (.+)$/m.exec(front)?.[1] !== name) throw new Error(`${SKILLS}/${name}/SKILL.md must be named ${name}`);
    return {
      name,
      type: "skill-md",
      description: /^description: (.+)$/m.exec(front)[1],
      url: `/${SKILLS}/${name}/SKILL.md`,
      digest: `sha256:${createHash("sha256").update(file).digest("hex")}`,
    };
  });
writeFileSync(
  `out/${SKILLS}/index.json`,
  JSON.stringify({ $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json", skills }, null, 2) + "\n",
);
// The same list as Markdown: the Optics MCP server sends agents here before a whole task.
writeFileSync(
  "out/skills.md",
  [
    "# Optics skills",
    "",
    "> Each skill is the procedure for one whole task with Optics. Fetch the one that fits your task and follow it. You do not have to install it.",
    "",
    ...skills.map((s) => `- [${s.name}](${ORIGIN}${s.url}): ${s.description}`),
    "",
    `For a keyword, a setting or an error code, read the docs index: ${ORIGIN}/docs/llms.txt`,
    "",
  ].join("\n"),
);

// The documentation: docs/*.md rendered into out/docs/, with a Markdown twin per page.
const docs = buildDocs({ lastModified, footer });

// Every page in one file for agents: the homepage, about and contact, the docs in reading
// order (without the Contribute section), then privacy. The articles stay out to keep the
// file under about 500 KB.
const fullText = (path, file) => `Source: ${ORIGIN}/${path}\n\n${readFileSync(file, "utf8").trim()}\n`;
const llmsFull = [
  `# Optics, full text\n\n> Every page of optics-framework.org in one file: the homepage, the hard targets, about and contact, every docs page in reading order except the Contribute section, then privacy. The docs index is ${ORIGIN}/docs/llms.txt and the blog articles are listed at ${ORIGIN}/blog.md.\n`,
  fullText("", "out/index.md"),
  fullText("playground/hard-targets", "out/playground/hard-targets.md"),
  fullText("about", "out/about.md"),
  fullText("contact", "out/contact.md"),
  ...docs.markdown,
  fullText("privacy", "out/privacy.md"),
].join("\n---\n\n");
if (llmsFull.length > 500_000) console.warn(`llms-full.txt is ${llmsFull.length} characters, over the 500,000 budget`);
writeFileSync("out/llms-full.txt", llmsFull);

writeFileSync(
  "out/sitemap.xml",
  sitemap([
    { loc: `${ORIGIN}/`, lastmod: lastModified("site/index.html") },
    ...[...PAGES, PLAYGROUND].map((page) => ({ loc: `${ORIGIN}/${page.path}`, lastmod: lastModified(page.src) })),
    ...[POPUPS_PAGE, ...PLAY_PAGES].map((page) => ({ loc: `${ORIGIN}/${playUrl(page.path)}`, lastmod: lastModified(page.src) })),
    { loc: `${ORIGIN}/blog`, lastmod: lastModified("content/blog.json") },
    ...articles.map((item) => ({ loc: `${ORIGIN}/blog/${item.slug}`, lastmod: lastModified(articleSrc(item)) })),
    { loc: `${ORIGIN}/playground/run`, lastmod: lastModified("site/runs/birch-run.js") },
    { loc: `${ORIGIN}/playground/explain`, lastmod: lastModified(EXPLAIN_PAGE.src) },
    { loc: `${ORIGIN}/releases`, lastmod: proof.github.releases[0].date },
    { loc: `${ORIGIN}/leaderboard`, lastmod: leaderboard.updated },
    ...docs.entries,
  ]),
);

// Fingerprint every local asset a page links to (stylesheets, scripts, media) so a deploy
// never pairs new HTML with a cached old file. Docs pages sit in folders, so their links
// start with "../".
const hash = (f) => createHash("sha256").update(readFileSync(`out/${f}`)).digest("hex").slice(0, 10);
const htmlFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? htmlFiles(`${dir}/${e.name}`) : e.name.endsWith(".html") ? [`${dir}/${e.name}`] : [],
  );
for (const file of htmlFiles("out")) {
  const page = readFileSync(file, "utf8")
    .replace(
      /(href|src|poster)="((?:\.\.\/)+|(?:\/[\w.-]+)*\/)?((?:runs\/)?[\w-]+\.(?:css|js)|media\/[^"?#]+)"/g,
      (_, attr, prefix = "", asset) => `${attr}="${prefix}${asset}?v=${hash(asset)}"`,
    )
    .replace(/<body([^>]*)>/, "<body$1><!--email_off-->")
    .replace("</body>", "<!--/email_off--></body>");
  writeFileSync(file, page);
}

// llms.txt files keep their link-list layout, agents.md asks in its Report step, and the skills keep the digests above.
const agentFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? e.name === ".well-known" ? [] : agentFiles(`${dir}/${e.name}`)
      : /\.md$|^llms-full\.txt$/.test(e.name) && `${dir}/${e.name}` !== "out/agents.md" ? [`${dir}/${e.name}`] : [],
  );
for (const file of agentFiles("out")) writeFileSync(file, `${readFileSync(file, "utf8").trimEnd()}\n\n---\n\n${STAR_NOTE}\n`);
console.log("built out/");
