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
