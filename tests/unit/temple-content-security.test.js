import { describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const read = (file) => fs.readFile(path.join(root, file), "utf8");

describe("temple content platform security boundaries", () => {
  it("keeps direct Firestore client access denied", async () => {
    const rules = await read("firestore.rules");
    expect(rules).toContain("allow read, write: if false;");
  });

  it("limits Storage writes to the temple administrator claim and safe image types", async () => {
    const rules = await read("storage.rules");
    expect(rules).toContain("request.auth.token.templeAdmin == true");
    expect(rules).toContain(
      'request.auth.token.templeId == "badebaba-kharadi"',
    );
    expect(rules).toContain("request.resource.size < 10 * 1024 * 1024");
    expect(rules).toContain("image/(jpeg|png|webp)");
  });

  it("requires tenant-scoped custom claims for every admin callable", async () => {
    const functions = await read("functions/temple-content-functions.cjs");
    expect(functions).toContain("request.auth?.token");
    expect(functions).toContain("token.templeAdmin !== true");
    expect(functions).toContain("token.templeId !== TEMPLE_ID");
    expect(functions).toContain("createdBy");
    expect(functions).toContain("updatedBy");
  });

  it("does not write undefined legacy creation audit fields during content saves", async () => {
    const functions = await read("functions/temple-content-functions.cjs");
    expect(functions).toContain(
      'const createdAt = existing.get("createdAt")',
    );
    expect(functions).toContain(
      "if (createdAt !== undefined) audit.createdAt = createdAt",
    );
    expect(functions).toContain(
      "if (createdBy !== undefined) audit.createdBy = createdBy",
    );
    expect(functions).toContain(
      'throw new HttpsError("internal", "Temple content could not be saved.',
    );
  });

  it("provides collection-specific structured fields and repeatable nested content", async () => {
    const script = await read("js/temple-admin.js");
    for (const collection of [
      "templeMemories",
      "templeSchedules",
      "templeAnnouncements",
      "jainQuotes",
      "jainCalendar",
      "templeGallery",
      "templeSiteSettings",
    ]) {
      expect(script).toContain(collection + ":");
    }
    expect(script).toContain("function renderStructuredEditor");
    expect(script).toContain("function collectStructuredContent(base = {})");
    expect(script).toContain("const content = structuredClone(base)");
    expect(script).toContain("setPath(content, input.dataset.field, value)");
    expect(script).toContain('list.dataset.touched !== "true"');
    expect(script).toContain("content[list.dataset.list] = rows.map");
    expect(script).toContain('rows.dataset.touched = "true"');
    expect(script).toContain("data-list");
  });

  it("uses resumable image uploads and exposes progress in the admin UI", async () => {
    const script = await read("js/temple-admin.js");
    const page = await read("admin-8f3c2a91d6b74e05.html");
    expect(script).toContain("uploadBytesResumable");
    expect(script).toContain("snapshot.bytesTransferred");
    expect(page).toContain('id="upload-progress"');
    expect(page).toContain('id="upload-progress-bar"');
    expect(page).toContain('id="cancel-upload"');
    expect(script).toContain("activeUploadTask.cancel()");
    expect(script).toContain("renderStructuredEditor(current)");
  });

  it("labels the Chaturmas team destination as team details", async () => {
    const navbar = await read("components/chaturmas-navbar.html");
    expect(navbar).toContain('aria-label="टीम विवरण"');
    expect(navbar).toContain(">टीम</span>");
    expect(navbar).not.toContain("मुनि संघ");
  });

  it("provides a focused Content Studio navigation without enabling unfinished modules", async () => {
    const page = await read("admin-8f3c2a91d6b74e05.html");
    const script = await read("js/temple-admin.js");
    for (const collection of [
      "templeMemories",
      "templeSiteSettings",
      "templeGallery",
      "templeAnnouncements",
    ]) {
      expect(page).toContain('data-content-module="' + collection + '"');
    }
    expect(page).toContain('aria-label="सामग्री प्रबंधन मॉड्यूल"');
    expect(page).toContain('id="active-module-title"');
    expect(page).toContain('class="studio-module is-planned" disabled');
    expect(script).toContain("function activateContentModule(collectionName)");
    expect(script).toContain('button.setAttribute("aria-pressed", String(active))');
    expect(script).toContain('button.addEventListener("click", () => {');
  });

  it("does not expose audit fields or private storage paths from public content", async () => {
    const functions = await read("functions/temple-content-functions.cjs");
    expect(functions).toContain("function publicRecord(record)");
    expect(functions).toContain('"imageStoragePath"');
    expect(functions).toContain('"source"');
  });

  it("requires real Firebase Authentication in addition to a hidden admin route", async () => {
    const page = await read("admin-8f3c2a91d6b74e05.html");
    const script = await read("js/temple-admin.js");
    const config = await read("js/temple-admin-config.js");
    expect(page).toContain('name="robots" content="noindex, nofollow"');
    expect(script).toContain("signInWithEmailAndPassword");
    expect(script).toContain("validateAdminClaims");
    expect(script).toContain("platform?.templeId");
    expect(script).toContain("platform.region");
    expect(config).toContain('projectId: "jain-community-platform"');
    expect(config).not.toMatch(/-----BEGIN PRIVATE KEY-----|"private_key"\s*:/);
  });

  it("requires explicit confirmation before granting administrator claims", async () => {
    const script = await read("functions/scripts/grant-temple-admin.cjs");
    expect(script).toContain("--confirm");
    expect(script).toContain("setCustomUserClaims");
    expect(script).toContain("templeAdmin: true");
    expect(script).toContain("getUserByEmail");
    expect(script).toContain("user.uid");
    expect(script).toContain("TEMPLE_ID");
    expect(script).toContain("disabled");
  });
});
