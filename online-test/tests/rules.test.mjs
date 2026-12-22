// firestore.rules тексерісі (Firebase Emulator қажет: npm run test:rules)
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertFails as no, assertSucceeds as yes } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, deleteDoc, getDocs, collection, serverTimestamp as now, writeBatch, setLogLevel, Timestamp, query, where } from "firebase/firestore";

setLogLevel("silent");
const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(":");
const env = await initializeTestEnvironment({ projectId: "demo-rules", firestore: { host, port: +port, rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") } });
const as = (u) => env.authenticatedContext(u, { email: `${u}@t.kz` }).firestore();
const guest = env.unauthenticatedContext().firestore();
let count = 0;
const t = async (name, p) => { try { await p; count++; console.log("  ✓", name); } catch (e) { console.log("  ✗", name, e.message); process.exitCode = 1; } };

const P = { ali: "77010000001", bota: "77010000002", ustaz: "77010000009", neo: "77010000003" };
const user = (u, x = {}) => ({ name: "Аты Тегі", phone: P[u], email: `${u}@t.kz`, group: "9А", role: "student", blocked: false, seen: {}, fixed: {}, ...x });
const test = (x) => ({ title: "Т", open: true, showNow: true, minutes: 40, questions: [], ...x });
async function reset() {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const d = c.firestore(), s = (p, v) => setDoc(doc(d, p), v);
    await Promise.all([s("users/ali", user("ali")), s("users/bota", user("bota")), s("users/ustaz", user("ustaz", { role: "teacher" })), s("phones/" + P.ali, { uid: "ali", email: "ali@t.kz" }),
      s("tests/t1", test()), s("tests/hid", test({ showNow: false })), s("tests/shut", test({ open: false })), s("keys/t1", { answers: {} }), s("keys/hid", { answers: {} }), s("keys/shut", { answers: {} })]);
  });
}
const admin = (fn) => env.withSecurityRulesDisabled((c) => fn(c.firestore()));
const start = (d, u, id, x = {}) => setDoc(doc(d, `attempts/${u}_${id}`), { uid: u, testId: id, startedAt: now(), ...x });
const send = (d, u, id, x = {}) => setDoc(doc(d, `results/${u}_${id}`), { uid: u, testId: id, answers: { q1: ["a"] }, submittedAt: now(), ...x });
const reg = (u, x = {}, phone = P[u], ph = {}) => { const d = as(u), b = writeBatch(d); b.set(doc(d, "phones/" + phone), { uid: u, email: `${u}@t.kz`, ...ph }); b.set(doc(d, "users/" + u), user(u, { phone, ...x })); return b.commit(); };
await reset();
const ali = as("ali"), bota = as("bota"), ustaz = as("ustaz");

console.log("Тіркелу");
await t("өзін мұғалім етіп тіркей алмайды", no(reg("neo", { role: "teacher" })));
await t("blocked: true болып тіркелмейді", no(reg("neo", { blocked: true })));
await t("бөтен өріспен тіркелмейді", no(reg("neo", { score: 5 })));
await t("бос емес нөмірмен тіркелмейді", no(reg("neo", {}, P.ali)));
await t("нөмірді бөтен uid-ке жаза алмайды", no(reg("neo", {}, P.neo, { uid: "ali" })));
await t("нөмірсіз профиль жазылмайды", no(setDoc(doc(as("neo"), "users/neo"), user("neo"))));
await t("профильсіз нөмір жазылмайды", no(setDoc(doc(as("neo"), "phones/" + P.neo), { uid: "neo", email: "neo@t.kz" })));
await t("дұрыс тіркелу өтеді", yes(reg("neo")));
await t("екінші нөмірді иемдене алмайды", no(setDoc(doc(as("neo"), "phones/77019999999"), { uid: "neo", email: "neo@t.kz" })));

console.log("users және phones");
await t("өзін мұғалім ете алмайды", no(updateDoc(doc(ali, "users/ali"), { role: "teacher" })));
await t("blocked өрісін өзгерте алмайды", no(updateDoc(doc(ali, "users/ali"), { blocked: true })));
await t("телефонын өзгерте алмайды", no(updateDoc(doc(ali, "users/ali"), { phone: "77011111111" })));
await t("аты, сыныбы, seen, fixed өзгереді", yes(updateDoc(doc(ali, "users/ali"), { name: "Әли Т", group: "9Б", seen: { t1: true }, fixed: { t1: ["q1"] } })));
await t("бөтен профильді оқи алмайды", no(getDoc(doc(ali, "users/bota"))));
await t("оқушылар тізімін ала алмайды", no(getDocs(collection(ali, "users"))));
await t("мұғалім тізімді көреді", yes(getDocs(collection(ustaz, "users"))));
await t("мұғалім де role-ді сайттан өзгерте алмайды", no(updateDoc(doc(ustaz, "users/ali"), { role: "teacher" })));
await t("нөмір бойынша оқуға болады (кірмеген адамға)", yes(getDoc(doc(guest, "phones/" + P.ali))));
await t("нөмірлер тізімі жабық", no(getDocs(collection(ali, "phones"))));

console.log("tests және keys");
await t("кірмеген адам тестті оқи алмайды", no(getDoc(doc(guest, "tests/t1"))));
await t("ашық тестті оқиды", yes(getDoc(doc(ali, "tests/t1"))));
await t("жабық тестті оқи алмайды", no(getDoc(doc(ali, "tests/shut"))));
await t("тесттер тізімін ала алмайды", no(getDocs(collection(ali, "tests"))));
await t("тестті өзгерте алмайды", no(updateDoc(doc(ali, "tests/t1"), { minutes: 999 })));
await t("тестке дейін кілтті оқи алмайды", no(getDoc(doc(ali, "keys/t1"))));
await t("жабық тесттің кілтін тапсырмай оқи алмайды", no(getDoc(doc(ali, "keys/shut"))));

console.log("attempts");
await t("басталмаған өз жазбасын сұрай алады", yes(getDoc(doc(ali, "attempts/ali_t1"))));
await t("жабық тестті бастай алмайды", no(start(ali, "ali", "shut")));
await t("басталу уақытын қолдан жаза алмайды", no(start(ali, "ali", "t1", { startedAt: Timestamp.fromMillis(Date.now() + 9e6) })));
await t("басқаның атынан бастай алмайды", no(setDoc(doc(ali, "attempts/bota_t1"), { uid: "bota", testId: "t1", startedAt: now() })));
await t("бастамай тұрып нәтиже жібере алмайды", no(send(ali, "ali", "t1")));
await t("тестті бастайды", yes(start(ali, "ali", "t1")));
await t("екінші рет бастай алмайды", no(start(ali, "ali", "t1")));
await t("басталу уақытын өзгерте алмайды", no(updateDoc(doc(ali, "attempts/ali_t1"), { startedAt: now() })));
await t("басталу жазбасын өшіре алмайды", no(deleteDoc(doc(ali, "attempts/ali_t1"))));
await t("тест кезінде кілтті оқи алмайды", no(getDoc(doc(ali, "keys/t1"))));

console.log("results");
await t("балл өрісін қоса алмайды", no(send(ali, "ali", "t1", { score: 100 })));
await t("жіберу уақытын қолдан жаза алмайды", no(send(ali, "ali", "t1", { submittedAt: Timestamp.fromMillis(1) })));
await t("нәтиже жібереді", yes(send(ali, "ali", "t1")));
await t("екінші рет жібере алмайды", no(send(ali, "ali", "t1", { answers: { q1: ["b"] } })));
await t("жауабын өзгерте алмайды", no(updateDoc(doc(ali, "results/ali_t1"), { answers: {} })));
await t("нәтижесін өшіре алмайды", no(deleteDoc(doc(ali, "results/ali_t1"))));
await t("өз нәтижесін көреді", yes(getDoc(doc(ali, "results/ali_t1"))));
await t("басқаның нәтижесін көре алмайды", no(getDoc(doc(bota, "results/ali_t1"))));
await t("нәтижелер тізімін ала алмайды", no(getDocs(query(collection(bota, "results"), where("testId", "==", "t1")))));
await t("showNow қосулы: тапсырған соң кілт ашылады", yes(getDoc(doc(ali, "keys/t1"))));
await t("тапсырмаған досына кілт жабық", no(getDoc(doc(bota, "keys/t1"))));
await start(ali, "ali", "hid"); await send(ali, "ali", "hid");
await t("showNow өшірулі: тест ашықта кілт жабық", no(getDoc(doc(ali, "keys/hid"))));
await admin((d) => updateDoc(doc(d, "tests/hid"), { open: false }));
await t("тест жабылған соң кілт ашылады", yes(getDoc(doc(ali, "keys/hid"))));
await t("тапсырған тестін жабылса да оқиды", yes(getDoc(doc(ali, "tests/hid"))));

console.log("Бұғаттау, кеш жіберу, қайта тапсыру");
await start(bota, "bota", "t1");
await t("оқушы басқаны бұғаттай алмайды", no(updateDoc(doc(ali, "users/bota"), { blocked: true })));
await t("мұғалім бұғаттайды", yes(updateDoc(doc(ustaz, "users/bota"), { blocked: true })));
await t("бұғатталған оқушы жібере алмайды", no(send(bota, "bota", "t1")));
await admin((d) => updateDoc(doc(d, "tests/hid"), { open: true }));
await t("бұғатталған оқушы бастай алмайды", no(start(bota, "bota", "hid")));
await updateDoc(doc(ustaz, "users/bota"), { blocked: false });
await admin(async (d) => { await setDoc(doc(d, "attempts/bota_t1"), { uid: "bota", testId: "t1", startedAt: Timestamp.fromMillis(Date.now() - 9e6) }); await updateDoc(doc(d, "tests/t1"), { open: false }); });
await t("кеш әрі тест жабылған соң да қабылданады", yes(send(bota, "bota", "t1")));
await t("мұғалім нәтижені өшіреді", yes(deleteDoc(doc(ustaz, "results/bota_t1"))));
await t("мұғалім жауапты өзгерте алмайды", no(updateDoc(doc(ustaz, "results/ali_t1"), { answers: {} })));

console.log("leaderboard және қалғаны");
await t("оқушы рейтинг жаза алмайды", no(setDoc(doc(ali, "leaderboard/t1"), { rows: [] })));
await t("мұғалім жариялайды", yes(setDoc(doc(ustaz, "leaderboard/t1"), { rows: [] })));
await t("кірген оқушы көреді", yes(getDoc(doc(ali, "leaderboard/t1"))));
await t("кірмеген адам көрмейді", no(getDoc(doc(guest, "leaderboard/t1"))));
await t("бөтен коллекция жабық", no(setDoc(doc(ustaz, "basqa/x"), { a: 1 })));
console.log(`${process.exitCode ? "✗ ҚАТЕ БАР" : "✓ Барлығы дұрыс"}: ${count} ереже тексерілді`);
await env.cleanup();
process.exit();
