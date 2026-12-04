import { describe, expect, it } from "vitest";
import fs from "node:fs/promises";

const read = (file) => fs.readFile(file, "utf8");

describe("Temple hero editor", () => {
  it("renders preview markup", async () => {
    const page = await read("admin-8f3c2a91d6b74e05.html");
    expect(page).toContain('id="hero-preview-panel"');
    expect(page).toContain('id="hero-preview-image"');
    expect(page).toContain('id="hero-preview-caption"');
    expect(page).toContain('id="hero-preview-empty"');
  });

  it("exposes structured hero fields", async () => {
    const script = await read("js/temple-admin.js");
    expect(script).toContain("site.heroImageUrl");
    expect(script).toContain("site.heroImageAlt");
    expect(script).toContain("site.heroImageCaption");
    expect(script).toContain("function updateHeroPreview");
  });

  it("preserves upload metadata", async () => {
    const script = await read("js/temple-admin.js");
    expect(script).toContain("collectStructuredContent(baseContent)");
    expect(script).toContain("selectedRecord = current");
    expect(script).toContain("heroImageStoragePath");
    expect(script).toContain("uploaded.ref.fullPath");
  });

  it("supports a managed homepage caption", async () => {
    const html = await read("index.html");
    const script = await read("js/temple-home.js");
    expect(html).toContain('id="temple-hero-caption"');
    expect(script).toContain("heroImageCaption");
  });
});
