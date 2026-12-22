import { A, F, auth, db, ref, read } from "./db.js";
import { $, $$, put, html, icon, busy, toast, fail, phoneDigits, validPhone, phoneMask } from "./util.js";
import { enter, remember } from "./app.js";

const C = window.CONFIG;
let registering = false; // тіркелу біткенше onAuthStateChanged бетті ауыстырмауы үшін
export const isRegistering = () => registering;

const shell = (root, title, body) => put(root, html`<div class="auth-wrap"><main class="auth-card"><div class="brand big">${C.siteName}</div><h1>${title}</h1>${body}</main></div>`);

export const passField = (name, label, auto) => html`<label class="field"><span>${label}</span><span class="pass">
  <input name="${name}" type="password" autocomplete="${auto}" required minlength="6"><button type="button" class="eye" aria-label="Құпия сөзді көрсету" aria-pressed="false">${icon("eye")}</button></span></label>`;
export const wireEyes = (root) => $$(".eye", root).forEach((b) => b.addEventListener("click", () => {
  const i = b.previousElementSibling, show = i.type === "password";
  i.type = show ? "text" : "password";
  b.setAttribute("aria-pressed", show);
}));
const onSubmit = (root, fn) => $("form", root).addEventListener("submit", (e) => { e.preventDefault(); busy($("[type=submit]", root), () => fn(e.target.elements)); });

// Телефон немесе email → email
async function toEmail(login) {
  login = login.trim();
  if (login.includes("@")) return login;
  const d = phoneDigits(login);
  if (!validPhone(d)) throw fail("Телефон нөмірін немесе email-ді толық жазыңыз.");
  const p = await read("phones", d);
  if (!p) throw fail("Логин немесе құпия сөз қате.");
  return p.email;
}

export function loginPage(root) {
  shell(root, "Кіру", html`<form>
    <label class="field"><span>Телефон немесе email</span><input name="login" autocomplete="username" required autofocus placeholder="+7 (7XX) XXX-XX-XX"></label>
    ${passField("pass", "Құпия сөз", "current-password")}
    <label class="check"><input type="checkbox" name="keep" checked><span>Мені есте сақта</span></label>
    <button class="btn primary block" type="submit">Кіру</button></form>
    <p class="center"><a class="link" href="#/forgot">Құпия сөзді ұмыттыңыз ба?</a></p>
    <p class="center muted">Аккаунтыңыз жоқ па? <a class="link" href="#/register">Тіркелу</a></p>`);
  wireEyes(root);
  onSubmit(root, async (f) => {
    const email = await toEmail(f.login.value);
    await A.setPersistence(auth, f.keep.checked ? A.browserLocalPersistence : A.browserSessionPersistence);
    remember(f.keep.checked);
    await A.signInWithEmailAndPassword(auth, email, f.pass.value);
  });
}

export function forgotPage(root) {
  shell(root, "Құпия сөзді қалпына келтіру", html`<form>
    <label class="field"><span>Телефон немесе email</span><input name="login" autocomplete="username" required autofocus></label>
    <button class="btn primary block" type="submit">Сілтеме жіберу</button></form><p class="center"><a class="link" href="#/login">Кіруге оралу</a></p>`);
  onSubmit(root, async (f) => {
    await A.sendPasswordResetEmail(auth, await toEmail(f.login.value));
    put($("form", root), html`<div class="note ok">Аккаунт тіркелген болса, email-ге сілтеме жіберілді. Хат келмесе, «Спам» папкасын қараңыз.</div>`);
  });
}

// half: Firebase аккаунты бар, бірақ профилі жазылмай қалған адам
export function registerPage(root, half) {
  shell(root, half ? "Тіркелуді аяқтау" : "Тіркелу", html`<form>
    <label class="field"><span>Аты-жөні</span><input name="name" autocomplete="name" required maxlength="100" autofocus placeholder="Арман Сейітов"><small>Алдымен аты, сосын тегі</small></label>
    <label class="field"><span>Телефон</span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" required placeholder="+7 (7XX) XXX-XX-XX"></label>
    ${!half && html`<label class="field"><span>Email</span><input name="email" type="email" autocomplete="email" required><small>Құпия сөзді қалпына келтіру үшін керек</small></label>`}
    <label class="field"><span>Сынып / топ</span><input name="group" required maxlength="40" placeholder="9А"></label>
    ${!half && passField("pass", "Құпия сөз (кемінде 6 таңба)", "new-password")}
    <label class="check"><input type="checkbox" name="agree" required><span>Аты-жөнім, телефоным, email-ім және сыныбым оқу мақсатында сақталып, мұғалімге көрінетініне келісемін</span></label>
    <button class="btn green block" type="submit">${half ? "Аяқтау" : "Тіркелу"}</button></form>
    <p class="center muted">${half ? html`<button class="link" data-logout>Шығу</button>` : html`Аккаунтыңыз бар ма? <a class="link" href="#/login">Кіру</a>`}</p>`);
  wireEyes(root);
  phoneMask($("[name=phone]", root));
  onSubmit(root, async (f) => {
    const name = f.name.value.trim().replace(/\s+/g, " "), group = f.group.value.trim().replace(/\s+/g, " "), phone = phoneDigits(f.phone.value);
    if (name.split(" ").length < 2) throw fail("Атыңыз бен тегіңізді толық жазыңыз.");
    if (!group) throw fail("Сыныбыңызды немесе тобыңызды жазыңыз.");
    if (!validPhone(phone)) throw fail("Телефон нөмірі толық емес: +7 (7XX) XXX-XX-XX.");
    if (await read("phones", phone)) throw fail("Бұл телефон нөмірі бұрын тіркелген.");
    registering = true;
    let u = half;
    try {
      if (!u) {
        await A.setPersistence(auth, A.browserLocalPersistence);
        remember(true);
        u = (await A.createUserWithEmailAndPassword(auth, f.email.value.trim(), f.pass.value)).user;
      }
      const b = F.writeBatch(db);
      b.set(ref("phones", phone), { email: u.email, uid: u.uid });
      b.set(ref("users", u.uid), { name, phone, email: u.email, group, role: "student", blocked: false, seen: {}, fixed: {} });
      try { await b.commit(); } catch (e) {
        if (!half) await A.deleteUser(u).catch(() => {}); // жарты аккаунт қалмауы үшін
        throw e.code === "permission-denied" ? fail("Тіркелу өтпеді: бұл нөмір бұрын тіркелген болуы мүмкін.") : e;
      }
    } finally { registering = false; }
    toast("Тіркелу сәтті өтті", "ok");
    await enter(u);
  });
}
