import { execFileSync, spawnSync } from "node:child_process";

const mode = process.argv[2];
if (mode !== "--write" && mode !== "--check") {
  console.error("Usage: node scripts/format-changed.mjs --write|--check");
  process.exit(2);
}

function gitOutput(args) {
  return execFileSync("git", args, { encoding: "utf8" })
    .split("\0")
    .filter(Boolean);
}

function hasCommit(ref) {
  return spawnSync("git", ["cat-file", "-e", `${ref}^{commit}`], {
    stdio: "ignore",
  }).status === 0;
}

const eventBefore = process.env.FORMAT_BASE_SHA || process.env.GITHUB_EVENT_BEFORE;
const candidateBase =
  eventBefore && !/^0+$/.test(eventBefore)
    ? eventBefore
    : hasCommit("origin/master")
      ? "origin/master"
      : "HEAD^";

if (!hasCommit(candidateBase)) {
  console.error(
    "Cannot determine the formatting comparison base. Set FORMAT_BASE_SHA to the target branch commit.",
  );
  process.exit(2);
}

const changedFiles = new Set([
  ...gitOutput([
    "diff",
    "--name-only",
    "--diff-filter=ACMR",
    "-z",
    `${candidateBase}...HEAD`,
  ]),
  ...gitOutput(["diff", "--name-only", "--diff-filter=ACMR", "-z"]),
  ...gitOutput([
    "diff",
    "--cached",
    "--name-only",
    "--diff-filter=ACMR",
    "-z",
  ]),
]);

const files = [...changedFiles]
  .filter((file) => /\.(?:c?js|mjs|json|html|css|md|ya?ml)$/.test(file))
  .sort();

if (files.length === 0) {
  console.log("No changed Prettier-supported files to validate.");
  process.exit(0);
}

console.log(
  `${mode === "--write" ? "Formatting" : "Checking"} ${files.length} changed file(s):`,
);
for (const file of files) console.log(`  ${file}`);

const result = spawnSync(
  "npx",
  [
    "--no-install",
    "prettier",
    mode,
    "--ignore-unknown",
    ...files,
  ],
  { stdio: "inherit", shell: process.platform === "win32" },
);

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}
