import { expect, test } from "@playwright/test";

const galleryItems = Array.from({ length: 10 }, (_, index) => ({
  fileName: "temple-" + (index + 1) + ".jpg",
  title: "मंदिर चित्र " + (index + 1),
  subtitle: "दिसम्बर 2026",
  date: "2026-12-" + String(index + 1).padStart(2, "0"),
}));

async function mockTempleGalleryFunction(page, gallery, requestedUrls = []) {
  await page.route("**/getTempleHomeContent", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") {
      await route.fulfill({
        status: 204,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "POST, OPTIONS",
          "access-control-allow-headers": "content-type",
        },
      });
      return;
    }

    requestedUrls.push(request.url());
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({ result: { gallery } }),
    });
  });
}

test("temple gallery uses its own dataset and lazy-loaded image batches", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 400 });
  const requestedUrls = [];

  await mockTempleGalleryFunction(page, galleryItems, requestedUrls);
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
  expect(requestedUrls).toHaveLength(1);
  expect(requestedUrls[0]).toContain("getTempleHomeContent");
  await expect(page.locator(".gallery-tile img").first()).toHaveAttribute(
    "loading",
    "lazy",
  );
  await expect(page.locator(".gallery-tile img").first()).toHaveAttribute(
    "src",
    /images\\/temple\\//,
  );

  await page.locator("#gallery-sentinel").scrollIntoViewIfNeeded();
  await expect(page.locator(".gallery-tile")).toHaveCount(10);
});

test("renders the original temple photographs from its independent lazy-loaded dataset", async ({
  page,
}) => {
  const originalItems = galleryItems.slice(0, 3);
  await mockTempleGalleryFunction(page, originalItems);
  await page.route("**/images/temple/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"></svg>',
    }),
  );

  await page.goto("/temple-gallery.html");

  const tiles = page.locator(".gallery-tile");
  await expect(tiles).toHaveCount(3);

  const firstImage = tiles.first().locator("img");
  await expect(firstImage).toHaveAttribute("loading", "lazy");
  await expect(firstImage).toHaveAttribute("src", /images\\/temple\\//);
  await firstImage.scrollIntoViewIfNeeded();
  await expect(firstImage).toHaveJSProperty("naturalWidth", 240);
});

test("temple gallery shows a clear empty state when no temple photos are present", async ({
  page,
}) => {
  await mockTempleGalleryFunction(page, []);

  await page.goto("/temple-gallery.html");

  await expect(page.locator("#gallery-empty")).toBeVisible();
  await expect(page.locator(".gallery-tile")).toHaveCount(0);
  await expect(page.locator("#gallery-loader")).toBeHidden();
});
