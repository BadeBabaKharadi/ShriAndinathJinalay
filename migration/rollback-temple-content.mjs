#!/usr/bin/env node
"use strict";

// Restore only documents touched by migrate-temple-content.mjs using its pre-import backup.
const fs = require("node:fs");
const path = require("node:path");
const { initializeApp, applicationDefault } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

async function main() {
  const args = process.argv.slice(2);
  const backupArg = args.find((x) => x.startsWith("--backup="))?.slice(9);
  const apply = args.includes("--apply");
  if (!backupArg) throw new Error("Supply --backup=migration/backups/<file>.json");
  if (apply && !args.includes("--confirm-production")) throw new Error("Refusing production rollback without --confirm-production.");
  const backupPath = path.resolve(process.cwd(), backupArg);
  const rows = JSON.parse(fs.readFileSync(backupPath, "utf8"));
  if (!Array.isArray(rows)) throw new Error("Invalid backup file.");
  console.log(JSON.stringify({ mode: apply ? "APPLY_ROLLBACK" : "DRY_RUN_ROLLBACK", documents: rows.length }, null, 2));
  if (!apply) return;
  const app = initializeApp({ credential: applicationDefault(), projectId: "jain-community-platform" });
  const db = getFirestore(app, "jcp-firestore-db-001");
  for (const row of rows) {
    const ref = db.collection(row.collection).doc(row.id);
    if (row.existed) await ref.set(row.before);
    else await ref.delete();
  }
  console.log("Rollback completed from backup:", backupPath);
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
