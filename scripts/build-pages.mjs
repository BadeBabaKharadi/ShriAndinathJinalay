import { cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const outputDirectory = path.join(repositoryRoot, "dist");
const publishPaths = [
  "CNAME",
  "favicon.png",
  "index.html",
  "2026.html",
  "dainik-karyakram.html",
  "gallery.html",
  "temple-gallery.html",
  "404.html",
  "kalash.html",
  "admin-7x9p2.html",
  "pratibha-samman.html",
  "pratibha-admin-4f7c9a.html",
  "october-event-registration.html",
  "booth-registration.html",
  "booth-admin-2026.html",
  "food-admin-a7f3c9d2e4b6815f.html",
  "admin-8f3c2a91d6b74e05.html",
  "stay-admin-b8e1f6a4c9d2730a.html",
  "team.html",
  "components",
  "css",
  "data",
  "images",
  "assets",
  "js",
];

await rm(outputDirectory, { force: true, recursive: true });
await mkdir(outputDirectory, { recursive: true });

for (const publishPath of publishPaths) {
  await cp(
    path.join(repositoryRoot, publishPath),
    path.join(outputDirectory, publishPath),
    {
      recursive: true,
    },
  );
}

console.log(
  `Built Pages artifact in ${path.relative(repositoryRoot, outputDirectory)}.`,
);
