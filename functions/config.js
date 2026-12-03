const FIREBASE_PROJECT_ID =
  process.env.GCLOUD_PROJECT || "jain-community-platform";
const FIRESTORE_DATABASE_ID =
  process.env.FIRESTORE_DATABASE_ID || "jcp-firestore-db-001";
const FUNCTIONS_REGION = process.env.FUNCTIONS_REGION || "asia-south1";
const TEMPLE_ID = process.env.TEMPLE_ID || "badebaba-kharadi";

module.exports = {
  FIREBASE_PROJECT_ID,
  FIRESTORE_DATABASE_ID,
  FUNCTIONS_REGION,
  TEMPLE_ID,
};
