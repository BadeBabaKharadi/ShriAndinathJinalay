import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }, testInfo) => {
  const fixedTime =
    testInfo.title ===
    "festival takes priority over the daily quote in the announcement banner"
      ? "2026-12-03T12:00:00+05:30"
      : "2026-12-01T12:00:00+05:30";

  await page.addInitScript((time) => {
    const NativeDate = Date;
    const fixedTime = new NativeDate(time).getTime();

    class FixedDate extends NativeDate {
      constructor(...args) {
        super(...(args.length ? args : [fixedTime]));
      }

      static now() {
        return fixedTime;
      }
    }

    globalThis.Date = FixedDate;
  }, fixedTime);
});

test("temple homepage identity and announcement", async ({ page }) => {
  await page.goto("/index.html");
  await expect(page).toHaveTitle(
    /श्री १००८ आदिनाथ दिगंबर जैन मंदिर, खराड़ी, पुणे/,
  );
  await expect(
    page.getByRole("heading", {
      name: "श्री १००८ आदिनाथ दिगंबर जैन मंदिर, खराड़ी, पुणे",
    }),
  ).toBeVisible();
  await expect(page.locator(".announcement-bar")).toBeVisible();
  await expect(page.locator("#announce-text")).not.toBeEmpty();
  await expect(page.locator(".temple-header")).toHaveCount(0);
  await expect(page.locator(".temple-brand-mark")).toHaveCount(0);

  const heroImage = page.locator(".temple-deity-image");
  await expect(heroImage).toBeVisible();
  await expect(heroImage).toHaveAttribute(
    "src",
    /\/images\/temple\/badebaba-hero\.jpg$/,
  );
  await expect(heroImage).toHaveAttribute("alt", /बड़े बाबा/);
  await expect(heroImage).toHaveAttribute("loading", "eager");
  await expect(heroImage).toHaveJSProperty("naturalWidth", 240);
  await expect(page.locator("#footer")).toContainText("ड्रीम्स वीरोदय सोसाइटी");
  await expect(page.locator("#footer")).not.toContainText("2026 Jindharm");
  await expect(page.locator("#footer")).not.toContainText(
    "जिनधर्म आराधना चातुर्मास",
  );
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await expect(page.locator("#announce-text")).toHaveText(
    "आज का सुविचार: चातुर्मास में प्रतिदिन कुछ समय आत्मचिंतन के लिए निकालें।",
  );
  await expect(page.locator("#daily-thought")).toHaveCount(0);
});

test("festival takes priority over the daily quote in the announcement banner", async ({
  page,
}) => {
  await page.clock.install({
    time: new Date("2026-12-03T12:00:00+05:30"),
  });
  await page.goto("/index.html");
  await expect(page.locator("#announce-text")).toHaveText(
    "आज का विशेष पर्व: महावीर स्वामी दीक्षा कल्याणक",
  );
});

test("daily quote is shown in the announcement banner when there is no festival", async ({
  page,
}) => {
  await page.goto("/index.html");
  await expect(page.locator("#announce-text")).toHaveText(
    "आज का सुविचार: चातुर्मास में प्रतिदिन कुछ समय आत्मचिंतन के लिए निकालें।",
  );
  await expect(page.locator("#daily-thought")).toHaveCount(0);
});

test("today's Hindi date and calendar", async ({ page }) => {
  await page.goto("/index.html");
  await expect(page.locator("#hindi-date")).toHaveText(
    "मार्गशीर्ष कृष्ण अष्टमी",
  );
  await expect(page.locator("#english-date")).toHaveAttribute(
    "datetime",
    "2026-12-01",
  );
  await expect(
    page.locator('#calendar-grid button[data-date="2026-12-01"]'),
  ).toHaveAttribute("aria-current", "date");
  await page.locator("#calendar-next").click();
  await expect(page.locator("#calendar-month")).toContainText("जनवरी");
  await expect(
    page.locator('#calendar-grid button[data-date="2027-01-01"]'),
  ).toHaveCount(1);
});

test("Sharad Poornima highlight records both Diksha ceremonies", async ({
  page,
}) => {
  await page.goto("/index.html");
  const highlights = page.locator(
    "#temple-highlights-grid .temple-highlight-card",
  );
  await expect(highlights).toHaveCount(1);
  await expect(highlights).toContainText("दो दीक्षा समारोह");
  await expect(highlights).toContainText("शरद पूर्णिमा");
  await expect(highlights).toContainText("२५ अक्टूबर २०२६");
});

test("special calendar dates open an accessible explanation", async ({
  page,
}) => {
  await page.goto("/index.html");
  await page.locator('#calendar-grid button[data-date="2026-12-03"]').click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("महावीर स्वामी दीक्षा कल्याणक");
  await expect(dialog).toContainText(
    "दीक्षा कल्याणक वैराग्य, त्याग और संयम के मार्ग",
  );
  await expect(dialog).toContainText("मार्गशीर्ष कृष्ण दशमी");
  await dialog.getByRole("button", { name: "बंद करें" }).click();
  await expect(dialog).not.toBeVisible();
});

test("daily quote and festival are not displayed in Chaturmas", async ({
  page,
}) => {
  await page.goto("/2026.html");
  await expect(page.locator(".announcement-bar")).toHaveCount(0);
  await expect(page.locator("#daily-thought")).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await expect(
    page.getByRole("heading", { name: "जिनधर्म आराधना चातुर्मास २०२६" }),
  ).toBeVisible();
  await expect(page.locator(".chaturmas-page-title")).toHaveCount(1);
  await expect(page.locator(".location-name")).toHaveCount(0);
});

test("combined festival dates explain Paryushan and Kalyanak", async ({
  page,
}) => {
  await page.goto("/index.html");
  for (let month = 0; month < 3; month += 1) {
    await page.locator("#calendar-prev").click();
  }
  await page.locator('#calendar-grid button[data-date="2026-09-19"]').click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("पर्युषण पर्व");
  await expect(dialog).toContainText("पुष्पदंत भगवान मोक्ष कल्याणक");
  await expect(dialog).toContainText(
    "आत्मशुद्धि, संयम, तप, स्वाध्याय और क्षमाभाव",
  );
  await expect(dialog).toContainText("मोक्ष कल्याणक कर्मबंधन से पूर्ण मुक्ति");
});
