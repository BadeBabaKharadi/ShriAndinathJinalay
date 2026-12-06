"use strict";

const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { FIRESTORE_DATABASE_ID, FUNCTIONS_REGION, TEMPLE_ID } = require("./config");
const domain = require("./temple-content-domain.cjs");

const ADMIN_COLLECTIONS = new Set(Object.values(domain.COLLECTIONS));
const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/;

function database() {
  return getFirestore(undefined, FIRESTORE_DATABASE_ID);
}

function requireTempleAdmin(request) {
  const token = request.auth?.token;
  if (!token || token.templeAdmin !== true || token.templeId !== TEMPLE_ID) {
    throw new HttpsError("permission-denied", "Temple administrator access is required.");
  }
  return request.auth.uid;
}

function serializeSnapshot(snapshot) {
  return snapshot.docs.map((document) => ({
    id: document.id,
    ...document.data(),
  }));
}

function publicRecord(record) {
  const privateFields = new Set([
    "createdAt", "createdBy", "updatedAt", "updatedBy",
    "deletedAt", "deletedBy", "imageStoragePath", "source",
  ]);
  return Object.fromEntries(
    Object.entries(record).filter(([key]) => !privateFields.has(key)),
  );
}

async function getTempleHomeContentHandler(request) {
  const date = domain.normalizeDate(request.data?.date);
  if (!date) throw new HttpsError("invalid-argument", "date must use YYYY-MM-DD");
  const db = database();
  const names = Object.values(domain.COLLECTIONS);
  const snapshots = await Promise.all(names.map((name) => db.collection(name).get()));
  const records = Object.fromEntries(names.map((name, index) => [
    name,
    serializeSnapshot(snapshots[index]).filter((item) => item.status === "published"),
  ]));
  const memories = domain.sortMemoriesNewestFirst(records[domain.COLLECTIONS.memories]);
  const schedules = records[domain.COLLECTIONS.schedules].filter((item) => item.scheduleType !== "default");
  const settings = await db.collection(domain.COLLECTIONS.settings).doc("public").get();
  const settingsData = settings.exists && settings.get("status") === "published"
    ? settings.data()
    : {};
  const defaultSchedule = settingsData.defaultSchedule || [
    { id: "abhishek", title: "अभिषेक प्रारंभ", startTime: "07:20", order: 1 },
    { id: "shantidhara", title: "शांतिधारा प्रारंभ", startTime: "07:40", order: 2 },
  ];
  const calendar = records[domain.COLLECTIONS.calendar]
    .filter((entry) => entry.date >= date)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  return {
    date,
    memories: memories.map(publicRecord),
    schedule: domain.resolveDailySchedule({ date, defaultSchedule, overrides: schedules }),
    announcements: domain.getActiveAnnouncements(records[domain.COLLECTIONS.announcements], date).map(publicRecord),
    quotes: records[domain.COLLECTIONS.quotes].sort((a, b) => Number(a.order || 0) - Number(b.order || 0)).map(publicRecord),
    calendar: calendar.map(publicRecord),
    gallery: domain
      .sortGalleryItems(records[domain.COLLECTIONS.gallery])
      .map(publicRecord),
    site: publicRecord(settingsData.site || {}),
  };
}

async function getTempleAdminContentHandler(request) {
  requireTempleAdmin(request);
  const collectionName = request.data?.collection;
  if (!ADMIN_COLLECTIONS.has(collectionName)) {
    throw new HttpsError("invalid-argument", "Unsupported content collection.");
  }
  const snapshot = await database().collection(collectionName).get();
  return serializeSnapshot(snapshot).sort((a, b) =>
    String(a.date || "").localeCompare(String(b.date || "")) ||
    Number(a.order || 0) - Number(b.order || 0),
  );
}

