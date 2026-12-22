import { configured, emulated, auth, A, F, ref, read } from "./db.js";
import { $, $$, put, html, icon, confirmBox, errText } from "./util.js";
import * as sync from "./sync.js";
import { loginPage, registerPage, forgotPage, isRegistering } from "./auth.js";
import { fetchLesson, forget, homePage, lessonsPage, mistakesPage, ratingPage, settingsPage } from "./student.js";
import { slidesPage } from "./slides.js";
import { testPage, resultPage } from "./test.js";
import { adminPage } from "./admin.js";

const C = window.CONFIG, app = $("#app");
document.title = C.siteName;

export const S = { uid: null, user: null }; // кірген адам

const NAV = [
  ["home", "Басты бет", "home", homePage], ["lessons", "Сабақтар", "book", lessonsPage],
  ["mistakes", "Қатемен жұмыс", "fix", mistakesPage], ["rating", "Рейтинг", "cup", ratingPage],
  ["settings", "Баптаулар", "gear", settingsPage],
];
const OPEN = { login: loginPage, register: registerPage, forgot: forgotPage };
const PAGES = { ...Object.fromEntries(NAV.map((n) => [n[0], n[3]])), slides: slidesPage, test: testPage, result: resultPage, admin: adminPage };

let cleanup = null, first = true;

function layout() {
  const nav = S.user.role === "teacher" ? [["admin", "Мұғалім кабинеті", "desk"], ...NAV.filter((n) => n[0] !== "mistakes" && n[0] !== "home")] : NAV;
  put(app, html`
    <a class="skip" href="#main">Мазмұнға өту</a>
    <aside class="sidebar" id="menu">
      <div class="sb-top"><a class="brand" href="#/">${C.siteName}</a><button class="icon-btn only-mobile" data-menu aria-label="Мәзірді жабу">${icon("close")}</button></div>
      <nav aria-label="Негізгі мәзір">${nav.map(([id, name, ic]) => html`<a class="nav-item" data-nav="${id}" href="#/${id}">${icon(ic)}<span>${name}</span></a>`)}</nav>
      <button class="nav-item logout" data-logout>${icon("out")}<span>Шығу</span></button>
    </aside>
    <div class="backdrop" data-menu></div>
    <div class="main-col">
      <header class="topbar"><button class="icon-btn" data-menu aria-label="Мәзірді ашу" aria-controls="menu" aria-expanded="false">${icon("menu")}</button><a class="brand" href="#/">${C.siteName}</a></header>
      <div id="banner"></div>
      <main id="main" tabindex="-1"></main>
    </div>`);
  banner();
}
function banner() {
  const el = $("#banner");
  if (el) put(el, html`${S.user?.blocked && html`<div class="note bad">Аккаунтыңыз бұғатталған. Тест бастау және жіберу мүмкін емес. Мұғаліміңізге хабарласыңыз.</div>`}
    ${emulated && html`<div class="note warn">Сынақ режимі: Firebase Emulator. Деректер осы компьютерде ғана.</div>`}`);
}
const menu = (open) => { document.body.classList.toggle("menu-open", open); $(".topbar [data-menu]")?.setAttribute("aria-expanded", open); };

export async function logout() {
  if (sync.hasPending(S.uid) && !(await confirmBox({ title: "Жауабыңыз әлі жетпеді", body: "Қазір шықсаңыз, жауап осы браузерде сақталады, бірақ қайта кіргенше жіберілмейді.", ok: "Бәрібір шығу", danger: true }))) return;
  sync.stop();
  forgetLast();
  await A.signOut(auth);
}

