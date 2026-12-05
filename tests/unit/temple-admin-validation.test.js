import { describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import path from "node:path";
import { validateTempleContent } from "../../js/temple-admin-validation.mjs";

const read = (file) => fs.readFile(path.join(process.cwd(), file), "utf8");

describe("Temple Admin pre-save validation", () => {
  it("accepts valid records for every supported collection", () => {
    const records = [
      [
        "templeMemories",
        {
          date: "2026-10-25",
          dateLabel: "२५ अक्टूबर २०२६",
          tithi: "अश्विन शुक्ल पूर्णिमा",
          subtitle: "शरद पूर्णिमा",
          entries: [
            {
              id: "stable-entry",
              title: "दीक्षा",
              description: "विशेष आयोजन",
              metadata: { source: "legacy" },
            },
          ],
        },
      ],
      [
        "templeSchedules",
        {
          startDate: "2026-12-01",
          endDate: "2026-12-05",
          items: [{ title: "अभिषेक", startTime: "07:20" }],
        },
      ],
      [
        "templeAnnouncements",
        {
          startDate: "2026-12-01",
          endDate: "2026-12-05",
          title: "विशेष आयोजन",
          description: "मंदिर में आयोजन",
          imageUrl: "https://example.test/event.jpg",
          priority: 1,
          order: 2,
        },
      ],
      ["jainQuotes", { text: "अहिंसा परमो धर्मः" }],
      [
        "jainCalendar",
        { date: "2026-12-05", hindiDate: "मार्गशीर्ष कृष्ण एकादशी" },
      ],
      ["templeGallery", { fileName: "mandir.jpg" }],
      [
        "templeSiteSettings",
        {
          defaultSchedule: [{ title: "अभिषेक", startTime: "07:20" }],
          site: { title: "श्री आदिनाथ जिनालय" },
        },
      ],
    ];

    for (const [collection, record] of records) {
      expect(validateTempleContent(collection, record), collection).toBeNull();
    }
  });

  it("rejects impossible dates and reversed date ranges", () => {
    expect(
      validateTempleContent("templeMemories", {
        date: "2026-02-30",
        tithi: "अष्टमी",
        entries: [{ title: "पूजा", description: "विवरण" }],
      }),
    ).toContain("तारीख");

    expect(
      validateTempleContent("templeAnnouncements", {
        startDate: "2026-12-06",
        endDate: "2026-12-05",
        title: "घोषणा",
      }),
    ).toContain("तारीख");
  });

  it("requires complete nested memory and schedule rows", () => {
    expect(
      validateTempleContent("templeMemories", {
        date: "2026-12-05",
        tithi: "एकादशी",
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

  it("rejects invalid announcement URLs, lengths and negative ordering values", () => {
    const base = {
      startDate: "2026-12-05",
      endDate: "2026-12-05",
      title: "घोषणा",
    };
    expect(
      validateTempleContent("templeAnnouncements", {
        ...base,
        imageUrl: "javascript:alert(1)",
      }),
    ).toContain("HTTPS");
    expect(
      validateTempleContent("templeAnnouncements", {
        ...base,
        order: -1,
      }),
    ).toContain("शून्य");
    expect(
      validateTempleContent("templeAnnouncements", {
        ...base,
        description: "x".repeat(2001),
      }),
    ).toContain("2000");
  });

  it("checks quote, calendar, gallery and default schedule requirements", () => {
    expect(
      validateTempleContent("jainQuotes", { text: " " }),
    ).toContain("सुविचार");
    expect(
      validateTempleContent("jainCalendar", {
        date: "2026-12-05",
        hindiDate: "",
      }),
    ).toContain("हिंदी तिथि");
    expect(
      validateTempleContent("templeGallery", {
        imageUrl: "http://example.test/image.jpg",
      }),
    ).toContain("HTTPS");
    expect(
      validateTempleContent("templeSiteSettings", {
        defaultSchedule: [{ title: "अभिषेक", startTime: "7:20" }],
      }),
    ).toContain("HH:mm");
  });

  it("enforces server-side text limits and calendar field types", () => {
    expect(
      validateTempleContent("templeMemories", {
        date: "2026-12-05",
        tithi: "अ".repeat(181),
        entries: [{ title: "पूजा", description: "विवरण" }],
      }),
    ).toContain("हिंदी तिथि");
    expect(
      validateTempleContent("jainQuotes", { text: "अ".repeat(801) }),
    ).toContain("सुविचार");
    expect(
      validateTempleContent("jainCalendar", {
        date: "2026-12-05",
        hindiDate: "एकादशी",
        special: 42,
      }),
    ).toContain("पाठ");
  });

  it("runs validation on the final merged payload before calling the save API", async () => {
    const script = await read("js/temple-admin.js");
    const validationIndex = script.indexOf(
      "validateTempleContent(currentCollection(), content)",
    );
    const saveIndex = script.indexOf(
      'invoke("saveTempleContent", { collection: currentCollection(), id, content })',
    );
    expect(script).toContain(
      'import { validateTempleContent } from "./temple-admin-validation.mjs";',
    );
    expect(validationIndex).toBeGreaterThan(-1);
    expect(saveIndex).toBeGreaterThan(validationIndex);
  });

  it("does not change the payload or remove legacy nested metadata", () => {
    const record = {
      date: "2026-10-25",
      dateLabel: "२५ अक्टूबर २०२६",
      subtitle: "शरद पूर्णिमा",
      tithi: "अश्विन शुक्ल पूर्णिमा",
      entries: [
        {
          id: "muni-diksha-vidit-sagar",
          title: "मुनि दीक्षा",
          description: "विवरण",
          customMetadata: { source: "legacy" },
        },
      ],
    };
    expect(validateTempleContent("templeMemories", record)).toBeNull();
    expect(record.entries[0].id).toBe("muni-diksha-vidit-sagar");
    expect(record.entries[0].customMetadata).toEqual({ source: "legacy" });
    expect(record.dateLabel).toBe("२५ अक्टूबर २०२६");
    expect(record.subtitle).toBe("शरद पूर्णिमा");
  });
});
