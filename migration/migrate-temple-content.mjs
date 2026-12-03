import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { FIRESTORE_DATABASE_ID } from "../functions/config.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const apply = process.argv.includes("--apply");
const dbId = process.env.FIRESTORE_DATABASE_ID || FIRESTORE_DATABASE_ID;
const projectId = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT;
const backupDir = path.join(here, "backups");
const now = new Date();

async function json(relativePath) {
  return JSON.parse(await readFile(path.join(root, relativePath), "utf8"));
}
function hash(value) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
function item(type, id, data) {
  return { type, id, data: { ...data, id, status: "published" } };
}

const quotes = await json("data/announcements.json");
const calendar = await json("data/hindu-calendar.json");
const gallery = await json("data/temple-gallery.json");
const memories = await json("data/temple-highlights.json");

const records = [
  ...quotes.map((text, index) => item("quotes", "quote-" + String(index + 1).padStart(3, "0"), { text, sortOrder: index })),
  ...calendar.map((entry) => item("jainCalendar", "date-" + entry.date, entry)),
  ...memories.map((entry) => item("memories", entry.id, {
    date: entry.date,
    tithi: "अश्विन शुक्ल पूर्णिमा (शरद पूर्णिमा)",
    title: "२५ अक्टूबर २०२६",
    items: [
      { label: "मुनि दीक्षा", name: "१०८ मुनि श्री विदित सागर जी" },
      { label: "ऐलक दीक्षा", name: "१०५ ऐलक श्री विजित सागर जी" },
    ],
    legacyTitle: entry.title,
    legacyDescription: entry.description,
  })),
  ...gallery.map((entry, index) => item("gallery", "gallery-" + (index + 1), {
    title: entry.title, alt: entry.title, subtitle: entry.subtitle,
    imageUrl: "images/gallery/" + entry.fileName, sortOrder: index,
  })),
  item("hero", "temple-hero", {
    title: "श्री १००८ आदिनाथ भगवान — बड़े बाबा",
    alt: "श्री 1008 आदिनाथ भगवान बड़े बाबा का मूल मंदिर दर्शन",
    imageUrl: "images/temple/badebaba-hero.jpg", sortOrder: 0,
  }),
  item("schedule", "daily-default", {
    scope: "default", startDate: "2026-01-01", endDate: "2099-12-31",
    items: [
      { time: "07:20", title: "अभिषेक प्रारंभ", sortOrder: 10 },
      { time: "07:40", title: "शांतिधारा प्रारंभ", sortOrder: 20 },
    ],
  }),
];

const unique = new Map();
for (const record of records) {
  const key = record.type + "/" + record.id;
  if (unique.has(key)) throw new Error("Duplicate migration document: " + key);
  record.data.sourceHash = hash(record.data);
  unique.set(key, record);
}
const plan = [...unique.values()];
console.log(JSON.stringify({
  mode: apply ? "APPLY" : "DRY_RUN",
  projectId: projectId || "(ADC project)",
  databaseId: dbId,
  counts: Object.fromEntries([...new Set(plan.map((x) => x.type))].map((type) => [type, plan.filter((x) => x.type === type).length])),
  total: plan.length,
  note: "Existing records are backed up before changes. Records with an unchanged sourceHash are skipped.",
}, null, 2));

if (!apply) {
  console.log("No production writes performed. Review the plan, then pass --apply explicitly.");
  process.exit(0);
}
if (!projectId) throw new Error("Set GCLOUD_PROJECT or GOOGLE_CLOUD_PROJECT explicitly before applying.");
initializeApp({ credential: applicationDefault(), projectId });
const db = getFirestore(undefined, dbId);
await mkdir(backupDir, { recursive: true });
const backup = { createdAt: now.toISOString(), projectId, databaseId: dbId, documents: [] };

for (let offset = 0; offset < plan.length; offset += 400) {
  const chunk = plan.slice(offset, offset + 400);
  const refs = chunk.map((record) => db.collection("templeContent_" + record.type).doc(record.id));
  const snapshots = await db.getAll(...refs);
  const batch = db.batch();
  let writes = 0;
  for (let index = 0; index < chunk.length; index += 1) {
    const record = chunk[index];
    const snapshot = snapshots[index];
    if (snapshot.exists) {
      const existing = snapshot.data();
      if (existing.sourceHash === record.data.sourceHash) continue;
      backup.documents.push({ collection: "templeContent_" + record.type, id: record.id, data: existing });
    }
    batch.set(refs[index], {
      ...record.data,
      createdAt: snapshot.exists ? snapshots[index].get("createdAt") || now : now,
      updatedAt: now,
      updatedBy: "migration:legacy-json",
    }, { merge: true });
    writes += 1;
  }
  if (writes) await batch.commit();
}
const backupPath = path.join(backupDir, "temple-content-" + now.toISOString().replaceAll(":", "-") + ".json");
await writeFile(backupPath, JSON.stringify(backup, null, 2) + "\n", { flag: "wx" });
console.log("Migration complete. Backup of replaced documents: " + backupPath);
console.log("New documents are idempotent via sourceHash. Preserve the backup for rollback.");
