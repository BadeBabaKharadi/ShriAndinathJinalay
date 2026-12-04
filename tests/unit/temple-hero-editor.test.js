import { describe, expect, it } from "vitest";
import fs from "node:fs/promises";

const read = (file) => fs.readFile(file, "utf8");

describe("Temple hero editor", () => {
  it("provides a focused accessible image preview in the admin editor", async () => {
    const page = await read("admin-8f3c2a91d6b74e05.html");
    expect(page).toContain('id="hero-preview-panel"');
    expect(page).toContain('id="hero-preview-image"');
    expect(page).toContain('id="hero-preview-caption"');
    expect(page).toContain('id="hero-preview-empty"');
  });

  it("edits hero URL, alternative text and caption as structured fields", async () => {
    const script = await read("js/temple-admin.js");
    expect(script).toContain('["site.heroImageUrl","मुख्य तस्वीर URL"]');
    expect(script).toContain('["site.heroImageAlt","तस्वीर का वैकल्पिक विवरण"]');
    expect(script).toContain('["site.heroImageCaption","तस्वीर का कैप्शन"]');
    expect(script).toContain("function updateHeroPreview");
  });

  it("keeps uploaded hero metadata when saving structured edits", async () => {
    const script = await read("js/temple-admin.js");
    expect(script).toContain("current = collectStructuredContent(current);");
    expect(script).toContain("selectedRecord = current;");
    expect(script).toContain("current.site.heroImageStoragePath = uploaded.ref.fullPath;");
  });

  it("retains the public hero caption when no managed caption is configured", async () => {
    const html = await read("index.html");
    const script = await read("js/temple-home.js");
    expect(html).toContain('id="temple-hero-caption"');
    expect(script).toContain("const heroCaption = firestoreContent.site.heroImageCaption;");
  });
});
