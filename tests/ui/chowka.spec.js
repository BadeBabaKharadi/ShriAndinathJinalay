import { expect, test } from "@playwright/test";

test("daily Shrawak Shreshthi and Chowka concepts are absent from both home pages", async ({
  page,
}) => {
  for (const route of ["/index.html", "/2026.html"]) {
    await page.goto(route);

    await expect(
      page.locator("#todays-shrav, .shravak-item, .home-chowka-card"),
    ).toHaveCount(0);
    await expect(
      page.getByText(/आज के श्रावक श्रेष्ठी|आज के चौके|चौका जानकारी/),
    ).toHaveCount(0);
  }
});