document.addEventListener("click", (e) => {
  if (e.target.closest("[data-menu]")) menu(!document.body.classList.contains("menu-open"));
  else if (e.target.closest(".nav-item")) menu(false);
  if (e.target.closest("[data-logout]")) logout();
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") menu(false); });

export const go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };

async function route() {
  if (!ready) return;
  cleanup?.(); cleanup = null;
  document.body.classList.remove("in-test");
  const [name = "", ...args] = location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);

  if (!S.user) {
    const page = OPEN[name] || loginPage;
    const root = document.createElement("div");
    app.replaceChildren(root);
    return page(root);
  }
  const home = S.user.role === "teacher" ? "admin" : "home";
  const page = PAGES[name];
  if (!page || (name === "admin" && home !== "admin") || (name === "home" && home === "admin")) return location.replace("#/" + home);
  if (!$("#main")) layout();
  $$("[data-nav]").forEach((a) => { const on = a.dataset.nav === (["slides", "test", "result"].includes(name) ? "lessons" : name); a.classList.toggle("active", on); on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); });

  // Әр бет өз контейнерінде салынады: кеш жеткен жауап басқа бетті бүлдірмейді
  const root = document.createElement("div");
  root.className = "page";
  const shown = first && $("#main .page"); // бірінші ашылуда соңғы көрініс дерек келгенше тұрады
  first = false;
  put(root, shown ? "" : html`<div class="loading">Жүктелуде…</div>`);
  if (shown) root.innerHTML = shown.innerHTML;
  $("#main").replaceChildren(root);
  scrollTo(0, 0);
  const view = { root, alive: () => root.isConnected, go: (h) => { if (root.isConnected) go(h); }, onLeave: (fn) => { if (root.isConnected) { const old = cleanup; cleanup = () => { old?.(); fn(); }; } else fn(); } };
  try {
    await page(view, ...args);
    if (["home", "lessons"].includes(name) && view.alive()) keep({ [name]: root.innerHTML });
  } catch (e) {
    console.error(e);
    put(root, html`<div class="card center"><h2>Бет ашылмады</h2><p>${errText(e)}</p><button class="btn primary" data-retry>Қайталау</button></div>`);
    $("[data-retry]", root)?.addEventListener("click", route);
  }
}

// Соңғы көрініс көшірмесі: сайт қайта ашылғанда серверді күтпей бірден көрінеді, артынан жаңарады.
// Рұқсатты бұл көшірме бермейді, оны firestore.rules тексереді. «Мені есте сақта» өшірулі болса, браузер жабылғанда өшеді.
const LAST = "ot-last";
const stores = () => { try { return [localStorage, sessionStorage]; } catch { return []; } };
export const remember = (long) => { forgetLast(); try { sessionStorage.setItem("ot-short", long ? "" : "1"); } catch { /* бос */ } };
const forgetLast = () => { for (const s of stores()) try { s.removeItem(LAST); } catch { /* бос */ } };
const last = () => { for (const s of stores()) try { const v = JSON.parse(s.getItem(LAST)); if (v?.uid && v.user) return v; } catch { /* бос */ } return null; };
const keep = (x) => { try { const s = sessionStorage.getItem("ot-short") ? sessionStorage : localStorage, old = last(); s.setItem(LAST, JSON.stringify({ ...(old?.uid === S.uid ? old : {}), uid: S.uid, user: S.user, ...x })); } catch { /* бос */ } };

let ready = false; // Firebase кірген адамды растады ма
function preview() {
  const p = last(), name = location.hash.replace(/^#\/?/, "") || "home";
  if (!p) return;
  S.uid = p.uid; S.user = p.user;
  layout();
  $("#main").innerHTML = `<div class="page">${p[name] || '<div class="loading">Жүктелуде…</div>'}</div>`;
}

let offUser = null;
export async function enter(fbUser) { // кіргеннен кейін профильді оқып, сайтты ашады
  offUser?.(); offUser = null;
  ready = true;
  const p = last(), same = p && p.uid === fbUser?.uid;
  if (!same) { first = false; app.replaceChildren(); }
  S.uid = fbUser?.uid || null; S.user = same ? p.user : null;
  document.body.classList.remove("menu-open");
  if (!fbUser) { sync.stop(); forget(); forgetLast(); app.replaceChildren(); return OPEN[location.hash.slice(2)] ? route() : location.replace("#/login"); }
  C.lessons.forEach((l) => fetchLesson(S.uid, l.id).catch(() => {})); // профильмен қатар жүктеледі
  if (!S.user) try { S.user = await read("users", S.uid); } catch (e) {
    put(app, html`<div class="boot"><p>${errText(e)}</p><button class="btn primary" id="again">Қайталау</button></div>`);
    $("#again").onclick = () => enter(fbUser);
    return;
  }
  if (!same) app.replaceChildren();
  if (!S.user) return registerPage(app, fbUser); // тіркелу жарты жолда үзілген: деректерін толықтырады
  offUser = F.onSnapshot(ref("users", S.uid), (s) => {
    if (!s.exists()) return;
    const role = S.user.role;
    S.user = s.data({ serverTimestamps: "estimate" });
    keep();
    banner();
    if (role !== S.user.role) { app.replaceChildren(); route(); }
  }, () => {});
  if (OPEN[location.hash.slice(2)] || !location.hash) location.replace("#/"); // әрі қарай hashchange ашады
  else route();
  sync.start(S.uid);
}

addEventListener("hashchange", route);
if (!configured) put(app, html`<div class="boot"><div class="card"><h1>${C.siteName}</h1><p>Firebase әлі бапталмаған. <b>config.js</b> файлына Firebase мәндерін жазыңыз.</p></div></div>`);
else { preview(); A.onAuthStateChanged(auth, (u) => { if (!isRegistering()) enter(u); }); }
