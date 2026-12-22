// Балл функциясын тапсырмадағы барлық мысалмен тексереді, сондай-ақ JSON бөлу мен сұрақ ретін.
import assert from "node:assert/strict";
import { scoreQuestion, scoreTest } from "../js/score.js";
import { splitTestFile } from "../js/testfile.js";
import { orderFor } from "../js/order.js";
import { phoneDigits, phoneFormat, shortName, esc, html } from "../js/util.js";

const CASES = {
  3: { "3+0": 2, "2+0": 1, "2+1": 1, "1+0": 0, "1+1": 0, "3+1": 0 },
  2: { "2+0": 2, "1+0": 1, "1+1": 1, "2+1": 1, "1+2": 0, "2+2": 0 },
  1: { "1+0": 2, "1+1": 1, "0+1": 0, "1+2": 0 },
};
let n = 0;
for (const [k, set] of Object.entries(CASES)) for (const [cw, want] of Object.entries(set)) {
  const [c, w] = cw.split("+").map(Number);
  const key = Array.from({ length: +k }, (_, i) => "r" + i);
  const ans = [...key.slice(0, c), ...Array.from({ length: w }, (_, i) => "w" + i)];
  assert.equal(scoreQuestion({ type: "multi" }, key, ans), want, `k=${k}: ${cw}`);
  n++;
}
assert.equal(n, 16);
assert.equal(scoreQuestion({ type: "multi" }, ["a", "b"], []), 0);
assert.equal(scoreQuestion({ type: "multi" }, ["a", "b", "c"], ["a", "a", "a"]), 0); // қайталанған белгімен алдау
for (const type of ["single", "context"]) {
  assert.equal(scoreQuestion({ type }, ["a"], ["a"]), 1);
  assert.equal(scoreQuestion({ type }, ["a"], ["b"]), 0);
  assert.equal(scoreQuestion({ type }, ["a"], ["a", "b"]), 0);
  assert.equal(scoreQuestion({ type }, ["a"], undefined), 0);
}
const m = { id: "q9", type: "match", left: [{ id: "l1" }, { id: "l2" }, { id: "l3" }] };
assert.equal(scoreQuestion(m, { l1: "a", l2: "b", l3: "c" }, { l1: "a", l2: "c", l3: "c" }), 2);
assert.equal(scoreQuestion(m, { l1: "a", l2: "b", l3: "c" }, "қате пішім"), 0);
const t = scoreTest([{ id: "q1", type: "single" }, { id: "q2", type: "multi" }, m], { q1: ["a"], q2: ["a", "b"], q9: { l1: "a", l2: "b", l3: "c" } }, { q1: ["a"], q2: ["a"], q9: {} });
assert.deepEqual([t.score, t.max, t.percent, t.full, t.part, t.wrong], [2, 6, 33, 1, 1, 1]);

// Кілт сұрақтарға түспейді
const file = { id: "t-1", title: "Т", questions: [{ id: "q1", type: "single", text: "?", correct: ["a"], options: [{ id: "a", text: "1", correct: true }, { id: "b", text: "2" }] }] };
const s = splitTestFile(file);
assert.deepEqual(s.errors, []);
assert.ok(!JSON.stringify(s.questions).includes("correct"));
assert.deepEqual(s.answers, { q1: ["a"] });
file.questions[0].correct = [];
assert.match(splitTestFile(file).errors[0], /1-сұрақ: дұрыс жауабы белгіленбеген/);

// Әр оқушыда реті басқа, бірақ тұрақты; контекстік сұрақтар қатар тұрады
const qs = Array.from({ length: 20 }, (_, i) => ({ id: "q" + i, type: "single", options: [..."abcd"].map((id) => ({ id })), ...(i > 4 && i < 9 ? { group: "c" } : {}) }));
const ids = (u) => orderFor(qs, u).map((q) => q.id + q.options.map((o) => o.id).join("")).join();
assert.equal(ids("u1"), ids("u1"));
assert.notEqual(ids("u1"), ids("u2"));
for (let u = 0; u < 200; u++) { const o = orderFor(qs, "u" + u).map((q, i) => (q.group ? i : -1)).filter((i) => i >= 0); assert.equal(o.at(-1) - o[0], 3); }

for (const p of ["+7 (701) 123-45-67", "87011234567", "77011234567", "7011234567", "+7 (87011234567"]) assert.equal(phoneDigits(p), "77011234567", p);
assert.equal(phoneFormat("77011234567"), "+7 (701) 123-45-67");
assert.equal(shortName("Арман Сейітов"), "Арман С.");
assert.equal(String(html`<p>${'<img onerror="x">'}</p>`), "<p>&lt;img onerror=&quot;x&quot;&gt;</p>");
assert.equal(esc(null), "");
console.log(`✓ Балл: multi ${n} мысал, single, context, match, JSON бөлу, реті, телефон маскасы, escape`);
