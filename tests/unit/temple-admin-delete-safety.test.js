import { describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import path from "node:path";
import { canDeleteTempleRecord } from "../../js/temple-admin-state.mjs";

const read = (file) => fs.readFile(path.join(process.cwd(), file), "utf8");

describe("temple admin record identity", () => {
  it("allows deletion of the selected record", () => {
    const selected = { id: "memory-2026", title: "स्मृति" };

    expect(canDeleteTempleRecord(selected, "memory-2026")).toBe(true);
    expect(canDeleteTempleRecord(null, null)).toBe(false);
    expect(canDeleteTempleRecord(selected, "another-record")).toBe(false);
    expect(canDeleteTempleRecord({ title: "missing id" }, undefined)).toBe(
      false,
    );
  });

  it("rejects invalid identifiers", () => {
    const selected = { id: "memory-2026" };

    expect(canDeleteTempleRecord(selected, "")).toBe(false);
    expect(canDeleteTempleRecord(selected, "   ")).toBe(false);
    expect(canDeleteTempleRecord(selected, 42)).toBe(false);
  });

  it("generates IDs without an admin input", async () => {
    const script = await read("js/temple-admin.js");
    const page = await read("admin-8f3c2a91d6b74e05.html");

    expect(script).toContain("crypto.randomUUID()");
    expect(script).toContain("selectedRecord?.id");
    expect(page).not.toContain('id="record-id"');
    expect(page).not.toContain("रिकॉर्ड ID");
  });

  it("guards deletion and reports its progress", async () => {
    const script = await read("js/temple-admin.js");
    const page = await read("admin-8f3c2a91d6b74e05.html");

    expect(page).toContain('id="delete-record"');
    expect(script).toContain("function syncDeleteButton()");
    expect(script).toContain("canDeleteTempleRecord");
    expect(script).toContain("हटाया जा रहा है");
    expect(script).toContain("रिकॉर्ड हटाएँ");
  });
  it(
    "protects the singleton public site settings document in the UI and callable",
    async () => {
      const script = await read("js/temple-admin.js");
      const functions = await read("functions/temple-content-functions.cjs");

      expect(script).toContain(
        'currentCollection() === "templeSiteSettings" && selectedRecord?.id === "public"',
      );
      expect(script).toContain("वेबसाइट की सार्वजनिक सेटिंग हटाई नहीं जा सकती।");
      expect(functions).toContain(
        'collectionName === domain.COLLECTIONS.settings && id === "public"',
      );
      expect(functions).toContain(
        "The public site settings document cannot be deleted.",
      );
    },
  );
});