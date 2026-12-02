import { expect, test } from "@playwright/test";

const galleryItems = Array.from({ length: 10 }, (_, index) => ({
  fileName: "temple-" + (index + 1) + ".jpg",
  title: "मंदिर चित्र " + (index + 1),
  subtitle: "दिसम्बर 2026",
  date: "2026-12-" + String(index + 1).padStart(2, "0"),
}));

test("temple gallery uses its own dataset and lazy-loaded image batches", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 400 });
  const requestedUrls = [];

  await page.route("**/data/temple-gallery.json*", async (route) => {
    requestedUrls.push(route.request().url());
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify(galleryItems),
    });
  });
  const placeholderSvg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1" fill="#fff"/></svg>';
  await page.route("**/images/temple/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: placeholderSvg,
    }),
  );
  await page.route("**/data/gallery.json*", async (route) => {
    requestedUrls.push(route.request().url());
    await route.fulfill({ contentType: "application/json", body: "[]" });
  });

  await page.goto("/temple-gallery.html");

  await expect(page.locator(".gallery-tile")).toHaveCount(8);
  expect(requestedUrls.some((url) => url.includes("temple-gallery.json"))).toBe(
    true,
  );
  expect(requestedUrls.some((url) => url.includes("/data/gallery.json"))).toBe(
    false,
  );
  await expect(page.locator(".gallery-tile img").first()).toHaveAttribute(
    "loading",
    "lazy",
  );
  await expect(page.locator(".gallery-tile img").first()).toHaveAttribute(
    "src",
    /images\/temple\//,
  );

  await page.locator("#gallery-sentinel").scrollIntoViewIfNeeded();
  await expect(page.locator(".gallery-tile")).toHaveCount(10);
});

test("renders the original temple photographs from its independent lazy-loaded dataset", async ({
  page,
}) => {
  await page.goto("/temple-gallery.html");

  const tiles = page.locator(".gallery-tile");
  await expect(tiles).toHaveCount(3);

  const firstImage = tiles.first().locator("img");
  await expect(firstImage).toHaveAttribute("loading", "lazy");
  await expect(firstImage).toHaveAttribute("src", /images\/temple\//);
  await firstImage.scrollIntoViewIfNeeded();
  await expect(firstImage).toHaveJSProperty("naturalWidth", 240);
});

test("temple gallery shows a clear empty state when no temple photos are present", async ({
  page,
}) => {
  await page.route("**/data/temple-gallery.json*", (route) =>
    route.fulfill({ contentType: "application/json", body: "[]" }),
  );

  await page.goto("/temple-gallery.html");

  await expect(page.locator("#gallery-empty")).toBeVisible();
  await expect(page.locator(".gallery-tile")).toHaveCount(0);
  await expect(page.locator("#gallery-loader")).toBeHidden();
});