async function saveTempleContentHandler(request) {
  const actorUid = requireTempleAdmin(request);
  const { collection: collectionName, id, content } = request.data || {};
  if (!ADMIN_COLLECTIONS.has(collectionName) || !ID_PATTERN.test(id || "")) {
    throw new HttpsError("invalid-argument", "A supported collection and valid content id are required.");
  }
  if (!content || typeof content !== "object" || Array.isArray(content)) {
    throw new HttpsError("invalid-argument", "content must be an object.");
  }
  try {
    if (collectionName === domain.COLLECTIONS.memories) domain.validateMemory({ ...content, id });
    if (collectionName === domain.COLLECTIONS.schedules && content.scheduleType !== "default") domain.validateSchedule({ ...content, id });
    if (collectionName === domain.COLLECTIONS.announcements) domain.validateAnnouncement({ ...content, id });
    if (collectionName === domain.COLLECTIONS.quotes) domain.validateQuote({ ...content, id });
    if (collectionName === domain.COLLECTIONS.calendar) domain.validateCalendarEntry({ ...content, id });
    if (collectionName === domain.COLLECTIONS.gallery) domain.validateGalleryItem({ ...content, id });
    if (collectionName === domain.COLLECTIONS.settings) {
      if (id !== "public") throw new TypeError("Only the public site settings document can be edited.");
      domain.validateSiteSettings(content);
    }
  } catch (error) {
    throw new HttpsError("invalid-argument", error.message);
  }
  if (content.status && !["draft", "published", "archived"].includes(content.status)) {
    throw new HttpsError("invalid-argument", "status must be draft, published or archived.");
  }
  const ref = database().collection(collectionName).doc(id);
  try {
    await database().runTransaction(async (transaction) => {
      const existing = await transaction.get(ref);
      const safeContent = { ...content };
      delete safeContent.createdAt;
      delete safeContent.updatedAt;
      delete safeContent.createdBy;
      delete safeContent.updatedBy;
      delete safeContent.deletedAt;
      delete safeContent.deletedBy;

      // Legacy/migrated documents may not have creation audit fields. Never
      // pass undefined to Firestore: that causes an opaque INTERNAL callable error.
      const audit = {
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: actorUid,
      };
      if (existing.exists) {
        const createdAt = existing.get("createdAt");
        const createdBy = existing.get("createdBy");
        if (createdAt !== undefined) audit.createdAt = createdAt;
        if (createdBy !== undefined) audit.createdBy = createdBy;
      } else {
        audit.createdAt = FieldValue.serverTimestamp();
        audit.createdBy = actorUid;
      }

      transaction.set(ref, {
        ...safeContent,
        status: content.status || "draft",
        ...audit,
      }, { merge: true });
    });
  } catch (error) {
    console.error("Temple content save failed", {
      collection: collectionName,
      recordId: id,
      actorUid,
      code: error.code || "unknown",
      message: error.message || "No error message",
    });
    if (error instanceof HttpsError) throw error;
    throw new HttpsError("internal", "Temple content could not be saved. Check server logs for the correlated save failure.");
  }
  return { id, saved: true };
}

async function deleteTempleContentHandler(request) {
  const actorUid = requireTempleAdmin(request);
  const { collection: collectionName, id } = request.data || {};
  if (!ADMIN_COLLECTIONS.has(collectionName) || !ID_PATTERN.test(id || "")) {
    throw new HttpsError("invalid-argument", "A supported collection and valid content id are required.");
  }
  if (collectionName === domain.COLLECTIONS.settings && id === "public") {
    throw new HttpsError(
      "failed-precondition",
      "The public site settings document cannot be deleted.",
    );
  }
  const db = database();
  const ref = db.collection(collectionName).doc(id);
  const existing = await ref.get();
  const imageStoragePath = existing.exists
    ? existing.get("imageStoragePath") || existing.get("site.heroImageStoragePath")
    : null;
  if (typeof imageStoragePath === "string" && /^temple-content\/[A-Za-z0-9_-]+\/[A-Za-z0-9._-]+$/.test(imageStoragePath)) {
    await getStorage().bucket().file(imageStoragePath).delete({ ignoreNotFound: true });
  }
  await ref.set({
    status: "deleted",
    deletedAt: FieldValue.serverTimestamp(),
    deletedBy: actorUid,
    updatedAt: FieldValue.serverTimestamp(),
    updatedBy: actorUid,
  }, { merge: true });
  return { id, deleted: true };
}

exports.getTempleHomeContent = onCall({ region: FUNCTIONS_REGION }, async (request) => {
  try {
    return await getTempleHomeContentHandler(request);
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    console.error("Public temple content read failed", error);
    throw new HttpsError("unavailable", "Temple content is temporarily unavailable.");
  }
});

exports.getTempleAdminContent = onCall({ region: FUNCTIONS_REGION }, async (request) => getTempleAdminContentHandler(request));
exports.saveTempleContent = onCall({ region: FUNCTIONS_REGION }, async (request) => saveTempleContentHandler(request));
exports.deleteTempleContent = onCall({ region: FUNCTIONS_REGION }, async (request) => deleteTempleContentHandler(request));

