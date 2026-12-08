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
    expect(functions).toContain('const createdAt = existing.get("createdAt")');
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
    const page = await read("admin-8f3c2a91d6b74e05.html");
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
    expect(script).toMatch(
      /\[\s*"description",\s*"घोषणा विवरण",\s*"textarea"\s*\]/,
    );
    expect(script).toMatch(
      /\[\s*"imageAlt",\s*"तस्वीर का वैकल्पिक विवरण"\s*\]/,
    );
    expect(script).toContain("sortGalleryByDate");
    expect(script).toMatch(
      /\["title",\s*"शीर्षक"\],\s*\["subtitle",\s*"उपशीर्षक"\],\s*\["date",\s*"तस्वीर की तारीख",\s*"date"\]/,
    );
    expect(script).toContain('const files = [...$("media-file").files]');
    expect(script).toContain(
      "for (let index = 0; index < files.length; index += 1)",
    );
    expect(script).toMatch(/collection: "templeGallery",\s*id,\s*content/);
    expect(script).toContain("status: statusValue");
    expect(script).toContain('$("media-file").multiple = galleryMode');
    const gallerySchema = script.slice(
      script.indexOf("templeGallery:"),
      script.indexOf("templeSiteSettings:"),
    );
    expect(gallerySchema).not.toContain('["fileName","फ़ाइल नाम"]');
    expect(gallerySchema).not.toContain('["imageUrl","तस्वीर URL"]');
    expect(page).toContain(
      'id="media-file" type="file" accept="image/jpeg,image/png,image/webp" multiple',
    );
    expect(page).toContain(
      "सभी तस्वीरों पर ऊपर भरा शीर्षक, उपशीर्षक और तारीख लागू होगी",
    );
    expect(script).toMatch(/\[\s*"order",\s*"प्रदर्शन क्रम",\s*"number"\s*\]/);
    expect(script).not.toContain("moveGalleryRecord");
    expect(script).toContain('"englishDate"');
    expect(script).toContain('"दिखाई जाने वाली अंग्रेज़ी तारीख"');
    expect(script).toContain('"specialType"');
    expect(script).toContain('"पर्व का प्रकार"');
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

  it("guards every callable CRUD operation with tenant-scoped admin authorization", async () => {
    const functions = await read("functions/temple-content-functions.cjs");
    const handlers = [
      "async function getTempleAdminContentHandler(request)",
      "async function saveTempleContentHandler(request)",
      "async function deleteTempleContentHandler(request)",
    ];
    for (const handler of handlers) {
      const start = functions.indexOf(handler);
      expect(start).toBeGreaterThan(-1);
      const next = functions.indexOf(
        "\nasync function ",
        start + handler.length,
      );
      const body = functions.slice(
        start,
        next === -1 ? functions.length : next,
      );
      expect(body).toContain("requireTempleAdmin(request)");
    }
    expect(functions).toContain("token.templeAdmin !== true");
    expect(functions).toContain("token.templeId !== TEMPLE_ID");
  });

  it("protects the singleton public site settings record from deletion", async () => {
    const functions = await read("functions/temple-content-functions.cjs");
    const admin = await read("js/temple-admin.js");
    expect(functions).toContain(
      'collectionName === domain.COLLECTIONS.settings && id === "public"',
    );
    expect(functions).toContain(
      '"The public site settings document cannot be deleted."',
    );
    expect(admin).toContain(
      'currentCollection() === "templeSiteSettings" && id === "public"',
    );
    expect(admin).toMatch(/isPublicSettings\s*\|\|\s*!canDeleteTempleRecord/);
  });

  it("keeps CRUD restricted to supported collections and stable record IDs", async () => {
    const functions = await read("functions/temple-content-functions.cjs");
    expect(functions).toContain(
      "const ADMIN_COLLECTIONS = new Set(Object.values(domain.COLLECTIONS))",
    );
    expect(functions).toContain(
      "const ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/",
    );
    expect(functions).toContain("if (!ADMIN_COLLECTIONS.has(collectionName))");
    expect(functions).toContain(
      "Only the public site settings document can be edited.",
    );
    expect(functions).toContain('if (id !== "public")');
  });

  it("preserves existing nested content on edits and uses soft deletion", async () => {
    const functions = await read("functions/temple-content-functions.cjs");
    expect(functions).toContain("const safeContent = { ...content }");
    expect(functions).toContain("transaction.set(ref, {");
    expect(functions).toContain("}, { merge: true })");
    expect(functions).toContain('status: "deleted"');
    expect(functions).toContain("deletedAt: FieldValue.serverTimestamp()");
    expect(functions).toContain("deletedBy: actorUid");
    expect(functions).not.toContain("await ref.delete(");
  });
});
