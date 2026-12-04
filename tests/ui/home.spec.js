import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }, testInfo) => {
  const usesFestivalDate =
    testInfo.title.startsWith("festival takes priority") ||
    testInfo.title.startsWith("upcoming festivals");
  const fixedTime = usesFestivalDate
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

test("today's Hindi tithi is compact and the full calendar is removed", async ({
  page,
}) => {
  await page.goto("/index.html");
  await expect(page.locator("#today-title")).toHaveText("आज की तिथि");
  await expect(page.locator("#hindi-date")).toHaveText(
    "आज मार्गशीर्ष कृष्ण अष्टमी",
  );
  await expect(page.locator("#english-date")).toHaveAttribute(
    "datetime",
    "2026-12-01",
  );
  await expect(page.locator("#calendar-grid")).toHaveCount(0);
  await expect(page.locator("#calendar-month")).toHaveCount(0);
});

test("upcoming festivals show the next three future observances", async ({
  page,
}) => {
  await page.goto("/index.html");
  const festivals = page.locator("#upcoming-festivals li");
  await expect(festivals).toHaveCount(3);
  await expect(festivals.nth(0)).toContainText("9 दिसंबर");
  await expect(festivals.nth(0)).toContainText(
    "पुष्पदंत भगवान जन्म एवं दीक्षा कल्याणक",
  );
  await expect(festivals.nth(1)).toContainText("19 दिसंबर");
  await expect(festivals.nth(1)).toContainText("अरनाथ भगवान दीक्षा कल्याणक");
  await expect(festivals.nth(2)).toContainText("20 दिसंबर");
  await expect(festivals.nth(2)).toContainText(
    "नमिनाथ भगवान केवलज्ञान कल्याणक",
  );
});

test("Sharad Poornima highlight records both Diksha ceremonies", async ({
  page,
}) => {
  await page.goto("/index.html");
  const highlights = page.locator(
    "#temple-highlights-grid .temple-highlight-card",
  );
  await expect(highlights).toHaveCount(1);
  await expect(highlights).toContainText(
    "अश्विन शुक्ल पूर्णिमा (शरद पूर्णिमा)",
  );
  await expect(highlights).toContainText("२५ अक्टूबर २०२६");
  await expect(highlights).toContainText("मुनि दीक्षा");
  await expect(highlights).toContainText("१०८ मुनि श्री विदित सागर जी");
  await expect(highlights).toContainText("ऐलक दीक्षा");
  await expect(highlights).toContainText("१०५ ऐलक श्री विजित सागर जी");
  await expect(page.locator("#highlights-title")).toHaveText(
    "जिनालय की स्मृतियाँ",
  );
  await expect(
    page.locator(".temple-highlights .temple-section-kicker"),
  ).toHaveCount(0);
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

test("daily schedule shows the regular Abhishek and Shantidhara timings", async ({
  page,
}) => {
  await page.goto("/index.html");
  await expect(page.locator("#schedule-title")).toHaveText("आज का कार्यक्रम");
  const items = page.locator("#temple-daily-schedule li");
  await expect(items).toHaveCount(2);
  await expect(items.nth(0)).toContainText("०७:२०");
  await expect(items.nth(0)).toContainText("अभिषेक प्रारंभ");
  await expect(items.nth(1)).toContainText("०७:४०");
  await expect(items.nth(1)).toContainText("शांतिधारा प्रारंभ");
});

test("optional announcement section stays hidden when no announcement is active", async ({
  page,
}) => {
  await page.goto("/index.html");
  await expect(page.locator("#temple-announcements")).toBeHidden();
});

test("announcement card renders its configured date range and optional image", async ({
  page,
}) => {
  await page.route(
    "https://asia-south1-jain-community-platform.cloudfunctions.net/getTempleHomeContent",
    async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          result: {
            date: "2026-12-03",
            memories: [],
            schedule: { items: [] },
            quotes: [],
            calendar: [],
            gallery: [],
            site: {},
            announcements: [
              {
                id: "muni-visit",
                startDate: "2026-12-03",
                endDate: "2026-12-04",
                title: "मुनि श्री सुपार्श्व सागर जी विराजमान",
                imageUrl: "https://example.test/muni.jpg",
                imageAlt: "मुनि श्री सुपार्श्व सागर जी",
              },
            ],
          },
        }),
      });
    },
  );
  await page.goto("/index.html");
  const section = page.locator("#temple-announcements");
  await expect(section).toBeVisible();
  await expect(section).toContainText("मुनि श्री सुपार्श्व सागर जी विराजमान");
  await expect(section).toContainText("३ दिसंबर २०२६ – ४ दिसंबर २०२६");
  await expect(section.locator("img")).toHaveAttribute(
    "alt",
    "मुनि श्री सुपार्श्व सागर जी",
  );
});


test("homepage applies the configured hero image alt text and caption", async ({
  page,
}) => {
  await page.route(
    "https://asia-south1-jain-community-platform.cloudfunctions.net/getTempleHomeContent",
    async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          result: {
            date: "2026-12-01",
            memories: [],
            schedule: { items: [] },
            quotes: [],
            calendar: [],
            gallery: [],
            site: {
              heroImageUrl: "https://example.test/hero.jpg",
              heroImageAlt: "भगवान आदिनाथ का नया दर्शन",
              heroImageCaption: "प्रथम तीर्थंकर भगवान आदिनाथ का दर्शन",
            },
            announcements: [],
          },
        }),
      });
    },
  );

  await page.goto("/index.html");
  await expect(page.locator(".temple-deity-image")).toHaveAttribute(
    "src",
    "https://example.test/hero.jpg",
  );
  await expect(page.locator(".temple-deity-image")).toHaveAttribute(
    "alt",
    "भगवान आदिनाथ का नया दर्शन",
  );
  await expect(page.locator("#temple-hero-caption")).toHaveText(
    "प्रथम तीर्थंकर भगवान आदिनाथ का दर्शन",
  );
});
