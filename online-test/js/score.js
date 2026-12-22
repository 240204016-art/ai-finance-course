/* БАЛЛ ЕСЕБІ. Бүкіл сайтта балл тек осы файлда есептеледі:
   нәтиже беті де, қатемен жұмыс та, мұғалім кабинеті де осыны қолданады. */

export function maxScore(q) {
  if (q.type === "multi") return 2;
  if (q.type === "match") return q.left.length;
  return 1; // single, context
}

// key: дұрыс нұсқалардың id тізімі, ал match үшін { сол: оң }. answer: оқушы жауабы, дәл сол пішімде.
export function scoreQuestion(q, key, answer) {
  if (q.type === "match") {
    const a = answer && typeof answer === "object" && !Array.isArray(answer) ? answer : {};
    return q.left.filter((l) => Object.hasOwn(a, l.id) && a[l.id] === key[l.id]).length;
  }
  const right = new Set(key);
  const marked = new Set(Array.isArray(answer) ? answer : []); // қайталанған белгі бір рет саналады
  const k = right.size;
  let c = 0;
  for (const id of marked) if (right.has(id)) c++;
  const w = marked.size - c;
  const n = c + w;

  if (q.type !== "multi") return c === 1 && w === 0 ? 1 : 0;

  if (n === 0) return 0;
  if (n > Math.max(Math.min(k + 1, 3), k)) return 0;
  if (w === 0 && c === k) return 2;
  if ((w === 0 || w === 1) && c >= Math.max(k - 1, 1)) return 1;
  return 0;
}

export function scoreTest(questions, keys, answers) {
  const items = {};
  const out = { score: 0, max: 0, percent: 0, full: 0, part: 0, wrong: 0, items };
  for (const q of questions) {
    const max = maxScore(q);
    const score = scoreQuestion(q, keys[q.id], (answers || {})[q.id]);
    items[q.id] = { score, max };
    out.score += score;
    out.max += max;
    if (score === max) out.full++;
    else if (score > 0) out.part++;
    else out.wrong++;
  }
  out.percent = out.max ? Math.round((out.score / out.max) * 100) : 0;
  return out;
}
