import { F, ref, read, pairId } from "./db.js";
import { $, $$, put, html, icon, busy, toast, confirmBox, clock, duration, dateText, fail } from "./util.js";
import { maxScore } from "./score.js";
import { orderFor } from "./order.js";
import * as sync from "./sync.js";
import { S } from "./app.js";
import { lessonById, loadState, forget } from "./student.js";
import { questionForm, readAnswer, isAnswered, reviewCard, rulesTable } from "./question.js";

const C = window.CONFIG;

export async function testPage(v, id) {
  const l = lessonById(id);
  if (!l || S.user.role === "teacher") return v.go("#/lessons");
  const st = await loadState(id, { fresh: true });
  if (st.kind === "done" || st.kind === "pending") return v.go("#/result/" + id);
  if (st.kind === "active") return resume(v, id, st);
  if (st.kind === "slides") return v.go("#/slides/" + id);
  sync.drop(S.uid, id); // серверде басталған талпыныс жоқ: ескі жергілікті жазба керек емес
  if (st.kind === "closed") return put(v.root, html`<h1>${l.title}</h1><div class="card center"><h2>Тест жабық</h2><p>Мұғалім тестті ашқанда осы жерден бастайсыз.</p><a class="btn primary" href="#/lessons">Сабақтарға оралу</a></div>`);

  const t = st.test;
  put(v.root, html`<div class="card intro"><h1>${t.title}</h1><dl class="facts">
      <div><dt>Сұрақ саны</dt><dd>${t.questions.length}</dd></div><div><dt>Уақыты</dt><dd>${t.minutes} мин</dd></div>
      <div><dt>Ең жоғары балл</dt><dd>${t.questions.reduce((s, q) => s + maxScore(q), 0)}</dd></div></dl>
      <div class="note warn"><b>Бір рет қана тапсырылады.</b> «Бастау» басылған сәттен таймер жүреді, бетті жапсаңыз да тоқтамайды. Презентация тест аяқталғанша жабылады.</div>
      <button class="btn green block" id="begin" ${S.user.blocked && "disabled"}>Бастау</button></div>`);
  $("#begin").onclick = (e) => busy(e.currentTarget, async () => {
    const r = ref("attempts", pairId(S.uid, id));
    await read("tests", id).catch((x) => { throw x.code === "permission-denied" ? fail("Тест жабылып қалды.") : x; }); // интернет пен тесттің ашық екенін тексереді
    const slow = setTimeout(() => toast("Байланыс баяу, күте тұрыңыз…"), 8000);
    const t0 = Date.now();
    // Рұқсат берілмесе, басқа құрылғыда басталған болуы мүмкін: төменде серверден оқимыз
    try { await F.setDoc(r, { uid: S.uid, testId: id, startedAt: F.serverTimestamp() }); } catch (x) { if (x.code !== "permission-denied") throw x; } finally { clearTimeout(slow); }
    const offset = (t0 + Date.now()) / 2;
    forget();
    const attempt = await read("attempts", r.id);
    if (!attempt) throw fail("Тест басталмады. Тест жабық немесе аккаунт бұғатталған.");
    const started = attempt.startedAt.toMillis();
    resume(v, id, { attempt, test: t }, Math.abs(started - offset) < 60000 ? started - offset : undefined);
  });
}

