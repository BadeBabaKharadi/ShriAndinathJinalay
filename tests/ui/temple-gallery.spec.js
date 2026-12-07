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
  await expect(page.locator(".gallery-tile").first()).toContainText(
    "मंदिर चित्र 10",
  );
  expect(requestedUrls).toHaveLength(1);
  expect(requestedUrls[0]).toContain("getTempleHomeContent");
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
  await expect(firstImage).toHaveAttribute("src", /images\/temple\//);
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

test("date filters narrow the newest-first gallery and reset pagination", async ({
  page,
}) => {
  const datedItems = [
    {
      fileName: "jan-1.jpg",
      title: "जनवरी",
      date: "2025-01-12",
      order: 99,
    },
    {
      fileName: "dec-1.jpg",
      title: "दिसंबर",
      date: "2025-12-02",
      order: 1,
    },
    {
      fileName: "dec-2.jpg",
      title: "दिसंबर दूसरा",
      date: "2025-12-01",
      order: 2,
    },
    {
      fileName: "jan-2.jpg",
      title: "जनवरी दूसरा",
      date: "2026-01-03",
      order: 0,
    },
  ];
  await mockTempleGalleryFunction(page, datedItems);
  await page.route("**/images/temple/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>',
    }),
  );

  await page.goto("/temple-gallery.html");
  await expect(page.locator("#gallery-filter-panel")).toBeHidden();
  await expect(page.locator("#gallery-filter-clear")).toBeHidden();
  const tiles = page.locator(".gallery-tile");
  await expect(tiles).toHaveCount(4);
  await expect(tiles.nth(0)).toContainText("जनवरी दूसरा");
  await expect(tiles.nth(1)).toContainText("दिसंबर");
  await expect(tiles.nth(2)).toContainText("दिसंबर दूसरा");
  await expect(tiles.nth(3)).toContainText("जनवरी");

  await page.locator("#gallery-sort").selectOption("date-asc");
  await expect(tiles.first()).toContainText("जनवरी");
  await page.locator("#gallery-sort").selectOption("date-desc");
  await expect(tiles.first()).toContainText("जनवरी दूसरा");
  await page.locator("#gallery-filter-toggle").click();
  await expect(page.locator("#gallery-filter-panel")).toBeVisible();
  await page.locator("#gallery-filter-year").selectOption("2025");
  await expect(tiles).toHaveCount(3);
  await page.locator("#gallery-filter-month").selectOption("12");
  await expect(tiles).toHaveCount(2);
  await page.locator("#gallery-filter-date").fill("2025-12-01");
  await expect(tiles).toHaveCount(1);
  await expect(tiles.first()).toContainText("दिसंबर दूसरा");
  await page.locator("#gallery-filter-clear").click();
  await expect(tiles).toHaveCount(4);
});

test("temple gallery uses a compact mobile layout with consistent photo cards", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockTempleGalleryFunction(page, galleryItems.slice(0, 2));
  await page.route("**/images/temple/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="180"></svg>',
    }),
  );

  await page.goto("/temple-gallery.html");

  const hero = page.locator(".gallery-hero");
  const imageFrame = page.locator(".gallery-image-wrapper").first();
  const nav = page.locator(".mobile-bottom-nav");

  await expect(hero.locator("h1")).toBeVisible();
  await expect(page.locator(".gallery-toolbar")).toBeVisible();
  await expect(page.locator(".gallery-tile")).toHaveCount(2);
  await expect(nav).toBeVisible();

  const heroBox = await hero.boundingBox();
  const imageBox = await imageFrame.boundingBox();
  const navBox = await nav.boundingBox();
  expect(heroBox.height).toBeLessThan(210);
  expect(imageBox.width / imageBox.height).toBeCloseTo(1, 1);
  expect(navBox.width).toBeLessThan(390);
  expect(navBox.x).toBeGreaterThan(0);
});

