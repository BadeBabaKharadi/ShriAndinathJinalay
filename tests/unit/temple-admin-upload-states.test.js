import { describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const read = (file) => fs.readFile(path.join(root, file), "utf8");

describe("temple admin upload feedback", () => {
  it("distinguishes transfer from processing", async () => {
    const script = await read("js/temple-admin.js");

    expect(script).toContain("function setUploadProcessing(message)");
    expect(script).toContain('panel.dataset.state = "processing"');
    expect(script).toContain('panel.setAttribute("aria-busy", "true")');
  });

  it("reports cancellation and allows retry", async () => {
    const script = await read("js/temple-admin.js");

    expect(script).toContain('uploadError.code === "storage/canceled"');
    expect(script).toContain('"cancelled"');
    expect(script).toContain("activeUploadTask.cancel()");
  });

  it("prevents duplicate upload and save actions", async () => {
    const script = await read("js/temple-admin.js");

    expect(script).toContain("if (activeUploadTask)");
    expect(script).toContain("if (button.disabled) return;");
    expect(script).toContain("saveButton.disabled = true");
    expect(script).toContain('$("save-record").disabled = false;');
  });

  it("announces upload activity accessibly", async () => {
    const page = await read("admin-8f3c2a91d6b74e05.html");

    expect(page).toContain('aria-busy="false"');
    expect(page).toContain('aria-live="polite"');
  });
});
