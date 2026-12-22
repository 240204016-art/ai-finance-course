import { A, F, auth, db, ref, read, list, pairId } from "./db.js";
import { $, $$, put, html, busy, toast, confirmBox, duration, dateText, shortName, phoneFormat, fail } from "./util.js";
import { scoreTest, maxScore } from "./score.js";
import { splitTestFile, TYPE_NAMES } from "./testfile.js";
import { makeXlsx } from "./xlsx.js";
import { reviewCard } from "./question.js";
import { scoreSummary } from "./test.js";

const C = window.CONFIG;
const TABS = [["tests", "Тесттер"], ["results", "Нәтижелер"], ["missing", "Тапсырмағандар"], ["stats", "Сұрақтар"], ["students", "Оқушылар"]];
let picked = null; // бөлімдер арасында таңдалған тест сақталады

export async function adminPage(v, tab = "tests", id, uid) {
  if (tab === "answer") return answerPage(v, id, uid);
  if (!TABS.some((t) => t[0] === tab)) tab = "tests";
  put(v.root, html`<h1>Мұғалім кабинеті</h1><nav class="tabs" aria-label="Кабинет бөлімдері">${TABS.map(([t, n]) => html`<a href="#/admin/${t}" class="${t === tab && "active"}">${n}</a>`)}</nav><div id="body"><div class="loading">Жүктелуде…</div></div>`);
  const body = $("#body", v.root);
  if (tab === "tests") return testsTab(v, body);
  if (tab === "students") return studentsTab(v, body);

  const tests = await list("tests");
  if (!tests.length) return put(body, html`<div class="card center"><h2>Әзірге тест жүктелмеген</h2><a class="btn primary" href="#/admin/tests">Тест жүктеу</a></div>`);
  picked = [id, picked, C.lessons[0]?.id].find((x) => tests.some((t) => t._id === x)) || tests[0]._id;
  const D = await loadData(picked, tests.find((t) => t._id === picked));
  put(body, html`<label class="field narrow"><span>Тест</span><select id="pick">${tests.map((t) => html`<option value="${t._id}" ${t._id === picked && "selected"}>${t.title}</option>`)}</select></label><div id="part"></div>`);
  $("#pick", body).onchange = (e) => v.go(`#/admin/${tab}/${e.target.value}`);
  ({ results: resultsTab, missing: missingTab, stats: statsTab })[tab](v, $("#part", body), D);
}

// ---------- Деректер. Балл әрдайым кілтпен қайта есептеледі ----------
async function loadData(id, test) {
  const [key, results, attempts, users] = await Promise.all([read("keys", id), list("results", ["testId", "==", id]), list("attempts", ["testId", "==", id]), list("users")]);
  const byUid = new Map(users.map((u) => [u._id, u])), starts = new Map(attempts.map((a) => [a.uid, a.startedAt.toMillis()]));
  const rows = results.filter((r) => byUid.get(r.uid)?.role !== "teacher").map((r) => {
    const u = byUid.get(r.uid) || { name: "Аккаунты жоқ оқушы", group: "—" }, sent = r.submittedAt.toMillis(), start = starts.get(r.uid);
    const used = start === undefined ? null : sent - start;
    return { uid: r.uid, name: u.name, group: u.group, phone: u.phone, answers: r.answers, sent, used, late: used !== null && used > test.minutes * 60000 + C.lateGraceSeconds * 1000, s: scoreTest(test.questions, key.answers, r.answers) };
  }).sort((a, b) => b.s.score - a.s.score || (a.used ?? Infinity) - (b.used ?? Infinity));
  rows.forEach((r, i) => { r.place = i && rows[i - 1].s.score === r.s.score ? rows[i - 1].place : i + 1; }); // балы тең болса, орны да тең
  const sent = new Set(results.map((r) => r.uid));
  const missing = users.filter((u) => u.role === "student" && !sent.has(u._id)).map((u) => ({ ...u, uid: u._id, start: starts.get(u._id) })).sort((a, b) => a.group.localeCompare(b.group, "kk") || a.name.localeCompare(b.name, "kk"));
  return { id, test, key: key.answers, rows, missing };
}

