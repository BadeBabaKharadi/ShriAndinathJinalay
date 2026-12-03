"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { validateRecord, createTempleContentHandlers, assertAdmin } = require("../temple-content.cjs");

test("validates date-bounded announcements and rejects inverted ranges", () => {
  assert.equal(validateRecord("announcements", { title: "विशेष दर्शन", startDate: "2026-12-03", endDate: "2026-12-04", published: true }).title, "विशेष दर्शन");
  assert.throws(() => validateRecord("announcements", { startDate: "2026-12-05", endDate: "2026-12-04" }), /startDate/);
});
test("rejects unknown collections, impossible dates and forged audit fields", () => {
  assert.throws(() => validateRecord("users", {}), /Unsupported/);
  assert.throws(() => validateRecord("memories", { date: "2026-02-30" }), /date/);
  const row = validateRecord("memories", { title: " स्मृति ", date: "2026-10-25", items: [{ category: "दीक्षा", name: "विदित सागर जी" }], createdBy: "attacker" });
  assert.equal(row.title, "स्मृति");
  assert.equal("createdBy" in row, false);
});
test("requires a server-issued templeAdmin claim", () => {
  assert.throws(() => assertAdmin({ auth: null }), /administrator role/);
  assert.throws(() => assertAdmin({ auth: { uid: "u1", token: {} } }), /administrator role/);
  assert.equal(assertAdmin({ auth: { uid: "u1", token: { templeAdmin: true } } }), "u1");
});
test("published memories are ordered newest first", async () => {
  const docs = [
    { id: "old", data: () => ({ date: "2026-01-01", published: true }) },
    { id: "new", data: () => ({ date: "2026-02-01", published: true }) },
  ];
  const db = { collection: (name) => ({ where: (field, op, value) => {
    assert.equal(name, "memories"); assert.equal(field, "published"); assert.equal(op, "=="); assert.equal(value, true);
    return { limit: () => ({ get: async () => ({ docs }) }) };
  }}) };
  const handlers = createTempleContentHandlers({ db, bucket: null });
  assert.deepEqual((await handlers.publicList({ collection: "memories" })).map((x) => x.id), ["new", "old"]);
});
