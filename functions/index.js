const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { FIRESTORE_DATABASE_ID } = require("./config");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { setGlobalOptions } = require("firebase-functions");
const { defineSecret } = require("firebase-functions/params");

const {
  createRegistration,
  lookupRegistration,
  updateRegistration,
} = require("./registration");
const {
  coordinatorLookup,
  deleteRegistration,
  findRegistrationByMobile,
  getAdminStats,
  getAdminRegistrations,
  issueTokens,
  verifyAccess,
} = require("./admin");
initializeApp();

setGlobalOptions({
  region: "asia-south1",
  maxInstances: 10,
  timeoutSeconds: 15,
  memory: "256MiB",
});

const ALLOWED_ORIGINS = [
  "https://badebabakharadi.com",
  "https://www.badebabakharadi.com",
  "https://babakharadi.com",
  "https://www.babakharadi.com",
  "https://badebabakharadi.github.io",
];

const ADMIN_ACCESS_KEY = defineSecret("KSHAMAWANI_ADMIN_KEY");

function callableOptions() {
  return { cors: ALLOWED_ORIGINS };
}

function protectedCallableOptions() {
  return { ...callableOptions(), secrets: [ADMIN_ACCESS_KEY] };
}

function mapError(error) {
  if (error instanceof HttpsError) return error;

  const messages = new Map([
    ["This mobile number is already registered.", "already-exists"],
    ["Registration not found.", "not-found"],
    ["Registration has not opened yet.", "failed-precondition"],
    ["Registration is closed.", "failed-precondition"],
    ["Unauthorized.", "permission-denied"],
    ["Issued-token registrations cannot be deleted.", "failed-precondition"],
    ["Tokens have already been issued.", "failed-precondition"],
    ["Form submission is currently paused.", "failed-precondition"],
    ["Form submission has not opened yet.", "failed-precondition"],
    ["Registration is closed.", "failed-precondition"],
    ["Finalized applications cannot be edited.", "failed-precondition"],
  ]);

  const code = messages.get(error.message);
  if (code) throw new HttpsError(code, error.message);

  if (
    /Invalid|required|does not match|inconsistent|counter|not configured/.test(
      error.message,
    )
  ) {
    throw new HttpsError("invalid-argument", error.message);
  }

  console.error("Kshamawani registration error", error);
  throw new HttpsError("internal", "Registration service failed.");
}

exports.kshamawaniLookup = onCall(callableOptions(), async (request) => {
  try {
    const { eventId, mobile } = request.data || {};
    return await lookupRegistration({
      db: getFirestore(undefined, FIRESTORE_DATABASE_ID),
      eventId,
      mobile,
    });
  } catch (error) {
    return mapError(error);
  }
});

exports.kshamawaniCreate = onCall(callableOptions(), async (request) => {
  try {
    return await createRegistration({
      db: getFirestore(undefined, FIRESTORE_DATABASE_ID),
      data: request.data || {},
    });
  } catch (error) {
    return mapError(error);
  }
});

exports.kshamawaniUpdate = onCall(callableOptions(), async (request) => {
  try {
    return await updateRegistration({
      db: getFirestore(undefined, FIRESTORE_DATABASE_ID),
      data: request.data || {},
    });
  } catch (error) {
    return mapError(error);
  }
});

exports.kshamawaniVerifyAccess = onCall(
  protectedCallableOptions(),
  async (request) => {
    try {
      const data = request.data || {};
      return await verifyAccess({
        accessKey: data.accessKey,
        expectedKey: ADMIN_ACCESS_KEY.value(),
      });
    } catch (error) {
      return mapError(error);
    }
  },
);

exports.kshamawaniCoordinatorLookup = onCall(
  protectedCallableOptions(),
  async (request) => {
    try {
      const data = request.data || {};
      return await coordinatorLookup({
        db: getFirestore(undefined, FIRESTORE_DATABASE_ID),
        applicationCode: {
          value: data.applicationCode,
          accessKey: data.accessKey,
        },
        mobile: {
          value: data.mobile,
          accessKey: data.accessKey,
        },
        accessKey: data.accessKey,
        expectedKey: ADMIN_ACCESS_KEY.value(),
      });
    } catch (error) {
      return mapError(error);
    }
  },
);