test("gallery lightbox supports keyboard navigation and restores focus on close", async ({
  page,
}) => {
  await mockTempleGalleryFunction(page, galleryItems.slice(0, 3));
  await page.route("**/images/temple/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"></svg>',
    }),
  );
  await page.goto("/temple-gallery.html");
  const firstTile = page.locator(".gallery-tile").first();
  await firstTile.focus();
  await page.keyboard.press("Enter");
  const dialog = page.locator(".gallery-lightbox");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".gallery-lightbox__counter")).toHaveText(
    "1 / 3",
  );
  await page.keyboard.press("ArrowRight");
  await expect(dialog.locator(".gallery-lightbox__counter")).toHaveText(
    "2 / 3",
  );
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(firstTile).toBeFocused();
});

test("gallery lightbox supports mobile swipe and disables navigation at collection boundaries", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockTempleGalleryFunction(page, galleryItems.slice(0, 3));
  await page.route("**/images/temple/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"></svg>',
    }),
  );
  await page.goto("/temple-gallery.html");
  await page.locator(".gallery-tile").first().click();
  const dialog = page.locator(".gallery-lightbox");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".gallery-lightbox__previous")).toBeDisabled();
  const stage = dialog.locator(".gallery-lightbox__stage");
  await stage.evaluate((element) => {
    const startTouch = new globalThis.Touch({
      identifier: 1,
      target: element,
      clientX: 320,
      clientY: 100,
    });
    const endTouch = new globalThis.Touch({
      identifier: 1,
      target: element,
      clientX: 100,
      clientY: 100,
    });
    element.dispatchEvent(
      new globalThis.TouchEvent("touchstart", {
        changedTouches: [startTouch],
        bubbles: true,
      }),
    );
    element.dispatchEvent(
      new globalThis.TouchEvent("touchend", {
        changedTouches: [endTouch],
        bubbles: true,
      }),
    );
  });
  await expect(dialog.locator(".gallery-lightbox__counter")).toHaveText(
    "2 / 3",
  );
  await dialog.locator(".gallery-lightbox__next").click();
  await expect(dialog.locator(".gallery-lightbox__counter")).toHaveText(
    "3 / 3",
  );
  await expect(dialog.locator(".gallery-lightbox__next")).toBeDisabled();
});


test("gallery lightbox fits the full image and provides zoom controls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await mockTempleGalleryFunction(page, galleryItems.slice(0, 2));
  await page.route("**/images/temple/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200" viewBox="0 0 1600 1200"></svg>',
    }),
  );

  await page.goto("/temple-gallery.html");
  await page.locator(".gallery-tile").first().click();

  const dialog = page.locator(".gallery-lightbox");
  const stage = dialog.locator(".gallery-lightbox__stage");
  const image = dialog.locator(".gallery-lightbox__image");
  await expect(dialog).toBeVisible();
  await expect(image).toBeVisible();
  await expect(image).toHaveJSProperty("naturalWidth", 1600);

  const stageBox = await stage.boundingBox();
  const imageBox = await image.boundingBox();
  expect(imageBox.x).toBeGreaterThanOrEqual(stageBox.x - 1);
  expect(imageBox.y).toBeGreaterThanOrEqual(stageBox.y - 1);
  expect(imageBox.x + imageBox.width).toBeLessThanOrEqual(
    stageBox.x + stageBox.width + 1,
  );
  expect(imageBox.y + imageBox.height).toBeLessThanOrEqual(
    stageBox.y + stageBox.height + 1,
  );

  await dialog.locator('[data-zoom="in"]').click();
  await expect(dialog.locator(".gallery-lightbox__zoom-level")).toHaveText(
    "150%",
  );
  await dialog.locator('[data-zoom="reset"]').click();
  await expect(dialog.locator(".gallery-lightbox__zoom-level")).toHaveText(
    "100%",
  );
  await expect(dialog.locator('[data-zoom="out"]')).toBeEnabled();
});
