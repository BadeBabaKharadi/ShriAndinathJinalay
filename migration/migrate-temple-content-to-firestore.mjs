import process from "node:process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { FIRESTORE_DATABASE_ID } from "../functions/config.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const apply = process.argv.includes("--apply");
const confirmed = process.argv.includes("--confirm-production");
const backupDirectory = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "backups",
);

async function readJson(relativePath) {
  return JSON.parse(await readFile(path.join(root, relativePath), "utf8"));
}

function slug(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 120);
}

const [quotes, calendar, memories, gallery, home] = await Promise.all([
  readJson("data/announcements.json"),
  readJson("data/hindu-calendar.json"),
  readJson("data/temple-highlights.json"),
  readJson("data/temple-gallery.json"),
  readJson("data/home.json"),
]);

if (
  !Array.isArray(quotes) ||
  !Array.isArray(calendar) ||
  !Array.isArray(memories) ||
  !Array.isArray(gallery)
) {
  throw new Error("Expected all legacy content sources to be JSON arrays.");
}

const schedule = [
  { id: "abhishek", title: "अभिषेक प्रारंभ", startTime: "07:20", order: 1 },
  {
    id: "shantidhara",
    title: "शांतिधारा प्रारंभ",
    startTime: "07:40",
    order: 2,
  },
];

const records = [
  ...quotes.map((text, index) => ({
    collection: "jainQuotes",
    id: "quote-" + String(index + 1).padStart(4, "0"),
    data: {
      text: String(text),
      order: index + 1,
      status: "published",
      source: "data/announcements.json",
    },
  })),
  ...calendar.map((entry) => ({
    collection: "jainCalendar",
    id: entry.date,
    data: {
      ...entry,
      status: "published",
      source: "data/hindu-calendar.json",
    },
  })),
  ...memories.map((entry) => ({
    collection: "templeMemories",
    id: entry.id || slug(entry.date + "-" + entry.tithi),
    data: {
      ...entry,
      status: "published",
      source: "data/temple-highlights.json",
    },
  })),
  ...gallery.map((entry, index) => ({
    collection: "templeGallery",
    id: slug(entry.fileName || entry.title || "gallery-" + index),
    data: {
      ...entry,
      order: index + 1,
      status: "published",
      source: "data/temple-gallery.json",
    },
  })),
  {
    collection: "templeAnnouncements",
    id: "muni-shri-suparshva-sagar-2026-12-03",
    data: {
      startDate: "2026-12-03",
      endDate: "2026-12-04",
      title: "मुनि श्री सुपार्श्व सागर जी विराजमान",
      description: "३ एवं ४ दिसंबर २०२६",
      status: "published",
      priority: 10,
    },
  },
  {
    collection: "templeSiteSettings",
    id: "public",
    data: {
      defaultSchedule: schedule,
      site: {
        title: "श्री १००८ आदिनाथ दिगंबर जैन मंदिर, खराड़ी, पुणे",
        location: home.location || "ड्रीम्स वीरोदय सोसाइटी, खराड़ी, पुणे",
        heroImageUrl:
          "https://badebabakharadi.com/images/temple/badebaba-hero.jpg",
        heroImageAlt: "श्री 1008 आदिनाथ भगवान बड़े बाबा का मूल मंदिर दर्शन",
      },
      legacyHome: home,
      status: "published",
    },
  },
];

const sourceHash = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
for (const record of records) {
  record.data.sourceHash = sourceHash(record.data);
}

console.log(
  JSON.stringify(
    {
      mode: apply ? "APPLY" : "DRY_RUN",
      project: "jain-community-platform",
      database: FIRESTORE_DATABASE_ID,
      counts: records.reduce((counts, record) => {
        counts[record.collection] = (counts[record.collection] || 0) + 1;
        return counts;
      }, {}),
      totalDocuments: records.length,
      destructiveDeletes: 0,
    },
    null,
    2,
  ),
);

if (!apply) {
  console.log(
    "Dry run only. No Firebase connection or writes were performed. Use --apply --confirm-production " +
      "after reviewing the backup and deployment plan.",
  );
  process.exit(0);
}

if (!confirmed) {
  throw new Error(
    "Refusing production writes without both --apply and --confirm-production.",
  );
}

const app = initializeApp({
  credential: applicationDefault(),
  projectId: "jain-community-platform",
});
const db = getFirestore(app, FIRESTORE_DATABASE_ID);
const backup = {
  createdAt: new Date().toISOString(),
  projectId: "jain-community-platform",
  databaseId: FIRESTORE_DATABASE_ID,
  documents: [],
  createdDocuments: [],
};
const unchanged = [];
const pending = [];

for (let offset = 0; offset < records.length; offset += 400) {
  const chunk = records.slice(offset, offset + 400);
  const refs = chunk.map((record) =>
    db.collection(record.collection).doc(record.id),
  );
  const snapshots = await db.getAll(...refs);

  for (let index = 0; index < chunk.length; index += 1) {
    const record = chunk[index];
    const snapshot = snapshots[index];

    if (
      snapshot.exists &&
      snapshot.get("sourceHash") === record.data.sourceHash
    ) {
      unchanged.push(record.collection + "/" + record.id);
      continue;
    }

    if (snapshot.exists) {
      backup.documents.push({
        collection: record.collection,
        id: record.id,
        data: snapshot.data(),
      });
    } else {
      backup.createdDocuments.push({
        collection: record.collection,
        id: record.id,
        sourceHash: record.data.sourceHash,
      });
    }

    pending.push({
      ref: refs[index],
      data: {
        ...record.data,
        createdAt: snapshot.exists
          ? snapshot.get("createdAt") || FieldValue.serverTimestamp()
          : FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      },
    });
  }
}

await mkdir(backupDirectory, { recursive: true });
const backupPath = path.join(
  backupDirectory,
  "temple-content-" +
    new Date().toISOString().replaceAll(":", "-") +
    ".json",
);
await writeFile(backupPath, JSON.stringify(backup, null, 2) + "\n", {
  flag: "wx",
});

for (let offset = 0; offset < pending.length; offset += 400) {
  const batch = db.batch();
  for (const entry of pending.slice(offset, offset + 400)) {
    batch.set(entry.ref, entry.data, { merge: true });
  }
  await batch.commit();
}

console.log(
  JSON.stringify(
    {
      migrated: pending.length,
      unchanged: unchanged.length,
      backedUp: backup.documents.length,
      backupPath,
      rollback:
        "Restore backup.documents to their original collection/document IDs with an " +
        "audited operator script.",
    },
    null,
    2,
  ),
);
