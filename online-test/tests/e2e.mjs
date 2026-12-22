// Толық жол: Firebase Emulator + Playwright. Қолдану: npm run test:e2e (playwright бөлек орнатылады)
// private/ulgi-1.json керек: дұрыс жауаптар репозиторийде сақталмайды.
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { readFileSync, mkdirSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");

const ROOT = new URL("..", import.meta.url).pathname, OUT = process.env.SHOTS || join(ROOT, "private/shots");
mkdirSync(OUT, { recursive: true });
const FILE = JSON.parse(readFileSync(join(ROOT, "private/ulgi-1.json"), "utf8")), KEY = Object.fromEntries(FILE.questions.map((q) => [q.text, q]));
const ID = FILE.id, PROJECT = "demo-online-test", FS = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents/`;
const owner = { headers: { Authorization: "Bearer owner", "Content-Type": "application/json" } };
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp" };
const server = createServer((q, r) => {
  const p = normalize(decodeURIComponent(q.url.split("?")[0]));
  try {
    let b = readFileSync(join(ROOT, p === "/" ? "index.html" : p));
    if (p === "/config.js") b = String(b).replace(/apiKey: ".*?"/, 'apiKey: ""'); // нақты Firebase-ке тимеу үшін
    r.writeHead(200, { "Content-Type": MIME[p === "/" ? ".html" : extname(p)] || "application/octet-stream" }); r.end(b);
  } catch { r.writeHead(404); r.end(); }
}).listen(5599);
const URL0 = "http://127.0.0.1:5599/";

const browser = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: "127.0.0.1,localhost" } : undefined });
const errors = [];
async function ctx(w, h) {
  const c = await browser.newContext({ viewport: { width: w, height: h }, acceptDownloads: true, hasTouch: w < 500 });
  c.setDefaultTimeout(7000);
  const p = await c.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  return p;
}
const ok = (m) => console.log("  ✓", m);
const see = (p, t) => p.getByText(t).first().waitFor();
async function shot(p, name) {
  await p.waitForTimeout(250);
  const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(over <= 0, `${name}: көлденең сырғу бар (${over}px)`);
  const small = await p.evaluate(() => [...document.querySelectorAll("button, .btn, select, .nav-item")].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 43.5).map((b) => b.outerHTML.slice(0, 80)));
  assert.deepEqual(small, [], `${name}: 44px-тен аласа батырма`);
  await p.screenshot({ path: join(OUT, name + ".png"), fullPage: true });
}
async function register(p, name, phone, email, group) {
  await p.goto(URL0 + "#/register");
  await p.fill("[name=name]", name); await p.locator("[name=phone]").pressSequentially(phone); await p.fill("[name=email]", email);
  await p.fill("[name=group]", group); await p.fill("[name=pass]", "secret1"); await p.check("[name=agree]");
  await p.click("[type=submit]");
}
const login = async (p, who) => { await p.fill("[name=login]", who); await p.fill("[name=pass]", "secret1"); await p.click("[type=submit]"); };
const confirm = (p) => p.locator("dialog button[value=yes]").click();
const slides = async (p) => { await p.goto(URL0 + "#/slides/" + ID); await see(p, "1 / 3"); await p.keyboard.press("ArrowRight"); await see(p, "2 / 3"); await p.click("#next"); await see(p, "3 / 3"); };

// Экрандағы сұраққа жауап береді: full | half | bad
async function answer(p, how = "full") {
  const q = KEY[(await p.locator("#qf .q-text").textContent()).trim()];
  assert.ok(q);
  if (q.type === "match") {
    for (const l of q.left) await p.selectOption(`select[name="${l.id}"]`, how === "bad" ? q.right.find((r) => r.id !== q.correct[l.id]).id : q.correct[l.id]);
  } else {
    const pick = how === "bad" ? [q.options.find((o) => !q.correct.includes(o.id)).id] : how === "half" ? q.correct.slice(0, Math.max(1, q.correct.length - 1)) : q.correct;
    for (const id of pick) await p.locator(`#qf label.opt:has(input[value="${id}"])`).click();
  }
  return q;
}
const order = async (p) => { const o = []; for (let i = 0; i < 8; i++) { await p.locator(`#grid button[data-i="${i}"]`).click(); o.push(KEY[(await p.locator("#qf .q-text").textContent()).trim()].id); } return o; };
const uidOf = async (email) => (await (await fetch(FS.replace(/documents\/$/, "documents:runQuery"), { method: "POST", ...owner, body: JSON.stringify({ structuredQuery: { from: [{ collectionId: "users" }], where: { fieldFilter: { field: { fieldPath: "email" }, op: "EQUAL", value: { stringValue: email } } } } }) })).json())[0].document.name.split("/").pop();
const patch = (path, field, value) => fetch(`${FS}${path}?updateMask.fieldPaths=${field}`, { method: "PATCH", ...owner, body: JSON.stringify({ fields: { [field]: value } }) }).then((r) => assert.ok(r.ok));

