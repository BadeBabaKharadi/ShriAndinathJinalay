import { chmod, copyFile, mkdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

if (process.env.CI === "true" || process.env.CI === "1") {
  process.exit(0);
}

try {
  const hooksPath = execFileSync("git", ["rev-parse", "--git-path", "hooks"], {
    cwd: root,
    encoding: "utf8",
  }).trim();
  const hooksDirectory = path.resolve(root, hooksPath);
  await mkdir(hooksDirectory, { recursive: true });

  for (const hookName of ["pre-commit", "pre-push"]) {
    const destination = path.join(hooksDirectory, hookName);
    await copyFile(path.join(root, ".githooks", hookName), destination);
    await chmod(destination, 0o755);
  }

  console.log(
    "Installed the repository Prettier pre-commit and pre-push hooks.",
  );
} catch (error) {
  if (error.status !== 128 && error.code !== "ENOENT") {
    console.warn("Could not install the optional Git hook:", error.message);
  }
}
