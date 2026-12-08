import { Buffer } from "node:buffer";
import { URL } from "node:url";
import { expect, test } from "@playwright/test";

const FIREBASE_MODULES = {
  "firebase-app.js": `
    export function initializeApp(config) { return { config }; }
  `,
  "firebase-auth.js": `
    export class GoogleAuthProvider {
      setCustomParameters() {}
    }
    export function getAuth(app) { return { app }; }
    export async function signInWithPopup() { return { user: makeUser() }; }
    export async function signInWithEmailAndPassword() {
      return { user: makeUser() };
    }
    export async function signOut() {}
    function makeUser() {
      return {
        email: "admin@example.test",
        async getIdTokenResult() {
          return {
            claims: {
              templeAdmin: true,
              templeId: "badebaba-kharadi",
            },
          };
        },
      };
    }
  `,
  "firebase-functions.js": `
    export function getFunctions(app, region) { return { app, region }; }
    export function httpsCallable(_functions, name) {
      return async (payload) => {
        const result = await globalThis.__TEMPLE_TEST_STATE__.call(
          name,
          payload,
        );
        if (result && result.__error) {
          const error = new Error(result.message);
          error.code = result.code;
          throw error;
        }
        return { data: result };
      };
    }
  `,
  "firebase-storage.js": `
    export function getStorage(app) { return { app }; }
    export function ref(_storage, fullPath) { return { fullPath }; }
    export function getDownloadURL(fileRef) {
      return Promise.resolve(
        "https://storage.example.test/" + encodeURIComponent(fileRef.fullPath),
      );
    }
    export function uploadBytesResumable(fileRef, file) {
      const task = {
        snapshot: { ref: fileRef },
        on(_event, next, _error, complete) {
          queueMicrotask(() => {
            next({ bytesTransferred: file.size, totalBytes: file.size });
            complete();
          });
        },
        cancel() {},
      };
      return task;
    }
  `,
};

async function installFirebaseMocks(page) {
  // Fail closed for every external request; the Firebase SDK route below is fulfilled locally.
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (
      ["http://127.0.0.1:4173", "http://localhost:4173"].includes(url.origin)
    ) {
      await route.continue();
      return;
    }
    await route.abort("blockedbyclient");
  });
  await page.addInitScript(() => {
    const clone = (value) => JSON.parse(JSON.stringify(value));
    const state = {
      records: {},
      calls: [],
      failNextSave: false,
      async call(name, payload) {
        this.calls.push({ name, payload: clone(payload) });
        const collection = payload.collection;
        if (name === "getTempleAdminContent") {
          return clone(this.records[collection] || []);
        }
        if (name === "saveTempleContent") {
          if (this.failNextSave) {
            this.failNextSave = false;
            return {
              __error: true,
              code: "functions/internal",
              message: "Temple content could not be saved.",
            };
          }
          const records = this.records[collection] || [];
          const index = records.findIndex((record) => record.id === payload.id);
          const saved = { ...payload.content, id: payload.id };
          if (index === -1) records.push(saved);
          else records[index] = saved;
          this.records[collection] = records;
          return { id: payload.id, saved: true };
        }
        if (name === "deleteTempleContent") {
          const record = (this.records[collection] || []).find(
            (item) => item.id === payload.id,
          );
          if (record) record.status = "deleted";
          return { id: payload.id, deleted: true };
        }
        throw new Error("Unexpected callable: " + name);
      },
    };
    globalThis.__TEMPLE_TEST_STATE__ = state;
  });

  await page.route(
    /https:\/\/www\.gstatic\.com\/firebasejs\/12\.6\.0\/firebase-[^/]+\.js/,
    async (route) => {
      const filename = new URL(route.request().url()).pathname.split("/").pop();
      const source = FIREBASE_MODULES[filename];
      if (!source) {
        await route.abort();
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "text/javascript",
        headers: { "access-control-allow-origin": "*" },
        body: source,
      });
    },
  );
}

async function openWorkspace(page) {
  await installFirebaseMocks(page);
  await page.goto("/admin-8f3c2a91d6b74e05.html");
  await page.locator("#admin-email").fill("admin@example.test");
  await page.locator("#admin-password").fill("test-password");
  await page.locator('#login-form button[type="submit"]').click();
  await expect(page.locator("#workspace")).toBeVisible();
}

