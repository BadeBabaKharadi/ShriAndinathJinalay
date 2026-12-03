import process from "node:process";
import { readFile } from "node:fs/promises";
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { FIRESTORE_DATABASE_ID } from "../functions/config.js";

const backupPath = process.argv[2];
const apply = process.argv.includes("--apply");
const confirmed = process.argv.includes("--confirm-production");

if (!backupPath) {
  throw new Error(
    "Usage: node restore-temple-content-backup.mjs <backup.json> " +
      "[--apply --confirm-production]",
  );
}

const backup = JSON.parse(await readFile(backupPath, "utf8"));
if (
  !Array.isArray(backup.documents) ||
  !Array.isArray(backup.createdDocuments)
) {
  throw new Error("Backup is missing document rollback metadata.");
}

console.log(
  JSON.stringify(
    {
      mode: apply ? "RESTORE" : "DRY_RUN",
      projectId: backup.projectId,
      databaseId: backup.databaseId,
      restoreExisting: backup.documents.length,
      removeCreated: backup.createdDocuments.length,
    },
    null,
    2,
  ),
);

if (!apply) {
  console.log(
    "No writes performed. Review the backup before applying rollback.",
  );
  process.exit(0);
}

if (
  !confirmed ||
  backup.projectId !== "jain-community-platform" ||
  backup.databaseId !== FIRESTORE_DATABASE_ID
) {
  throw new Error(
    "Production rollback requires explicit confirmation and an exact " +
      "project/database match.",
  );
}

initializeApp({
  credential: applicationDefault(),
  projectId: backup.projectId,
});
const db = getFirestore(undefined, backup.databaseId);
const pendingDeletes = [];

for (const entry of backup.createdDocuments) {
  const ref = db.collection(entry.collection).doc(entry.id);
  const snapshot = await ref.get();
  if (!snapshot.exists) continue;
  if (snapshot.get("sourceHash") !== entry.sourceHash) {
    throw new Error(
      "Refusing to delete a changed document during rollback: " +
        entry.collection +
        "/" +
        entry.id,
    );
  }
  pendingDeletes.push(ref);
}

for (let offset = 0; offset < backup.documents.length; offset += 400) {
  const batch = db.batch();
  for (const entry of backup.documents.slice(offset, offset + 400)) {
    batch.set(db.collection(entry.collection).doc(entry.id), entry.data);
  }
  await batch.commit();
}

for (let offset = 0; offset < pendingDeletes.length; offset += 400) {
  const batch = db.batch();
  for (const ref of pendingDeletes.slice(offset, offset + 400)) {
    batch.delete(ref);
  }
  await batch.commit();
}

console.log(
  "Rollback completed. Existing documents were restored and unchanged " +
    "migration-created documents were removed.",
);
