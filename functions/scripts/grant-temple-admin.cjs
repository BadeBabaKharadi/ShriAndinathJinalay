"use strict";
const process = require("node:process");
const { applicationDefault, initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { FIREBASE_PROJECT_ID, TEMPLE_ID } = require("../config");

async function main() {
  const email = String(process.argv[2] || "").trim().toLowerCase();
  if (!email || !email.includes("@") || !process.argv.includes("--confirm")) {
    throw new Error("Usage: node functions/scripts/grant-temple-admin.cjs <ADMIN_EMAIL> --confirm");
  }
  const app = initializeApp({ credential: applicationDefault(), projectId: FIREBASE_PROJECT_ID });
  const auth = getAuth(app);
  const user = await auth.getUserByEmail(email);
  if (user.disabled) throw new Error("Refusing to grant access to a disabled Firebase Authentication account.");
  if (user.email?.toLowerCase() !== email) throw new Error("Firebase Authentication returned a different email address.");
  await auth.setCustomUserClaims(user.uid, { ...(user.customClaims || {}), templeAdmin: true, templeId: TEMPLE_ID });
  console.log("Temple administrator claim granted.");
  console.log("Email:", user.email);
  console.log("UID:", user.uid);
  console.log("Temple:", TEMPLE_ID);
  console.log("The user must sign out and sign in again to refresh their ID token.");
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