// «9А», «9 а», «9 "A"» (латын) бір сынып болып саналады
const LAT = { A: "А", B: "В", E: "Е", K: "К", M: "М", H: "Н", O: "О", P: "Р", C: "С", T: "Т", X: "Х", Y: "У" };
const groupKey = (g) => String(g).toUpperCase().replace(/[\s"'«»().-]/g, "").replace(/[A-Z]/g, (c) => LAT[c] || c);
const groupOptions = (rows) => [...new Map(rows.map((r) => [groupKey(r.group), r.group]))].sort((a, b) => a[1].localeCompare(b[1], "kk", { numeric: true })).map(([k, g]) => html`<option value="${k}">${g}</option>`);
const filters = (rows) => html`<div class="filters"><label class="field"><span>Сынып</span><select id="fg"><option value="">Барлығы</option>${groupOptions(rows)}</select></label>
  <label class="field grow"><span>Іздеу</span><input id="fs" type="search" placeholder="Аты-жөні"></label></div>`;
function wireFilters(root, rows, draw) {
  const run = () => { const g = $("#fg", root).value, s = $("#fs", root).value.trim().toLowerCase(); draw(rows.filter((r) => (!g || groupKey(r.group) === g) && r.name.toLowerCase().includes(s))); };
  $("#fg", root).onchange = run; $("#fs", root).oninput = run; run();
}

// ---------- Тесттер ----------
async function testsTab(v, body) {
  const tests = await list("tests"), known = new Set(C.lessons.map((l) => l.id)), have = new Set(tests.map((t) => t._id));
  put(body, html`<section class="card"><h2>Тест файлын жүктеу</h2><p>private папкасындағы JSON файлын таңдаңыз. Дұрыс жауаптар сұрақтардан бөлек, оқушыға жабық жерде сақталады.</p>
      <label class="btn primary file"><input type="file" id="file" accept=".json,application/json">Файл таңдау</label><div id="errs"></div></section>
    ${C.lessons.filter((l) => !have.has(l.id)).map((l) => html`<div class="note warn">«${l.title}» сабағының тесті әлі жүктелмеген (id: ${l.id}).</div>`)}
    ${tests.map((t) => { const n = {}; t.questions.forEach((q) => { n[q.type] = (n[q.type] || 0) + 1; }); return html`<section class="card" data-test="${t._id}">
      <div class="row"><h2>${t.title}</h2><span class="tag ${t.open ? "t-green" : ""}">${t.open ? "Ашық" : "Жабық"}</span></div>
      <p class="muted">${t.questions.length} сұрақ (${Object.entries(n).map(([k, c]) => `${TYPE_NAMES[k].toLowerCase()}: ${c}`).join(", ")}). Ең жоғары балл: ${t.questions.reduce((s, q) => s + maxScore(q), 0)}. id: ${t._id}</p>
      ${!known.has(t._id) && html`<div class="note warn">Бұл id config.js файлындағы сабақтарда жоқ, сондықтан оқушыларға көрінбейді.</div>`}
      <label class="switch"><input type="checkbox" data-set="open" ${t.open && "checked"}><span>Тест ашық</span></label>
      <label class="switch"><input type="checkbox" data-set="showNow" ${t.showNow && "checked"}><span>Жауаптарды бірден көрсету</span></label>
      <form class="row" data-min><label class="field narrow"><span>Уақыты, минут</span><input name="m" type="number" min="1" max="600" required value="${t.minutes}"></label><button class="btn ghost">Сақтау</button></form>
      <button class="btn ghost" data-view>Сұрақтар мен кілтті көру</button><div data-out></div></section>`; })}`);

  $("#file", body).onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    try { await upload(f, $("#errs", body)) && v.go("#/admin/tests"); } catch (x) { console.error(x); toast(x.kk ? x.message : "Файл жүктелмеді. Қайталап көріңіз.", "bad"); }
  };
  $$("[data-test]", body).forEach((card) => {
    const t = tests.find((x) => x._id === card.dataset.test), r = ref("tests", t._id);
    $$("[data-set]", card).forEach((i) => i.onchange = async () => {
      const k = i.dataset.set;
      i.disabled = true;
      try { await F.updateDoc(r, { [k]: i.checked }); t[k] = i.checked; toast("Сақталды", "ok"); } catch { i.checked = !i.checked; toast("Сақталмады.", "bad"); }
      i.disabled = false;
      const tg = $(".tag", card); tg.textContent = t.open ? "Ашық" : "Жабық"; tg.classList.toggle("t-green", t.open);
    });
    $("[data-min]", card).onsubmit = (e) => { e.preventDefault(); busy(e.submitter, async () => {
      await F.updateDoc(r, { minutes: Number(e.target.elements.m.value) });
      toast("Уақыт сақталды. «Кеш» белгісі де осы уақытпен есептеледі.", "ok");
    }); };
    $("[data-view]", card).onclick = (e) => busy(e.currentTarget, async () => {
      const out = $("[data-out]", card);
      if (out.innerHTML) { out.innerHTML = ""; return; }
      const key = await read("keys", t._id);
      put(out, html`${t.questions.map((q) => html`<article class="review inner"><div class="q-num">№${q.id.slice(1)}</div>${reviewCard(q, key.answers[q.id], undefined, null, { keyOnly: true })}</article>`)}`);
    });
  });
}

async function upload(file, errs) {
  let json;
  try { json = JSON.parse(await file.text()); } catch { throw fail("Бұл файл JSON емес немесе бүлінген."); }
  const t = splitTestFile(json);
  put(errs, t.errors.length ? html`<div class="note bad"><b>Файл жүктелмеді:</b><ul>${t.errors.map((x) => html`<li>${x}</li>`)}</ul></div>` : "");
  if (t.errors.length) return false;
  const old = await read("tests", t.id);
  if (old) {
    const n = (await list("results", ["testId", "==", t.id])).length;
    const ids = (qs) => qs.flatMap((q) => [q.id, ...[...(q.options || []), ...(q.left || []), ...(q.right || [])].map((o) => q.id + o.id)]);
    const now = new Set(ids(t.questions)), broken = n > 0 && ids(old.questions).some((x) => !now.has(x));
    if (!(await confirmBox({ title: "Бұрынғы тест ауыстырылсын ба?", danger: broken, ok: "Ауыстыру", body: html`<p>«${old.title}» орнына «${t.title}» жазылады.${n > 0 && ` Тапсырған оқушы: ${n}. Балл жаңа кілтпен қайта есептеледі.`}</p>
      ${broken && html`<p><b>Назар аударыңыз:</b> кейбір сұрақ не нұсқа өзгерген. Ол сұрақтарға бұрын берілген жауап қате болып саналады.</p>`}` }))) return false;
  }
  const b = F.writeBatch(db);
  b.set(ref("tests", t.id), { title: t.title, open: old?.open ?? false, showNow: old?.showNow ?? C.defaultShowNow, minutes: old?.minutes ?? t.minutes ?? C.defaultMinutes, questions: t.questions });
  b.set(ref("keys", t.id), { answers: t.answers });
  await b.commit();
  toast(`Жүктелді: ${t.questions.length} сұрақ`, "ok");
  return true;
}

// ---------- Нәтижелер ----------
const boardRows = (rows) => rows.map((r) => ({ place: r.place, name: shortName(r.name), score: r.s.score }));

async function resultsTab(v, root, D) {
  const board = await read("leaderboard", D.id);
  let shown = D.rows;
  put(root, html`<div class="row"><button class="btn green" id="xlsx">Excel жүктеу</button><button class="btn primary" id="pub">${board ? "Рейтингті жаңарту" : "Рейтингті жариялау"}</button>
      ${board && html`<button class="btn ghost" id="unpub">Рейтингті жасыру</button>`}<button class="btn ghost" id="reload">Жаңарту</button></div>
    ${filters(D.rows)}<p id="avg"></p><div class="card flush scroll" id="tbl"></div>`);
  wireFilters(root, D.rows, (rows) => {
    shown = rows;
    const avg = rows.length ? rows.reduce((s, r) => s + r.s.score, 0) / rows.length : 0, max = rows[0]?.s.max;
    put($("#avg", root), rows.length ? html`Оқушы саны: <b>${rows.length}</b>. Орташа балл: <b>${avg.toFixed(1).replace(".", ",")}</b> / ${max} (${Math.round((avg / max) * 100)}%)` : "");
    put($("#tbl", root), !rows.length ? html`<p class="center pad">${D.rows.length ? "Сүзгіге сай нәтиже жоқ." : "Әзірге ешкім тапсырмаған."}</p>` : html`<table class="table"><thead><tr><th>Орны</th><th>Аты-жөні</th><th>Сынып</th><th class="num">Балл</th><th class="num">Пайыз</th><th>Уақыт</th><th>Жіберген сәті</th><th>Әрекет</th></tr></thead><tbody>
      ${rows.map((r) => html`<tr data-uid="${r.uid}"><td>${r.place}</td><td><a class="link" href="#/admin/answer/${D.id}/${r.uid}">${r.name}</a></td><td>${r.group}</td><td class="num"><b>${r.s.score}</b>/${r.s.max}</td><td class="num">${r.s.percent}%</td>
      <td>${duration(r.used)}</td><td>${dateText(r.sent)} ${r.late && html`<span class="tag t-red">кеш</span>`}</td><td><button class="btn ghost sm" data-again>Қайта тапсыруға рұқсат</button></td></tr>`)}</tbody></table>`);
  });
  $("#reload").onclick = () => v.go(`#/admin/results/${D.id}`);
  $("#tbl").onclick = (e) => { const b = e.target.closest("[data-again]"); if (b) busy(b, () => again(v, D, D.rows.find((r) => r.uid === b.closest("tr").dataset.uid), "results")); };
  $("#pub").onclick = (e) => busy(e.currentTarget, async () => {
    if (!D.rows.length) throw fail("Жариялайтын нәтиже жоқ.");
    if (!board && !(await confirmBox({ title: "Рейтинг жариялансын ба?", body: "Барлық оқушы орын, аты, тегінің бас әрпі және балды көреді.", ok: "Жариялау" }))) return;
    await F.setDoc(ref("leaderboard", D.id), { rows: boardRows(D.rows) });
    toast("Рейтинг жарияланды", "ok");
    v.go(`#/admin/results/${D.id}`);
  });
  $("#unpub")?.addEventListener("click", (e) => busy(e.currentTarget, async () => { await F.deleteDoc(ref("leaderboard", D.id)); toast("Рейтинг жасырылды", "ok"); v.go(`#/admin/results/${D.id}`); }));
  $("#xlsx").onclick = () => {
    if (!shown.length) return toast("Жүктейтін нәтиже жоқ.");
    const blob = makeXlsx([
      { name: "Нәтижелер", widths: [8, 32, 12, 8, 12, 9, 11, 18, 8, 16], rows: [["Орны", "Аты-жөні", "Сынып", "Балл", "Ең жоғары", "Пайыз", "Уақыт", "Жіберген сәті", "Кеш", "Телефон"],
        ...shown.map((r) => [r.place, r.name, r.group, r.s.score, r.s.max, r.s.percent, r.used === null ? null : { days: r.used / 864e5 }, new Date(r.sent), r.late ? "кеш" : "", r.phone ? "+" + r.phone : ""])] },
      { name: "Сұрақтар", widths: [8, 16, 70, 14, 14], rows: [["№", "Түрі", "Сұрақ", "Толық дұрыс", "Пайыз"], ...stats(D.test, shown).map((x) => [Number(x.q.id.slice(1)), TYPE_NAMES[x.q.type], x.q.text, x.full, x.pct])] },
    ]);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `natizheler-${D.id}.xlsx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
}

// Бұрынғы нәтиже мен басталу уақытын өшіреді, рейтинг жарияланған болса оны да жаңартады
async function again(v, D, r, tab) {
  if (!(await confirmBox({ title: "Қайта тапсыруға рұқсат берілсін бе?", danger: true, ok: "Рұқсат беру", body: html`<p><b>${r.name}</b>: бұрынғы жауабы мен нәтижесі біржола өшеді.</p>` }))) return;
  const rid = pairId(r.uid, D.id), b = F.writeBatch(db);
  b.delete(ref("results", rid));
  b.delete(ref("attempts", rid));
  if (r.group !== "—") b.update(ref("users", r.uid), new F.FieldPath("fixed", D.id), F.deleteField());
  const hadResult = D.rows.some((x) => x.uid === r.uid);
  await b.commit();
  if (hadResult && (await read("leaderboard", D.id))) await F.setDoc(ref("leaderboard", D.id), { rows: boardRows((await loadData(D.id, D.test)).rows) });
  toast("Енді оқушы тестті қайта тапсыра алады", "ok");
  v.go(`#/admin/${tab}/${D.id}`);
}

function missingTab(v, root, D) {
  put(root, html`${filters(D.missing)}<p id="cnt"></p><div class="card flush scroll" id="tbl"></div>`);
  wireFilters(root, D.missing, (rows) => {
    put($("#cnt", root), html`Тапсырмаған оқушы: <b>${rows.length}</b>`);
    put($("#tbl", root), !rows.length ? html`<p class="center pad">Тізім бос.</p>` : html`<table class="table"><thead><tr><th>Аты-жөні</th><th>Сынып</th><th>Телефон</th><th>Күйі</th><th>Әрекет</th></tr></thead><tbody>
      ${rows.map((r) => html`<tr data-uid="${r.uid}"><td>${r.name}</td><td>${r.group}</td><td class="nowrap">${phoneFormat(r.phone)}</td><td>${r.blocked ? "Бұғатталған" : r.start ? html`Бастады: ${dateText(r.start)}` : "Бастамаған"}</td>
      <td>${r.start && html`<button class="btn ghost sm" data-again>Қайта тапсыруға рұқсат</button>`}</td></tr>`)}</tbody></table>`);
  });
  $("#tbl").onclick = (e) => { const b = e.target.closest("[data-again]"); if (b) busy(b, () => again(v, D, D.missing.find((r) => r.uid === b.closest("tr").dataset.uid), "missing")); };
}

const stats = (test, rows) => test.questions.map((q) => { const full = rows.filter((r) => r.s.items[q.id].score === maxScore(q)).length; return { q, full, pct: rows.length ? Math.round((full / rows.length) * 100) : 0 }; });

function statsTab(v, root, D) {
  if (!D.rows.length) return put(root, html`<div class="card center"><p>Әзірге ешкім тапсырмаған.</p></div>`);
  put(root, html`<p class="muted">Толық балл алған оқушылардың үлесі. Тапсырғаны: ${D.rows.length}</p><div class="card">${stats(D.test, D.rows).map((x) => html`<div class="stat"><div class="stat-top"><span><b>№${x.q.id.slice(1)}</b> ${x.q.text}</span><b>${x.pct}%</b></div>
    <div class="progress"><i></i></div></div>`)}</div>`);
  $$(".stat i", root).forEach((el, i) => { el.style.width = stats(D.test, D.rows)[i].pct + "%"; });
}

async function answerPage(v, id, uid) {
  const test = await read("tests", id), D = await loadData(id, test), r = D.rows.find((x) => x.uid === uid);
  if (!r) return v.go(`#/admin/results/${id}`);
  put(v.root, html`<p><a class="link" href="#/admin/results/${id}">Нәтижелерге оралу</a></p><h1>${r.name}</h1><p class="muted">${r.group} · ${test.title} · ${dateText(r.sent)} ${r.late && html`<span class="tag t-red">кеш</span>`}</p>
    ${scoreSummary(r.s, r.used)}${test.questions.map((q) => html`<article class="card review"><div class="q-num">№${q.id.slice(1)}</div>${reviewCard(q, D.key[q.id], r.answers[q.id], r.s.items[q.id])}</article>`)}`);
}

// ---------- Оқушылар ----------
async function studentsTab(v, body) {
  const users = (await list("users")).filter((u) => u.role === "student").sort((a, b) => a.name.localeCompare(b.name, "kk"));
  put(body, html`${filters(users)}<p id="cnt"></p><div class="card flush scroll" id="tbl"></div>`);
  const draw = (rows) => {
    put($("#cnt", body), html`Оқушы саны: <b>${rows.length}</b>`);
    put($("#tbl", body), !rows.length ? html`<p class="center pad">Тізім бос.</p>` : html`<table class="table"><thead><tr><th>Аты-жөні</th><th>Сынып</th><th>Телефон</th><th>Email</th><th>Әрекет</th></tr></thead><tbody>
      ${rows.map((u) => html`<tr data-uid="${u._id}"><td>${u.name} ${u.blocked && html`<span class="tag t-red">бұғатталған</span>`}</td><td>${u.group}</td><td class="nowrap">${phoneFormat(u.phone)}</td><td>${u.email}</td>
      <td><div class="row nowrap"><button class="btn ghost sm" data-block>${u.blocked ? "Бұғаттан шығару" : "Бұғаттау"}</button><button class="btn ghost sm" data-reset>Құпия сөз сілтемесі</button></div></td></tr>`)}</tbody></table>`);
  };
  wireFilters(body, users, draw);
  $("#tbl").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const u = users.find((x) => x._id === b.closest("tr").dataset.uid);
    busy(b, async () => {
      if (b.hasAttribute("data-block")) {
        if (!u.blocked && !(await confirmBox({ title: "Оқушы бұғатталсын ба?", danger: true, ok: "Бұғаттау", body: `${u.name} тест бастай да, жібере де алмайды.` }))) return;
        await F.updateDoc(ref("users", u._id), { blocked: !u.blocked });
        u.blocked = !u.blocked;
        $("#fs", body).dispatchEvent(new Event("input"));
      } else if (await confirmBox({ title: "Сілтеме жіберілсін бе?", ok: "Жіберу", body: `Құпия сөзді ауыстыру сілтемесі ${u.email} поштасына барады.` })) {
        await A.sendPasswordResetEmail(auth, u.email);
        toast("Сілтеме жіберілді", "ok");
      }
    });
  };
}
