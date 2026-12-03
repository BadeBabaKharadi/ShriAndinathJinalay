"use strict";

const { randomUUID } = require("node:crypto");
const { HttpsError, onCall } = require("firebase-functions/v2/https");
const { FieldValue } = require("firebase-admin/firestore");
const { getStorage } = require("firebase-admin/storage");
const { FIRESTORE_DATABASE_ID } = require("./config");

const COLLECTIONS = Object.freeze([
  "memories",
  "schedules",
  "announcements",
  "quotes",
  "jainCalendar",
  "gallery",
  "heroImages",
]);
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const REGION = "asia-south1";

function cleanText(value, field, max = 500) {
  if (typeof value !== "string" || !value.trim() || value.length > max) {
    throw new HttpsError("invalid-argument", `Invalid ${field}.`);
  }
  return value.trim();
}

function validDate(value, field) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new HttpsError("invalid-argument", `Invalid ${field}.`);
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new HttpsError("invalid-argument", `Invalid ${field}.`);
  }
  return value;
}

function validateRecord(collection, input) {
  if (!COLLECTIONS.includes(collection) || !input || typeof input !== "object" || Array.isArray(input)) {
    throw new HttpsError("invalid-argument", "Unsupported content record.");
  }
  const data = { ...input };
  delete data.id;
  delete data.createdAt;
  delete data.updatedAt;
  delete data.createdBy;
  delete data.updatedBy;
  if (data.title !== undefined) data.title = cleanText(data.title, "title", 180);
  if (data.description !== undefined && (typeof data.description !== "string" || data.description.length > 4000)) {
    throw new HttpsError("invalid-argument", "Invalid description.");
  }
  if (data.date !== undefined) data.date = validDate(data.date, "date");
  if (data.startDate !== undefined) data.startDate = validDate(data.startDate, "startDate");
  if (data.endDate !== undefined) data.endDate = validDate(data.endDate, "endDate");
  if (data.startDate && data.endDate && data.startDate > data.endDate) {
    throw new HttpsError("invalid-argument", "startDate must not be after endDate.");
  }
  if (data.order !== undefined && (!Number.isInteger(data.order) || data.order < 0 || data.order > 100000)) {
    throw new HttpsError("invalid-argument", "Invalid order.");
  }
  if (data.items !== undefined && (!Array.isArray(data.items) || data.items.length > 50)) {
    throw new HttpsError("invalid-argument", "Invalid items.");
  }
  if (data.imagePath !== undefined && (typeof data.imagePath !== "string" || !/^temple-content\/[a-zA-Z0-9_./-]+$/.test(data.imagePath))) {
    throw new HttpsError("invalid-argument", "Invalid imagePath.");
  }
  if (collection === "schedules") {
    if (!["default", "date", "dateRange"].includes(data.scheduleType)) {
      throw new HttpsError("invalid-argument", "Invalid scheduleType.");
    }
    if (!Array.isArray(data.items) || data.items.length === 0) {
      throw new HttpsError("invalid-argument", "A schedule must contain at least one item.");
    }
    data.items = data.items.map((item, index) => {
      if (!item || typeof item !== "object") throw new HttpsError("invalid-argument", "Invalid schedule item.");
      const time = cleanText(item.time, "schedule time", 5);
      if (!/^([01]\\d|2[0-3]):[0-5]\\d$/.test(time)) throw new HttpsError("invalid-argument", "Schedule time must use HH:mm.");
      return { time, title: cleanText(item.title, "schedule item title", 160), order: Number.isInteger(item.order) ? item.order : index };
    });
    if (data.scheduleType === "date" && !data.date) throw new HttpsError("invalid-argument", "Date-specific schedules require date.");
    if (data.scheduleType === "dateRange" && (!data.startDate || !data.endDate)) throw new HttpsError("invalid-argument", "Date-range schedules require startDate and endDate.");
  }
  if (collection === "memories" && (!data.date || !Array.isArray(data.items) || data.items.length === 0)) {
    throw new HttpsError("invalid-argument", "Memories require a date and at least one structured event item.");
  }
  if (collection === "announcements" && (!data.startDate || !data.endDate)) {
    throw new HttpsError("invalid-argument", "Announcements require startDate and endDate.");
  }
  if (data.published !== undefined && typeof data.published !== "boolean") {
    throw new HttpsError("invalid-argument", "Invalid published flag.");
  }
  return data;
}

function assertAdmin(request) {
  if (!request.auth || request.auth.token?.templeAdmin !== true) {
    throw new HttpsError("permission-denied", "Temple administrator role required.");
  }
  return request.auth.uid;
}

