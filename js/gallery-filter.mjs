export function galleryDateParts(value) {
  const match = typeof value === "string" ? value.match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
  return match ? { year: match[1], month: match[2], date: match[0].slice(0, 10) } : null;
}

export function sortGalleryRecords(records, sortMode = "date-desc") {
  return [...records].sort((a, b) => {
    if (sortMode === "title-asc") {
      return String(a?.title || "").localeCompare(String(b?.title || ""), "hi") ||
        String(a?.id || "").localeCompare(String(b?.id || ""));
    }

    const left = galleryDateParts(a?.date)?.date || "";
    const right = galleryDateParts(b?.date)?.date || "";
    if (!left || !right) {
      if (left !== right) return left ? -1 : 1;
      return String(a?.id || "").localeCompare(String(b?.id || ""));
    }

    const dateOrder = left.localeCompare(right);
    if (dateOrder) return sortMode === "date-asc" ? dateOrder : -dateOrder;
    return String(a?.title || "").localeCompare(String(b?.title || ""), "hi") ||
      String(a?.id || "").localeCompare(String(b?.id || ""));
  });
}

export function sortGalleryByDate(records) {
  return sortGalleryRecords(records, "date-desc");
}

export function filterGalleryRecords(records, filters = {}) {
  const year = String(filters.year || "");
  const rawMonth = String(filters.month || "");
  const month = rawMonth ? rawMonth.padStart(2, "0") : "";
  const date = String(filters.date || "");
  return records.filter((record) => {
    const parts = galleryDateParts(record?.date);
    if (date && parts?.date !== date) return false;
    if (year && parts?.year !== year) return false;
    if (month && parts?.month !== month) return false;
    return true;
  });
}
