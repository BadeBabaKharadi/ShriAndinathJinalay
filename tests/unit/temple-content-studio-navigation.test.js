import { describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import path from "node:path";

const read = (file) => fs.readFile(path.join(process.cwd(), file), "utf8");

describe("Content Studio navigation", () => {
  it("exposes the four implemented content modules", async () => {
    const page = await read("admin-8f3c2a91d6b74e05.html");
    const modules = [
      "templeMemories",
      "templeSiteSettings",
      "templeGallery",
      "templeAnnouncements",
    ];

    for (const name of modules) {
      expect(page).toContain(`data-content-module="${name}"`);
    }
  });

  it("labels modules and exposes the Highlights view", async () => {
    const page = await read("admin-8f3c2a91d6b74e05.html");
    expect(page).toContain('aria-label="सामग्री प्रबंधन मॉड्यूल"');
    expect(page).toContain('id="active-module-title"');
    expect(page).toContain('data-content-module="highlights"');
    expect(page).not.toContain(
      'data-content-module="highlights" aria-disabled="true"',
    );
  });

  it("activates the selected module accessibly", async () => {
    const script = await read("js/temple-admin.js");
    expect(script).toContain("function activateContentModule");
    expect(script).toContain('button.setAttribute("aria-pressed"');
    expect(script).toContain('button.addEventListener("click"');
  });

  it("routes Highlights to the existing memories collection", async () => {
    const script = await read("js/temple-admin.js");
    const page = await read("admin-8f3c2a91d6b74e05.html");
    expect(script).toContain('highlights: "templeMemories"');
    expect(script).toContain(
      "CONTENT_MODULE_COLLECTIONS[moduleName] || moduleName",
    );
    expect(page).toContain('data-content-module="templeMemories"');
    expect(page).toContain('data-content-module="highlights"');
  });

  it("keeps legacy Highlights date fields editable", async () => {
    const script = await read("js/temple-admin.js");
    const legacyData = await read("data/temple-highlights.json");
    expect(script).toMatch(
      /\[\s*"dateLabel",\s*"दिखाई जाने वाली तारीख"\s*\]/,
    );
    expect(script).toContain('"subtitle","वैकल्पिक उपशीर्षक"');
    expect(legacyData).toContain('"dateLabel": "२५ अक्टूबर २०२६"');
  });

  it("preserves nested memory entry IDs and metadata when editing", async () => {
    const script = await read("js/temple-admin.js");
    const legacyData = await read("data/temple-highlights.json");
    expect(script).toContain("row.dataset.originalIndex");
    expect(script).toContain(
      "structuredClone(existingItems[originalIndex] || {})",
    );
    expect(legacyData).toContain('"id": "muni-diksha-vidit-sagar"');
    expect(legacyData).toContain('"id": "elak-diksha-vijit-sagar"');
  });
});
