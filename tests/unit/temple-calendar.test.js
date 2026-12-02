import { describe, expect, it } from "vitest";
import { buildCalendarDays, toDateKey } from "../../js/temple-calendar.mjs";

describe("temple Panchang calendar helpers", () => {
  it("formats local calendar dates as YYYY-MM-DD keys", () => {
    expect(toDateKey(new Date(2026, 11, 1))).toBe("2026-12-01");
  });

  it("places day one correctly and attaches Panchang details", () => {
    const entries = [
      {
        date: "2026-12-01",
        hindiDate: "मार्गशीर्ष कृष्ण अष्टमी",
        special: "विशेष पर्व",
      },
    ];
    const cells = buildCalendarDays(2026, 11, entries, "2026-12-01");

    expect(cells).toHaveLength(35);
    expect(cells[0]).toBeNull();
    expect(cells[1]).toBeNull();
    expect(cells[2]).toEqual(
      expect.objectContaining({
        day: 1,
        dateKey: "2026-12-01",
        hindiDate: "मार्गशीर्ष कृष्ण अष्टमी",
        special: "विशेष पर्व",
        isToday: true,
      }),
    );
  });

  it("supports leap-year February without dropping a day", () => {
    const cells = buildCalendarDays(2028, 1, [], "2028-02-29");
    expect(cells.filter(Boolean)).toHaveLength(29);
    expect(cells.find((cell) => cell?.dateKey === "2028-02-29").isToday).toBe(
      true,
    );
  });
});