async function selectCollection(page, collection, createNew = true) {
  const selector = page.locator("#collection");
  await page.locator(".secondary-content-tools > summary").click();
  await selector.selectOption(collection);
  await expect(selector).toBeVisible();
  await expect(page.locator("#structured-fields")).toBeVisible();
  if (createNew) await page.locator("#new-record").click();
}

async function addRepeatableRow(page, listName, values) {
  await page.locator(`[data-list="${listName}"] + button`).click();
  const row = page.locator(`[data-list="${listName}"] .repeatable-row`).last();
  for (const [key, value] of Object.entries(values)) {
    await row.locator(`[data-key="${key}"]`).fill(value);
  }
}

const CRUD_CASES = [
  {
    collection: "templeMemories",
    async create(page) {
      await page.locator("#field-date").fill("2026-12-06");
      await page.locator("#field-tithi").fill("मार्गशीर्ष कृष्ण द्वितीया");
      await addRepeatableRow(page, "entries", {
        title: "प्रातःकालीन पूजा",
        description: "मंदिर में पूजा और अभिषेक",
      });
    },
    async edit(page) {
      await page.locator("#field-tithi").fill("मार्गशीर्ष कृष्ण तृतीया");
    },
  },
  {
    collection: "templeSchedules",
    async create(page) {
      await page.locator("#field-date").fill("2026-12-06");
      await addRepeatableRow(page, "items", {
        title: "प्रातः अभिषेक",
        startTime: "07:30",
        displayTime: "प्रातः ७:३०",
        description: "मंगल अभिषेक एवं शांतिधारा",
      });
    },
    async edit(page) {
      await page
        .locator('[data-list="items"] [data-key="title"]')
        .first()
        .fill("विशेष अभिषेक");
      await page
        .locator('[data-list="items"] [data-key="displayTime"]')
        .first()
        .fill("प्रातः ८:००");
    },
  },
  {
    collection: "templeAnnouncements",
    async create(page) {
      await page.locator("#field-title").fill("विशेष सूचना");
      await page.locator("#field-startDate").fill("2026-12-06");
      await page.locator("#field-endDate").fill("2026-12-08");
    },
    async edit(page) {
      await page.locator("#field-title").fill("अद्यतन विशेष सूचना");
    },
  },
  {
    collection: "jainQuotes",
    async create(page) {
      await page.locator("#field-text").fill("अहिंसा परमोधर्मः");
    },
    async edit(page) {
      await page
        .locator("#field-text")
        .fill("अहिंसा और संयम जीवन का आधार हैं।");
    },
  },
  {
    collection: "jainCalendar",
    async create(page) {
      await page.locator("#field-date").fill("2026-12-06");
      await page.locator("#field-hindiDate").fill("मार्गशीर्ष कृष्ण द्वितीया");
    },
    async edit(page) {
      await page.locator("#field-hindiDate").fill("मार्गशीर्ष कृष्ण तृतीया");
    },
  },
  {
    collection: "templeGallery",
    savedDuringCreate: true,
    async create(page) {
      await page.locator("#field-title").fill("मंदिर दर्शन");
      await page.locator("#field-subtitle").fill("प्रातःकालीन दृश्य");
      await page.locator("#field-date").fill("2026-12-06");
      await page
        .locator("#field-imageAlt")
        .fill("मंदिर में प्रातःकालीन अभिषेक");
      await page.locator("#media-file").setInputFiles({
        name: "mandir.jpg",
        mimeType: "image/jpeg",
        buffer: Buffer.from("mock-image"),
      });
      await page.locator("#upload-media").click();
      await expect(page.locator("#admin-status")).toContainText(
        "समान शीर्षक, उपशीर्षक और तारीख",
      );
    },
    async edit(page) {
      await page.locator("#field-title").fill("श्री जिनालय दर्शन");
      await page
        .locator("#field-imageAlt")
        .fill("श्री जिनालय का विस्तृत दृश्य");
    },
  },
];

