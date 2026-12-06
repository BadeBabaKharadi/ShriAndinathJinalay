"use strict";

const COLLECTIONS = Object.freeze({
  memories: "templeMemories",
  schedules: "templeSchedules",
  announcements: "templeAnnouncements",
  quotes: "jainQuotes",
  calendar: "jainCalendar",
  gallery: "templeGallery",
  settings: "templeSiteSettings",
});

function normalizeDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day ? value : null;
}

function requireText(value, field, maxLength = 500) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
    throw new TypeError(field + " must be a non-empty string of at most " + maxLength + " characters");
  }
  return value.trim();
}

function validateDateRange(record) {
  const startDate = normalizeDate(record.startDate || record.date);
  const endDate = normalizeDate(record.endDate || record.date);
  if (!startDate || !endDate || startDate > endDate) {
    throw new TypeError("A valid inclusive startDate/endDate range is required");
  }
  return { startDate, endDate };
}

function isActiveOnDate(record, date) {
  const key = normalizeDate(date);
  if (!key || record.status !== "published") return false;
  const range = validateDateRange(record);
  return range.startDate <= key && key <= range.endDate;
}

function sortMemoriesNewestFirst(records) {
  return [...records].sort((a, b) => {
    const dateOrder = String(b.date || "").localeCompare(String(a.date || ""));
    if (dateOrder) return dateOrder;
    return Number(a.order || 0) - Number(b.order || 0);
  });
}

function sortOrderedItems(records) {
  return [...records].sort((a, b) =>
    Number(a.order || 0) - Number(b.order || 0) ||
    String(a.startTime || "").localeCompare(String(b.startTime || "")) ||
    String(a.id || "").localeCompare(String(b.id || "")),
  );
}

function resolveDailySchedule({ date, defaultSchedule = [], overrides = [] }) {
  const key = normalizeDate(date);
  if (!key) throw new TypeError("date must use YYYY-MM-DD");
  const matches = overrides
    .filter((entry) => entry.status === "published" && isActiveOnDate(entry, key))
    .sort((a, b) => {
      const aRange = validateDateRange(a);
      const bRange = validateDateRange(b);
      const aExact = aRange.startDate === aRange.endDate ? 1 : 0;
      const bExact = bRange.startDate === bRange.endDate ? 1 : 0;
      const aSpan = Date.parse(aRange.endDate) - Date.parse(aRange.startDate);
      const bSpan = Date.parse(bRange.endDate) - Date.parse(bRange.startDate);
      return bExact - aExact ||
        (Number(b.priority || 0) - Number(a.priority || 0)) ||
        (aSpan - bSpan) ||
        String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
    });
  const selected = matches[0];
  return {
    date: key,
    source: selected ? "override" : "default",
    scheduleId: selected?.id || null,
    items: sortOrderedItems(selected ? selected.items || [] : defaultSchedule),
  };
}

function getActiveAnnouncements(records, date) {
  return records
    .filter((entry) => isActiveOnDate(entry, date))
    .sort((a, b) =>
      Number(b.priority || 0) - Number(a.priority || 0) ||
      Number(a.order || 0) - Number(b.order || 0) ||
      String(a.id || "").localeCompare(String(b.id || "")),
    );
}

function validateMemory(record) {
  requireText(record.id, "id", 128);
  const date = normalizeDate(record.date);
  if (!date) throw new TypeError("date must use YYYY-MM-DD");
  requireText(record.tithi || record.title, "tithi", 180);
  if (!Array.isArray(record.entries) || record.entries.length === 0) {
    throw new TypeError("entries must contain at least one structured memory entry");
  }
  record.entries.forEach((entry, index) => {
    requireText(entry.title, "entries[" + index + "].title", 120);
    requireText(entry.description, "entries[" + index + "].description", 300);
  });
  return true;
}

