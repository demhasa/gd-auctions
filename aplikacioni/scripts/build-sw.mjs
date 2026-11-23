/** Writes public/sw.js with a unique version so every deployment triggers the update prompt. */
import fs from "node:fs";

const version = (process.env.VERCEL_GIT_COMMIT_SHA ?? "").slice(0, 12) || Date.now().toString(36);
const template = fs.readFileSync("scripts/sw.template.js", "utf8");
fs.writeFileSync("public/sw.js", template.replace("__VERSION__", version));
console.log(`public/sw.js written (version ${version})`);
