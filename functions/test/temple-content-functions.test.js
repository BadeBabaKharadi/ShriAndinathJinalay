"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("node:module");

test(
  "public site settings deletion is rejected before Firestore or Storage access",
  async () => {
    const originalLoad = Module._load;
    let firestoreCalls = 0;
    let storageCalls = 0;

    class MockHttpsError extends Error {
      constructor(code, message) {
        super(message);
        this.code = code;
      }
    }

    Module._load = function loadWithFirebaseMocks(request, parent, isMain) {
      if (request === "firebase-admin/firestore") {
        return {
          getFirestore() {
            firestoreCalls += 1;
            throw new Error(
              "Firestore must not be reached for public settings deletion",
            );
          },
          FieldValue: {
            serverTimestamp() {
              throw new Error("Firestore must not be reached");
            },
          },
        };
      }
      if (request === "firebase-admin/storage") {
        return {
          getStorage() {
            storageCalls += 1;
            throw new Error("Storage must not be reached for public settings deletion");
          },
        };
      }
      if (request === "firebase-functions/v2/https") {
        return {
          onCall(_options, handler) {
            return handler;
          },
          HttpsError: MockHttpsError,
        };
      }
      return originalLoad.call(this, request, parent, isMain);
    };

    let deleteTempleContent;
    try {
      deleteTempleContent =
        require("../temple-content-functions.cjs").deleteTempleContent;
    } finally {
      Module._load = originalLoad;
    }

    await assert.rejects(
      deleteTempleContent({
        auth: {
          uid: "temple-admin-test",
          token: {
            templeAdmin: true,
            templeId: "badebaba-kharadi",
          },
        },
        data: {
          collection: "templeSiteSettings",
          id: "public",
        },
      }),
      (error) => {
        assert.equal(error.code, "failed-precondition");
        assert.match(
          error.message,
          /public site settings document cannot be deleted/i,
        );
        return true;
      },
    );

    assert.equal(firestoreCalls, 0, "Firestore must not be accessed");
    assert.equal(storageCalls, 0, "Storage must not be accessed");
  },
);
