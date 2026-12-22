/* Экранға шығатын мәтіннің бәрі html`...` арқылы өтеді: кез келген мән автоматты түрде escape болады. */
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;", "`": "&#96;" };
export const esc = (s) => String(s ?? "").replace(/[&<>"'`]/g, (c) => MAP[c]);
const part = (v) => v instanceof Safe ? v.s : Array.isArray(v) ? v.map(part).join("") : v === false || v == null ? "" : esc(v);
export const html = (s, ...v) => new Safe(s.reduce((a, x, i) => a + x + (i < v.length ? part(v[i]) : ""), ""));

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const put = (el, content) => { el.innerHTML = String(content); return el; };

const P = {
  home: "M3 11l9-8 9 8M5 9.5V21h5v-6h4v6h5V9.5", book: "M4 5a2 2 0 012-2h14v16H6a2 2 0 00-2 2zM4 21a2 2 0 002 0h14",
  fix: "M4 12a8 8 0 0114-5.3L20 9M20 4v5h-5M20 12a8 8 0 01-14 5.3L4 15M4 20v-5h5", cup: "M7 4h10v6a5 5 0 01-10 0zM7 6H4a3 3 0 003 4M17 6h3a3 3 0 01-3 4M12 15v4M8 20h8",
  gear: "M4 6h10M18 6h2M4 12h2M10 12h10M4 18h10M18 18h2M16 4v4M8 10v4M16 16v4", desk: "M4 20V10M10 20V4M16 20v-7M21 20H3",
  out: "M14 4H5v16h9M10 12h11M17 8l4 4-4 4", menu: "M4 7h16M4 12h16M4 17h16", close: "M6 6l12 12M18 6L6 18",
  prev: "M15 5l-7 7 7 7", next: "M9 5l7 7-7 7", full: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 100 6 3 3 0 000-6z",
  clock: "M12 3a9 9 0 100 18 9 9 0 000-18zM12 7v5l3 2", check: "M5 12.5l4.5 4.5L19 7.5",
};
export const icon = (n) => new Safe(`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`);

export function toast(msg, kind = "") {
  const el = document.createElement("div");
  el.className = "toast " + kind;
  el.textContent = msg;
  $("#toasts").append(el);
  setTimeout(() => el.remove(), 4500);
}

export function confirmBox({ title, body, ok = "Иә", cancel = "Болдырмау", danger = false }) {
  return new Promise((resolve) => {
    const d = document.createElement("dialog");
    d.className = "dialog";
    put(d, html`<h2>${title}</h2><div class="dialog-body">${body}</div>
      <div class="row end"><button class="btn ghost" value="no">${cancel}</button>
      <button class="btn ${danger ? "danger" : "green"}" value="yes">${ok}</button></div>`);
    d.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) d.close(b.value); });
    d.addEventListener("close", () => { d.remove(); resolve(d.returnValue === "yes"); });
    document.body.append(d);
    d.showModal();
  });
}

// Батырманы жұмыс біткенше өшіріп тұрады, қатені хабарламамен көрсетеді
export async function busy(btn, fn) {
  if (btn.disabled) return;
  btn.disabled = true;
  btn.classList.add("busy");
  try { return await fn(); } catch (e) { console.error(e); toast(errText(e), "bad"); } finally { btn.disabled = false; btn.classList.remove("busy"); }
}

const ERR = {
  "auth/invalid-credential": "Логин немесе құпия сөз қате.", "auth/wrong-password": "Құпия сөз қате.", "auth/user-not-found": "Логин немесе құпия сөз қате.",
  "auth/invalid-email": "Email дұрыс жазылмаған.", "auth/email-already-in-use": "Бұл email бұрын тіркелген. Кіріп көріңіз.",
  "auth/weak-password": "Құпия сөз кемінде 6 таңба болсын.", "auth/too-many-requests": "Тым көп әрекет жасалды. Біраздан соң қайталаңыз.",
  "auth/network-request-failed": "Интернет байланысы жоқ.", "auth/user-disabled": "Бұл аккаунт өшірілген.", "auth/requires-recent-login": "Қауіпсіздік үшін қайта кіріңіз.",
  "permission-denied": "Бұл әрекетке рұқсат жоқ.", unavailable: "Серверге қосылу мүмкін болмады. Интернетті тексеріңіз.", timeout: "Сервер жауап бермеді. Интернетті тексеріңіз.",
};
export const errText = (e) => ERR[e?.code] || (e?.kk ? e.message : "Қате шықты. Қайталап көріңіз.");
export const fail = (message) => Object.assign(new Error(message), { kk: true });

// ---------- Телефон ----------
export function phoneDigits(v) { // нәтижесі: 77XXXXXXXXX немесе соның бастапқы бөлігі
  let d = String(v).replace(/\D/g, "");
  if (d.startsWith("8") || (d.startsWith("7") && (d.length > 10 || String(v).trim().startsWith("+")))) d = d.slice(1);
  if (d.startsWith("8") || d.length > 10) d = d.slice(1); // «+7 (8707...» деп жазып жіберсе
  return ("7" + d).slice(0, 11);
}
export const validPhone = (d) => /^77\d{9}$/.test(d);
export function phoneFormat(d) {
  const r = d.slice(1);
  if (!r) return "+7 (";
  return "+7 (" + r.slice(0, 3) + (r.length >= 3 ? ") " : "") + r.slice(3, 6) + (r.length > 6 ? "-" + r.slice(6, 8) : "") + (r.length > 8 ? "-" + r.slice(8, 10) : "");
}
export function phoneMask(input) {
  let last = "";
  input.addEventListener("blur", () => { if (phoneDigits(input.value).length < 2) input.value = ""; });
  input.addEventListener("input", (e) => {
    if (input.value === "+" || !input.value) return; // «+7» деп бастап теруге болады
    const atEnd = input.selectionStart === input.value.length;
    let before = input.value.slice(0, input.selectionStart).replace(/\D/g, "").length; // курсордың сол жағындағы сан саны
    let d = phoneDigits(input.value);
    if (e.inputType === "deleteContentBackward" && d === last && before > 1) { d = d.slice(0, before - 1) + d.slice(before); before--; } // жақша мен сызықшаны өшіргенде
    last = d;
    input.value = phoneFormat(d);
    let pos = 0;
    if (atEnd) pos = input.value.length; else while (before > 0 && pos < input.value.length) if (/\d/.test(input.value[pos++])) before--;
    input.setSelectionRange(pos, pos);
  });
}

// ---------- Пішімдеу ----------
export const two = (n) => String(n).padStart(2, "0");
export function clock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600);
  return (h ? h + ":" : "") + two(Math.floor((s % 3600) / 60)) + ":" + two(s % 60);
}
export function duration(ms) {
  if (ms == null) return "—";
  const s = Math.round(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return (h ? h + " сағ " : "") + m + " мин " + two(s % 60) + " сек";
}
export const dateText = (t) => { const d = new Date(t); return `${two(d.getDate())}.${two(d.getMonth() + 1)}.${d.getFullYear()} ${two(d.getHours())}:${two(d.getMinutes())}`; };
export const shortName = (n) => { const [a, b] = String(n).trim().split(/\s+/); return b ? `${a} ${b[0].toUpperCase()}.` : a; }; // «Арман Сейітов» → «Арман С.»
export const LETTERS = "ABCDEFGHIJKLMNOPQRST";
