import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  signOut,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import {
  getFunctions,
  httpsCallable,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-functions.js";
import {
  getStorage,
  ref,
  uploadBytesResumable,
  getDownloadURL,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-storage.js";
import {
  validateTempleContent,
  parseAdvancedTempleContentJson,
} from "./temple-admin-validation.mjs";
import { canDeleteTempleRecord } from "./temple-admin-state.mjs";
import { sortGalleryByDate } from "./gallery-filter.mjs";

const $ = (id) => document.getElementById(id);
const config = window.TEMPLE_FIREBASE_CONFIG;
const platform = window.TEMPLE_PLATFORM_CONFIG;
const status = $("admin-status");
const loginPanel = $("login-panel");
const workspace = $("workspace");
let auth = null;
let functions = null;
let storage = null;
let selectedRecord = null;
let draftRecordId = null;
let currentRecords = [];
let activeUploadTask = null;

function setStatus(message, isError = false) {
  status.textContent = message;
  status.dataset.state = isError ? "error" : "success";
}

function currentCollection() {
  return $("collection").value;
}

function syncDeleteButton() {
  const isPublicSettings =
    currentCollection() === "templeSiteSettings" &&
    selectedRecord?.id === "public";
  $("delete-record").disabled =
    isPublicSettings ||
    !canDeleteTempleRecord(selectedRecord, selectedRecord?.id);
}

const CONTENT_MODULE_COLLECTIONS = {
  highlights: "templeMemories",
};

const CONTENT_MODULES = {
  templeMemories: "स्मृतियाँ",
  highlights: "Highlights",
  templeSiteSettings: "मुख्य तस्वीर",
  templeGallery: "गैलरी",
  templeAnnouncements: "घोषणाएँ",
};

function activateContentModule(moduleName) {
  const collectionName = CONTENT_MODULE_COLLECTIONS[moduleName] || moduleName;
  const collection = $("collection");
  if (
    ![...collection.options].some((option) => option.value === collectionName)
  ) {
    return false;
  }
  collection.value = collectionName;
  document.querySelectorAll("[data-content-module]").forEach((button) => {
    const active = button.dataset.contentModule === moduleName;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  $("active-module-title").textContent =
    CONTENT_MODULES[moduleName] || collection.selectedOptions[0].textContent;
  selectedRecord = null;
  draftRecordId = null;
  syncDeleteButton();
  $("record-json").value = JSON.stringify({ status: "draft" }, null, 2);
  renderStructuredEditor({ status: "draft" });
  refreshRecords();
  return true;
}

function validateAdminClaims(result) {
  return (
    result?.claims?.templeAdmin === true &&
    result?.claims?.templeId === platform?.templeId
  );
}

function setBusy(button, busy, label) {
  button.disabled = busy;
  button.setAttribute("aria-busy", String(busy));
  if (label) button.textContent = label;
}

function updateUploadProgress(percent, message) {
  const panel = $("upload-progress");
  if (!panel) return;
  panel.hidden = false;
  panel.dataset.state = "uploading";
  panel.setAttribute("aria-busy", "true");
  $("upload-progress-bar").value = Math.max(0, Math.min(100, percent));
  $("upload-progress-label").textContent = message;
}

function setUploadProcessing(message) {
  const panel = $("upload-progress");
  if (!panel) return;
  panel.hidden = false;
  panel.dataset.state = "processing";
  panel.setAttribute("aria-busy", "true");
  $("upload-progress-label").textContent = message;
}

function finishUploadProgress(message, state = "complete") {
  const panel = $("upload-progress");
  if (!panel) return;
  panel.hidden = false;
  panel.dataset.state = state;
  panel.setAttribute("aria-busy", "false");
  $("upload-progress-bar").value = ["error", "cancelled"].includes(state)
    ? 0
    : 100;
  $("upload-progress-label").textContent = message;
}

function uploadWithProgress(fileRef, file, label = "तस्वीर अपलोड हो रही है") {
  const task = uploadBytesResumable(fileRef, file, { contentType: file.type });
  activeUploadTask = task;
  $("cancel-upload").hidden = false;
  return new Promise((resolve, reject) => {
    task.on(
      "state_changed",
      (snapshot) => {
        const percent = snapshot.totalBytes
          ? Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
          : 0;
        updateUploadProgress(
          percent,
          label +
            "… " +
            percent +
            "% (" +
            snapshot.bytesTransferred.toLocaleString("en-IN") +
            " / " +
            snapshot.totalBytes.toLocaleString("en-IN") +
            " bytes)",
        );
      },
      reject,
      () => resolve(task.snapshot),
    );
  }).finally(() => {
    activeUploadTask = null;
    $("cancel-upload").hidden = true;
  });
}

async function invoke(name, data = {}) {
  const callable = httpsCallable(functions, name);
  const response = await callable(data);
  return response.data;
}

const EDITOR_SCHEMAS = {
  templeMemories: {
    fields: [
      ["date", "तिथि / तारीख", "date"],
      ["dateLabel", "दिखाई जाने वाली तारीख"],
      ["tithi", "हिंदी तिथि"],
      ["subtitle", "वैकल्पिक उपशीर्षक"],
      ["title", "शीर्षक"],
      ["status", "स्थिति", "status"],
      ["order", "क्रम", "number"],
    ],
    lists: [
      [
        "entries",
        "स्मृति विवरण",
        [
          ["title", "शीर्षक"],
          ["description", "विवरण"],
        ],
      ],
    ],
  },
  templeSchedules: {
    fields: [
      ["date", "तारीख", "date"],
      ["startDate", "प्रारंभ तारीख", "date"],
      ["endDate", "अंतिम तारीख", "date"],
      ["scheduleType", "कार्यक्रम प्रकार"],
      ["priority", "प्राथमिकता", "number"],
      ["status", "स्थिति", "status"],
    ],
    lists: [
      [
        "items",
        "कार्यक्रम सूची",
        [
          ["title", "कार्यक्रम"],
          ["startTime", "समय", "time"],
          ["displayTime", "दिखाई जाने वाली समय-सूचना"],
          ["order", "प्रदर्शन क्रम", "number"],
          ["description", "विवरण", "textarea"],
        ],
      ],
    ],
  },
  templeAnnouncements: {
    fields: [
      ["title", "घोषणा शीर्षक"],
      ["description", "घोषणा विवरण", "textarea"],
      ["startDate", "प्रारंभ तारीख", "date"],
      ["endDate", "अंतिम तारीख", "date"],
      ["priority", "प्राथमिकता", "number"],
      ["order", "क्रम", "number"],
      ["imageUrl", "तस्वीर URL"],
      ["imageAlt", "तस्वीर का वैकल्पिक विवरण"],
      ["status", "स्थिति", "status"],
    ],
  },
  jainQuotes: {
    fields: [
      ["text", "सुविचार", "textarea"],
      ["quote", "वैकल्पिक उद्धरण", "textarea"],
      ["author", "रचयिता"],
      ["order", "क्रम", "number"],
      ["status", "स्थिति", "status"],
    ],
  },
  jainCalendar: {
    fields: [
      ["date", "अंग्रेज़ी तारीख", "date"],
      ["englishDate", "दिखाई जाने वाली अंग्रेज़ी तारीख"],
      ["hindiDate", "हिंदी तिथि"],
      ["special", "पर्व / विशेष अवसर"],
      ["specialType", "पर्व का प्रकार"],
      ["order", "क्रम", "number"],
      ["status", "स्थिति", "status"],
    ],
  },
  templeGallery: {
    fields: [
      ["title", "शीर्षक"],
      ["subtitle", "उपशीर्षक"],
      ["date", "तस्वीर की तारीख", "date"],
      ["imageAlt", "तस्वीर का वैकल्पिक विवरण"],
    ],
  },
  templeSiteSettings: {
    fields: [
      ["status", "स्थिति", "status"],
      ["site.title", "वेबसाइट शीर्षक"],
      ["site.description", "वेबसाइट विवरण", "textarea"],
      ["site.heroImageUrl", "मुख्य तस्वीर URL"],
      ["site.heroImageAlt", "तस्वीर का वैकल्पिक विवरण"],
      ["site.heroImageCaption", "तस्वीर का कैप्शन"],
    ],
    lists: [
      [
        "defaultSchedule",
        "दैनिक डिफ़ॉल्ट कार्यक्रम",
        [
          ["title", "कार्यक्रम"],
          ["startTime", "समय", "time"],
          ["order", "क्रम", "number"],
        ],
      ],
    ],
  },
};
function getPath(object, path) {
  return path.split(".").reduce((value, key) => value?.[key], object);
}
function setPath(object, path, value) {
  const keys = path.split(".");
  let target = object;
  while (keys.length > 1) {
    const key = keys.shift();
    target[key] ||= {};
    target = target[key];
  }
  if (value === "") delete target[keys[0]];
  else target[keys[0]] = value;
}
function updateHeroPreview(record = {}) {
  const panel = $("hero-preview-panel");
  if (!panel) return;
  const active = currentCollection() === "templeSiteSettings";
  panel.hidden = !active;
  if (!active) return;

  const image = $("hero-preview-image");
  const empty = $("hero-preview-empty");
  const url = getPath(record, "site.heroImageUrl");
  const alt = getPath(record, "site.heroImageAlt");
  const caption = getPath(record, "site.heroImageCaption");
  if (typeof url === "string" && /^https:\/\//i.test(url)) {
    image.src = url;
    image.alt = typeof alt === "string" ? alt : "";
    image.hidden = false;
    empty.hidden = true;
  } else {
    image.removeAttribute("src");
    image.alt = "";
    image.hidden = true;
    empty.hidden = false;
  }
  $("hero-preview-caption").textContent =
    typeof caption === "string" && caption.trim()
      ? caption
      : "तस्वीर चुनने पर उसका कैप्शन यहाँ दिखेगा।";
}

function renderStructuredEditor(record = {}) {
  const root = $("structured-fields");
  root.replaceChildren();
  const schema = EDITOR_SCHEMAS[currentCollection()];
  const heading = document.createElement("h4");
  heading.textContent = "आसान फ़ील्ड संपादन";
  root.append(heading);
  for (const [name, label, type = "text"] of schema.fields) {
    const wrap = document.createElement("div");
    wrap.className = "field-control";
    const caption = document.createElement("label");
    caption.textContent = label;
    caption.htmlFor = "field-" + name.replaceAll(".", "-");
    let input;
    if (type === "textarea") {
      input = document.createElement("textarea");
      input.rows = 3;
    } else if (type === "status") {
      input = document.createElement("select");
      for (const value of ["draft", "published", "archived"]) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = {
          draft: "ड्राफ़्ट",
          published: "प्रकाशित",
          archived: "संग्रहीत",
        }[value];
        input.append(option);
      }
    } else {
      input = document.createElement("input");
      input.type = type;
    }
    input.id = caption.htmlFor;
    input.dataset.field = name;
    const value = getPath(record, name);
    input.value =
      value == null ? (type === "status" ? "draft" : "") : String(value);
    wrap.append(caption, input);
    root.append(wrap);
  }
  for (const [name, label, columns] of schema.lists || []) {
    const section = document.createElement("section");
    section.className = "repeatable-section";
    const title = document.createElement("h4");
    title.textContent = label;
    section.append(title);
    const rows = document.createElement("div");
    rows.dataset.list = name;
    const addRow = (item = {}, originalIndex = null) => {
      const row = document.createElement("div");
      row.className = "repeatable-row";
      row.dataset.originalIndex =
        originalIndex == null ? "" : String(originalIndex);
      const rowNumber = Number(rows.dataset.nextRowId || 0) + 1;
      rows.dataset.nextRowId = String(rowNumber);
      for (const [key, captionText, type = "text"] of columns) {
        const wrap = document.createElement("div");
        const caption = document.createElement("label");
        const input = document.createElement(
          type === "textarea" ? "textarea" : "input",
        );
        input.id = "field-" + name + "-" + rowNumber + "-" + key;
        caption.htmlFor = input.id;
        caption.textContent = captionText;
        if (type !== "textarea") input.type = type;
        input.dataset.key = key;
        input.value = item[key] == null ? "" : String(item[key]);
        wrap.append(caption, input);
        row.append(wrap);
      }
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "secondary";
      remove.textContent = "यह पंक्ति हटाएँ";
      remove.setAttribute(
        "aria-label",
        label + " की पंक्ति " + rowNumber + " हटाएँ",
      );
      remove.addEventListener("click", () => {
        rows.dataset.touched = "true";
        row.remove();
      });
      row.append(remove);
      rows.append(row);
    };
    (Array.isArray(record[name]) ? record[name] : []).forEach((item, index) =>
      addRow(item, index),
    );
    // Editing an existing repeatable row must mark the list as changed so its
    // values are collected and persisted when the record is saved.
    rows.addEventListener("input", () => {
      rows.dataset.touched = "true";
    });
    rows.addEventListener("change", () => {
      rows.dataset.touched = "true";
    });
    const add = document.createElement("button");
    add.type = "button";
    add.className = "secondary";
    add.textContent = "+ पंक्ति जोड़ें";
    add.addEventListener("click", () => {
      rows.dataset.touched = "true";
      addRow();
    });
    section.append(rows, add);
    root.append(section);
  }
  updateHeroPreview(record);
  const galleryMode = currentCollection() === "templeGallery";
  $("media-file").multiple = galleryMode;
  $("media-file").value = "";
  const mediaLabel = document.querySelector('label[for="media-file"]');
  mediaLabel.textContent = galleryMode
    ? "तस्वीरें चुनें (एक या कई)"
    : "तस्वीर अपलोड करें";
  $("gallery-upload-hint").hidden = !galleryMode;
  $("upload-media").textContent = galleryMode
    ? "तस्वीरें अपलोड करें और गैलरी में जोड़ें"
    : "तस्वीर अपलोड करें और URL जोड़ें";
}
function collectStructuredContent(base = {}) {
  const content = structuredClone(base);
  $("structured-fields")
    .querySelectorAll("[data-field]")
    .forEach((input) => {
      let value = input.value;
      if (input.type === "number" && value !== "") value = Number(value);
      // Apply every visible field, including deliberate clears, over the fallback record.
      setPath(content, input.dataset.field, value);
    });
  $("structured-fields")
    .querySelectorAll("[data-list]")
    .forEach((list) => {
      if (list.dataset.touched !== "true") return;
      const rows = [...list.querySelectorAll(".repeatable-row")];
      const existingItems = Array.isArray(content[list.dataset.list])
        ? content[list.dataset.list]
        : [];
      content[list.dataset.list] = rows.map((row) => {
        const originalIndex =
          row.dataset.originalIndex === ""
            ? -1
            : Number(row.dataset.originalIndex);
        const item =
          originalIndex >= 0
            ? structuredClone(existingItems[originalIndex] || {})
            : {};
        row.querySelectorAll("[data-key]").forEach((input) => {
          let value = input.value;
          if (input.type === "number" && value !== "") value = Number(value);
          if (value === "") delete item[input.dataset.key];
          else item[input.dataset.key] = value;
        });
        return item;
      });
    });
  return content;
}

function sortGalleryRecords(records) {
  return sortGalleryByDate(records);
}

function renderRecords(records) {
  const list = $("record-list");
  list.replaceChildren();
  const visibleRecords =
    currentCollection() === "templeGallery"
      ? sortGalleryRecords(records)
      : records;
  currentRecords = visibleRecords;
  if (!visibleRecords.length) {
    const empty = document.createElement("p");
    empty.textContent = "इस श्रेणी में अभी कोई रिकॉर्ड नहीं है।";
    list.append(empty);
    return;
  }
  visibleRecords.forEach((record) => {
    const select = document.createElement("button");
    select.type = "button";
    select.className = "record-item";
    select.textContent =
      (record.title ||
        record.tithi ||
        record.text ||
        record.date ||
        record.id) +
      " · " +
      record.id;
    select.addEventListener("click", () => {
      selectedRecord = record;
      draftRecordId = null;
      syncDeleteButton();
      $("record-json").value = JSON.stringify(record, null, 2);
      renderStructuredEditor(record);
      setStatus("रिकॉर्ड संपादन के लिए लोड हो गया।");
    });
    if (currentCollection() !== "templeGallery") {
      list.append(select);
      return;
    }

    const card = document.createElement("article");
    card.className = "gallery-admin-card";
    const imageUrl =
      typeof record.imageUrl === "string" &&
      /^https:\/\//i.test(record.imageUrl)
        ? record.imageUrl
        : record.fileName
          ? "./images/gallery/" + encodeURIComponent(record.fileName)
          : "";
    if (imageUrl) {
      const image = document.createElement("img");
      image.src = imageUrl;
      image.alt = record.imageAlt || record.title || "गैलरी तस्वीर";
      image.loading = "lazy";
      card.append(image);
    }
    const details = document.createElement("div");
    details.className = "gallery-admin-details";
    details.append(select);
    card.append(details);
    list.append(card);
  });
}

async function refreshRecords() {
  setStatus("रिकॉर्ड लोड हो रहे हैं…");
  try {
    const records = await invoke("getTempleAdminContent", {
      collection: currentCollection(),
    });
    currentRecords = records;
    renderRecords(records);
    setStatus(records.length + " रिकॉर्ड लोड हुए।");
    return true;
  } catch (error) {
    setStatus(error.message || "रिकॉर्ड लोड नहीं हो सके।", true);
    return false;
  }
}

async function unlockWorkspace(user) {
  const claims = await user.getIdTokenResult(true);
  if (!validateAdminClaims(claims)) {
    await signOut(auth);
    throw new Error("इस खाते को इस जिनालय के व्यवस्थापक की अनुमति नहीं है।");
  }
  loginPanel.hidden = true;
  workspace.hidden = false;
  await refreshRecords();
}

function describeAuthError(error) {
  if (error.code === "auth/popup-blocked") {
    return "ब्राउज़र ने Google लॉगिन पॉपअप रोका है। इस साइट के लिए पॉपअप अनुमति दें और दोबारा प्रयास करें।";
  }
  if (error.code === "auth/unauthorized-domain") {
    return "यह वेबसाइट Firebase Authentication के अधिकृत डोमेन में नहीं है। Firebase Console में इस डोमेन को जोड़ें।";
  }
  if (error.code === "auth/operation-not-allowed") {
    return "Firebase Console में Google sign-in provider सक्षम करें।";
  }
  if (error.code === "auth/account-exists-with-different-credential") {
    return "इस ईमेल पर दूसरा sign-in तरीका पहले से जुड़ा है। उसी provider से लॉगिन करें।";
  }
  return error.message || "लॉगिन असफल रहा।";
}

if (
  !config?.apiKey ||
  !config?.projectId ||
  config.projectId !== platform?.projectId
) {
  $("configuration-warning").hidden = false;
  $("login-form").querySelector("button").disabled = true;
  $("google-sign-in").disabled = true;
  setStatus(
    "प्रशासक लॉगिन सक्रिय करने के लिए Firebase Web App configuration आवश्यक है।",
    true,
  );
} else {
  const app = initializeApp(config);
  auth = getAuth(app);
  functions = getFunctions(app, platform.region);
  storage = getStorage(app);
  $("google-sign-in").addEventListener("click", async () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try {
      const credential = await signInWithPopup(auth, provider);
      if (credential.user.email?.toLowerCase() !== "arpit.j.jain@gmail.com") {
        await signOut(auth);
        throw new Error(
          "कृपया अधिकृत मंदिर प्रशासक Google खाते arpit.j.jain@gmail.com से लॉगिन करें।",
        );
      }
      await unlockWorkspace(credential.user);
    } catch (error) {
      setStatus(describeAuthError(error), true);
    }
  });
  $("login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const credential = await signInWithEmailAndPassword(
        auth,
        $("admin-email").value.trim(),
        $("admin-password").value,
      );
      await unlockWorkspace(credential.user);
    } catch (error) {
      setStatus(describeAuthError(error), true);
    }
  });
  $("sign-out").addEventListener("click", async () => {
    await signOut(auth);
    workspace.hidden = true;
    loginPanel.hidden = false;
    setStatus("लॉगआउट हो गया।");
  });
  $("refresh").addEventListener("click", refreshRecords);
  document.querySelectorAll("[data-content-module]").forEach((button) => {
    button.addEventListener("click", () => {
      activateContentModule(button.dataset.contentModule);
    });
  });

  $("new-record").addEventListener("click", () => {
    selectedRecord = null;
    draftRecordId = crypto.randomUUID().replaceAll("-", "");
    syncDeleteButton();
    $("record-json").value = JSON.stringify({ status: "draft" }, null, 2);
    renderStructuredEditor({ status: "draft" });
    $("advanced-editor").open = false;
    setStatus("नया रिकॉर्ड तैयार है। विवरण भरकर सुरक्षित करें।");
    $("structured-fields").querySelector("input, textarea, select")?.focus();
  });

  $("collection").addEventListener("change", () => {
    selectedRecord = null;
    syncDeleteButton();
    renderStructuredEditor({ status: "draft" });
    refreshRecords();
  });
  renderStructuredEditor({ status: "draft" });
  syncDeleteButton();
  $("structured-fields").addEventListener("input", () => {
    if (currentCollection() === "templeSiteSettings") {
      updateHeroPreview(collectStructuredContent(selectedRecord || {}));
    }
  });
  $("save-record").addEventListener("click", async () => {
    const button = $("save-record");
    if (button.disabled) return;
    setBusy(button, true, "सहेजा जा रहा है…");
    setStatus("रिकॉर्ड सर्वर पर सुरक्षित किया जा रहा है…");
    try {
      const id =
        selectedRecord?.id ||
        draftRecordId ||
        crypto.randomUUID().replaceAll("-", "");
      draftRecordId = id;
      let baseContent = selectedRecord || {};
      if ($("advanced-editor").open) {
        baseContent = parseAdvancedTempleContentJson($("record-json").value);
      }
      const content = collectStructuredContent(baseContent);
      const validationMessage = validateTempleContent(
        currentCollection(),
        content,
      );
      if (validationMessage) throw new Error(validationMessage);
      delete content.createdAt;
      delete content.updatedAt;
      await invoke("saveTempleContent", {
        collection: currentCollection(),
        id,
        content,
      });
      selectedRecord = { ...content, id };
      draftRecordId = null;
      syncDeleteButton();
      const refreshed = await refreshRecords();
      if (refreshed) setStatus("रिकॉर्ड सुरक्षित रूप से सहेज दिया गया।");
      else
        setStatus(
          "रिकॉर्ड सुरक्षित हो गया, लेकिन सूची रीफ़्रेश नहीं हो सकी। रीफ़्रेश करें।",
          true,
        );
    } catch (error) {
      const code = error.code ? " (" + error.code + ")" : "";
      const message =
        error.code === "functions/internal"
          ? "सर्वर पर रिकॉर्ड सहेजते समय त्रुटि हुई। रिकॉर्ड सुरक्षित नहीं हुआ। त्रुटि कोड INTERNAL।"
          : (error.message || "रिकॉर्ड सहेजा नहीं जा सका।") + code;
      setStatus(message, true);
      console.error("Temple content save failed", {
        code: error.code || "unknown",
        message: error.message || "No message",
        collection: currentCollection(),
        recordId: selectedRecord?.id || draftRecordId || "new-record",
      });
    } finally {
      setBusy(button, false, "ड्राफ़्ट / प्रकाशित रिकॉर्ड सहेजें");
    }
  });
  $("delete-record").addEventListener("click", async () => {
    const button = $("delete-record");
    if (button.disabled) return;
    const id = selectedRecord?.id;
    if (currentCollection() === "templeSiteSettings" && id === "public") {
      setStatus("वेबसाइट की सार्वजनिक सेटिंग हटाई नहीं जा सकती।", true);
      syncDeleteButton();
      return;
    }
    if (!canDeleteTempleRecord(selectedRecord, id)) {
      setStatus("हटाने के लिए सूची से मौजूदा रिकॉर्ड चुनें।", true);
      syncDeleteButton();
      return;
    }
    if (!window.confirm("क्या इस मौजूदा रिकॉर्ड को निष्क्रिय करना चाहते हैं?"))
      return;
    setBusy(button, true, "हटाया जा रहा है…");
    setStatus("रिकॉर्ड निष्क्रिय किया जा रहा है…");
    try {
      await invoke("deleteTempleContent", {
        collection: currentCollection(),
        id,
      });
      $("record-json").value = "";
      renderStructuredEditor({ status: "draft" });
      selectedRecord = null;
      draftRecordId = null;
      syncDeleteButton();
      await refreshRecords();
      setStatus("रिकॉर्ड संग्रह से निष्क्रिय कर दिया गया।");
    } catch (error) {
      setStatus(error.message || "रिकॉर्ड निष्क्रिय नहीं हो सका।", true);
    } finally {
      setBusy(button, false, "रिकॉर्ड हटाएँ");
      syncDeleteButton();
    }
  });
  $("cancel-upload").addEventListener("click", () => {
    if (activeUploadTask) activeUploadTask.cancel();
  });
  $("upload-media").addEventListener("click", async () => {
    let uploadStarted = false;
    let batchSavedCount = 0;
    let batchTotal = 0;
    try {
      const files = [...$("media-file").files];
      const file = files[0];
      if (activeUploadTask)
        throw new Error("एक तस्वीर पहले से अपलोड हो रही है।");
      if (!files.length) throw new Error("पहले एक या अधिक तस्वीरें चुनें।");
      const invalidFile = files.find(
        (item) =>
          !["image/jpeg", "image/png", "image/webp"].includes(item.type) ||
          item.size > 10 * 1024 * 1024,
      );
      if (invalidFile) {
        throw new Error(
          invalidFile.name +
            ": केवल JPG, PNG या WebP तस्वीर 10 MB से कम आकार में अपलोड करें।",
        );
      }
      if (currentCollection() === "templeGallery") {
        const metadata = collectStructuredContent(selectedRecord || {});
        const validationMessage = validateTempleContent("templeGallery", {
          ...metadata,
          fileName: "pending-upload.jpg",
          imageUrl: "https://pending-upload.invalid/image.jpg",
        });
        if (validationMessage) throw new Error(validationMessage);
        const uploadButton = $("upload-media");
        const saveButton = $("save-record");
        setBusy(uploadButton, true, "तस्वीरें जोड़ी जा रही हैं…");
        $("media-file").disabled = true;
        saveButton.disabled = true;
        uploadStarted = true;
        batchTotal = files.length;
        const statusValue = selectedRecord?.status || "published";
        updateUploadProgress(0, files.length + " तस्वीरें तैयार हैं…");
        for (let index = 0; index < files.length; index += 1) {
          const currentFile = files[index];
          const extension =
            currentFile.type === "image/jpeg"
              ? "jpg"
              : currentFile.type.split("/")[1];
          const fileRef = ref(
            storage,
            "temple-content/templeGallery/" +
              crypto.randomUUID() +
              "." +
              extension,
          );
          setUploadProcessing(
            "तस्वीर " +
              (index + 1) +
              " / " +
              files.length +
              " अपलोड हो रही है…",
          );
          const uploaded = await uploadWithProgress(
            fileRef,
            currentFile,
            "तस्वीर " + (index + 1) + " / " + files.length + " अपलोड हो रही है",
          );
          const imageUrl = await getDownloadURL(uploaded.ref);
          setUploadProcessing(
            "तस्वीर " +
              (index + 1) +
              " / " +
              files.length +
              " सुरक्षित की जा रही है…",
          );
          const content = {
            title: metadata.title.trim(),
            subtitle:
              typeof metadata.subtitle === "string"
                ? metadata.subtitle.trim()
                : "",
            date: metadata.date,
            fileName: currentFile.name,
            imageUrl,
            imageStoragePath: uploaded.ref.fullPath,
            status: statusValue,
          };
          const id = crypto.randomUUID().replaceAll("-", "");
          await invoke("saveTempleContent", {
            collection: "templeGallery",
            id,
            content,
          });
          batchSavedCount += 1;
          updateUploadProgress(
            Math.round((batchSavedCount / files.length) * 100),
            batchSavedCount +
              " / " +
              files.length +
              " तस्वीरें गैलरी में सुरक्षित हुईं",
          );
        }
        $("media-file").value = "";
        selectedRecord = null;
        draftRecordId = null;
        $("record-json").value = JSON.stringify(
          { status: "published" },
          null,
          2,
        );
        renderStructuredEditor({ status: "published" });
        syncDeleteButton();
        await refreshRecords();
        finishUploadProgress(
          batchSavedCount + " तस्वीरें सफलतापूर्वक गैलरी में जोड़ दी गईं।",
        );
        setStatus(
          batchSavedCount +
            " तस्वीरें समान शीर्षक, उपशीर्षक और तारीख के साथ गैलरी में प्रकाशित हुईं।",
        );
        return;
      }
      if (files.length > 1)
        throw new Error("एक साथ कई तस्वीरें केवल गैलरी में जोड़ी जा सकती हैं।");
      const category = currentCollection().replace(/[^a-zA-Z0-9_-]/g, "");
      const extension =
        file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
      const fileRef = ref(
        storage,
        "temple-content/" +
          category +
          "/" +
          crypto.randomUUID() +
          "." +
          extension,
      );
      const uploadButton = $("upload-media");
      const saveButton = $("save-record");
      setBusy(uploadButton, true, "तस्वीर अपलोड हो रही है…");
      $("media-file").disabled = true;
      saveButton.disabled = true;
      uploadStarted = true;
      updateUploadProgress(0, "अपलोड शुरू हो रहा है…");
      let uploaded;
      try {
        uploaded = await uploadWithProgress(fileRef, file);
        setUploadProcessing(
          "अपलोड पूरा हुआ। अब सर्वर से तस्वीर URL प्राप्त किया जा रहा है…",
        );
      } catch (uploadError) {
        const cancelled = uploadError.code === "storage/canceled";
        finishUploadProgress(
          cancelled
            ? "अपलोड रद्द कर दिया गया। आप फिर से कोशिश कर सकते हैं।"
            : "तस्वीर अपलोड नहीं हो सकी: " +
                (uploadError.message || "अज्ञात त्रुटि"),
          cancelled ? "cancelled" : "error",
        );
        throw uploadError;
      }
      const imageUrl = await getDownloadURL(uploaded.ref);
      let current = selectedRecord || {};
      if ($("advanced-editor").open) {
        current = parseAdvancedTempleContentJson($("record-json").value);
      }
      current = collectStructuredContent(current);
      if (currentCollection() === "templeSiteSettings") {
        current.site = current.site || {};
        current.site.heroImageUrl = imageUrl;
        current.site.heroImageStoragePath = uploaded.ref.fullPath;
        current.site.heroImageAlt = current.site.heroImageAlt || file.name;
      } else {
        current.imageUrl = imageUrl;
        current.imageStoragePath = uploaded.ref.fullPath;
        current.imageAlt = current.imageAlt || file.name;
      }
      $("record-json").value = JSON.stringify(current, null, 2);
      selectedRecord = current;
      // Keep the visible structured editor in sync; JSON is only an advanced fallback.
      renderStructuredEditor(current);
      finishUploadProgress(
        "तस्वीर अपलोड और प्रोसेस हो गई। URL रिकॉर्ड में जोड़ दिया गया है। अब रिकॉर्ड सहेजें।",
      );
      setStatus(
        "तस्वीर अपलोड हुई; URL रिकॉर्ड में जोड़ दिया गया है। रिकॉर्ड सहेजना न भूलें।",
      );
    } catch (error) {
      if (
        uploadStarted &&
        !["error", "cancelled"].includes($("upload-progress").dataset.state)
      ) {
        const cancelled = error.code === "storage/canceled";
        finishUploadProgress(
          cancelled
            ? "अपलोड रद्द कर दिया गया। आप फिर से कोशिश कर सकते हैं।"
            : "तस्वीर की प्रोसेसिंग पूरी नहीं हो सकी: " +
                (error.message || "अज्ञात त्रुटि"),
          cancelled ? "cancelled" : "error",
        );
      }
      const partialBatch =
        batchTotal > 0 && batchSavedCount > 0
          ? batchSavedCount +
            " / " +
            batchTotal +
            " तस्वीरें पहले ही सुरक्षित हो चुकी हैं। "
          : "";
      if (batchSavedCount > 0) {
        await refreshRecords();
        finishUploadProgress(
          partialBatch +
            "शेष अपलोड विफल रहा। सुरक्षित तस्वीरें सूची में दिखाई गई हैं।",
          "error",
        );
      }
      setStatus(
        partialBatch + (error.message || "तस्वीर अपलोड नहीं हो सकी।"),
        true,
      );
    } finally {
      $("media-file").disabled = false;
      $("save-record").disabled = false;
      setBusy(
        $("upload-media"),
        false,
        currentCollection() === "templeGallery"
          ? "तस्वीरें अपलोड करें और गैलरी में जोड़ें"
          : "तस्वीर अपलोड करें और URL जोड़ें",
      );
    }
  });
}
