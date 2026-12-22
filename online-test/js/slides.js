import { F, ref } from "./db.js";
import { $, put, html, icon, toast } from "./util.js";
import { S } from "./app.js";
import { lessonById, loadState } from "./student.js";

const src = (l, n) => `slides/${l.id}/${n}.webp`;

export async function slidesPage(v, id) {
  const l = lessonById(id);
  if (!l) return v.go("#/lessons");
  const teacher = S.user.role === "teacher";
  const st = teacher ? { kind: "open" } : await loadState(id);
  if (st.kind === "active" || st.kind === "pending") return put(v.root, html`<h1>${l.title}</h1><div class="card center"><h2>Презентация уақытша жабық</h2>
    <p>Тест басталды. Презентация тест аяқталған соң қайта ашылады.</p><a class="btn green" href="#/${st.kind === "active" ? "test" : "result"}/${l.id}">${st.kind === "active" ? "Тестті жалғастыру" : "Нәтижеге өту"}</a></div>`);

  let n = 1, seen = teacher || st.seen;
  put(v.root, html`<div class="row"><h1>${l.title}</h1>${l.sample && html`<span class="tag t-amber">ҮЛГІ</span>`}</div>
    <div class="viewer" id="viewer">
      <div class="stage" id="stage"><img id="slide" alt="" draggable="false"></div>
      <div class="viewer-bar"><button class="icon-btn" id="prev" aria-label="Алдыңғы слайд">${icon("prev")}</button>
      <span id="count" aria-live="polite"></span><button class="icon-btn" id="next" aria-label="Келесі слайд">${icon("next")}</button>
      <button class="icon-btn" id="full" aria-label="Толық экран">${icon("full")}</button></div>
    </div>
    ${!teacher && html`<div class="after-slides"><p class="muted" id="tip"></p><a class="btn green" id="toTest">Тестке өту</a></div>`}`);
  const box = $("#viewer"), im = $("#slide");
  im.onerror = () => toast("Слайд жүктелмеді. Интернетті тексеріңіз.", "bad");

  const unlock = () => {
    if (teacher) return;
    const b = $("#toTest", v.root);
    b.toggleAttribute("aria-disabled", !seen);
    seen ? b.setAttribute("href", `#/${st.kind === "done" ? "result" : "test"}/${l.id}`) : b.removeAttribute("href");
    if (st.kind === "done") b.textContent = "Нәтижені көру";
    $("#tip", v.root).textContent = seen ? "Презентация көрілді." : "Соңғы слайдқа жеткенде тестке өту батырмасы ашылады.";
  };
  const show = (k) => {
    if (k < 1 || k > l.slides) return;
    n = k;
    im.src = src(l, n);
    im.alt = `${n}-слайд`;
    $("#count").textContent = `${n} / ${l.slides}`;
    $("#prev").disabled = n === 1;
    $("#next").disabled = n === l.slides;
    if (n < l.slides) new Image().src = src(l, n + 1);
    if (n === l.slides && !seen) {
      seen = true;
      F.updateDoc(ref("users", S.uid), new F.FieldPath("seen", l.id), true).catch(() => toast("Көрілгені сақталмады. Интернетті тексеріңіз.", "bad"));
    }
    unlock();
  };
  $("#prev").onclick = () => show(n - 1);
  $("#next").onclick = () => show(n + 1);

  // iPhone-да requestFullscreen жоқ, сондықтан CSS арқылы да толық экран болады
  const full = (on) => {
    box.classList.toggle("fs", on);
    document.body.classList.toggle("no-scroll", on);
    if (on) box.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen();
    $("#full").innerHTML = String(icon(on ? "close" : "full"));
    $("#full").setAttribute("aria-label", on ? "Толық экраннан шығу" : "Толық экран");
  };
  $("#full").onclick = () => full(!box.classList.contains("fs"));
  const onFs = () => { if (!document.fullscreenElement && box.classList.contains("fs")) full(false); };
  const onKey = (e) => {
    if (e.key === "ArrowLeft") show(n - 1);
    else if (e.key === "ArrowRight") show(n + 1);
    else if (e.key === "Escape" && box.classList.contains("fs")) full(false);
  };
  document.addEventListener("keydown", onKey);
  document.addEventListener("fullscreenchange", onFs);
  v.onLeave(() => { document.removeEventListener("keydown", onKey); document.removeEventListener("fullscreenchange", onFs); full(false); });

  let x = 0, y = 0;
  const stage = $("#stage");
  stage.addEventListener("touchstart", (e) => { x = e.touches.length === 1 ? e.touches[0].clientX : NaN; y = e.touches[0].clientY; }, { passive: true });
  stage.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) show(n + (dx < 0 ? 1 : -1));
  }, { passive: true });
  show(1);
}
