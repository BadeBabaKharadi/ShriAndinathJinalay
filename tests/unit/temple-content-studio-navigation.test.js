import { describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import path from "node:path";

const read = (file) =>
  fs.readFile(path.join(process.cwd(), file), "utf8");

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

  it("labels module navigation and keeps Highlights disabled", async () => {
    const page = await read("admin-8f3c2a91d6b74e05.html");
    expect(page).toContain('aria-label="सामग्री प्रबंधन मॉड्यूल"');
    expect(page).toContain('id="active-module-title"');
    expect(page).toContain('class="studio-module is-planned" disabled');
  });

  it("activates the selected module accessibly", async () => {
    const script = await read("js/temple-admin.js");
    expect(script).toContain("function activateContentModule");
    expect(script).toContain('button.setAttribute("aria-pressed"');
    expect(script).toContain('button.addEventListener("click"');
  });
});
