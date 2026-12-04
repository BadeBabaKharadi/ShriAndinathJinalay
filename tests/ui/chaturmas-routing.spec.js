import { expect, test } from "@playwright/test";

test("2026 Chaturmas keeps its Hindi navigation and Home returns to the temple homepage", async ({
  page,
}) => {
  await page.goto("/index.html");
  await page.getByRole("link", { name: "चातुर्मास अनुभाग देखें" }).click();

  await expect(page).toHaveURL(/\/2026\.html$/);
  await expect(page).toHaveTitle(/चातुर्मास/);

  const nav = page.locator(".mobile-bottom-nav");
  await expect(nav.getByRole("link", { name: "मुख्य पृष्ठ" })).toHaveAttribute(
    "href",
    "index.html",
  );
  await expect(nav.getByRole("link", { name: "कलश" })).toHaveAttribute(
    "href",
    "kalash.html",
  );
  await expect(nav.getByRole("link", { name: "चित्रदीर्घा" })).toHaveAttribute(
    "href",
    "gallery.html",
  );
  await expect(nav.getByRole("link", { name: "टीम विवरण" })).toHaveAttribute(
    "href",
    "team.html",
  );
  await expect(nav.getByRole("link", { name: "टीम विवरण" })).toContainText(
    "टीम",
  );
  await expect(
    nav.getByRole("link", { name: /दैनिक कार्यक्रम|कार्यक्रम/ }),
  ).toHaveCount(0);

  await expect(page.locator("#footer")).toContainText("ड्रीम्स वीरोदय सोसाइटी");

  await nav.getByRole("link", { name: "चित्रदीर्घा" }).click();
  await expect(page).toHaveURL(/\/gallery\.html$/);
  await expect(
    page.getByRole("heading", { name: /चित्र दीर्घा/ }),
  ).toBeVisible();

  const galleryNav = page.locator(".mobile-bottom-nav");
  await expect(
    galleryNav.getByRole("link", { name: "मुख्य पृष्ठ" }),
  ).toHaveAttribute("href", "index.html");
  await expect(
    galleryNav.getByRole("link", { name: /दैनिक कार्यक्रम|कार्यक्रम/ }),
  ).toHaveCount(0);

  await galleryNav.getByRole("link", { name: "मुख्य पृष्ठ" }).click();
  await expect(page).toHaveURL(/\/index\.html$/);
});

test("all Chaturmas content pages use the Hindi navigation without a daily programme link", async ({
  page,
}) => {
  for (const route of [
    "/2026.html",
    "/kalash.html",
    "/gallery.html",
    "/team.html",
  ]) {
    await page.goto(route);
    const nav = page.locator(".mobile-bottom-nav");

    await expect(
      nav.getByRole("link", { name: "मुख्य पृष्ठ" }),
    ).toHaveAttribute("href", "index.html");
    await expect(nav.getByRole("link", { name: "कलश" })).toBeVisible();
    await expect(
      nav.getByRole("link", { name: "चित्रदीर्घा" }),
    ).toHaveAttribute("href", "gallery.html");
    await expect(nav.getByRole("link", { name: "टीम विवरण" })).toHaveAttribute(
      "href",
      "team.html",
    );
    await expect(
      nav.getByRole("link", { name: /दैनिक कार्यक्रम|कार्यक्रम/ }),
    ).toHaveCount(0);
  }
});

test("Muni Shri showcase contains only the current names", async ({ page }) => {
  await page.goto("/2026.html");

  const muniList = page.locator("#muni-list");
  await expect(muniList.locator(".muni-card")).toHaveCount(3);
  await expect(muniList).toContainText("१०८ मुनि श्री अजित सागर जी महाराज");
  await expect(muniList).toContainText("१०८ मुनि श्री विदित सागर जी महाराज");
  await expect(muniList).toContainText("१०५ ऐलक श्री विजित सागर जी महाराज");
  await expect(muniList).not.toContainText(/विवेकानंद|आदर्श भैया/);
});