async function resume(v, id, st, knownOffset) {
  const uid = S.uid, started = st.attempt.startedAt.toMillis();
  let rec = sync.load(uid, id), foreign = false;
  if (!rec || rec.startedAt !== started) {
    if (!st.test) return put(v.root, html`<div class="card center"><h2>Тестті бұл құрылғыда жалғастыру мүмкін емес</h2><p>Тест жабылған, ал жауаптарыңыз басқа браузерде сақталған. Тестті бастаған құрылғыдан кіріңіз немесе мұғалімге хабарласыңыз.</p></div>`);
    foreign = knownOffset === undefined;
    rec = { startedAt: started, offset: 0, answers: {}, cur: 0 };
  }
  if (st.test) rec.test = { title: st.test.title, minutes: st.test.minutes, questions: st.test.questions };
  rec.offset = knownOffset ?? (await sync.serverOffset(rec.offset));
  if (!v.alive()) return;
  if (!sync.save(uid, id, rec)) toast("Браузер жадына жазу мүмкін емес. Бетті жаппаңыз!", "bad");

  const qs = orderFor(rec.test.questions, pairId(uid, id));
  qs.forEach((q) => [q, ...(q.options || []), ...(q.left || []), ...(q.right || [])].forEach((o) => { if (o.img) new Image().src = o.img; }));
  let cur = Math.min(rec.cur || 0, qs.length - 1), ended = false;
  const left = () => sync.deadline(rec) - (Date.now() + rec.offset);

  const finish = () => {
    if (ended) return;
    ended = true;
    const saved = sync.load(uid, id) || rec;
    sync.save(uid, id, { ...saved, answers: { ...saved.answers, ...rec.answers } });
    sync.submit(uid, id);
    $$("dialog").forEach((d) => d.close());
    v.go("#/result/" + id);
  };
  if (foreign && left() <= 0) {
    put(v.root, html`<div class="card center"><h2>Уақыт бітті</h2><p>Бұл браузерде сақталған жауап жоқ. Тестті басқа құрылғыда бастаған болсаңыз, жауаптар сонда: сол құрылғыдан кіріңіз, олар өзі жіберіледі.</p>
      <button class="btn danger" id="empty">Жауапсыз жіберу</button></div>`);
    $("#empty").onclick = async () => { if (await confirmBox({ title: "Жауапсыз жіберілсін бе?", body: "Нәтиже 0 балл болады. Қайта жіберу мүмкін емес.", ok: "Жіберу", danger: true })) finish(); };
    return;
  }
  if (left() <= 0) return finish();

  sync.setActive(id);
  document.body.classList.add("in-test");
  put(v.root, html`<div class="test-wrap"><div class="test-top"><b class="test-title">${rec.test.title}</b><span class="timer" id="timer" role="timer"></span></div>
    <div class="progress" role="progressbar" aria-label="Жауап берілген сұрақтар" aria-valuemin="0" aria-valuemax="${qs.length}" id="prog"><i></i></div><p class="muted small" id="progText"></p>
    ${foreign && html`<div class="note warn">Бұл браузерде бұрынғы жауаптар табылмады. Тестті басқа құрылғыда бастаған болсаңыз, сол жақтан жалғастырыңыз.</div>`}
    <form class="card" id="qf"></form>
    <div class="row nav-row"><button class="btn ghost" id="prev">${icon("prev")} Алдыңғы</button><button class="btn primary" id="next">Келесі ${icon("next")}</button></div>
    <section class="card"><h2 class="over">Сұрақтар</h2><div class="q-grid" id="grid">${qs.map((_, i) => html`<button data-i="${i}">${i + 1}</button>`)}</div>
    <button class="btn green block" id="finish">Аяқтау</button></section></div>`);

  const marks = () => {
    const done = qs.filter((q) => isAnswered(q, rec.answers[q.id])).length;
    $("#prog").setAttribute("aria-valuenow", done);
    $("#prog i").style.width = (done / qs.length) * 100 + "%";
    $("#progText").textContent = `${cur + 1}-сұрақ, барлығы ${qs.length}. Жауап берілгені: ${done}`;
    $$("#grid button").forEach((b, i) => {
      const ok = isAnswered(qs[i], rec.answers[qs[i].id]);
      b.className = (ok ? "done " : "") + (i === cur ? "cur" : "");
      b.setAttribute("aria-label", `${i + 1}-сұрақ, ${ok ? "жауап берілді" : "жауапсыз"}`);
      i === cur ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current");
    });
  };
  const show = (i, scroll = true) => {
    cur = i;
    sync.patch(uid, id, (r) => { r.cur = cur; });
    put($("#qf"), html`<div class="q-num">${cur + 1}-сұрақ</div>${questionForm(qs[cur], rec.answers[qs[cur].id])}`);
    $("#prev").disabled = cur === 0;
    $("#next").disabled = cur === qs.length - 1;
    marks();
    if (scroll) scrollTo(0, 0);
  };
  $("#qf").addEventListener("submit", (e) => e.preventDefault());
  $("#qf").addEventListener("change", () => {
    if (ended) return;
    const q = qs[cur], a = readAnswer(q, $("#qf")), empty = Array.isArray(a) ? !a.length : !Object.keys(a).length;
    const apply = (r) => { if (empty) delete r.answers[q.id]; else r.answers[q.id] = a; };
    apply(rec);
    if (!sync.patch(uid, id, apply)) toast("Жауап браузерде сақталмады. Бетті жаппаңыз!", "bad");
    marks();
  });
  $("#prev").onclick = () => show(cur - 1);
  $("#next").onclick = () => show(cur + 1);
  $("#grid").onclick = (e) => { const b = e.target.closest("button"); if (b) show(+b.dataset.i); };
  $("#finish").onclick = async () => {
    const empty = qs.filter((q) => !isAnswered(q, rec.answers[q.id])).length;
    if (await confirmBox({ title: "Тест аяқталсын ба?", body: html`${empty ? html`<p><b>Жауапсыз сұрақ: ${empty}</b></p>` : html`<p>Барлық сұраққа жауап берілді.</p>`}<p>Жібергеннен кейін жауапты өзгерту мүмкін емес.</p>`, ok: "Аяқтау", cancel: "Тестке оралу" })) finish();
  };

  const tick = () => {
    const ms = left(), el = $("#timer");
    if (ms <= 0) { toast("Уақыт бітті. Жауаптар жіберілуде."); return finish(); }
    el.textContent = clock(ms);
    el.classList.toggle("low", ms <= C.warnMinutes * 60000);
  };
  const timer = setInterval(tick, 500);
  // Мұғалім уақытты өзгертсе, таймер бірден жаңарады
  const off = F.onSnapshot(ref("tests", id), (s) => {
    const m = s.data()?.minutes;
    if (m && m !== rec.test.minutes) { rec.test.minutes = m; sync.patch(uid, id, (r) => { r.test.minutes = m; }); toast(`Мұғалім тест уақытын өзгертті: ${m} минут`); }
  }, () => {});
  v.onLeave(() => { clearInterval(timer); off(); sync.setActive(null); });
  show(cur, false);
  tick();
}

