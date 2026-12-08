import { describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import path from "node:path";
import {
  validateTempleContent,
  parseAdvancedTempleContentJson,
} from "../../js/temple-admin-validation.mjs";

const read = (file) => fs.readFile(path.join(process.cwd(), file), "utf8");

const validRecords = {
  templeMemories: {
    date: "2026-10-25",
    tithi: "अश्विन शुक्ल पूर्णिमा",
    dateLabel: "२५ अक्टूबर २०२६",
    subtitle: "शरद पूर्णिमा",
    entries: [{ id: "stable-entry", title: "दीक्षा", description: "विवरण" }],
  },
  templeSchedules: {
    startDate: "2026-12-01",
    endDate: "2026-12-05",
    items: [{ title: "अभिषेक", startTime: "07:20" }],
  },
  templeAnnouncements: {
    startDate: "2026-12-01",
    endDate: "2026-12-05",
    title: "विशेष आयोजन",
    imageUrl: "https://example.test/event.jpg",
    priority: 1,
    order: 2,
  },
  jainQuotes: { text: "अहिंसा परमो धर्मः" },
  jainCalendar: { date: "2026-12-05", hindiDate: "एकादशी" },
  templeGallery: {
    title: "मंदिर दर्शन",
    subtitle: "मुख्य मंदिर",
    date: "2026-12-05",
    fileName: "mandir.jpg",
  },
  templeSiteSettings: {
    defaultSchedule: [{ title: "अभिषेक", startTime: "07:20" }],
    site: { title: "श्री आदिनाथ जिनालय" },
  },
};

describe("Temple Admin pre-save validation", () => {
  it("accepts valid records in all seven collections", () => {
    for (const [collection, record] of Object.entries(validRecords)) {
      expect(validateTempleContent(collection, record)).toBeNull();
    }
  });

  it("rejects invalid dates and reversed date ranges", () => {
    expect(
      validateTempleContent("templeMemories", {
        ...validRecords.templeMemories,
        date: "2026-02-30",
      }),
    ).toContain("तारीख");
    expect(
      validateTempleContent("templeAnnouncements", {
        ...validRecords.templeAnnouncements,
        startDate: "2026-12-06",
        endDate: "2026-12-05",
      }),
    ).toContain("तारीख");
  });

  it("requires complete nested rows and valid schedule times", () => {
    expect(
      validateTempleContent("templeMemories", {
        ...validRecords.templeMemories,
        entries: [{ title: "पूजा", description: "" }],
      }),
    ).toContain("विवरण");
    expect(
      validateTempleContent("templeSchedules", {
        date: "2026-12-05",
        items: [{ title: "अभिषेक", startTime: "25:00" }],
      }),
    ).toContain("HH:mm");
  });

  it("validates optional non-negative order values on schedule rows", async () => {
    expect(
      validateTempleContent("templeSchedules", {
        ...validRecords.templeSchedules,
        items: [{ title: "अभिषेक", startTime: "07:20", order: 2 }],
      }),
    ).toBeNull();
    expect(
      validateTempleContent("templeSchedules", {
        ...validRecords.templeSchedules,
        items: [{ title: "अभिषेक", startTime: "07:20", order: -1 }],
      }),
    ).toContain("क्रम");
    const script = await read("js/temple-admin.js");
    expect(script).toMatch(/\[\s*"order",\s*"प्रदर्शन क्रम",\s*"number"\s*\]/);
  });

  it("requires gallery title and event date before upload", () => {
    expect(
      validateTempleContent("templeGallery", { fileName: "photo.jpg" }),
    ).toContain("शीर्षक");
    expect(
      validateTempleContent("templeGallery", {
        title: "दर्शन",
        fileName: "photo.jpg",
      }),
    ).toContain("तारीख");
    expect(
      validateTempleContent("templeGallery", {
        title: "दर्शन",
        date: "2026-12-05",
        fileName: "photo.jpg",
      }),
    ).toBeNull();
  });

  it("rejects unsafe URLs, excessive text and negative ordering", () => {
    expect(
      validateTempleContent("templeAnnouncements", {
        ...validRecords.templeAnnouncements,
        imageUrl: "javascript:alert(1)",
      }),
    ).toContain("HTTPS");
    expect(
      validateTempleContent("templeAnnouncements", {
        ...validRecords.templeAnnouncements,
        order: -1,
      }),
    ).toContain("शून्य");
    expect(
      validateTempleContent("templeAnnouncements", {
        ...validRecords.templeAnnouncements,
        description: "x".repeat(2001),
      }),
    ).toContain("2000");
  });

  it("enforces quote, calendar and schedule field constraints", () => {
    const quoteError = validateTempleContent("jainQuotes", {
      text: "अ".repeat(801),
    });
    expect(quoteError).toContain("सुविचार");
    expect(
      validateTempleContent("jainCalendar", {
        ...validRecords.jainCalendar,
        special: 42,
      }),
    ).toContain("पाठ");
    expect(
      validateTempleContent("templeSiteSettings", {
        defaultSchedule: [{ title: "अभिषेक", startTime: "7:20" }],
      }),
    ).toContain("HH:mm");
  });

  it("validates the final payload before the save API is called", async () => {
    const script = await read("js/temple-admin.js");
    const validation = script.indexOf(
      "const validationMessage = validateTempleContent(",
    );
    const save = script.indexOf('invoke("saveTempleContent"', validation);
    expect(script).toContain(
      'import { validateTempleContent } from "./temple-admin-validation.mjs";',
    );
    expect(validation).toBeGreaterThan(-1);
    expect(save).toBeGreaterThan(validation);
  });

  it("refreshes saved gallery records after a partial batch upload failure", async () => {
    const script = await read("js/temple-admin.js");
    const partialFailure = script.indexOf("const partialBatch =");
    expect(partialFailure).toBeGreaterThan(-1);
    const recovery = script.slice(partialFailure, partialFailure + 700);
    expect(recovery).toContain("if (batchSavedCount > 0)");
    expect(recovery).toContain("await refreshRecords()");
    expect(recovery).toContain("finishUploadProgress(");
    expect(recovery).toContain('"error"');
  });

  it("preserves legacy memory fields and nested metadata", () => {
    const record = {
      ...validRecords.templeMemories,
      entries: [
        {
          id: "muni-diksha-vidit-sagar",
          title: "मुनि दीक्षा",
          description: "विवरण",
          metadata: { source: "legacy" },
        },
      ],
    };
    expect(validateTempleContent("templeMemories", record)).toBeNull();
    expect(record.dateLabel).toBe("२५ अक्टूबर २०२६");
    expect(record.subtitle).toBe("शरद पूर्णिमा");
    expect(record.entries[0].id).toBe("muni-diksha-vidit-sagar");
    expect(record.entries[0].metadata).toEqual({ source: "legacy" });
  });

  it("accepts advanced JSON objects and preserves nested renderer metadata", () => {
    const parsed = parseAdvancedTempleContentJson(
      JSON.stringify({
        date: "2026-12-05",
        entries: [
          {
            id: "legacy-entry",
            title: "दीक्षा",
            metadata: { source: "legacy", flags: ["featured"] },
          },
        ],
      }),
    );
    expect(parsed.entries[0].id).toBe("legacy-entry");
    expect(parsed.entries[0].metadata).toEqual({
      source: "legacy",
      flags: ["featured"],
    });
  });

  it("rejects malformed, empty and non-object advanced JSON", () => {
    for (const source of ["", "   ", "{broken", "null", "[]", '"text"', "42"]) {
      expect(() => parseAdvancedTempleContentJson(source)).toThrow();
    }
  });

  it("rejects prototype-sensitive keys and excessive JSON nesting", () => {
    expect(() =>
      parseAdvancedTempleContentJson(
        '{"nested":{"__proto__":{"polluted":true}}}',
      ),
    ).toThrow("असुरक्षित property");
    const deeplyNested = '{"value":'.repeat(22) + "null" + "}".repeat(22);
    expect(() => parseAdvancedTempleContentJson(deeplyNested)).toThrow(
      "गहराई",
    );
  });
});
