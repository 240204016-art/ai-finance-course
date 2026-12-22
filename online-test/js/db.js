import { initializeApp, A, F } from "./firebase.js"; // Firebase SDK, жиналуы: npm run build:firebase

const C = window.CONFIG;
const real = !!C.firebase.apiKey;
const local = ["localhost", "127.0.0.1"].includes(location.hostname);
export const configured = real || local;
export const emulated = !real && local;

export let auth, db;
if (configured) {
  const app = initializeApp(real ? C.firebase : { apiKey: "demo", projectId: C.emulator.projectId });
  // getAuth емес: ол Google/Facebook кіруіне арналған артық терезе мен скриптті жүктейді
  auth = A.initializeAuth(app, { persistence: [A.indexedDBLocalPersistence, A.browserLocalPersistence, A.browserSessionPersistence] });
  auth.languageCode = "kk";
  db = F.getFirestore(app);
  if (emulated) {
    A.connectAuthEmulator(auth, `http://${location.hostname}:${C.emulator.authPort}`, { disableWarnings: true });
    F.connectFirestoreEmulator(db, location.hostname, C.emulator.firestorePort);
  }
}
export { A, F };

export const ref = (col, id) => F.doc(db, col, id);
export const pairId = (uid, testId) => `${uid}_${testId}`;

export function withTimeout(promise, ms = 15000) {
  let t;
  return Promise.race([promise, new Promise((_, no) => { t = setTimeout(() => no(Object.assign(new Error("timeout"), { code: "timeout" })), ms); })]).finally(() => clearTimeout(t));
}

// Әрдайым серверден оқиды. Жазба жоқ болса null.
export async function read(col, id) {
  const s = await withTimeout(F.getDocFromServer(ref(col, id)));
  return s.exists() ? s.data() : null;
}
// Рұқсат жоқ болса да null (мысалы, жабық тест немесе әлі ашылмаған кілт)
export const readIfAllowed = (col, id) => read(col, id).catch((e) => { if (e.code === "permission-denied") return null; throw e; });

export async function list(col, ...where) {
  const s = await withTimeout(F.getDocsFromServer(F.query(F.collection(db, col), ...where.map((w) => F.where(...w)))), 30000);
  return s.docs.map((d) => ({ _id: d.id, ...d.data() }));
}
