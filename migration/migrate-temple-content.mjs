#!/usr/bin/env node
"use strict";

// Safe, deterministic import of the existing static temple content.
// Dry-run is the default. Production writes require both --apply and --confirm-production.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { initializeApp, applicationDefault } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

const ROOT = path.resolve(__dirname, "..");
const DATABASE_ID = "jcp-firestore-db-001";
const PROJECT_ID = "jain-community-platform";
const SOURCES = [
  ["memories", "data/temple-highlights.json", (rows) => rows.filter((x) => x && x.date).map((x) => ({
    date: x.date,
    tithi: x.date === "2026-10-25" ? "अश्विन शुक्ल पूर्णिमा (शरद पूर्णिमा)" : (x.tithi || ""),
    dateLabel: x.dateLabel || x.subtitle || x.date,
    items: x.date === "2026-10-25" ? [
      { category: "मुनि दीक्षा", name: "१०८ मुनि श्री विदित सागर जी", order: 10 },
      { category: "ऐलक दीक्षा", name: "१०५ ऐलक श्री विजित सागर जी", order: 20 },
    ] : (Array.isArray(x.items) ? x.items : [{ category: "स्मृति", name: x.title || "", order: 10 }]),
    imagePath: x.imagePath || null,
    published: true,
  }))],
  ["quotes", "data/announcements.json", (rows) => rows.filter((x) => typeof x === "string" && x.trim()).map((quote, order) => ({ title: quote.trim(), order, published: true }))],
  ["jainCalendar", "data/hindu-calendar.json", (rows) => rows.filter((x) => x && x.date).map((x) => ({ ...x, published: true }))],
  ["gallery", "data/gallery.json", (rows) => rows.filter((x) => x && x.fileName).map((x) => ({ ...x, imagePath: "images/gallery/" + x.fileName, published: true }))],
];

function stableId(collection, record, index) {
  return crypto.createHash("sha256").update(collection + ":" + JSON.stringify(record) + ":" + index).digest("hex").slice(0, 32);
}

function loadPlan() {
  const plan = [];
  for (const [collection, relative, map] of SOURCES) {
    const file = path.join(ROOT, relative);
    if (!fs.existsSync(file)) throw new Error("Required legacy source missing: " + relative);
    const rows = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!Array.isArray(rows)) throw new Error(relative + " must contain a JSON array");
    map(rows).forEach((record, index) => plan.push({ collection, id: stableId(collection, record, index), record }));
  }
  plan.push({ collection: "schedules", id: "daily-default", record: {
    scheduleType: "default", title: "दैनिक कार्यक्रम", startDate: "2020-01-01", endDate: "2099-12-31",
    items: [{ time: "07:20", title: "अभिषेक प्रारंभ", order: 10 }, { time: "07:40", title: "शांतिधारा प्रारंभ", order: 20 }],
    published: true, order: 0,
  }});
  plan.push({ collection: "heroImages", id: "temple-hero", record: {
    imagePath: "images/temple/badebaba-hero.jpg", title: "श्री 1008 आदिनाथ भगवान बड़े बाबा", published: true, order: 0,
  }});
  return plan;
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const apply = args.has("--apply");
  if (apply && !args.has("--confirm-production")) throw new Error("Refusing production write: add --confirm-production only after owner-approved migration and backup.");
  const plan = loadPlan();
  console.log(JSON.stringify({ mode: apply ? "APPLY" : "DRY_RUN", project: PROJECT_ID, database: DATABASE_ID, records: plan.length, collections: plan.reduce((a, x) => (a[x.collection] = (a[x.collection] || 0) + 1, a), {}) }, null, 2));
  if (!apply) return;
  const backupDir = path.join(ROOT, "migration", "backups");
  fs.mkdirSync(backupDir, { recursive: true });
  const backupFile = path.join(backupDir, "temple-content-" + new Date().toISOString().replace(/[:.]/g, "-") + ".json");
  const app = initializeApp({ credential: applicationDefault(), projectId: PROJECT_ID });
  const db = getFirestore(app, DATABASE_ID);
  const backup = [];
  for (const item of plan) {
    const ref = db.collection(item.collection).doc(item.id);
    const old = await ref.get();
    backup.push({ collection: item.collection, id: item.id, existed: old.exists, before: old.exists ? old.data() : null });
  }
  fs.writeFileSync(backupFile, JSON.stringify(backup, null, 2), { flag: "wx" });
  for (const item of plan) {
    const ref = db.collection(item.collection).doc(item.id);
    await ref.create({ ...item.record, migrationId: "temple-content-v1", migratedAt: new Date(), createdAt: new Date(), updatedAt: new Date() }).catch(async (error) => {
      if (error.code !== 6) throw error; // ALREADY_EXISTS: deterministic idempotency; do not overwrite.
    });
  }
  console.log("Imported safely. Backup:", backupFile);
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
