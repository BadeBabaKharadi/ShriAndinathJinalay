import { describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import path from "node:path";
import { canDeleteTempleRecord } from "../../js/temple-admin-state.mjs";

const read = (file) => fs.readFile(path.join(process.cwd(), file), "utf8");

describe("temple admin record identity", () => {
  it("allows deletion of the selected persisted record", () => {
    const selected = { id: "memory-2026", title: "स्मृति" };

    expect(canDeleteTempleRecord(selected, "memory-2026")).toBe(true);
    expect(canDeleteTempleRecord(null, null)).toBe(false);
    expect(canDeleteTempleRecord(selected, "another-record")).toBe(false);
    expect(canDeleteTempleRecord({ title: "missing id" }, undefined)).toBe(
      false,
    );
  });

  it("rejects blank and non-string identifiers", () => {
    const selected = { id: "memory-2026" };

    expect(canDeleteTempleRecord(selected, "")).toBe(false);
    expect(canDeleteTempleRecord(selected, "   ")).toBe(false);
    expect(canDeleteTempleRecord(selected, 42)).toBe(false);
  });

  it(
    "generates IDs automatically without asking the admin to type one",
    async () => {
      const script = await read("js/temple-admin.js");
      const page = await read("admin-8f3c2a91d6b74e05.html");
      const generatedId =
        'draftRecordId = crypto.randomUUID().replaceAll("-", "")';
      const fallbackId =
        'selectedRecord?.id || draftRecordId || crypto.randomUUID().replaceAll("-", "")';

      expect(script).toContain(generatedId);
      expect(script).toContain(fallbackId);
      expect(script).toContain("const id = selectedRecord?.id;");
      expect(page).not.toContain('id="record-id"');
      expect(page).not.toContain("रिकॉर्ड ID");
    },
  );

  it(
    "disables delete until a persisted record is selected and shows progress",
    async () => {
      const script = await read("js/temple-admin.js");
      const page = await read("admin-8f3c2a91d6b74e05.html");

      expect(page).toContain(
        'id="delete-record" type="button" class="danger" disabled',
      );
      expect(script).toContain("function syncDeleteButton()");
      expect(script).toContain(
        "canDeleteTempleRecord(selectedRecord, selectedRecord?.id)",
      );
      expect(script).toContain('setBusy(button, true, "हटाया जा रहा है…")');
      expect(script).toContain('setBusy(button, false, "रिकॉर्ड हटाएँ")');
    },
  );
});
