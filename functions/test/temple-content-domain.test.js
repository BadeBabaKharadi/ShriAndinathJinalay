"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalizeDate,
  sortMemoriesNewestFirst,
  resolveDailySchedule,
  getActiveAnnouncements,
  validateMemory,
  validateSchedule,
  validateAnnouncement,
  sortGalleryItems,
} = require("../temple-content-domain.cjs");

test("normalizes only real ISO calendar dates", () => {
  assert.equal(normalizeDate("2026-12-03"), "2026-12-03");
  assert.equal(normalizeDate("2026-02-30"), null);
  assert.equal(normalizeDate("03-12-2026"), null);
});

test("memories are ordered newest date first with stable manual ordering", () => {
  const result = sortMemoriesNewestFirst([
    { id: "older", date: "2026-10-01", order: 1 },
    { id: "later-b", date: "2026-10-25", order: 2 },
    { id: "later-a", date: "2026-10-25", order: 1 },
  ]);
  assert.deepEqual(
    result.map((entry) => entry.id),
    ["later-a", "later-b", "older"],
  );
});

test("date-specific schedule overrides a date-range schedule and default", () => {
  const result = resolveDailySchedule({
    date: "2026-12-03",
    defaultSchedule: [
      { id: "default", title: "अभिषेक", startTime: "07:20", order: 1 },
    ],
    overrides: [
      {
        id: "range",
        startDate: "2026-12-01",
        endDate: "2026-12-05",
        status: "published",
        items: [{ id: "range-item", title: "प्रवचन", startTime: "08:00" }],
      },
      {
        id: "exact",
        date: "2026-12-03",
        status: "published",
        items: [{ id: "exact-item", title: "विशेष पूजा", startTime: "09:00" }],
      },
    ],
  });
  assert.equal(result.source, "override");
  assert.equal(result.scheduleId, "exact");
  assert.equal(result.items[0].id, "exact-item");
});

test("default schedule is used when no published override matches", () => {
  const result = resolveDailySchedule({
    date: "2026-12-03",
    defaultSchedule: [
      { id: "later", title: "शांतिधारा", startTime: "07:40", order: 2 },
      { id: "earlier", title: "अभिषेक", startTime: "07:20", order: 1 },
    ],
    overrides: [
      {
        id: "draft",
        startDate: "2026-12-03",
        endDate: "2026-12-03",
        status: "draft",
        items: [],
      },
    ],
  });
  assert.equal(result.source, "default");
  assert.deepEqual(
    result.items.map((item) => item.id),
    ["earlier", "later"],
  );
});

test("announcements are hidden outside their inclusive published date range", () => {
  const records = [
    {
      id: "active",
      status: "published",
      startDate: "2026-12-03",
      endDate: "2026-12-04",
      priority: 1,
    },
    {
      id: "future",
      status: "published",
      startDate: "2026-12-04",
      endDate: "2026-12-05",
    },
    {
      id: "draft",
      status: "draft",
      startDate: "2026-12-03",
      endDate: "2026-12-03",
    },
  ];
  assert.deepEqual(
    getActiveAnnouncements(records, "2026-12-03").map((entry) => entry.id),
    ["active"],
  );
  assert.deepEqual(getActiveAnnouncements(records, "2026-12-06"), []);
});

test("validates structured memory entries instead of paragraph-only content", () => {
  assert.equal(
    validateMemory({
      id: "sharad-poornima-2026",
      date: "2026-10-25",
      tithi: "अश्विन शुक्ल पूर्णिमा (शरद पूर्णिमा)",
      entries: [
        { title: "मुनि दीक्षा", description: "१०८ मुनि श्री विदित सागर जी" },
        { title: "ऐलक दीक्षा", description: "१०५ ऐलक श्री विजित सागर जी" },
      ],
    }),
    true,
  );
  assert.throws(
    () =>
      validateMemory({
        id: "bad",
        date: "2026-10-25",
        title: "स्मृति",
        entries: [],
      }),
    /entries/,
  );
});

test("validates schedule times and inclusive date ranges", () => {
  assert.equal(
    validateSchedule({
      id: "daily-special",
      startDate: "2026-12-03",
      endDate: "2026-12-03",
      items: [{ title: "अभिषेक प्रारंभ", startTime: "07:20" }],
    }),
    true,
  );
  assert.throws(
    () =>
      validateSchedule({
        id: "invalid",
        startDate: "2026-12-03",
        endDate: "2026-12-02",
        items: [{ title: "अभिषेक", startTime: "25:00" }],
      }),
    /inclusive startDate\/endDate range/,
  );
});

