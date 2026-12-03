import { buildCalendarDays, toDateKey } from "./temple-calendar.mjs";

async function readJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Unable to load " + url + " (" + response.status + ")");
  return response.json();
}

function describeSpecialEvent(entry) {
  const name = String(entry.special || "");
  const descriptions = [];
  if (entry.specialType === "PARYUSHAN") {
    descriptions.push("पर्युषण पर्व आत्मशुद्धि, संयम, तप, स्वाध्याय और क्षमाभाव की साधना का पावन अवसर है। इस अवधि में श्रद्धालु अपनी आत्मा के कल्याण के लिए विशेष धार्मिक साधना करते हैं।");
  }
  if (name.includes("गर्भ")) descriptions.push("गर्भ कल्याणक तीर्थंकर भगवान के गर्भ में अवतरण की पावन स्मृति है।");
  if (name.includes("जन्म")) descriptions.push("जन्म कल्याणक तीर्थंकर भगवान के जन्मोत्सव और उनके दिव्य जीवन के स्मरण का पवित्र अवसर है।");
  if (name.includes("दीक्षा")) descriptions.push("दीक्षा कल्याणक वैराग्य, त्याग और संयम के मार्ग को अपनाने की प्रेरणा देता है।");
  if (name.includes("केवलज्ञान")) descriptions.push("केवलज्ञान कल्याणक तीर्थंकर भगवान के पूर्ण ज्ञान की प्राप्ति का स्मरण कराता है।");
  if (name.includes("मोक्ष")) descriptions.push("मोक्ष कल्याणक कर्मबंधन से पूर्ण मुक्ति और सिद्ध पद की प्राप्ति का पावन स्मरण है।");
  return descriptions.join(" ") || "यह जैन परंपरा का विशेष पावन दिवस है। इस दिन भगवान के गुणों का स्मरण, पूजन और धर्मचिंतन किया जाता है।";
}

function showSpecialEvent(entry) {
  const dialog = document.getElementById("calendar-event-dialog");
  if (!dialog || !entry?.special) return;
  const date = new Date(entry.date + "T12:00:00");
  document.getElementById("calendar-event-title").textContent = entry.special.replaceAll(";", " • ");
  document.getElementById("calendar-event-date").textContent = new Intl.DateTimeFormat("hi-IN", {
    weekday: "long", day: "numeric", month: "long", year: "numeric"
  }).format(date);
  document.getElementById("calendar-event-tithi").textContent = entry.hindiDate || "";
  document.getElementById("calendar-event-description").textContent = describeSpecialEvent(entry);
  if (!dialog.open) dialog.showModal();
}

function renderCalendar(year, monthIndex, entries, todayKey) {
  const grid = document.getElementById("calendar-grid");
  const month = document.getElementById("calendar-month");
  if (!grid || !month) return;
  month.textContent = new Intl.DateTimeFormat("hi-IN", {
    month: "long", year: "numeric"
  }).format(new Date(year, monthIndex, 1));
  grid.replaceChildren();
  const cells = buildCalendarDays(year, monthIndex, entries, todayKey);
  for (const cell of cells) {
    if (!cell) {
      const blank = document.createElement("span");
      blank.className = "calendar-empty";
      blank.setAttribute("aria-hidden", "true");
      grid.append(blank);
      continue;
    }
    const button = document.createElement("button");
    button.type = "button";
    button.className = "calendar-day" + (cell.special ? " is-special" : "");
    button.textContent = new Intl.NumberFormat("hi-IN").format(cell.day);
    button.dataset.date = cell.dateKey;
    button.setAttribute("role", "gridcell");
    if (cell.isToday) button.setAttribute("aria-current", "date");
    const label = [cell.dateKey, cell.hindiDate, cell.special].filter(Boolean).join(" — ");
    button.setAttribute("aria-label", label);
    if (cell.hindiDate) button.title = cell.hindiDate + (cell.special ? " — " + cell.special : "");
    if (cell.special) button.addEventListener("click", () => showSpecialEvent(entries.find((entry) => entry.date === cell.dateKey)));
    grid.append(button);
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
  const todayKey = toDateKey(today);
  const englishDate = document.getElementById("english-date");
  const hindiDate = document.getElementById("hindi-date");
  const special = document.getElementById("today-special");
  const announcementText = document.getElementById("announce-text");
  const footerLocation = document.getElementById("footer-location");
  if (footerLocation) footerLocation.textContent = "ड्रीम्स वीरोदय सोसाइटी, खराड़ी, पुणे";

  let calendarEntries = [];
  try { calendarEntries = await readJson("./data/hindu-calendar.json"); }
  catch (error) { console.error("पंचांग लोड नहीं हो सका:", error); }
  const todayEntry = calendarEntries.find((entry) => entry.date === todayKey);
  const hindiToday = new Intl.DateTimeFormat("hi-IN", {
    weekday: "long", day: "numeric", month: "long", year: "numeric"
  }).format(today);
  if (englishDate) {
    englishDate.textContent = hindiToday;
    englishDate.dateTime = todayKey;
  }
  if (hindiDate) hindiDate.textContent = todayEntry?.hindiDate || "हिन्दी पंचांग तिथि उपलब्ध नहीं है";
  if (special) special.textContent = todayEntry?.special || "आज के लिए कोई विशेष पर्व नहीं है।";
  try {
    const announcements = await readJson("./data/announcements.json");
    const quotes = announcements.filter((quote) => typeof quote === "string" && quote.trim());
    if (quotes.length && announcementText) {
      // One shared quote per local calendar day; loop after the final quote.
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
  try { highlights = await readJson("./data/temple-highlights.json"); }
  catch (error) { console.error("मंदिर की झलकियाँ लोड नहीं हो सकीं:", error); }
  renderHighlights(highlights);

  let displayedMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const draw = () => renderCalendar(displayedMonth.getFullYear(), displayedMonth.getMonth(), calendarEntries, todayKey);
  draw();
  document.getElementById("calendar-prev")?.addEventListener("click", () => {
    displayedMonth = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth() - 1, 1);
    draw();
  });
  document.getElementById("calendar-next")?.addEventListener("click", () => {
    displayedMonth = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth() + 1, 1);
    draw();
  });
  document.getElementById("calendar-event-close")?.addEventListener("click", () => {
    document.getElementById("calendar-event-dialog")?.close();
  });
}
window.loadTempleHome = loadTempleHome;
window.TempleHome = { buildCalendarDays, toDateKey, describeSpecialEvent };
