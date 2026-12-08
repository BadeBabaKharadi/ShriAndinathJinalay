const isText = (value, maxLength = Infinity) =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  value.trim().length <= maxLength;

function isIsoDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
}

function validateDateRange(record, label) {
  const startDate = record.startDate || record.date;
  const endDate = record.endDate || record.date;
  if (!isIsoDate(startDate) || !isIsoDate(endDate) || startDate > endDate) {
    return label + " की प्रारंभ और अंतिम तारीख सही क्रम में भरें।";
  }
  return null;
}

function validateRows(
  rows,
  label,
  requireDescription = false,
  titleMaxLength = 180,
  descriptionMaxLength = 300,
) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return label + " में कम-से-कम एक पंक्ति जोड़ें।";
  }
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index] || {};
    if (!isText(row.title, titleMaxLength)) {
      return label + " की पंक्ति " + (index + 1) + " का शीर्षक सही भरें।";
    }
    if (requireDescription && !isText(row.description, descriptionMaxLength)) {
      return label + " की पंक्ति " + (index + 1) + " का विवरण सही भरें।";
    }
    if (!requireDescription && !/^([01]\d|2[0-3]):[0-5]\d$/.test(row.startTime || "")) {
      return label + " की पंक्ति " + (index + 1) + " का समय HH:mm में भरें।";
    }
    if (row.order != null && row.order !== "" &&
        (!Number.isFinite(Number(row.order)) || Number(row.order) < 0)) {
      return label + " की पंक्ति " + (index + 1) + " का क्रम शून्य या उससे बड़ी संख्या होना चाहिए।";
    }
  }
  return null;
}

function validateImageUrl(value, label) {
  if (value != null &&
      (typeof value !== "string" || !/^https:\/\//i.test(value))) {
    return label + " के लिए HTTPS तस्वीर URL दें।";
  }
  return null;
}

export function validateTempleContent(collection, record = {}) {
  switch (collection) {
    case "templeMemories": {
      if (!isIsoDate(record.date)) return "सही तारीख चुनें।";
      if (!isText(record.tithi || record.title, 180)) {
        return "हिंदी तिथि या शीर्षक सही भरें।";
      }
      return validateRows(record.entries, "स्मृति विवरण", true, 120, 300);
    }
    case "templeSchedules": {
      const dateError = validateDateRange(record, "कार्यक्रम");
      return dateError || validateRows(record.items, "कार्यक्रम सूची");
    }
    case "templeAnnouncements": {
      const dateError = validateDateRange(record, "घोषणा");
      if (dateError) return dateError;
      if (!isText(record.title, 180)) return "घोषणा का शीर्षक सही भरें।";
      const imageError = validateImageUrl(record.imageUrl, "घोषणा");
      if (imageError) return imageError;
      for (const field of ["priority", "order"]) {
        if (record[field] != null &&
            (!Number.isFinite(Number(record[field])) || Number(record[field]) < 0)) {
          return "प्राथमिकता और क्रम शून्य या उससे बड़ी संख्या होने चाहिए।";
        }
      }
      if (record.description != null &&
          (typeof record.description !== "string" || record.description.length > 2000)) {
        return "घोषणा का विवरण 2000 अक्षरों से अधिक नहीं हो सकता।";
      }
      if (record.imageAlt != null &&
          (typeof record.imageAlt !== "string" || record.imageAlt.length > 240)) {
        return "तस्वीर का वैकल्पिक विवरण 240 अक्षरों से अधिक नहीं हो सकता।";
      }
      return null;
    }
    case "jainQuotes":
      return isText(record.text || record.quote, 800)
        ? null
        : "सुविचार का पाठ सही भरें।";
    case "jainCalendar":
      if (!isIsoDate(record.date)) return "पंचांग की सही अंग्रेज़ी तारीख चुनें।";
      if (!isText(record.hindiDate, 120)) return "हिंदी तिथि सही भरें।";
      if (record.special != null && typeof record.special !== "string") {
        return "पर्व / विशेष अवसर का विवरण पाठ होना चाहिए।";
      }
      return null;
    case "templeGallery": {
      if (!isText(record.title, 180)) return "तस्वीर का शीर्षक सही भरें।";
      if (!isIsoDate(record.date)) return "तस्वीर की तारीख चुनें।";
      if (!isText(record.fileName) && !isText(record.imageUrl)) {
        return "गैलरी के लिए तस्वीर अपलोड करें।";
      }
      return validateImageUrl(record.imageUrl, "गैलरी");
    }
    case "templeSiteSettings": {
      const rowsError = validateRows(record.defaultSchedule, "दैनिक डिफ़ॉल्ट कार्यक्रम");
      if (rowsError) return rowsError;
      if (record.site != null &&
          (typeof record.site !== "object" || Array.isArray(record.site))) {
        return "वेबसाइट सेटिंग का प्रारूप सही नहीं है।";
      }
      return null;
    }
    default:
      return null;
  }
}


const UNSAFE_JSON_KEYS = new Set(["__proto__", "prototype", "constructor"]);

export function parseAdvancedTempleContentJson(source) {
  if (typeof source !== "string" || !source.trim()) {
    throw new Error("उन्नत JSON खाली है। सही रिकॉर्ड JSON भरें।");
  }

  let parsed;
  try {
    parsed = JSON.parse(source);
  } catch {
    throw new Error("उन्नत JSON सही नहीं है। कॉमा, उद्धरण और ब्रैकेट जाँचें।");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("रिकॉर्ड JSON का मूल मान एक object होना चाहिए।");
  }

  let visited = 0;
  const inspect = (value, depth) => {
    visited += 1;
    if (visited > 5000 || depth > 20) {
      throw new Error("JSON बहुत बड़ा या अधिक गहराई वाला है।");
    }
    if (!value || typeof value !== "object") return;
    for (const [key, child] of Object.entries(value)) {
      if (UNSAFE_JSON_KEYS.has(key)) {
        throw new Error("JSON में असुरक्षित property नाम स्वीकार नहीं हैं।");
      }
      inspect(child, depth + 1);
    }
  };
  inspect(parsed, 0);
  return parsed;
}
