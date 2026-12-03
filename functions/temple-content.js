"use strict";

const { validateContent, CONTENT_TYPES } = require("./temple-content-schema");

function assertContentAdmin(auth) {
  const roles = auth?.token?.roles;
  const allowed = auth?.token?.templeContentAdmin === true ||
    (Array.isArray(roles) && roles.includes("TEMPLE_CONTENT_ADMIN")) ||
    auth?.token?.role === "TEMPLE_CONTENT_ADMIN";
  if (!auth?.uid || !allowed) {
    const error = new Error("Unauthorized.");
    error.code = "permission-denied";
    throw error;
  }
}

function collectionName(type) {
  if (!CONTENT_TYPES.includes(type)) throw new Error("Unsupported content type.");
  return "templeContent_" + type;
}

async function listPublishedContent({ db, type, date }) {
  const collection = db.collection(collectionName(type));
  let query = collection.where("status", "==", "published");
  if (type === "announcements" && date) {
    query = query.where("startDate", "<=", date).where("endDate", ">=", date);
  }
  const snapshot = await query.get();
  const items = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
  if (type === "memories") items.sort((a, b) => b.date.localeCompare(a.date) || a.sortOrder - b.sortOrder);
  else if (type === "schedule") {
    const active = items.filter((item) =>
      item.scope === "default" ||
      (date && item.startDate <= date && item.endDate >= date),
    );
    const exact = active.filter((item) => item.scope === "date" && item.startDate === date);
    const ranges = active.filter((item) => item.scope === "range" && item.startDate !== date)
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
    const defaults = active.filter((item) => item.scope === "default");
    const chosen = exact.length ? exact : ranges.length ? ranges.slice(0, 1) : defaults;
    return chosen.flatMap((item) => item.items || []).sort((a, b) => a.sortOrder - b.sortOrder);
  } else items.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  return items;
}

async function saveContent({ db, auth, type, input, now = new Date() }) {
  assertContentAdmin(auth);
  const data = validateContent(type, input);
  const ref = db.collection(collectionName(type)).doc(data.id);
  await ref.set({
    ...data,
    createdAt: input.createdAt || now,
    updatedAt: now,
    updatedBy: auth.uid,
  }, { merge: true });
  return { id: data.id, saved: true };
}

async function deleteContent({ db, auth, type, id, now = new Date() }) {
  assertContentAdmin(auth);
  if (!CONTENT_TYPES.includes(type)) throw new Error("Unsupported content type.");
  if (typeof id !== "string" || !/^[a-zA-Z0-9_-]{1,120}$/.test(id)) throw new Error("Invalid id.");
  await db.collection(collectionName(type)).doc(id).set({
    status: "archived",
    deletedAt: now,
    updatedAt: now,
    updatedBy: auth.uid,
  }, { merge: true });
  return { id, archived: true };
}

module.exports = { assertContentAdmin, listPublishedContent, saveContent, deleteContent };