// ---------- Нәтиже ----------
const STATUS = {
  sending: ["warn", "Жіберілуде"], delivered: ["ok", "Мұғалімге жетті"], failed: ["bad", "Әлі жетпеді"],
};

export async function resultPage(v, id) {
  const l = lessonById(id), uid = S.uid;
  if (!l) return v.go("#/lessons");
  const local = sync.load(uid, id);
  if (local?.pending) {
    const draw = (s) => {
      const [cls, name] = STATUS[s?.status] || STATUS.failed;
      put(v.root, html`<h1>${local.test.title}</h1><div class="card center"><div class="status ${cls}" role="status">${name}</div>
        <p>${s?.status === "failed" ? s.reason === "denied" ? "Сервер жауапты қабылдамады. Аккаунт бұғатталған болуы мүмкін: мұғалімге хабарласыңыз. Жауап осы браузерде сақтаулы." : "Интернет жоқ. Жауаптар осы браузерде сақтаулы, байланыс қосылғанда өзі жіберіледі. Бетті ашық қалдырыңыз."
        : "Жауаптарыңыз мұғалімге жіберіліп жатыр."}</p>${s?.status === "failed" && html`<button class="btn primary" id="again">Қазір қайта жіберу</button>`}</div>`);
      $("#again", v.root)?.addEventListener("click", () => sync.send(uid, id));
    };
    const off = sync.onStatus((tid, s) => {
      if (tid !== id) return;
      if (s.status === "delivered" || s.status === "discarded") v.go("#/result/" + id); else draw(s);
    });
    v.onLeave(off);
    draw(sync.status(uid, id) || { status: "sending" });
    sync.send(uid, id);
    return;
  }

  const st = await loadState(id, { fresh: true });
  if (!st.result) return v.go(st.kind === "active" ? "#/test/" + id : "#/lessons");
  const head = html`<h1>${st.test?.title || l.title}</h1><div class="row"><span class="status ok">Мұғалімге жетті</span><span class="muted">${dateText(st.result.submittedAt.toMillis())}</span></div>`;
  if (!st.score) return put(v.root, html`${head}<div class="card center"><h2>Нәтиже әзірге жабық</h2><p>Балл мен талдау мұғалім тестті жапқаннан кейін осы бетте шығады.</p><a class="btn primary" href="#/home">Басты бет</a></div>`);
  put(v.root, html`${head}${scoreSummary(st.score, st.used)}${rulesTable()}<h2>Сұрақтар талдауы</h2>
    ${orderFor(st.test.questions, pairId(uid, id)).map((q, i) => html`<article class="card review"><div class="q-num">${i + 1}-сұрақ</div>${reviewCard(q, st.key[q.id], st.result.answers[q.id], st.score.items[q.id])}</article>`)}`);
}

export const scoreSummary = (s, used) => html`<section class="card summary"><div class="big-num">${s.score}<small>/${s.max}</small></div><div class="percent">${s.percent}%</div>
  <dl class="facts"><div><dt>Жұмсалған уақыт</dt><dd>${duration(used)}</dd></div><div><dt>Толық дұрыс</dt><dd class="c-green">${s.full}</dd></div>
  <div><dt>Жартылай</dt><dd class="c-amber">${s.part}</dd></div><div><dt>Қате</dt><dd class="c-red">${s.wrong}</dd></div></dl></section>`;