function validateSchedule(record) {
  requireText(record.id, "id", 128);
  validateDateRange(record);
  if (!Array.isArray(record.items) || record.items.length === 0) {
    throw new TypeError("items must contain at least one schedule item");
  }
  record.items.forEach((item, index) => {
    requireText(item.title, "items[" + index + "].title", 180);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(item.startTime || "")) {
      throw new TypeError("items[" + index + "].startTime must use HH:mm");
    }
    if (item.order != null && item.order !== "" &&
        (!Number.isFinite(Number(item.order)) || Number(item.order) < 0)) {
      throw new TypeError("items[" + index + "].order must be a non-negative number");
    }
  });
  return true;
}

function validateAnnouncement(record) {
  requireText(record.id, "id", 128);
  validateDateRange(record);
  requireText(record.title, "title", 180);
  if (record.description != null && (typeof record.description !== "string" || record.description.length > 2000)) {
    throw new TypeError("description must be a string of at most 2000 characters");
  }
  if (record.imageUrl != null && (typeof record.imageUrl !== "string" || !/^https:\/\//i.test(record.imageUrl))) {
    throw new TypeError("imageUrl must be an HTTPS URL when supplied");
  }
  if (record.imageAlt != null && (typeof record.imageAlt !== "string" || record.imageAlt.length > 240)) {
    throw new TypeError("imageAlt must be a string of at most 240 characters");
  }
  for (const field of ["priority", "order"]) {
    if (record[field] != null && (!Number.isFinite(Number(record[field])) || Number(record[field]) < 0)) {
      throw new TypeError(field + " must be a non-negative number");
    }
  }
  return true;
}

function validateQuote(record) {
  requireText(record.id, "id", 128);
  requireText(record.text || record.quote, "text", 800);
  return true;
}

function validateCalendarEntry(record) {
  requireText(record.id, "id", 128);
  if (!normalizeDate(record.date)) throw new TypeError("date must use YYYY-MM-DD");
  requireText(record.hindiDate, "hindiDate", 120);
  if (record.special != null && typeof record.special !== "string") {
    throw new TypeError("special must be a string when supplied");
  }
  return true;
}

function sortGalleryItems(records) {
  const items = [...records];
  const hasManualOrder =
    items.length > 0 &&
    items.every(
      (item) =>
        item.order !== undefined &&
        item.order !== null &&
        item.order !== "",
    );
  return items.sort((a, b) => {
    if (hasManualOrder) {
      const order = Number(a.order) - Number(b.order);
      if (order) return order;
    }
    return String(b.date || "").localeCompare(String(a.date || "")) ||
      String(a.id || "").localeCompare(String(b.id || ""));
  });
}

function validateGalleryItem(record) {
  requireText(record.id, "id", 128);
  if (!record.fileName && !record.imageUrl) throw new TypeError("fileName or imageUrl is required");
  if (record.imageUrl != null && (typeof record.imageUrl !== "string" || !/^https:\/\//i.test(record.imageUrl))) {
    throw new TypeError("imageUrl must be an HTTPS URL when supplied");
  }
  return true;
}

function validateSiteSettings(record) {
  if (!Array.isArray(record.defaultSchedule) || record.defaultSchedule.length === 0) {
    throw new TypeError("defaultSchedule must contain at least one schedule item");
  }
  record.defaultSchedule.forEach((item, index) => {
    requireText(item.title, "defaultSchedule[" + index + "].title", 180);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(item.startTime || "")) {
      throw new TypeError("defaultSchedule[" + index + "].startTime must use HH:mm");
    }
    if (item.order != null && item.order !== "" &&
        (!Number.isFinite(Number(item.order)) || Number(item.order) < 0)) {
      throw new TypeError("defaultSchedule[" + index + "].order must be a non-negative number");
    }
  });
  if (record.site != null && (typeof record.site !== "object" || Array.isArray(record.site))) {
    throw new TypeError("site must be an object");
  }
  return true;
}

module.exports = {
  COLLECTIONS,
  normalizeDate,
  isActiveOnDate,
  sortMemoriesNewestFirst,
  sortOrderedItems,
  resolveDailySchedule,
  getActiveAnnouncements,
  validateMemory,
  validateSchedule,
  validateAnnouncement,
  validateQuote,
  validateCalendarEntry,
  validateGalleryItem,
  sortGalleryItems,
  validateSiteSettings,
};
