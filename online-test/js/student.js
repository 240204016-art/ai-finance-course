import { A, F, auth, ref, read, readIfAllowed, pairId } from "./db.js";
import { $, $$, put, html, icon, busy, toast, shortName, phoneFormat, duration, fail } from "./util.js";
import { scoreTest, scoreQuestion, maxScore } from "./score.js";
import { mixOptions } from "./order.js";
import * as sync from "./sync.js";
import { S } from "./app.js";
import { passField, wireEyes } from "./auth.js";
import { questionForm, readAnswer, isAnswered, reviewCard } from "./question.js";

const C = window.CONFIG;
export const lessonById = (id) => C.lessons.find((l) => l.id === id);

// Серверден оқылған дерек 20 секунд есте тұрады: бөлімнен бөлімге өткенде бет бірден ашылады.
// Тест пен нәтиже беті fresh: true арқылы әрдайым серверден оқиды.
const cache = new Map();
export const forget = () => cache.clear();
sync.onStatus((_, s) => { if (s.status !== "sending") forget(); });
export function fetchLesson(uid, id, fresh = false) {
  const k = pairId(uid, id), hit = cache.get(k);
  if (!fresh && hit && Date.now() - hit.at < 20000) return hit.data;
  const data = Promise.all([read("results", k), read("attempts", k), readIfAllowed("tests", id), readIfAllowed("keys", id)]);
  cache.set(k, { at: Date.now(), data });
  data.catch(() => cache.delete(k));
  return data;
}

// Бір сабақтың осы оқушыға қатысты күйі
export async function loadState(id, { fresh = false } = {}) {
  const [result, attempt, test, key] = await fetchLesson(S.uid, id, fresh), rec = sync.load(S.uid, id);
  const st = { id, result, attempt, test, pending: !result && !!rec?.pending };
  if (result && test) {
    if (key) { st.key = key.answers; st.score = scoreTest(test.questions, st.key, result.answers); }
    if (attempt) st.used = result.submittedAt.toMillis() - attempt.startedAt.toMillis();
  }
  st.seen = !!S.user.seen?.[id];
  st.kind = result ? "done" : st.pending ? "pending" : attempt ? "active" : !st.seen ? "slides" : test?.open ? "open" : "closed";
  return st;
}

const LABEL = { slides: ["Презентацияны көр", ""], open: ["Тест ашық", "t-green"], active: ["Тест басталды", "t-amber"], pending: ["Жауап жіберілуде", "t-amber"], closed: ["Тест жабық", ""] };
function label(st) {
  if (st.kind === "done") return ["Тапсырылды" + (st.score ? ` · ${st.score.score}/${st.score.max}` : ""), "t-green"];
  return LABEL[st.kind];
}
const tag = ([t, c]) => html`<span class="tag ${c}">${t}</span>`;
const sample = (l) => l.sample && html`<span class="tag t-amber">ҮЛГІ</span>`;

function mainAction(l, st) {
  if (st.kind === "slides") return html`<a class="btn primary" href="#/slides/${l.id}">Бастау</a>`;
  if (st.kind === "open") return html`<a class="btn green" href="#/test/${l.id}">Бастау</a>`;
  if (st.kind === "active") return html`<a class="btn green" href="#/test/${l.id}">Жалғастыру</a>`;
  if (st.kind === "done" || st.kind === "pending") return html`<a class="btn primary" href="#/result/${l.id}">Нәтижені көру</a>`;
  return html`<a class="btn ghost" href="#/slides/${l.id}">Презентацияны қайталау</a>`;
}

export async function homePage(v) {
  const states = await Promise.all(C.lessons.map((l) => loadState(l.id)));
  const rank = { active: 0, pending: 1, open: 2, slides: 3, closed: 4 };
  const todo = states.filter((s) => s.kind !== "done").sort((a, b) => rank[a.kind] - rank[b.kind])[0];
  const last = states.filter((s) => s.result).sort((a, b) => b.result.submittedAt - a.result.submittedAt)[0];
  const L = todo && lessonById(todo.id);
  put(v.root, html`<h1>Сәлем, ${S.user.name.split(" ")[0]}!</h1>
    <div class="grid two">
      <section class="card hero"><h2 class="over">Тапсырылатын сабақ</h2>
        ${L ? html`<div class="row">${tag(label(todo))}${sample(L)}</div><h3>${L.title}</h3><p>${L.about}</p>${mainAction(L, todo)}`
      : html`<h3>Барлық сабақ тапсырылды</h3><p>Қатемен жұмыс бөлімінде қателеріңізді қайталай аласыз.</p><a class="btn primary" href="#/mistakes">Қатемен жұмыс</a>`}</section>
      <section class="card"><h2 class="over">Соңғы нәтиже</h2>
        ${!last ? html`<p class="muted">Әзірге тапсырылған тест жоқ. Алғашқы нәтижеңіз осында шығады.</p>` : html`<h3>${lessonById(last.id).title}</h3>
        ${last.score ? html`<div class="big-num">${last.score.score}<small>/${last.score.max}</small></div><p class="muted">${last.score.percent}% · ${duration(last.used)}</p>` : html`<p>Нәтиже тест жабылғаннан кейін шығады.</p>`}
        <a class="btn ghost" href="#/result/${last.id}">Толығырақ</a>`}</section>
    </div>`);
}

