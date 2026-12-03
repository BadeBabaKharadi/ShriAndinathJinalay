"use strict";

const CONTENT_TYPES = Object.freeze(["memories", "schedule", "announcements", "quotes", "jainCalendar", "gallery", "hero"]);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function requiredString(value, field, max = 500) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max) {
    throw new Error("Invalid " + field + ".");
  }
  return value.trim();
}

function validateDate(value, field) {
  if (typeof value !== "string" || !DATE.test(value)) throw new Error("Invalid " + field + ".");
  const date = new Date(value + "T00:00:00Z");
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new Error("Invalid " + field + ".");
  }
  return value;
}

function validateContent(type, input) {
  if (!CONTENT_TYPES.includes(type)) throw new Error("Unsupported content type.");
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Invalid content.");
  const data = { ...input };
  data.id = requiredString(data.id, "id", 120);
  data.status = data.status || "draft";
  if (!["draft", "published", "archived"].includes(data.status)) throw new Error("Invalid status.");
  data.sortOrder = Number.isInteger(data.sortOrder) ? data.sortOrder : 0;

  if (type === "memories") {
    data.date = validateDate(data.date, "date");
    data.tithi = requiredString(data.tithi, "tithi", 160);
    if (!Array.isArray(data.items) || !data.items.length) throw new Error("Memory items are required.");
    data.items = data.items.map((item) => ({
      label: requiredString(item?.label, "item label", 120),
      name: requiredString(item?.name, "item name", 200),
    }));
    if (data.imageUrl) data.imageUrl = requiredString(data.imageUrl, "imageUrl", 1000);
  } else if (type === "schedule") {
    data.startDate = validateDate(data.startDate, "startDate");
    data.endDate = validateDate(data.endDate || data.startDate, "endDate");
    if (data.endDate < data.startDate) throw new Error("Schedule date range is invalid.");
    if (!["default", "date", "range"].includes(data.scope)) throw new Error("Invalid schedule scope.");
    if (!Array.isArray(data.items) || !data.items.length) throw new Error("Schedule items are required.");
    data.items = data.items.map((item) => ({
      time: requiredString(item?.time, "time", 20),
      title: requiredString(item?.title, "schedule title", 160),
      sortOrder: Number.isInteger(item?.sortOrder) ? item.sortOrder : 0,
    })).sort((a, b) => a.sortOrder - b.sortOrder);
  } else if (type === "announcements") {
    data.title = requiredString(data.title, "title", 180);
    data.startDate = validateDate(data.startDate, "startDate");
    data.endDate = validateDate(data.endDate, "endDate");
    if (data.endDate < data.startDate) throw new Error("Announcement date range is invalid.");
    if (data.description != null) data.description = requiredString(data.description, "description", 2000);
    if (data.imageUrl) data.imageUrl = requiredString(data.imageUrl, "imageUrl", 1000);
  } else if (type === "quotes") {
    data.text = requiredString(data.text, "text", 1000);
  } else if (type === "jainCalendar") {
    data.date = validateDate(data.date, "date");
    data.hindiDate = requiredString(data.hindiDate, "hindiDate", 160);
    if (data.special) data.special = requiredString(data.special, "special", 300);
  } else if (type === "gallery" || type === "hero") {
    data.imageUrl = requiredString(data.imageUrl, "imageUrl", 1000);
    data.title = requiredString(data.title, "title", 180);
    data.alt = requiredString(data.alt, "alt", 250);
  }
  return data;
}

module.exports = { CONTENT_TYPES, validateContent, validateDate };