let code = 0;
try {
  console.log("Мұғалім");
  const T = await ctx(1280, 800);
  await register(T, "Гүлнар Мұғалім", "7010000009", "ustaz@t.kz", "—"); await see(T, "Сәлем, Гүлнар!");
  await patch("users/" + (await uidOf("ustaz@t.kz")), "role", { stringValue: "teacher" });
  await see(T, "Мұғалім кабинеті"); ok("консольден role=teacher болғанда кабинет ашылды");
  await T.setInputFiles("#file", { name: "x.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ ...FILE, questions: [{ ...FILE.questions[0], correct: [] }] })) });
  await see(T, "1-сұрақ: дұрыс жауабы белгіленбеген."); ok("кілті жоқ файл қабылданбады");
  await T.setInputFiles("#file", join(ROOT, "private/ulgi-1.json")); await see(T, "Ең жоғары балл: 13");
  const stored = await (await fetch(FS + "tests/" + ID, owner)).text();
  assert.ok(!stored.includes("correct") && !stored.includes("answers")); ok("tests жазбасында дұрыс жауап жоқ");

  console.log("Оқушы, телефон 390px");
  const A = await ctx(390, 844);
  await A.goto(URL0); await see(A, "Мені есте сақта"); await shot(A, "m-login");
  await A.goto(URL0 + "#/register"); await shot(A, "m-register");
  const ph = A.locator("[name=phone]"); await ph.pressSequentially("7012345678"); assert.equal(await ph.inputValue(), "+7 (701) 234-56-78");
  for (const v of ["+77012345678", "87012345678", "77012345678"]) { await ph.fill(""); await ph.pressSequentially(v); assert.equal(await ph.inputValue(), "+7 (701) 234-56-78", v); }
  await ph.press("Backspace"); await ph.press("Backspace"); await ph.press("Backspace"); assert.equal(await ph.inputValue(), "+7 (701) 234-5"); // сызықшадан өтіп өшіреді
  await ph.evaluate((i) => i.setSelectionRange(5, 5)); await ph.press("Backspace"); assert.equal(await ph.inputValue(), "+7 (012) 345"); await ph.fill(""); ok("телефон маскасы: теру, өшіру, ортасынан түзету");
  await register(A, "Арман Сейітов", "87010000001", "arman@t.kz", "9А"); await see(A, "Сәлем, Арман!"); ok("тіркелді");
  await shot(A, "m-home");
  const X = await ctx(390, 844);
  await register(X, "Басқа Адам", "7010000001", "x@t.kz", "9А"); await see(X, "Бұл телефон нөмірі бұрын тіркелген."); ok("бір нөмір екі рет тіркелмеді");
  await A.goto(URL0 + "#/lessons"); await see(A, "Алдымен презентацияны соңына дейін көріңіз"); await shot(A, "m-lessons");
  await A.goto(URL0 + "#/slides/" + ID); await see(A, "1 / 3"); assert.ok(await A.locator("#toTest[aria-disabled]").count()); await shot(A, "m-slides");
  await A.evaluate(() => { const s = document.querySelector("#stage"), ev = (t, x) => s.dispatchEvent(new TouchEvent(t, { bubbles: true, [t === "touchend" ? "changedTouches" : "touches"]: [new Touch({ identifier: 1, target: s, clientX: x, clientY: 100 })] })); ev("touchstart", 300); ev("touchend", 100); });
  await see(A, "2 / 3"); await A.click("#full"); assert.ok(await A.locator(".viewer.fs").count()); await A.click("#next"); await see(A, "3 / 3"); await A.click("#full");
  assert.ok(!(await A.locator("#toTest[aria-disabled]").count())); ok("сырғыту, толық экран, соңғы слайдта «Тестке өту» ашылды");
  await A.click("#toTest"); await see(A, "Тест жабық"); ok("ашылмаған тест басталмайды");
  await T.locator("label.switch", { hasText: "Тест ашық" }).click(); await see(T, "Сақталды");
  await A.reload(); await see(A, "Бір рет қана тапсырылады"); await shot(A, "m-intro"); await A.click("#begin"); await A.locator("#timer").waitFor();
  assert.match(await A.locator("#timer").textContent(), /^(40:00|39:5\d)$/);
  const orderA = await order(A), at4 = orderA.indexOf("q4"), at5 = orderA.indexOf("q5"); assert.equal(Math.abs(at4 - at5), 1); ok("тест басталды, контекстік сұрақтар қатар: " + orderA);
  // q6 жартылай, q1 қате, q2 жауапсыз, қалғаны дұрыс → 0 + 0 + 1 + 1 + 1 + 1 + 2 + 4 = 10
  for (let i = 0; i < 8; i++) { await A.locator(`#grid button[data-i="${i}"]`).click(); if (orderA[i] === "q2") continue; await answer(A, orderA[i] === "q6" ? "half" : orderA[i] === "q1" ? "bad" : "full"); if (["q3", "q4", "q6", "q8"].includes(orderA[i])) await shot(A, "m-test-" + orderA[i]); }
  const before = await A.locator("#timer").textContent(); await A.waitForTimeout(1500); await A.reload(); await A.locator("#timer").waitFor();
  assert.ok((await A.locator("#timer").textContent()) < before); assert.equal(await A.locator("#grid .done").count(), 7); assert.deepEqual(await order(A), orderA); ok("бет жаңарды: 7 жауап, рет сақталды, таймер тоқтамады");
  await A.goto(URL0 + "#/slides/" + ID); await see(A, "Презентация уақытша жабық"); await A.goto(URL0 + "#/home"); await A.getByText("Жалғастыру").click(); await A.locator("#timer").waitFor(); ok("тест кезінде презентация жабық, «Жалғастыру» жұмыс істейді");
  await T.reload(); await T.fill("[name=m]", "4"); await T.locator("[data-min] button").click(); await A.locator("#timer.low").waitFor(); await T.fill("[name=m]", "40"); await T.locator("[data-min] button").click(); await A.locator("#timer:not(.low)").waitFor(); ok("мұғалім уақытты өзгертті: таймер бірден жаңарды, соңғы 5 минутта қызарды");
  await A.click("#finish"); await see(A, "Жауапсыз сұрақ: 1"); await A.waitForTimeout(200); await A.screenshot({ path: join(OUT, "m-confirm.png") });

  console.log("Интернет үзілуі");
  await A.context().setOffline(true); await confirm(A); await A.locator(".status.bad", { hasText: "Әлі жетпеді" }).waitFor({ timeout: 25000 }); await shot(A, "m-offline"); ok("желі жоқта «Әлі жетпеді»");
  await A.context().setOffline(false); await see(A, "Мұғалімге жетті"); await A.locator(".summary").waitFor(); ok("желі қосылғанда өзі жетті");
  assert.match(await A.locator(".summary").innerText(), /10\s*\/13[\s\S]*77%/); ok("нәтиже 10/13, 77%"); await shot(A, "m-result");
  await A.goto(URL0 + "#/lessons"); await see(A, "Тапсырылды · 10/13");

  console.log("Қатемен жұмыс");
  await A.goto(URL0 + "#/mistakes"); await A.locator("#qf").waitFor(); assert.match(await A.locator(".page").innerText(), /Қалған сұрақ: 3/);
  await answer(A, "bad"); await A.click("#check"); await see(A, "Әзірге толық дұрыс емес"); await shot(A, "m-mistake"); await A.click("#skip");
  for (let i = 0; i < 3; i++) { await answer(A); await A.click("#check"); await see(A, "Дұрыс! Сұрақ тізімнен шықты."); await A.click("#skip"); }
  await see(A, "Қате қалған жоқ"); await A.waitForTimeout(400); await A.reload(); await see(A, "Қате қалған жоқ"); ok("дұрыс шешілген сұрақтар тізімнен шықты");

  console.log("Екінші оқушы: басқа рет, XSS, уақыт бітуі, кеш жіберу, showNow");
  const B = await ctx(1280, 800), evil = '<img src=x onerror=window.PWN=1> Тек';
  await register(B, evil, "7010000002", "bota@t.kz", "9 a"); await see(B, "Сәлем");
  await T.locator("label.switch", { hasText: "бірден көрсету" }).click(); await T.waitForTimeout(400);
  await slides(B); await shot(B, "d-slides"); await B.click("#toTest"); await B.click("#begin"); await B.locator("#timer").waitFor(); assert.notDeepEqual(await order(B), orderA); ok("екінші оқушыда сұрақ реті басқа");
  await answer(B); await shot(B, "d-test"); await B.goto("about:blank");
  const ub = await uidOf("bota@t.kz"); await patch(`attempts/${ub}_${ID}`, "startedAt", { timestampValue: new Date(Date.now() - 60 * 60000).toISOString() });
  const B2 = await ctx(390, 844); await B2.goto(URL0); await login(B2, "bota@t.kz"); await see(B2, "Сәлем"); await B2.goto(URL0 + "#/test/" + ID); await see(B2, "Уақыт бітті"); await B2.close(); ok("басқа құрылғы жауаптарды бос күйінде өздігінен жібермеді");
  const at = (await (await fetch(`${FS}attempts/${ub}_${ID}`, owner)).json()).fields.startedAt.timestampValue;
  await B.route("**/js/app.js", (r) => r.abort()); await B.goto(URL0); await B.evaluate(([k, ms]) => { const r = JSON.parse(localStorage[k]); r.startedAt = ms; localStorage[k] = JSON.stringify(r); }, [`ot:${ub}:${ID}`, Date.parse(at)]); await B.unroute("**/js/app.js");
  await B.goto(URL0 + "#/home"); await B.reload(); await see(B, "Сәлем"); await B.waitForTimeout(1500); await B.goto(URL0 + "#/result/" + ID); await see(B, "Нәтиже әзірге жабық"); ok("жабық бетте уақыты біткен тест сайт ашылғанда өзі кетті; showNow өшірулі: балл жасырын");
  // Үшінші: бет ашық тұрғанда уақыт бітеді → өзі жіберіледі, кеш емес
  const D = await ctx(390, 844);
  await register(D, "Дана Омар", "7010000003", "dana@t.kz", "10Б"); await see(D, "Сәлем"); await slides(D); await D.click("#toTest"); await D.click("#begin"); await D.locator("#timer").waitFor(); await answer(D);
  await D.evaluate(() => { const n = Date.now; Date.now = () => n() + 40 * 60000 - 3000; }); await see(D, "Мұғалімге жетті"); ok("уақыт біткенде өзі жіберілді");

  console.log("Кабинет");
  const E = await ctx(390, 844); await register(E, "Ерлан Қасым", "7010000004", "erlan@t.kz", "10Б"); await see(E, "Сәлем");
  await T.goto(URL0 + "#/admin/results/" + ID); await see(T, "Оқушы саны"); assert.equal(await T.locator("#tbl tbody tr").count(), 3);
  assert.equal(await T.evaluate(() => window.PWN), undefined); assert.equal(await T.locator("#tbl tr", { hasText: "onerror" }).locator(".t-red").textContent(), "кеш"); assert.ok(!/\b0\/13/.test(await T.locator("#tbl tr", { hasText: "onerror" }).innerText()), "сақталған жауап жоғалды"); assert.equal(await T.locator("#tbl .t-red").count(), 1); ok("3 нәтиже, тек кешіккені «кеш», HTML іске қосылмады");
  await shot(T, "d-results"); assert.ok(await T.evaluate(() => { const t = document.querySelector("#tbl"); return t.scrollWidth <= t.clientWidth + 1; }), "кесте 1280px-ке сыймайды");
  assert.equal(await T.locator("#fg option").count(), 3); await T.selectOption("#fg", { label: "10Б" }); assert.equal(await T.locator("#tbl tbody tr").count(), 1); await T.selectOption("#fg", ""); await T.fill("#fs", "арман"); assert.equal(await T.locator("#tbl tbody tr").count(), 1); await T.fill("#fs", ""); ok("сынып сүзгісі мен іздеу");
  const [dl] = await Promise.all([T.waitForEvent("download"), T.click("#xlsx")]); await dl.saveAs(join(OUT, "natizhe.xlsx")); ok("Excel жүктелді");
  await T.getByText("Арман Сейітов").click(); await see(T, "10/13"); await shot(T, "d-answer");
  await T.goto(URL0 + "#/admin/stats/" + ID); await see(T, "Тапсырғаны: 3"); await shot(T, "d-stats");
  await T.goto(URL0 + "#/admin/missing/" + ID); await see(T, "Ерлан Қасым"); assert.equal(await T.locator("#tbl tbody tr").count(), 1); ok("тапсырмағандар: 1");
  await A.goto(URL0 + "#/rating"); await see(A, "Рейтинг әлі жарияланбаған");
  await T.goto(URL0 + "#/admin/results/" + ID); await T.click("#pub"); await confirm(T); await see(T, "Рейтингті жаңарту"); await A.reload(); await see(A, "Арман С."); assert.ok(!(await A.locator("main").innerText()).includes("Сейітов")); await shot(A, "m-rating"); ok("рейтинг жарияланды, тегі жасырын");
  await T.locator("#tbl tr", { hasText: "Арман" }).locator("[data-again]").click(); await confirm(T); await see(T, "қайта тапсыра алады");
  await A.reload(); await see(A, "Дана О."); assert.ok(!(await A.locator("main").innerText()).includes("Арман С.")); await A.goto(URL0 + "#/test/" + ID); await A.click("#begin"); await A.locator("#timer").waitFor(); assert.equal(await A.locator("#grid .done").count(), 0); ok("қайта тапсыру: ескі нәтиже өшті, жаңа талпыныс таза");
  await T.goto(URL0 + "#/admin/students"); await T.locator("#tbl tr", { hasText: "Арман" }).locator("[data-block]").click(); await confirm(T); await see(A, "Аккаунтыңыз бұғатталған"); await shot(T, "d-students");
  await A.click("#finish"); await confirm(A); await see(A, "Сервер жауапты қабылдамады"); await T.locator("#tbl tr", { hasText: "Арман" }).locator("[data-block]").click(); await A.locator(".status.ok").waitFor({ timeout: 20000 }); ok("бұғатталған оқушы жібере алмады, бұғаттан шыққанда жауабы жетті");
  await T.locator("#tbl tr", { hasText: "Арман" }).locator("[data-reset]").click(); await confirm(T); await see(T, "Сілтеме жіберілді");
  const codes = await (await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/oobCodes`)).json(); assert.ok(codes.oobCodes.some((c) => c.email === "arman@t.kz" && c.requestType === "PASSWORD_RESET")); ok("құпия сөз сілтемесі кетті");
  await T.goto(URL0 + "#/admin/tests"); await see(T, "Тест файлын жүктеу"); await T.getByText("Сұрақтар мен кілтті көру").click(); await see(T, "№8"); await shot(T, "d-tests");
  await T.setViewportSize({ width: 390, height: 844 }); await T.goto(URL0 + "#/admin/results/" + ID); await see(T, "Оқушы саны"); await shot(T, "m-results");

  console.log("Профиль, кіру");
  await A.goto(URL0 + "#/settings"); await A.locator("[data-theme-set=dark]").click(); await shot(A, "m-settings-dark"); await A.goto(URL0 + "#/result/" + ID); await A.waitForTimeout(800); await shot(A, "m-result-dark");
  await A.goto(URL0 + "#/settings"); await A.fill("[name=old]", "secret1"); await A.fill("#pw [name=pass]", "secret1"); await A.locator("#pw [type=submit]").click(); await see(A, "Құпия сөз ауысты");
  await A.locator(".topbar [data-menu]").click(); await A.waitForTimeout(300); await A.screenshot({ path: join(OUT, "m-menu.png") }); await A.locator(".sidebar [data-logout]").click(); await see(A, "Мені есте сақта");
  assert.ok(!(await A.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage))).includes("Арман")); ok("шыққаннан кейін браузерде профиль ізі қалмады");
  await A.uncheck("[name=keep]"); await login(A, "+7 (701) 000-00-01"); await see(A, "Сәлем, Арман!"); await A.waitForTimeout(500); assert.ok(!(await A.evaluate(() => localStorage["ot-last"]))); await A.reload(); await see(A, "Сәлем, Арман!"); await A.locator(".topbar [data-menu]").click(); await A.locator(".sidebar [data-logout]").click(); await see(A, "Мені есте сақта"); ok("«Мені есте сақта» өшірулі: профиль тек сессияда");
  await login(A, "+7 (701) 000-00-01"); await see(A, "Сәлем, Арман!"); await A.locator(".card [href='#/home'], h1").first().waitFor(); ok("телефонмен қайта кірді");
  await A.setViewportSize({ width: 1280, height: 800 }); await shot(A, "d-home"); await A.goto(URL0 + "#/lessons"); await see(A, "Тапсырылды"); await shot(A, "d-lessons");
  assert.deepEqual(errors, []);
  console.log("✓ Толық жол өтті");
} catch (e) { console.error("✗", e.message, "\n", e.stack.split("\n").filter((l) => l.includes("e2e.mjs")).slice(0, 2).join("\n"), errors); code = 1;
  let n = 0; for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: join(OUT, `fail-${n++}.png`) }).catch(() => {});
} finally { await browser.close(); server.close(); process.exit(code); }