exports.kshamawaniIssue = onCall(
  protectedCallableOptions(),
  async (request) => {
    try {
      const data = request.data || {};
      return await issueTokens({
        db: getFirestore(undefined, FIRESTORE_DATABASE_ID),
        applicationCode: data.applicationCode,
        accessKey: data.accessKey,
        expectedKey: ADMIN_ACCESS_KEY.value(),
        issuedBy: data.issuedBy || "COORDINATOR",
      });
    } catch (error) {
      return mapError(error);
    }
  },
);

exports.kshamawaniAdminStats = onCall(
  protectedCallableOptions(),
  async (request) => {
    try {
      const data = request.data || {};
      return await getAdminStats({
        db: getFirestore(undefined, FIRESTORE_DATABASE_ID),
        eventId: data.eventId,
        accessKey: data.accessKey,
        expectedKey: ADMIN_ACCESS_KEY.value(),
      });
    } catch (error) {
      return mapError(error);
    }
  },
);

exports.kshamawaniAdminRegistrations = onCall(
  protectedCallableOptions(),
  async (request) => {
    try {
      const data = request.data || {};
      return await getAdminRegistrations({
        db: getFirestore(undefined, FIRESTORE_DATABASE_ID),
        eventId: data.eventId,
        accessKey: data.accessKey,
        expectedKey: ADMIN_ACCESS_KEY.value(),
        pageSize: data.pageSize,
        cursor: data.cursor,
        filter: data.filter,
      });
    } catch (error) {
      return mapError(error);
    }
  },
);

exports.kshamawaniAdminLookup = onCall(
  protectedCallableOptions(),
  async (request) => {
    try {
      const data = request.data || {};
      return await findRegistrationByMobile({
        db: getFirestore(undefined, FIRESTORE_DATABASE_ID),
        mobile: data.mobile,
        accessKey: data.accessKey,
        expectedKey: ADMIN_ACCESS_KEY.value(),
      });
    } catch (error) {
      return mapError(error);
    }
  },
);

exports.kshamawaniAdminDelete = onCall(
  protectedCallableOptions(),
  async (request) => {
    try {
      const data = request.data || {};
      return await deleteRegistration({
        db: getFirestore(undefined, FIRESTORE_DATABASE_ID),
        registrationId: data.registrationId,
        accessKey: data.accessKey,
        expectedKey: ADMIN_ACCESS_KEY.value(),
      });
    } catch (error) {
      return mapError(error);
    }
  },
);

Object.assign(exports, require("./pratibha-functions.cjs"));

Object.assign(exports, require("./october-event-functions.cjs"));

Object.assign(exports, require("./booth-functions.cjs"));


Object.assign(exports, require("./temple-content-functions.cjs"));


// Temple content platform: public reads are limited to published records;
// writes require a Firebase Auth identity carrying the temple content admin claim.
const templeContent = require("./temple-content");

exports.templeContentList = onCall(callableOptions(), async (request) => {
  try {
    const { type, date } = request.data || {};
    return {
      items: await templeContent.listPublishedContent({
        db: getFirestore(undefined, FIRESTORE_DATABASE_ID),
        type,
        date,
      }),
    };
  } catch (error) {
    if (error.code === "permission-denied") throw new HttpsError("permission-denied", error.message);
    throw new HttpsError("invalid-argument", error.message);
  }
});

exports.templeContentSave = onCall(callableOptions(), async (request) => {
  try {
    return await templeContent.saveContent({
      db: getFirestore(undefined, FIRESTORE_DATABASE_ID),
      auth: request.auth,
      type: request.data?.type,
      input: request.data?.input,
    });
  } catch (error) {
    if (error.code === "permission-denied") throw new HttpsError("permission-denied", error.message);
    throw new HttpsError("invalid-argument", error.message);
  }
});

exports.templeContentDelete = onCall(callableOptions(), async (request) => {
  try {
    return await templeContent.deleteContent({
      db: getFirestore(undefined, FIRESTORE_DATABASE_ID),
      auth: request.auth,
      type: request.data?.type,
      id: request.data?.id,
    });
  } catch (error) {
    if (error.code === "permission-denied") throw new HttpsError("permission-denied", error.message);
    throw new HttpsError("invalid-argument", error.message);
  }
});
