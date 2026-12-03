// Downloads each leaderboard contributor's GitHub avatar into site/media/avatars/<user>.png.
// The page never hot-links GitHub (the privacy page promises nothing loads from other servers),
// so run this after editing content/leaderboard/pull-requests.json and commit the files.
// A user GitHub has no avatar for keeps the initials. Avatars already saved are skipped.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const AVATAR_DIR = "site/media/avatars";
const AVATAR_SIZE = 96;

const { pullRequests } = JSON.parse(readFileSync("content/leaderboard/pull-requests.json", "utf8"));
mkdirSync(AVATAR_DIR, { recursive: true });

for (const user of new Set(pullRequests.map((pull) => pull.user))) {
  if (existsSync(`${AVATAR_DIR}/${user}.png`)) continue;
  try {
    const response = await fetch(`https://github.com/${encodeURIComponent(user)}.png?size=${AVATAR_SIZE}`);
    const type = response.headers.get("content-type") ?? "";
    if (!response.ok || !type.startsWith("image/")) throw new Error(`HTTP ${response.status}`);
    writeFileSync(`${AVATAR_DIR}/${user}.png`, Buffer.from(await response.arrayBuffer()));
    console.log(`saved ${user}`);
  } catch (error) {
    console.log(`no avatar for ${user} (${error.message}), keeping initials`);
  }
}