test("validates and respects explicit schedule item ordering", () => {
  const ordered = resolveDailySchedule({
    date: "2026-12-03",
    defaultSchedule: [
      { id: "second", title: "शांतिधारा", startTime: "07:20", order: 2 },
      { id: "first", title: "अभिषेक", startTime: "07:40", order: 1 },
    ],
  });
  assert.deepEqual(
    ordered.items.map((item) => item.id),
    ["first", "second"],
  );
  assert.throws(
    () =>
      validateSchedule({
        id: "bad-order",
        date: "2026-12-03",
        items: [{ title: "अभिषेक", startTime: "07:20", order: -1 }],
      }),
    /order must be a non-negative number/,
  );
  const domain = require("../temple-content-domain.cjs");
  assert.throws(
    () =>
      domain.validateSiteSettings({
        defaultSchedule: [{ title: "अभिषेक", startTime: "07:20", order: -1 }],
      }),
    /order must be a non-negative number/,
  );
});

test("validates optional announcement image URL field", () => {
  assert.equal(
    validateAnnouncement({
      id: "muni-visit",
      startDate: "2026-12-03",
      endDate: "2026-12-04",
      title: "मुनि श्री सुपार्श्व सागर जी विराजमान",
      description: "मंदिर में विशेष धार्मिक आयोजन",
      imageUrl: "https://example.test/muni.jpg",
      imageAlt: "मंदिर में विराजमान भगवान आदिनाथ",
      priority: 2,
      order: 1,
    }),
    true,
  );
  assert.throws(
    () =>
      validateAnnouncement({
        id: "bad",
        startDate: "2026-12-03",
        endDate: "2026-12-04",
        title: "घोषणा",
        imageUrl: 42,
      }),
    /imageUrl/,
  );
  assert.throws(
    () =>
      validateAnnouncement({
        id: "bad-description",
        startDate: "2026-12-03",
        endDate: "2026-12-04",
        title: "घोषणा",
        description: "x".repeat(2001),
      }),
    /description/,
  );
  assert.throws(
    () =>
      validateAnnouncement({
        id: "bad-order",
        startDate: "2026-12-03",
        endDate: "2026-12-04",
        title: "घोषणा",
        order: -1,
      }),
    /order/,
  );
});

test("validates quotes, Jain calendar dates, gallery URLs and default schedule", () => {
  const domain = require("../temple-content-domain.cjs");
  assert.equal(
    domain.validateQuote({ id: "q1", text: "अहिंसा परमो धर्मः" }),
    true,
  );
  assert.equal(
    domain.validateCalendarEntry({
      id: "2026-12-03",
      date: "2026-12-03",
      hindiDate: "मार्गशीर्ष कृष्ण अष्टमी",
    }),
    true,
  );
  assert.equal(
    domain.validateGalleryItem({
      id: "hero",
      date: "2026-12-06",
      fileName: "badebaba-hero.jpg",
    }),
    true,
  );
  assert.equal(
    domain.validateSiteSettings({
      defaultSchedule: [{ title: "अभिषेक प्रारंभ", startTime: "07:20" }],
      site: { heroImageUrl: "" },
    }),
    true,
  );
  assert.throws(() => domain.validateQuote({ id: "bad", text: "" }), /text/);
  assert.throws(
    () =>
      domain.validateCalendarEntry({
        id: "bad",
        date: "2026-02-30",
        hindiDate: "अष्टमी",
      }),
    /date/,
  );
  assert.throws(
    () =>
      domain.validateGalleryItem({
        id: "missing-date",
        fileName: "legacy.jpg",
      }),
    /date must use YYYY-MM-DD/,
  );
  assert.throws(
    () =>
      domain.validateGalleryItem({
        id: "bad",
        date: "2026-12-06",
        imageUrl: "javascript:alert(1)",
      }),
    /HTTPS/,
  );
  assert.throws(
    () => domain.validateSiteSettings({ defaultSchedule: [] }),
    /defaultSchedule/,
  );
});

test("gallery always uses newest-first date ordering and ignores legacy manual order", () => {
  const records = sortGalleryItems([
    { id: "older", date: "2026-12-03", order: 0 },
    { id: "newer", date: "2026-12-04", order: 99 },
    { id: "same-date-b", date: "2026-12-04", order: 1 },
    { id: "same-date-a", date: "2026-12-04", order: 2 },
  ]);
  assert.deepEqual(
    records.map((item) => item.id),
    ["newer", "same-date-a", "same-date-b", "older"],
  );
});
