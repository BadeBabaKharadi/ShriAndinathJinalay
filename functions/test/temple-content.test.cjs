"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { validateRecord, createTempleContentHandlers } = require("../temple-content.cjs");

test("validates date-bounded announcements and rejects inverted ranges", () => {
  assert.deepEqual(
    validateRecord("announcements", { title: "विशेष दर्शन", startDate: "2026-12-03", endDate: "2026-12-04", published: true }),
    { title: "विशेष दर्शन", startDate: "2026-12-03", endDate: "2026-12-04", published: true },
  );
  assert.throws(() => validateRecord("announcements", { startDate: "2026-12-05", endDate: "2026-12-04" }), /startDate/);
});

test("rejects unsafe collection names, invalid dates and forged audit fields", () => {
  assert.throws(() => validateRecord("users", {}), /Unsupported/);
  assert.throws(() => validateRecord("memories", { date: "2026-02-30" }), /date/);
  const record = validateRecord("memories", { title: " स्मृति ", createdBy: "attacker", published: true });
  assert.equal(record.title, "स्मृति");
  assert.equal("createdBy" in record, false);
});

test("requires server-assigned temple administrator custom claim", () => {
  const { assertAdmin } = require("../temple-content.cjs");
  assert.throws(() => assertAdmin({ auth: null }), /administrator role/);
  assert.throws(() => assertAdmin({ auth: { uid: "u1", token: {} } }), /administrator role/);
  assert.equal(assertAdmin({ auth: { uid: "u1", token: { templeAdmin: true } } }), "u1");
});

test("public content query only returns published documents and orders memories newest first", async () => {
  const whereCalls = [];
  const docs = [
    { id: "old", data: () => ({ date: "2026-01-01", published: true }) },
    { id: "new", data: () => ({ date: "2026-02-01", published: true }) },
  ];
  const db = {
    collection: (name) => {
      assert.equal(name, "memories");
      return {
        where: (...args) => {
          whereCalls.push(args);
          return { get: async () => ({ docs }) };
        },
      };
    },
  };
  const handlers = createTempleContentHandlers({ db, bucket: {} });
  const result = await handlers.publicList({ collection: "memories" });
  assert.deepEqual(result.map((item) => item.id), ["new", "old"]);
  assert.deepEqual(whereCalls[0], ["published", "==", true]);
});
