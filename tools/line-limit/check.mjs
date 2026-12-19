import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { extname } from "node:path";

const LIMIT = 500;
const CHECKED = new Set([".rs", ".ts", ".mjs", ".js", ".css", ".html", ".json", ".toml", ".yml", ".yaml", ".md"]);
const EXEMPT = [/(^|\/)package-lock\.json$/, /(^|\/)Cargo\.lock$/, /^backend\/desktop\/gen\//];

const tracked = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], {
  encoding: "utf8",
})
  .split("\0")
  .filter((path) => path && CHECKED.has(extname(path)) && !EXEMPT.some((rule) => rule.test(path)));

const offenders = tracked
  .map((path) => ({ path, lines: readFileSync(path, "utf8").split("\n").length }))
  .filter(({ lines }) => lines > LIMIT);

offenders.forEach(({ path, lines }) => console.error(`${path}: ${lines} lines (limit ${LIMIT})`));
console.log(`checked ${tracked.length} files, ${offenders.length} over the limit`);
process.exitCode = offenders.length ? 1 : 0;
