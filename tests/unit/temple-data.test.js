import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.cwd());

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(root, relativePath), "utf8"));
}

describe("temple homepage data", () => {
  it("records the two Diksha ceremonies held on Sharad Poornima", () => {
    const highlights = readJson("data/temple-highlights.json");

    expect(highlights).toHaveLength(1);
    expect(highlights[0]).toEqual(
      expect.objectContaining({
        date: "2026-10-25",
        tithi: "अश्विन शुक्ल पूर्णिमा (शरद पूर्णिमा)",
        entries: expect.arrayContaining([
          expect.objectContaining({
            title: "मुनि दीक्षा",
            description: "१०८ मुनि श्री विदित सागर जी",
          }),
          expect.objectContaining({
            title: "ऐलक दीक्षा",
            description: "१०५ ऐलक श्री विजित सागर जी",
          }),
        ]),
      }),
    );
  });

  it("contains only the current Muni Shri names", () => {
    const muni = readJson("data/muni-sangh.json");
    const names = muni.map((person) => person.name);

    expect(names).toEqual([
      "१०८ मुनि श्री अजित सागर जी महाराज",
      "१०८ मुनि श्री विदित सागर जी महाराज",
      "१०५ ऐलक श्री विजित सागर जी महाराज",
    ]);
    expect(names.join(" ")).not.toMatch(/विवेकानंद|आदर्श भैया/);
  });

  it("keeps temple gallery records independent from Chaturmas gallery records", () => {
    const templeGallery = readJson("data/temple-gallery.json");
    const chaturmasGallery = readJson("data/gallery.json");

    expect(Array.isArray(templeGallery)).toBe(true);
    expect(Array.isArray(chaturmasGallery)).toBe(true);
    expect(templeGallery).not.toBe(chaturmasGallery);
  });

  it("uses original Bade Baba photographs for the homepage and independent temple gallery", () => {
    const templeGallery = readJson("data/temple-gallery.json");
    const fileNames = [
      "badebaba-hero.jpg",
      "badebaba-sanctum.jpg",
      "badebaba-darshan.jpg",
    ];

    for (const fileName of fileNames) {
      const imagePath = path.join(root, "images/temple", fileName);
      expect(fs.existsSync(imagePath)).toBe(true);
      expect(fs.statSync(imagePath).size).toBeGreaterThan(0);
    }

    expect(templeGallery.map((item) => item.fileName)).toEqual([
      "badebaba-sanctum.jpg",
      "badebaba-darshan.jpg",
      "badebaba-hero.jpg",
    ]);
  });
});
