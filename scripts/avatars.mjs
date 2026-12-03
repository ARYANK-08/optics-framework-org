// Downloads each leaderboard contributor's GitHub avatar into site/media/avatars/<user>.<png|jpg|…>, named by its real type.
// The page never hot-links GitHub (the privacy page promises nothing loads from other servers),
// so run this after editing content/leaderboard/pull-requests.json and commit the files.
// A user GitHub has no avatar for keeps the initials. Avatars already saved are skipped.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const AVATAR_DIR = "site/media/avatars";
const AVATAR_SIZE = 96;
const EXTENSION_FOR_TYPE = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
const saved = (user) => Object.values(EXTENSION_FOR_TYPE).some((extension) => existsSync(`${AVATAR_DIR}/${user}.${extension}`));

const { pullRequests } = JSON.parse(readFileSync("content/leaderboard/pull-requests.json", "utf8"));
mkdirSync(AVATAR_DIR, { recursive: true });

for (const user of new Set(pullRequests.map((pull) => pull.user))) {
  if (saved(user)) continue;
  try {
    const response = await fetch(`https://github.com/${encodeURIComponent(user)}.png?size=${AVATAR_SIZE}`);
    const extension = EXTENSION_FOR_TYPE[(response.headers.get("content-type") ?? "").split(";")[0]];
    if (!response.ok || !extension) throw new Error(`HTTP ${response.status}`);
    writeFileSync(`${AVATAR_DIR}/${user}.${extension}`, Buffer.from(await response.arrayBuffer()));
    console.log(`saved ${user}`);
  } catch (error) {
    console.log(`no avatar for ${user} (${error.message}), keeping initials`);
  }
}
