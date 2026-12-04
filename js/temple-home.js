"use strict";

const TEMPLE_CONTENT_ENDPOINT =
  "https://asia-south1-jain-community-platform.cloudfunctions.net/getTempleHomeContent";

async function readJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Unable to load " + url + " (" + response.status + ")");
  return response.json();
}

function getIndiaDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return values.year + "-" + values.month + "-" + values.day;
}

function toHindiDigits(value) {
  return String(value).replace(/[0-9]/g, (digit) => "०१२३४५६७८९"[Number(digit)]);
}

function formatFestivalDate(dateKey) {
  const date = new Date(dateKey + "T12:00:00+05:30");
  return new Intl.DateTimeFormat("hi-IN", {
    day: "numeric",
    month: "long",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

async function loadFirestoreTempleContent(date) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const response = await fetch(TEMPLE_CONTENT_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: { date } }),
      signal: controller.signal,
      credentials: "omit",
    });
    if (!response.ok) throw new Error("Temple content API returned " + response.status);
    const payload = await response.json();
    const content = payload.result;
    if (!content || typeof content !== "object") {
      throw new Error("Temple content API returned an invalid response");
    }
    return content;
  } finally {
    clearTimeout(timeout);
  }
}

function renderUpcomingFestivals(entries, todayKey) {
  const list = document.getElementById("upcoming-festivals");
  if (!list) return;
  list.replaceChildren();

  const upcoming = entries
    .filter((entry) => entry.date > todayKey && entry.special)
    .slice(0, 3);

  if (!upcoming.length) {
    const item = document.createElement("li");
    item.textContent = "फिलहाल आगामी पर्व की जानकारी उपलब्ध नहीं है।";
    list.append(item);
    return;
  }

  for (const entry of upcoming) {
    const item = document.createElement("li");
    const date = document.createElement("time");
    date.className = "temple-upcoming-date";
    date.dateTime = entry.date;
    date.textContent = formatFestivalDate(entry.date);
    const name = document.createElement("span");
    name.className = "temple-upcoming-name";
    name.textContent = entry.special.replaceAll(";", " • ");
    item.append(date, name);
    list.append(item);
  }
}

function renderHighlights(items) {
  const grid = document.getElementById("temple-highlights-grid");
  if (!grid) return;
  grid.replaceChildren();
  const memories = Array.isArray(items) ? [...items] : [];
  memories.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));

  if (!memories.length) {
    const empty = document.createElement("p");
    empty.textContent = "नई स्मृतियाँ शीघ्र जोड़ी जाएँगी।";
    grid.append(empty);
    return;
  }

  for (const item of memories) {
    const card = document.createElement("article");
    card.className = "temple-highlight-card";
    const date = document.createElement("p");
    date.className = "temple-highlight-date";
    date.textContent = [item.tithi || item.subtitle || "", item.dateLabel || item.date || ""].filter(Boolean).join(" / ");
    const title = item.title ? document.createElement("h3") : null;
    if (title) title.textContent = item.title;
    const entries = document.createElement("ul");
    entries.className = "temple-memory-entries";
    for (const entry of item.entries || []) {
      const row = document.createElement("li");
      const label = document.createElement("strong");
      label.textContent = entry.title || "";
      const detail = document.createElement("span");
      detail.textContent = entry.description || "";
      row.append(label, detail);
      entries.append(row);
    }
    card.append(date);
    if (title) card.append(title);
    card.append(entries);
    grid.append(card);
  }
}

function renderDailySchedule(schedule) {
  const list = document.getElementById("temple-daily-schedule");
  if (!list) return;
  list.replaceChildren();
  const items = Array.isArray(schedule?.items) ? schedule.items : [];
  if (!items.length) {
    const empty = document.createElement("li");
    empty.textContent = "आज के कार्यक्रम की जानकारी उपलब्ध नहीं है।";
    list.append(empty);
    return;
  }
  for (const item of items) {
    const row = document.createElement("li");
    const time = document.createElement("time");
    time.className = "temple-schedule-time";
    time.dateTime = item.startTime || "";
    time.textContent = toHindiDigits(item.displayTime || item.startTime || "");
    const title = document.createElement("span");
    title.textContent = item.title || "";
    row.append(time, title);
    list.append(row);
  }
}

function formatFullDate(dateKey) {
  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return "";
  const date = new Date(dateKey + "T12:00:00+05:30");
  return toHindiDigits(new Intl.DateTimeFormat("hi-IN", {
    day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata",
  }).format(date));
}

