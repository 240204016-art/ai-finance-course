/* Сұрақты көрсету: жауап беру формасы және талдау. Тест, қатемен жұмыс және кабинет ортақ қолданады. */
import { html, $$, LETTERS } from "./util.js";
import { TYPE_NAMES } from "./testfile.js";

const img = (src) => src && html`<img class="q-img" src="${src}" alt="Сұрақ суреті">`;
const head = (q) => html`<div class="row"><span class="tag t-${q.type}">${TYPE_NAMES[q.type]}</span></div>
  ${q.context && html`<div class="context"><b>Мәтін</b>${q.context}</div>`}<div class="q-text">${q.text}</div>${img(q.img)}`;

export function questionForm(q, a) {
  if (q.type === "match") {
    const v = a || {};
    return html`${head(q)}<p class="hint">Әр жолға сәйкес нұсқаны таңдаңыз.</p>
      <ol class="match-right">${q.right.map((r, i) => html`<li><span class="letter">${LETTERS[i]}</span><span>${r.text}${img(r.img)}</span></li>`)}</ol>
      ${q.left.map((l) => html`<label class="match-row"><span>${l.text}${img(l.img)}</span><select name="${l.id}"><option value="">Таңдаңыз</option>
      ${q.right.map((r, i) => html`<option value="${r.id}" ${v[l.id] === r.id && "selected"}>${LETTERS[i]}. ${r.text}</option>`)}</select></label>`)}`;
  }
  const v = a || [], multi = q.type === "multi";
  return html`${head(q)}${multi && html`<p class="hint">Бірнеше дұрыс жауап болуы мүмкін.</p>`}<fieldset class="opts"><legend class="sr">Жауап нұсқалары</legend>${q.options.map((o, i) => html`
    <label class="opt ${multi ? "multi" : ""}"><input type="${multi ? "checkbox" : "radio"}" name="opt" value="${o.id}" ${v.includes(o.id) && "checked"}>
    <span class="letter">${LETTERS[i]}</span><span>${o.text}${img(o.img)}</span></label>`)}</fieldset>`;
}

export function readAnswer(q, form) {
  if (q.type === "match") return Object.fromEntries($$("select", form).filter((s) => s.value).map((s) => [s.name, s.value]));
  return $$("input:checked", form).map((i) => i.value);
}
// Сәйкестендіруде барлық жолы толмаса, жауапсыз деп саналады
export const isAnswered = (q, a) => q.type === "match" ? q.left.every((l) => a?.[l.id]) : Array.isArray(a) && a.length > 0;

// item: { score, max } немесе null (балл көрсетілмейді). a === undefined болса, тек кілт көрсетіледі.
export function reviewCard(q, key, a, item, { keyOnly = false } = {}) {
  let body;
  if (q.type === "match") {
    const name = (id) => q.right.find((r) => r.id === id)?.text || "—", mine = a && typeof a === "object" ? a : {};
    body = q.left.map((l) => { const ok = mine[l.id] === key[l.id]; return html`<div class="pair ${keyOnly ? "" : ok ? "ok" : "bad"}"><b>${l.text}</b>
      ${!keyOnly && html`<span>Оқушы жауабы: ${mine[l.id] ? name(mine[l.id]) : "жауап жоқ"}</span>`}${(keyOnly || !ok) && html`<span>Дұрыс жауап: ${name(key[l.id])}</span>`}</div>`; });
  } else {
    const mine = Array.isArray(a) ? a : [];
    body = html`${q.options.map((o, i) => { const r = key.includes(o.id), m = mine.includes(o.id); return html`<div class="opt view ${r ? "ok" : m ? "bad" : ""}">
      <span class="letter">${LETTERS[i]}</span><span>${o.text}${img(o.img)}</span><span class="marks">${m && html`<em>Оқушы жауабы</em>`}${r && html`<em>Дұрыс жауап</em>`}</span></div>`; })}
      ${!keyOnly && !mine.length && html`<p class="hint">Жауап берілмеген.</p>`}`;
  }
  return html`${item && html`<div class="pts ${item.score === item.max ? "full" : item.score ? "part" : "zero"}">${item.score} / ${item.max} балл</div>`}${head(q)}<div class="opts">${body}</div>`;
}

export const rulesTable = () => html`<details class="card rules"><summary>Балл қалай есептеледі?</summary><div class="scroll"><table class="table">
  <thead><tr><th>Сұрақ түрі</th><th>Шарты</th><th class="num">Балл</th></tr></thead><tbody>
  <tr><td rowspan="2">Бір жауапты, контекстік</td><td>Дұрыс нұсқа таңдалды</td><td class="num">1</td></tr><tr><td>Қате немесе жауап жоқ</td><td class="num">0</td></tr>
  <tr><td>Сәйкестендіру</td><td>Әр дұрыс жұп үшін</td><td class="num">1</td></tr>
  <tr><td rowspan="3">Көп жауапты</td><td>Барлық дұрыс нұсқа белгіленді, қатесі жоқ</td><td class="num">2</td></tr>
  <tr><td>Бір ғана кемшілік бар: бір дұрысы қалып қойған және ең көбі бір артық белгі, немесе бәрі дұрыс, бірақ бір артық белгі бар</td><td class="num">1</td></tr>
  <tr><td>Қалған жағдайда, сондай-ақ рұқсаттан көп нұсқа белгіленсе. Рұқсат: дұрыс нұсқа біреу болса 2, екеу не үшеу болса 3, одан көп болса дұрыс нұсқа санындай</td><td class="num">0</td></tr></tbody></table></div></details>`;
