import { expect, test } from "@playwright/test";

const galleryItems = Array.from({ length: 10 }, (_, index) => ({
  fileName: "chaturmas-" + (index + 1) + ".jpg",
  title: "चातुर्मास चित्र " + (index + 1),
  subtitle: "दिसम्बर 2026",
  date: "2026-12-" + String(index + 1).padStart(2, "0"),
}));

test("Chaturmas gallery loads its ES module and renders poster batches", async ({
  page,
}) => {
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.route("**/data/gallery.json*", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify(galleryItems),
    }),
  );
  await page.route("**/images/gallery/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="360"></svg>',
    }),
  );

  await page.goto("/gallery.html");

  const tiles = page.locator(".gallery-tile");
  await expect(tiles).toHaveCount(8);
  await expect(tiles.first()).toContainText("चातुर्मास चित्र 10");
  await expect(tiles.first().locator("img")).toHaveAttribute("loading", "lazy");
  await expect(page.locator("#gallery-loader")).toBeVisible();

  await page.locator("#gallery-sentinel").scrollIntoViewIfNeeded();
  await expect(tiles).toHaveCount(10);
  await expect(page.locator("#gallery-loader")).toBeHidden();
  await expect(page.locator("#gallery-end")).toBeVisible();
  expect(pageErrors).toEqual([]);
});