function renderAnnouncements(items) {
  const section = document.getElementById("temple-announcements");
  const list = document.getElementById("temple-announcements-list");
  if (!section || !list) return;
  list.replaceChildren();
  const announcements = Array.isArray(items) ? items : [];
  if (!announcements.length) {
    section.hidden = true;
    return;
  }
  for (const item of announcements) {
    const card = document.createElement("article");
    card.className = "temple-announcement-card";
    if (item.imageUrl && /^https:\/\//i.test(item.imageUrl)) {
      const image = document.createElement("img");
      image.src = item.imageUrl;
      image.alt = item.imageAlt || item.title || "मंदिर की विशेष सूचना";
      image.loading = "lazy";
      image.decoding = "async";
      card.append(image);
    }
    const date = document.createElement("p");
    date.className = "temple-announcement-date";
    const start = formatFullDate(item.startDate || item.date);
    const end = formatFullDate(item.endDate || item.date);
    date.textContent = start && end && start !== end ? start + " – " + end : start || end;
    if (date.textContent) card.append(date);
    const title = document.createElement("h3");
    title.textContent = item.title || "";
    card.append(title);
    if (item.description) {
      const description = document.createElement("p");
      description.textContent = item.description;
      card.append(description);
    }
    list.append(card);
  }
  section.hidden = announcements.length === 0;
}

async function loadTempleHome() {
  const today = new Date();
  const todayKey = getIndiaDateKey(today);
  const englishDate = document.getElementById("english-date");
  const hindiDate = document.getElementById("hindi-date");
  const announcementText = document.getElementById("announce-text");
  const footerLocation = document.getElementById("footer-location");
  if (footerLocation) footerLocation.textContent = "ड्रीम्स वीरोदय सोसाइटी, खराड़ी, पुणे";

  let firestoreContent = null;
  try {
    firestoreContent = await loadFirestoreTempleContent(todayKey);
  } catch (error) {
    console.warn("Firestore temple content is not available; using the compatible static data:", error);
  }

  let calendarEntries = Array.isArray(firestoreContent?.calendar)
    ? firestoreContent.calendar
    : [];
  if (!calendarEntries.length) {
    try {
      calendarEntries = await readJson("./data/hindu-calendar.json");
    } catch (error) {
      console.error("पंचांग लोड नहीं हो सका:", error);
    }
  }

  const todayEntry = calendarEntries.find((entry) => entry.date === todayKey);
  const hindiToday = new Intl.DateTimeFormat("hi-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(today);

  if (englishDate) {
    englishDate.textContent = hindiToday;
    englishDate.dateTime = todayKey;
  }
  if (hindiDate) {
    hindiDate.textContent = todayEntry?.hindiDate
      ? "आज " + todayEntry.hindiDate
      : "आज की पंचांग तिथि उपलब्ध नहीं है";
  }
  renderUpcomingFestivals(calendarEntries, todayKey);

  let quotes = [];
  if (Array.isArray(firestoreContent?.quotes)) {
    quotes = firestoreContent.quotes.map((quote) => quote.text || quote.quote || "").filter(Boolean);
  }
  if (!quotes.length) {
    try {
      const quoteData = await readJson("./data/announcements.json");
      quotes = quoteData.filter((quote) => typeof quote === "string" && quote.trim());
    } catch (error) {
      console.warn("आज का सुविचार लोड नहीं हो सका:", error);
    }
  }
  if (announcementText) {
    if (todayEntry?.special) {
      announcementText.textContent = "आज का विशेष पर्व: " + todayEntry.special.replaceAll(";", " • ");
    } else if (quotes.length) {
      const anchorDay = Date.UTC(2026, 7, 1);
      const currentDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
      const elapsedDays = Math.floor((currentDay - anchorDay) / 86400000);
      const quoteIndex = ((elapsedDays % quotes.length) + quotes.length) % quotes.length;
      announcementText.textContent = "आज का सुविचार: " + quotes[quoteIndex];
    } else {
      announcementText.textContent = "जय जिनेन्द्र! मंदिर में आपका हार्दिक स्वागत है।";
    }
  }

  let memories = Array.isArray(firestoreContent?.memories) ? firestoreContent.memories : [];
  if (!memories.length) {
    try {
      memories = await readJson("./data/temple-highlights.json");
    } catch (error) {
      console.error("स्मृतियाँ लोड नहीं हो सकीं:", error);
    }
  }
  renderHighlights(memories);

  const fallbackSchedule = [
    { id: "abhishek", title: "अभिषेक प्रारंभ", startTime: "07:20", order: 1 },
    { id: "shantidhara", title: "शांतिधारा प्रारंभ", startTime: "07:40", order: 2 },
  ];
  renderDailySchedule(firestoreContent?.schedule || { items: fallbackSchedule });
  renderAnnouncements(firestoreContent?.announcements || []);

  const hero = document.querySelector(".temple-deity-image");
  const heroUrl = firestoreContent?.site?.heroImageUrl;
  if (hero && typeof heroUrl === "string" && /^https:\/\//i.test(heroUrl)) {
    hero.src = heroUrl;
    hero.alt = firestoreContent.site.heroImageAlt || hero.alt;
    const caption = document.getElementById("temple-hero-caption");
    const heroCaption = firestoreContent.site.heroImageCaption;
    if (caption && typeof heroCaption === "string" && heroCaption.trim()) {
      caption.textContent = heroCaption;
    }
  }
}

window.loadTempleHome = loadTempleHome;
window.TempleHome = {
  renderUpcomingFestivals,
  formatFestivalDate,
  renderHighlights,
  renderDailySchedule,
  renderAnnouncements,
  formatFullDate,
  getIndiaDateKey,
};
