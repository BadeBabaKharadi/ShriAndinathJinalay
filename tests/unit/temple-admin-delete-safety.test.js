import { describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import path from "node:path";
import { canDeleteTempleRecord } from "../../js/temple-admin-state.mjs";

const read = (file) => fs.readFile(path.join(process.cwd(), file), "utf8");

describe("temple admin delete selection safety", () => {
  it("allows deletion only for the currently selected persisted record", () => {
    const selected = { id: "memory-2026", title: "स्मृति" };
    expect(canDeleteTempleRecord(selected, "memory-2026")).toBe(true);
    expect(canDeleteTempleRecord(null, "memory-2026")).toBe(false);
    expect(canDeleteTempleRecord(selected, "another-record")).toBe(false);
    expect(canDeleteTempleRecord({ title: "missing id" }, "memory-2026")).toBe(false);
  });

  it("rejects blank and non-string record identifiers", () => {
    const selected = { id: "memory-2026" };
    expect(canDeleteTempleRecord(selected, "")).toBe(false);
    expect(canDeleteTempleRecord(selected, "   ")).toBe(false);
    expect(canDeleteTempleRecord(selected, 42)).toBe(false);
  });

  it("keeps the delete action disabled until an existing record is selected", async () => {
    const script = await read("js/temple-admin.js");
    const page = await read("admin-8f3c2a91d6b74e05.html");
    expect(page).toContain(
      'id="delete-record" type="button" class="danger" disabled',
    );
    expect(script).toContain("function syncDeleteButton()");
    expect(script).toContain("canDeleteTempleRecord(selectedRecord, id)");
    expect(script).toContain('setBusy(button, true, "हटाया जा रहा है…")');
    expect(script).toContain('setBusy(button, false, "रिकॉर्ड हटाएँ")');
  });
});
