/* Жауаптарды браузерде сақтау және серверге жеткізу.
   localStorage жазбасы: ot:<uid>:<testId> = { startedAt, offset, test, answers, cur, pending } */
import { F, ref, read, readIfAllowed, pairId, withTimeout } from "./db.js";

const K = (uid, id) => `ot:${uid}:${id}`;
const jobs = new Map();   // key → { status: sending | failed | delivered | discarded, reason }
const writes = new Map(); // key → аяқталмаған setDoc (екі рет жібермеу үшін)
const listeners = new Set();

const memory = new Map(); // браузер жады толы не жабық болса, жауап кемінде бет ашық тұрғанда жоғалмайды

export function load(uid, id) { if (memory.has(K(uid, id))) return structuredClone(memory.get(K(uid, id))); try { return JSON.parse(localStorage.getItem(K(uid, id))); } catch { return null; } }
export function save(uid, id, rec) { try { localStorage.setItem(K(uid, id), JSON.stringify(rec)); memory.delete(K(uid, id)); return true; } catch { memory.set(K(uid, id), structuredClone(rec)); return false; } }
export function drop(uid, id) { memory.delete(K(uid, id)); try { localStorage.removeItem(K(uid, id)); } catch { /* бос */ } }
// Оқып, өзгертіп, қайта жазады: екі қойындыда ашылса да бір-бірінің жауабын өшірмейді
export function patch(uid, id, fn) { const r = load(uid, id); if (!r) return false; fn(r); return save(uid, id, r); }

export function records(uid) {
  const p = K(uid, "");
  try { return [...new Set([...Object.keys(localStorage), ...memory.keys()])].filter((k) => k.startsWith(p)).map((k) => ({ id: k.slice(p.length), rec: load(uid, k.slice(p.length)) })).filter((x) => x.rec); } catch { return []; }
}
export const hasPending = (uid) => records(uid).some((x) => x.rec.pending);
export const status = (uid, id) => jobs.get(K(uid, id));
export function onStatus(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function set(uid, id, s) { jobs.set(K(uid, id), s); listeners.forEach((fn) => fn(id, s)); }

export function submit(uid, id) {
  patch(uid, id, (r) => { r.pending = true; });
  return send(uid, id);
}

export async function send(uid, id) {
  const k = K(uid, id), rec = load(uid, id);
  if (!rec?.pending || jobs.get(k)?.status === "sending") return;
  set(uid, id, { status: "sending" });
  try {
    const rid = pairId(uid, id);
    const at = await read("attempts", rid);
    // Мұғалім қайта тапсыруға рұқсат берген: ескі жауап жаңа талпынысқа түспеуі керек
    if (!at || at.startedAt.toMillis() !== rec.startedAt) { drop(uid, id); return set(uid, id, { status: "discarded" }); }
    if (!(await read("results", rid))) {
      if (!writes.has(k)) {
        const w = F.setDoc(ref("results", rid), { uid, testId: id, answers: rec.answers, submittedAt: F.serverTimestamp() });
        writes.set(k, w);
        w.catch(() => {}).finally(() => writes.delete(k));
      }
      await withTimeout(writes.get(k));
    }
    drop(uid, id);
    set(uid, id, { status: "delivered" });
  } catch (e) {
    console.warn("Жіберілмеді:", e.code || e.message);
    set(uid, id, { status: "failed", reason: e.code === "permission-denied" ? "denied" : "offline" });
  }
}

export const deadline = (rec) => rec.startedAt + rec.test.minutes * 60000;

// Кірген сәттен бастап жіберілмеген жауаптарды қайта-қайта жеткізеді
let timer, current, activeTest = null;
export const setActive = (id) => { activeTest = id; };
const flush = () => { if (current) for (const { id, rec } of records(current)) if (rec.pending) send(current, id); };
export async function start(uid) {
  stop();
  current = uid;
  addEventListener("online", flush);
  timer = setInterval(flush, 8000);
  flush();
  // Уақыты бітіп, бет жабық қалған тестті өзі жібереді
  for (const { id, rec } of records(uid)) {
    if (rec.pending || id === activeTest) continue;
    const t = await readIfAllowed("tests", id).catch(() => null);
    if (t) patch(uid, id, (r) => { r.test.minutes = t.minutes; });
    const now = Date.now() + (await serverOffset(rec.offset));
    const r = load(uid, id);
    if (r && !r.pending && id !== activeTest && current === uid && now >= deadline(r)) submit(uid, id);
  }
}
export function stop() { current = null; clearInterval(timer); removeEventListener("online", flush); }

// Телефон сағаты қате болса да таймер дұрыс жүруі үшін сервер сағатымен айырма
export async function serverOffset(fallback = 0) {
  try {
    const t0 = Date.now();
    const r = await withTimeout(fetch("index.html?t=" + t0, { method: "HEAD", cache: "no-store" }), 5000);
    const d = Date.parse(r.headers.get("date"));
    return Number.isFinite(d) ? d + 500 - (t0 + Date.now()) / 2 : fallback;
  } catch { return fallback; }
}
