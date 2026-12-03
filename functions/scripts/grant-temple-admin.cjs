"use strict";

const process = require("node:process");
const { applicationDefault, initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");

async function main() {
  const uid = process.argv[2];
  if (!uid || !process.argv.includes("--confirm")) {
    throw new Error("Usage: node functions/scripts/grant-temple-admin.cjs <FIREBASE_AUTH_UID> --confirm");
  }
  const app = initializeApp({
    credential: applicationDefault(),
    projectId: "jain-community-platform",
  });
  const auth = getAuth(app);
  const user = await auth.getUser(uid);
  const existingClaims = user.customClaims || {};
  await auth.setCustomUserClaims(uid, {
    ...existingClaims,
    templeAdmin: true,
    templeId: "badebaba-kharadi",
  });
  console.log("Temple administrator claim granted to UID:", uid);
  console.log("The user must sign out and sign in again to refresh their ID token.");
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
