async function readJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Unable to load " + url + " (" + response.status + ")");
  return response.json();
}

function formatFestivalDate(dateKey) {
  const date = new Date(dateKey + "T12:00:00");
  return new Intl.DateTimeFormat("hi-IN", {
    day: "numeric",
    month: "short"
  }).format(date);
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
  if (!Array.isArray(items) || items.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = "मंदिर की झलकियाँ शीघ्र जोड़ी जाएँगी।";
    grid.append(empty);
    return;
  }
  for (const item of items) {
    const card = document.createElement("article");
    card.className = "temple-highlight-card";
    const date = document.createElement("p");
    date.className = "temple-highlight-date";
    date.textContent = item.subtitle || item.dateLabel || item.date || "";
    const title = document.createElement("h3");
    title.textContent = item.title || "मंदिर की प्रमुख झलक";
    const description = document.createElement("p");
    description.textContent = item.description || "";
    card.append(date, title, description);
    grid.append(card);
  }
}

async function loadTempleHome() {
  const today = new Date();
  const todayKey = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0")
  ].join("-");
  const englishDate = document.getElementById("english-date");
  const hindiDate = document.getElementById("hindi-date");
  const announcementText = document.getElementById("announce-text");
  const footerLocation = document.getElementById("footer-location");
  if (footerLocation) footerLocation.textContent = "ड्रीम्स वीरोदय सोसाइटी, खराड़ी, पुणे";

  let calendarEntries = [];
  try {
    calendarEntries = await readJson("./data/hindu-calendar.json");
  } catch (error) {
    console.error("पंचांग लोड नहीं हो सका:", error);
  }

  const todayEntry = calendarEntries.find((entry) => entry.date === todayKey);
  const hindiToday = new Intl.DateTimeFormat("hi-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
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

  try {
    const announcements = await readJson("./data/announcements.json");
    const quotes = announcements.filter((quote) => typeof quote === "string" && quote.trim());
    if (quotes.length && announcementText) {
      const anchorDay = Date.UTC(2026, 7, 1);
      const currentDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
      const elapsedDays = Math.floor((currentDay - anchorDay) / 86400000);
      const quoteIndex = ((elapsedDays % quotes.length) + quotes.length) % quotes.length;
      announcementText.textContent = todayEntry?.special
        ? "आज का विशेष पर्व: " + todayEntry.special.replaceAll(";", " • ")
        : "आज का सुविचार: " + quotes[quoteIndex];
    } else if (announcementText) {
      announcementText.textContent = todayEntry?.special
        ? "आज का विशेष पर्व: " + todayEntry.special.replaceAll(";", " • ")
        : "जय जिनेन्द्र! मंदिर में आपका हार्दिक स्वागत है।";
    }
  } catch (error) {
    console.warn("आज का सुविचार लोड नहीं हो सका:", error);
    if (announcementText) {
      announcementText.textContent = todayEntry?.special
        ? "आज का विशेष पर्व: " + todayEntry.special.replaceAll(";", " • ")
        : "जय जिनेन्द्र! मंदिर में आपका हार्दिक स्वागत है।";
    }
  }

  let highlights = [];
  try {
    highlights = await readJson("./data/temple-highlights.json");
  } catch (error) {
    console.error("मंदिर की झलकियाँ लोड नहीं हो सकीं:", error);
  }
  renderHighlights(highlights);
}

window.loadTempleHome = loadTempleHome;
window.TempleHome = { renderUpcomingFestivals, formatFestivalDate };
