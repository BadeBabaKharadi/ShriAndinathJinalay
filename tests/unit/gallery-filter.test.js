import { describe, expect, it } from "vitest";
import {
  filterGalleryRecords,
  sortGalleryByDate,
  sortGalleryRecords,
} from "../../js/gallery-filter.mjs";

describe("gallery date helpers", () => {
  it("sorts newest-first regardless of legacy manual order values", () => {
    const records = [
      { id: "old", date: "2025-01-01", order: 1 },
      { id: "new", date: "2026-01-01", order: 99 },
    ];

    expect(sortGalleryByDate(records).map((record) => record.id)).toEqual([
      "new",
      "old",
    ]);
  });

  it(
    "supports visitor-selected ascending, descending and title sorting",
    () => {
      const records = [
        { id: "later", title: "ग", date: "2026-12-06" },
        { id: "earlier", title: "अ", date: "2026-12-01" },
        { id: "missing", title: "ब" },
      ];
      expect(
        sortGalleryRecords(records, "date-desc").map((item) => item.id),
      ).toEqual(["later", "earlier", "missing"]);
      expect(
        sortGalleryRecords(records, "date-asc").map((item) => item.id),
      ).toEqual(["earlier", "later", "missing"]);
      expect(
        sortGalleryRecords(records, "title-asc").map((item) => item.id),
      ).toEqual(["earlier", "missing", "later"]);
    },
  );

  it("combines year, month and exact-date filters", () => {
    const records = [
      { date: "2026-12-05" },
      { date: "2026-12-04" },
      { date: "2025-12-05" },
    ];

    expect(
      filterGalleryRecords(records, { year: "2026", month: "12" }),
    ).toHaveLength(2);
    expect(
      filterGalleryRecords(records, {
        year: "2026",
        month: "12",
        date: "2026-12-05",
      }),
    ).toEqual([records[0]]);
    expect(filterGalleryRecords(records)).toEqual(records);
  });
});