function createTempleContentHandlers({ db, bucket, clock = () => new Date() }) {
  async function publicList({ collection, date }) {
    if (!COLLECTIONS.includes(collection)) throw new HttpsError("invalid-argument", "Unsupported collection.");
    if (date) validDate(date, "date");
    const snapshot = await db.collection(collection).where("published", "==", true).limit(500).get();
    let rows = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    if (date && (collection === "announcements" || collection === "schedules")) {
      rows = rows.filter((row) => {
        if (collection === "schedules") {
          if (row.scheduleType === "default") return true;
          if (row.scheduleType === "date") return row.date === date;
          return row.scheduleType === "dateRange" && row.startDate <= date && row.endDate >= date;
        }
        return row.startDate <= date && row.endDate >= date;
      });
      if (collection === "schedules") {
        const exact = rows.filter((row) => row.scheduleType === "date");
        const ranges = rows.filter((row) => row.scheduleType === "dateRange").sort((a, b) => String(b.startDate).localeCompare(String(a.startDate)));
        const defaults = rows.filter((row) => row.scheduleType === "default");
        rows = exact.length ? exact : ranges.length ? [ranges[0]] : defaults.slice(0, 1);
      }
    }
    if (collection === "memories" || collection === "jainCalendar" || collection === "gallery") {
      rows.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")) || (a.order || 0) - (b.order || 0));
    } else {
      rows.sort((a, b) => (a.order || 0) - (b.order || 0));
    }
    if (bucket) {
      rows = await Promise.all(rows.map(async (row) => {
        if (!row.imagePath) return row;
        const [imageUrl] = await bucket.file(row.imagePath).getSignedUrl({
          action: "read",
          expires: Date.now() + 15 * 60 * 1000,
        });
        return { ...row, imageUrl };
      }));
    }
    return rows;
  }

  async function save(request) {
    const uid = assertAdmin(request);
    const { collection, id } = request.data || {};
    const data = validateRecord(collection, request.data?.record);
    const ref = id ? db.collection(collection).doc(cleanText(id, "id", 128)) : db.collection(collection).doc();
    const existing = id ? await ref.get() : null;
    if (id && !existing.exists) throw new HttpsError("not-found", "Content record not found.");
    const now = clock();
    const payload = {
      ...data,
      updatedAt: now,
      updatedBy: uid,
      ...(existing?.exists ? {} : { createdAt: now, createdBy: uid }),
    };
    await ref.set(payload, { merge: false });
    await db.collection("templeContentAudit").add({
      action: existing?.exists ? "update" : "create",
      collection,
      documentId: ref.id,
      actorUid: uid,
      occurredAt: FieldValue.serverTimestamp(),
    });
    return { id: ref.id };
  }

  async function remove(request) {
    const uid = assertAdmin(request);
    const { collection, id } = request.data || {};
    if (!COLLECTIONS.includes(collection)) throw new HttpsError("invalid-argument", "Unsupported collection.");
    const documentId = cleanText(id, "id", 128);
    const ref = db.collection(collection).doc(documentId);
    const existing = await ref.get();
    if (!existing.exists) throw new HttpsError("not-found", "Content record not found.");
    await db.collection("templeContentAudit").add({
      action: "delete",
      collection,
      documentId,
      actorUid: uid,
      occurredAt: FieldValue.serverTimestamp(),
      before: existing.data(),
    });
    await ref.delete();
    return { deleted: true };
  }

  async function uploadImage(request) {
    const uid = assertAdmin(request);
    const { fileName, contentType, base64 } = request.data || {};
    cleanText(fileName, "fileName", 120);
    if (!IMAGE_TYPES.has(contentType) || typeof base64 !== "string") {
      throw new HttpsError("invalid-argument", "Only JPEG, PNG and WebP images are accepted.");
    }
    if (base64.length > Math.ceil(MAX_IMAGE_BYTES * 4 / 3) + 4) {
      throw new HttpsError("invalid-argument", "Image must be no larger than 5 MB.");
    }
    const bytes = Buffer.from(base64, "base64");
    const signatures = {
      "image/jpeg": bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
      "image/png": bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
      "image/webp": bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP",
    };
    if (!bytes.length || bytes.length > MAX_IMAGE_BYTES || bytes.toString("base64").replace(/=+$/, "") !== base64.replace(/=+$/, "") || !signatures[contentType]) {
      throw new HttpsError("invalid-argument", "Image content does not match its supported image type or exceeds 5 MB.");
    }
    const ext = contentType === "image/jpeg" ? "jpg" : contentType.split("/")[1];
    const path = `temple-content/${randomUUID()}.${ext}`;
    const file = bucket.file(path);
    await file.save(bytes, {
      resumable: false,
      metadata: { contentType, cacheControl: "public,max-age=3600", metadata: { uploadedBy: uid } },
      preconditionOpts: { ifGenerationMatch: 0 },
    });
    await db.collection("templeContentAudit").add({
      action: "image-upload",
      imagePath: path,
      actorUid: uid,
      occurredAt: FieldValue.serverTimestamp(),
    });
    return { imagePath: path };
  }

  return { publicList, save, remove, uploadImage };
}

function callableOptions() {
  return { region: REGION, enforceAppCheck: true, maxInstances: 5 };
}

function buildExports() {
  const { getApp } = require("firebase-admin/app");
  const { getFirestore } = require("firebase-admin/firestore");
  const app = getApp();
  const db = getFirestore(app, FIRESTORE_DATABASE_ID);
  const bucket = getStorage(app).bucket();
  const handlers = createTempleContentHandlers({ db, bucket });
  return {
    templeContentPublicList: onCall(callableOptions(), (request) => handlers.publicList(request.data || {})),
    templeContentSave: onCall(callableOptions(), (request) => handlers.save(request)),
    templeContentDelete: onCall(callableOptions(), (request) => handlers.remove(request)),
    templeContentUploadImage: onCall({ ...callableOptions(), timeoutSeconds: 60, memory: "512MiB" }, (request) => handlers.uploadImage(request)),
  };
}

module.exports = { COLLECTIONS, validateRecord, createTempleContentHandlers, assertAdmin, buildExports };
