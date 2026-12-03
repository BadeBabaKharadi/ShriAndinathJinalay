#!/usr/bin/env node
"use strict";

// Run only by a trusted operator after identity verification and owner approval.
// Never expose a callable/browser endpoint that can assign this claim.
const { initializeApp, applicationDefault } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");

async function main() {
  const [uid, confirmation] = process.argv.slice(2);
  if (!uid || confirmation !== "--confirm-temple-admin") {
    throw new Error("Usage: node scripts/grant-temple-admin.mjs <verified-firebase-uid> --confirm-temple-admin");
  }
  const app = initializeApp({ credential: applicationDefault(), projectId: "jain-community-platform" });
  const auth = getAuth(app);
  const user = await auth.getUser(uid);
  await auth.setCustomUserClaims(uid, { ...(user.customClaims || {}), templeAdmin: true });
  console.log("Assigned templeAdmin claim to verified UID:", uid);
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