for (const scenario of CRUD_CASES) {
  test(
    `${scenario.collection}: exercises safe editing and CRUD boundaries`,
    async ({ page }) => {
        await openWorkspace(page);
        if (scenario.seedRecord) {
          await page.evaluate(
            ({ collection, record }) => {
              globalThis.__TEMPLE_TEST_STATE__.records[collection] = [record];
            },
            { collection: scenario.collection, record: scenario.seedRecord },
          );
        }
        await selectCollection(page, scenario.collection, !scenario.seedRecord);

        if (scenario.seedRecord) {
          await page.locator("#record-list .record-item").click();
          await scenario.edit(page);
          await page.locator("#save-record").click();
          await expect(page.locator("#admin-status")).toContainText(
            "रिकॉर्ड सुरक्षित रूप से सहेज दिया गया।",
          );
          await expect(page.locator("#delete-record")).toBeDisabled();
          const singleton = await page.evaluate(
            () => globalThis.__TEMPLE_TEST_STATE__.records.templeSiteSettings[0],
          );
          expect(singleton.id).toBe("public");
          expect(singleton.site.title).toBe("श्री १००८ आदिनाथ जिनालय");
          expect(singleton.defaultSchedule).toEqual([
            { title: "अभिषेक प्रारंभ", startTime: "07:30" },
          ]);
          const deleteCallsBefore = await page.evaluate(
            () =>
              globalThis.__TEMPLE_TEST_STATE__.calls.filter(
                (call) => call.name === "deleteTempleContent",
              ).length,
          );
          await page.locator("#delete-record").click({ force: true });
          const deleteCallsAfter = await page.evaluate(
            () =>
              globalThis.__TEMPLE_TEST_STATE__.calls.filter(
                (call) => call.name === "deleteTempleContent",
              ).length,
          );
          expect(deleteCallsAfter).toBe(deleteCallsBefore);
          return;
        }

        await scenario.create(page);

        if (!scenario.savedDuringCreate) {
          await page.locator("#save-record").click();
          await expect(page.locator("#admin-status")).toContainText(
            "रिकॉर्ड सुरक्षित रूप से सहेज दिया गया।",
          );
        }
        const created = await page.evaluate(
          (collection) => globalThis.__TEMPLE_TEST_STATE__.records[collection],
          scenario.collection,
        );
        expect(created).toHaveLength(1);
        const recordId = created[0].id;
        expect(recordId).toBeTruthy();

        await page.locator("#record-list .record-item").click();
        await scenario.edit(page);
        await page.locator("#save-record").click();
        await expect(page.locator("#admin-status")).toContainText(
          "रिकॉर्ड सुरक्षित रूप से सहेज दिया गया।",
        );

        const edited = await page.evaluate(
          ({ collection, recordId }) =>
            globalThis.__TEMPLE_TEST_STATE__.records[collection].find(
              (record) => record.id === recordId,
            ),
          { collection: scenario.collection, recordId },
        );
        expect(edited).toBeTruthy();
        const expectedEditedValue = {
          templeMemories: ["tithi", "मार्गशीर्ष कृष्ण तृतीया"],
          templeSchedules: ["items.0.title", "विशेष अभिषेक"],
          templeAnnouncements: ["title", "अद्यतन विशेष सूचना"],
          jainQuotes: ["text", "अहिंसा और संयम जीवन का आधार हैं।"],
          jainCalendar: ["hindiDate", "मार्गशीर्ष कृष्ण तृतीया"],
          templeGallery: ["title", "श्री जिनालय दर्शन"],
        }[scenario.collection];
        const actualEditedValue = expectedEditedValue[0].startsWith("items.")
          ? edited.items[0].title
          : edited[expectedEditedValue[0]];
        expect(actualEditedValue).toBe(expectedEditedValue[1]);
        if (scenario.collection === "templeGallery") {
          expect(edited.imageAlt).toBe("श्री जिनालय का विस्तृत दृश्य");
        }
        if (scenario.collection === "templeSchedules") {
          expect(edited.items[0].displayTime).toBe("प्रातः ८:००");
          expect(edited.items[0].description).toBe(
            "मंगल अभिषेक एवं शांतिधारा",
          );
        }

        page.once("dialog", (dialog) => dialog.accept());
        await page.locator("#delete-record").click();
        await expect(page.locator("#admin-status")).toContainText(
          "रिकॉर्ड संग्रह से निष्क्रिय कर दिया गया।",
        );
        const deleted = await page.evaluate(
          ({ collection, recordId }) =>
            globalThis.__TEMPLE_TEST_STATE__.records[collection].find(
              (record) => record.id === recordId,
            ),
          { collection: scenario.collection, recordId },
        );
        expect(deleted.status).toBe("deleted");
      },
    );
  }

  test("edits public site settings without exposing a delete action", async ({
    page,
  }) => {
    await openWorkspace(page);
    await page.evaluate(() => {
      globalThis.__TEMPLE_TEST_STATE__.records.templeSiteSettings = [
        {
          id: "public",
          status: "draft",
          site: { title: "पुराना जिनालय शीर्षक" },
          defaultSchedule: [
            { title: "अभिषेक प्रारंभ", startTime: "07:30", order: 1 },
          ],
        },
      ];
    });
    await selectCollection(page, "templeSiteSettings", false);
    await page.locator("#record-list .record-item").click();
    await expect(page.locator("#delete-record")).toBeDisabled();
    await page.locator("#field-site-title").fill("श्री १००८ आदिनाथ जिनालय");
    await page.locator("#save-record").click();
    await expect(page.locator("#admin-status")).toContainText(
      "रिकॉर्ड सुरक्षित रूप से सहेज दिया गया।",
    );
    const saved = await page.evaluate(
      () => globalThis.__TEMPLE_TEST_STATE__.records.templeSiteSettings[0],
    );
    expect(saved.id).toBe("public");
    expect(saved.site.title).toBe("श्री १००८ आदिनाथ जिनालय");
  });

  test(
    "shows a safe, explicit INTERNAL save failure and leaves the record unsaved",
    async ({ page }) => {
    await openWorkspace(page);
    await selectCollection(page, "jainQuotes");
    await page.locator("#field-text").fill("अहिंसा परमोधर्मः");
    await page.evaluate(() => {
      globalThis.__TEMPLE_TEST_STATE__.failNextSave = true;
    });

    await page.locator("#save-record").click();
    await expect(page.locator("#admin-status")).toContainText(
      "त्रुटि कोड INTERNAL",
    );
    await expect(page.locator("#admin-status")).toHaveAttribute(
      "data-state",
      "error",
    );
    const saved = await page.evaluate(
      () => globalThis.__TEMPLE_TEST_STATE__.records.jainQuotes || [],
    );
    expect(saved).toHaveLength(0);
    },
  );

