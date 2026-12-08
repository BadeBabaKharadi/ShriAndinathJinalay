import { execFileSync, spawnSync } from "node:child_process";

const stagedFiles = execFileSync(
  "git",
  ["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"],
  { encoding: "utf8" },
)
  .split("\0")
  .filter(Boolean);

const files = stagedFiles.filter((file) =>
  /\.(?:c?js|mjs|json|html|css|md|ya?ml)$/.test(file),
);

if (files.length === 0) process.exit(0);

for (const file of files) {
  const unstagedChanges = spawnSync("git", ["diff", "--quiet", "--", file]);
  if (unstagedChanges.status !== 0) {
    console.error(
      `Prettier hook stopped: ${file} also has unstaged edits. Stage or stash those edits to avoid accidentally including them.`,
    );
    process.exit(1);
  }
}

const format = spawnSync(
  "npx",
  ["--no-install", "prettier", "--write", "--ignore-unknown", ...files],
  { stdio: "inherit", shell: process.platform === "win32" },
);
if (format.status !== 0) process.exit(format.status ?? 1);

const verify = spawnSync(
  "npx",
  ["--no-install", "prettier", "--check", "--ignore-unknown", ...files],
  { stdio: "inherit", shell: process.platform === "win32" },
);
if (verify.status !== 0) {
  console.error("Prettier verification failed; staged files were not updated.");
  process.exit(verify.status ?? 1);
}

execFileSync("git", ["add", "--", ...files], { stdio: "inherit" });