export async function lessonsPage(v) {
  const teacher = S.user.role === "teacher";
  const states = teacher ? [] : await Promise.all(C.lessons.map((l) => loadState(l.id)));
  put(v.root, html`<h1>Сабақтар</h1><div class="grid lessons">${C.lessons.map((l, i) => {
    const st = states[i];
    if (teacher) return html`<article class="card lesson"><div class="row">${sample(l)}</div><h2>${l.title}</h2><p>${l.about}</p>
      <a class="btn primary" href="#/slides/${l.id}">Презентация</a><p class="muted">Тестті мұғалім кабинетінен қарайсыз.</p></article>`;
    const locked = st.kind === "active" || st.kind === "pending";
    return html`<article class="card lesson"><div class="row">${tag(label(st))}${sample(l)}</div><h2>${l.title}</h2><p>${l.about}</p>
      <div class="step"><div><b>Презентация</b><small>${locked ? "Тест аяқталғанша жабық" : st.seen ? "Көрілді" : `${l.slides} слайд`}</small></div>
        ${locked ? html`<button class="btn ghost" disabled>Жабық</button>` : html`<a class="btn ${st.seen ? "ghost" : "primary"}" href="#/slides/${l.id}">${st.seen ? "Қайталау" : "Көру"}</a>`}</div>
      <div class="step"><div><b>Тест</b><small>${st.kind === "slides" ? "Алдымен презентацияны соңына дейін көріңіз" : st.kind === "closed" ? "Мұғалім тестті әлі ашпады немесе жауып қойды" : st.test ? `${st.test.questions.length} сұрақ · ${st.test.minutes} минут` : ""}</small></div>
        ${st.kind === "slides" || st.kind === "closed" ? html`<button class="btn ghost" disabled>Жабық</button>` : mainAction(l, st)}</div></article>`;
  })}</div>`);
}

// ---------- Қатемен жұмыс ----------
export async function mistakesPage(v) {
  const states = await Promise.all(C.lessons.map((l) => loadState(l.id)));
  const queue = states.filter((s) => s.score).flatMap((s) => {
    const done = S.user.fixed?.[s.id] || [];
    return s.test.questions.filter((q) => s.score.items[q.id].score < s.score.items[q.id].max && !done.includes(q.id)).map((q) => ({ q, st: s }));
  });
  const hidden = states.some((s) => s.result && !s.score);
  let i = 0, round = 0;

  const draw = () => {
    if (!queue.length) return put(v.root, html`<h1>Қатемен жұмыс</h1><div class="card center"><h2>${states.some((s) => s.score) ? "Қате қалған жоқ" : "Әзірге тізім бос"}</h2>
      <p>${hidden ? "Кейбір тесттің нәтижесі ол жабылғаннан кейін ашылады." : "Тапсырылған тестте толық балл алмаған сұрақтар осында жиналады."}</p><a class="btn primary" href="#/lessons">Сабақтарға өту</a></div>`);
    i %= queue.length;
    const { q: raw, st } = queue[i], q = mixOptions(raw, `${S.uid}|practice|${round++}`);
    put(v.root, html`<h1>Қатемен жұмыс</h1><p class="muted">Қалған сұрақ: <b>${queue.length}</b>. Бұл жаттығу ғана, тест балына әсер етпейді.</p>
      <div class="test-wrap"><form class="card" id="qf"><div class="row"><span class="tag">${lessonById(st.id).title}</span></div>${questionForm(q)}</form>
      <div class="row end"><button class="btn ghost" id="skip">Келесі сұрақ</button><button class="btn green" id="check">Тексеру</button></div></div>`);
    $("#skip").onclick = () => { i++; draw(); };
    $("#check").onclick = (e) => {
      const a = readAnswer(q, $("#qf"));
      if (!isAnswered(q, a)) return toast("Алдымен жауап беріңіз.");
      const full = scoreQuestion(q, st.key[q.id], a) === maxScore(q);
      put($("#qf"), html`<div class="note ${full ? "ok" : "bad"}">${full ? "Дұрыс! Сұрақ тізімнен шықты." : "Әзірге толық дұрыс емес. Сұрақ тізімде қалады."}</div>${reviewCard(q, st.key[q.id], a, null)}`);
      if (full) {
        queue.splice(i, 1);
        F.updateDoc(ref("users", S.uid), new F.FieldPath("fixed", st.id), F.arrayUnion(q.id)).catch(() => toast("Сақталмады. Интернетті тексеріңіз.", "bad"));
      } else i++;
      e.target.remove();
      $("#skip").className = "btn primary";
      $("#skip").onclick = draw;
      $("#skip").focus();
    };
  };
  draw();
}

