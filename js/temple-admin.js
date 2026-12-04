import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-functions.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-storage.js";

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

function setStatus(message, isError = false) {
  status.textContent = message;
  status.dataset.state = isError ? "error" : "success";
}

function currentCollection() {
  return $("collection").value;
}

function validateAdminClaims(result) {
  return result?.claims?.templeAdmin === true &&
    result?.claims?.templeId === platform?.templeId;
}

async function invoke(name, data = {}) {
  const callable = httpsCallable(functions, name);
  const response = await callable(data);
  return response.data;
}

function renderRecords(records) {
  const list = $("record-list");
  list.replaceChildren();
  if (!records.length) {
    const empty = document.createElement("p");
    empty.textContent = "इस श्रेणी में अभी कोई रिकॉर्ड नहीं है।";
    list.append(empty);
    return;
  }
  for (const record of records) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "record-item";
    button.textContent = (record.title || record.tithi || record.text || record.date || record.id) + " · " + record.id;
    button.addEventListener("click", () => {
      selectedRecord = record;
      $("record-id").value = record.id;
      $("record-json").value = JSON.stringify(record, null, 2);
      setStatus("रिकॉर्ड संपादन के लिए लोड हो गया।");
    });
    list.append(button);
  }
}

async function refreshRecords() {
  setStatus("रिकॉर्ड लोड हो रहे हैं…");
  try {
    const records = await invoke("getTempleAdminContent", { collection: currentCollection() });
    renderRecords(records);
    setStatus(records.length + " रिकॉर्ड लोड हुए।");
  } catch (error) {
    setStatus(error.message || "रिकॉर्ड लोड नहीं हो सके।", true);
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

if (!config?.apiKey || !config?.projectId || config.projectId !== platform?.projectId) {
  $("configuration-warning").hidden = false;
  $("login-form").querySelector("button").disabled = true;
  $("google-sign-in").disabled = true;
  setStatus("प्रशासक लॉगिन सक्रिय करने के लिए Firebase Web App configuration आवश्यक है।", true);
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
        throw new Error("कृपया अधिकृत मंदिर प्रशासक Google खाते arpit.j.jain@gmail.com से लॉगिन करें।");
      }
      await unlockWorkspace(credential.user);
    } catch (error) {
      setStatus(describeAuthError(error), true);
    }
  });
  $("login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const credential = await signInWithEmailAndPassword(auth, $("admin-email").value.trim(), $("admin-password").value);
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
  $("collection").addEventListener("change", refreshRecords);
  $("save-record").addEventListener("click", async () => {
    try {
      const id = $("record-id").value.trim();
      if (!id) throw new Error("रिकॉर्ड ID आवश्यक है।");
      const content = JSON.parse($("record-json").value);
      delete content.createdAt;
      delete content.updatedAt;
      await invoke("saveTempleContent", { collection: currentCollection(), id, content });
      selectedRecord = null;
      await refreshRecords();
      setStatus("रिकॉर्ड सुरक्षित रूप से सहेज दिया गया।");
    } catch (error) {
      setStatus(error.message || "रिकॉर्ड सहेजा नहीं जा सका।", true);
    }
  });
  $("delete-record").addEventListener("click", async () => {
    try {
      const id = $("record-id").value.trim();
      if (!id) throw new Error("हटाने के लिए रिकॉर्ड चुनें।");
      if (!window.confirm("क्या इस रिकॉर्ड को हटाना चाहते हैं?")) return;
      await invoke("deleteTempleContent", { collection: currentCollection(), id });
      $("record-id").value = "";
      $("record-json").value = "";
      selectedRecord = null;
      await refreshRecords();
      setStatus("रिकॉर्ड संग्रह से निष्क्रिय कर दिया गया।");
    } catch (error) {
      setStatus(error.message || "रिकॉर्ड निष्क्रिय नहीं हो सका।", true);
    }
  });
  $("upload-media").addEventListener("click", async () => {
    try {
      const file = $("media-file").files[0];
      if (!file) throw new Error("पहले तस्वीर चुनें।");
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) {
        throw new Error("केवल JPG, PNG या WebP तस्वीर 10 MB से कम आकार में अपलोड करें।");
      }
      const category = currentCollection().replace(/[^a-zA-Z0-9_-]/g, "");
      const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
      const fileRef = ref(storage, "temple-content/" + category + "/" + crypto.randomUUID() + "." + extension);
      const uploaded = await uploadBytes(fileRef, file, { contentType: file.type });
      const imageUrl = await getDownloadURL(uploaded.ref);
      const current = $("record-json").value.trim() ? JSON.parse($("record-json").value) : {};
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
      setStatus("तस्वीर अपलोड हुई; URL रिकॉर्ड JSON में जोड़ दिया गया है। रिकॉर्ड सहेजना न भूलें।");
    } catch (error) {
      setStatus(error.message || "तस्वीर अपलोड नहीं हो सकी।", true);
    }
  });
}