test("pre-save validation prevents an invalid callable request", async ({
  page,
}) => {
  await openWorkspace(page);
  await selectCollection(page, "jainCalendar");
  await page.locator("#field-hindiDate").fill("मार्गशीर्ष कृष्ण द्वितीया");

  await page.locator("#save-record").click();
  await expect(page.locator("#admin-status")).toContainText(
    "पंचांग की सही अंग्रेज़ी तारीख चुनें।",
  );
  const saveCalls = await page.evaluate(
    () =>
      globalThis.__TEMPLE_TEST_STATE__.calls.filter(
        (call) => call.name === "saveTempleContent",
      ).length,
  );
  expect(saveCalls).toBe(0);
});

test("Content Studio remains usable on mobile and desktop viewports", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openWorkspace(page);
  await selectCollection(page, "templeMemories");

  const mobileNavigationColumns = await page
    .locator(".content-studio-nav")
    .evaluate(
      (element) =>
        element.ownerDocument.defaultView
          .getComputedStyle(element)
          .gridTemplateColumns.split(" ").length,
    );
  const mobileFieldColumns = await page
    .locator("#structured-fields")
    .evaluate(
      (element) =>
        element.ownerDocument.defaultView
          .getComputedStyle(element)
          .gridTemplateColumns.split(" ").length,
    );

  expect(mobileNavigationColumns).toBe(2);
  expect(mobileFieldColumns).toBe(1);
  expect(
    await page
      .locator("html")
      .evaluate(
        (element) =>
          element.scrollWidth <= element.ownerDocument.defaultView.innerWidth,
      ),
  ).toBe(true);
  expect(
    await page
      .locator(".admin-shell")
      .evaluate(
        (element) =>
          element.getBoundingClientRect().width <=
          element.ownerDocument.defaultView.innerWidth,
      ),
  ).toBe(true);

  await page.setViewportSize({ width: 1280, height: 900 });

  const desktopNavigationColumns = await page
    .locator(".content-studio-nav")
    .evaluate(
      (element) =>
        element.ownerDocument.defaultView
          .getComputedStyle(element)
          .gridTemplateColumns.split(" ").length,
    );
  const desktopFieldColumns = await page
    .locator("#structured-fields")
    .evaluate(
      (element) =>
        element.ownerDocument.defaultView
          .getComputedStyle(element)
          .gridTemplateColumns.split(" ").length,
    );

  expect(desktopNavigationColumns).toBeGreaterThanOrEqual(4);
  expect(desktopFieldColumns).toBe(2);
  expect(
    await page
      .locator("html")
      .evaluate(
        (element) =>
          element.scrollWidth <= element.ownerDocument.defaultView.innerWidth,
      ),
  ).toBe(true);
});
