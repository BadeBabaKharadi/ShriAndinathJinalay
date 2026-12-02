export function toDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

export function buildCalendarDays(year, monthIndex, entries = [], todayKey = toDateKey(new Date())) {
  const firstWeekday = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const lookup = new Map(entries.map((entry) => [entry.date, entry]));
  const cells = Array(firstWeekday).fill(null);

  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = new Date(year, monthIndex, day);
    const dateKey = toDateKey(date);
    const entry = lookup.get(dateKey) || null;
    cells.push({
      day,
      dateKey,
      hindiDate: entry?.hindiDate || "",
      special: entry?.special || "",
      isToday: dateKey === todayKey,
    });
  }

  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}
