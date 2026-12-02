// Shared date, announcement and Hindu-calendar helpers.

const ANNOUNCEMENT_DATA_URL = "./data/announcements.json";
const HINDU_CALENDAR_DATA_URL = "./data/hindu-calendar.json";

let announcementDataCache = null;
let hinduCalendarDataCache = null;

function normalizeDate(value) {
  if (!value) return null;
  const text = String(value).trim();
  if (text.length >= 10 && text[4] === "-" && text[7] === "-") {
    return text.slice(0, 10);
  }
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return null;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

function getTodayDate() {
  return normalizeDate(new Date());
}

async function loadAnnouncementData() {
  if (announcementDataCache) return announcementDataCache;
  const response = await fetch(ANNOUNCEMENT_DATA_URL + "?v=" + Date.now());
  if (!response.ok) {
    throw new Error("Unable to load announcements data (" + response.status + ")");
  }
  const data = await response.json();
  if (!Array.isArray(data)) {
    throw new Error("announcements.json must contain an array");
  }
  announcementDataCache = data.map((item) => ({
    ...item,
    normalizedDate: normalizeDate(item.date),
  }));
  return announcementDataCache;
}

function getAnnouncementText(entry) {
  if (typeof entry === "string") return entry.trim();
  return String(entry?.text || entry?.announcement || "").trim();
}

async function getAnnouncementByDate(date) {
  const data = await loadAnnouncementData();
  const normalizedDate = normalizeDate(date);
  if (!normalizedDate) return null;
  return data.find((item) => item.normalizedDate === normalizedDate) || null;
}

async function loadHinduCalendarData() {
  if (hinduCalendarDataCache) return hinduCalendarDataCache;
  const response = await fetch(HINDU_CALENDAR_DATA_URL + "?v=" + Date.now());
  if (!response.ok) {
    throw new Error("Unable to load Hindu calendar data (" + response.status + ")");
  }
  const data = await response.json();
  if (!Array.isArray(data)) {
    throw new Error("hindu-calendar.json must contain an array");
  }
  hinduCalendarDataCache = data.map((item) => ({
    ...item,
    normalizedDate: normalizeDate(item.date),
  }));
  return hinduCalendarDataCache;
}

async function getHinduCalendarByDate(date) {
  const data = await loadHinduCalendarData();
  const normalizedDate = normalizeDate(date);
  if (!normalizedDate) return null;
  return data.find((item) => item.normalizedDate === normalizedDate) || null;
}