// ---------- Рейтинг ----------
export async function ratingPage(v, id = C.lessons[0]?.id) {
  const board = await read("leaderboard", id);
  put(v.root, html`<h1>Рейтинг</h1>
    <label class="field narrow"><span>Тест</span><select id="pick">${C.lessons.map((l) => html`<option value="${l.id}" ${l.id === id && "selected"}>${l.title}</option>`)}</select></label>
    ${!board ? html`<div class="card center"><h2>Рейтинг әлі жарияланбаған</h2><p>Мұғалім жариялаған соң осында көрінеді.</p></div>`
      : html`<div class="card flush"><table class="table"><thead><tr><th>Орны</th><th>Оқушы</th><th class="num">Балл</th></tr></thead><tbody>
      ${board.rows.map((r) => html`<tr><td><span class="place p${r.place}">${r.place}</span></td><td>${r.name}</td><td class="num"><b>${r.score}</b></td></tr>`)}</tbody></table></div>`}`);
  $("#pick", v.root).onchange = (e) => v.go("#/rating/" + e.target.value);
}

// ---------- Баптаулар ----------
export async function settingsPage(v) {
  const u = S.user, dark = document.documentElement.dataset.theme === "dark";
  put(v.root, html`<h1>Баптаулар</h1><div class="grid two">
    <form class="card" id="prof"><h2>Профиль</h2>
      <label class="field"><span>Аты-жөні</span><input name="name" required maxlength="100" value="${u.name}"><small>Рейтингте: ${shortName(u.name)}</small></label>
      <label class="field"><span>Сынып / топ</span><input name="group" required maxlength="40" value="${u.group}"></label>
      <p class="muted">Телефон: ${phoneFormat(u.phone)}<br>Email: ${u.email}</p><button class="btn green" type="submit">Сақтау</button></form>
    <form class="card" id="pw"><h2>Құпия сөзді ауыстыру</h2><input type="text" autocomplete="username" value="${u.email}" hidden>
      ${passField("old", "Қазіргі құпия сөз", "current-password")}${passField("pass", "Жаңа құпия сөз (кемінде 6 таңба)", "new-password")}
      <button class="btn green" type="submit">Ауыстыру</button></form>
    <section class="card"><h2>Тақырып</h2><div class="seg" role="group" aria-label="Тақырып">
      <button data-theme-set="light" aria-pressed="${!dark}">Жарық</button><button data-theme-set="dark" aria-pressed="${dark}">Қараңғы</button></div></section>
    <section class="card"><h2>Аккаунт</h2><button class="btn ghost" data-logout>${icon("out")} Шығу</button></section></div>`);
  wireEyes(v.root);
  $$("[data-theme-set]", v.root).forEach((b) => b.onclick = () => {
    document.documentElement.dataset.theme = b.dataset.themeSet;
    try { localStorage.setItem("ot:theme", b.dataset.themeSet); } catch { /* бос */ }
    $$("[data-theme-set]", v.root).forEach((x) => x.setAttribute("aria-pressed", x === b));
  });
  $("#prof").onsubmit = (e) => { e.preventDefault(); busy(e.submitter, async () => {
    const name = e.target.elements.name.value.trim().replace(/\s+/g, " "), group = e.target.elements.group.value.trim().replace(/\s+/g, " ");
    if (name.split(" ").length < 2 || !group) throw fail("Атыңызды, тегіңізді және сыныбыңызды толық жазыңыз.");
    await F.updateDoc(ref("users", S.uid), { name, group });
    toast("Сақталды", "ok");
  }); };
  $("#pw").onsubmit = (e) => { e.preventDefault(); busy(e.submitter, async () => {
    const f = e.target.elements;
    await A.reauthenticateWithCredential(auth.currentUser, A.EmailAuthProvider.credential(u.email, f.old.value));
    await A.updatePassword(auth.currentUser, f.pass.value);
    e.target.reset();
    toast("Құпия сөз ауысты", "ok");
  }); };
}
