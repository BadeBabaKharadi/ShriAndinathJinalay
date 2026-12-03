"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { validateContent } = require("../temple-content-schema");
const { assertContentAdmin, saveContent, deleteContent } = require("../temple-content");

function fakeDb() {
  const docs = new Map();
  return {
    docs,
    collection(name) {
      return { doc(id) { return { async set(data, options) {
        const key = name + "/" + id;
        docs.set(key, options?.merge ? { ...(docs.get(key) || {}), ...data } : data);
      } }; } };
    },
  };
}

test("validates structured memory entries and keeps list items", () => {
  const item = validateContent("memories", {
    id: "sharad-2026", status: "published", date: "2026-10-25",
    tithi: "अश्विन शुक्ल पूर्णिमा (शरद पूर्णिमा)",
    items: [
      { label: "मुनि दीक्षा", name: "१०८ मुनि श्री विदित सागर जी" },
      { label: "ऐलक दीक्षा", name: "१०५ ऐलक श्री विजित सागर जी" },
    ],
  });
  assert.equal(item.items.length, 2);
  assert.equal(item.date, "2026-10-25");
});

test("rejects impossible dates and reversed schedule ranges", () => {
  assert.throws(() => validateContent("jainCalendar", {
    id: "bad", date: "2026-02-30", hindiDate: "तिथि",
  }), /Invalid date/);
  assert.throws(() => validateContent("schedule", {
    id: "bad", scope: "range", startDate: "2026-12-04", endDate: "2026-12-03",
    items: [{ time: "07:20", title: "अभिषेक" }],
  }), /date range/);
});

test("requires valid bounded announcement dates", () => {
  assert.throws(() => validateContent("announcements", {
    id: "visit", title: "मुनि श्री", startDate: "2026-12-04",
    endDate: "2026-12-03",
  }), /date range/);
});

test("only explicitly authorized Firebase identities can manage content", () => {
  assert.throws(() => assertContentAdmin(null), (error) => error.code === "permission-denied");
  assert.throws(() => assertContentAdmin({ uid: "x", token: { role: "DONOR" } }), /Unauthorized/);
  assert.doesNotThrow(() => assertContentAdmin({ uid: "admin", token: { role: "TEMPLE_CONTENT_ADMIN" } }));
});

test("content writes record actor and timestamps; deletes archive instead of erasing", async () => {
  const db = fakeDb();
  const auth = { uid: "admin-1", token: { templeContentAdmin: true } };
  const now = new Date("2026-12-03T00:00:00Z");
  await saveContent({ db, auth, type: "quotes", now, input: { id: "q-1", text: "अहिंसा", status: "published" } });
  assert.equal(db.docs.get("templeContent_quotes/q-1").updatedBy, "admin-1");
  await deleteContent({ db, auth, type: "quotes", id: "q-1", now });
  assert.equal(db.docs.get("templeContent_quotes/q-1").status, "archived");
});
