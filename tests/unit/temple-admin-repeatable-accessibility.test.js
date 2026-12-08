import { describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import path from "node:path";

const read = (file) => fs.readFile(path.join(process.cwd(), file), "utf8");

describe("repeatable editor accessibility", () => {
  it("associates each repeatable field label with its input", async () => {
    const script = await read("js/temple-admin.js");
    expect(script).toContain("caption.htmlFor = input.id");
    expect(script).toContain("input.id = caption.htmlFor");
  });

  it("uses unique row ids and accessible remove names", async () => {
    const script = await read("js/temple-admin.js");
    expect(script).toContain("rows.dataset.nextRowId = String(rowNumber)");
    expect(script).toMatch(/remove\.setAttribute\(\s*"aria-label"/);
    expect(script).toContain('label + " की पंक्ति " + rowNumber + " हटाएँ"');
  });
});
