/* Әр оқушыға өз реті: uid пен тест id-інен туады, сондықтан бет жаңарса да өзгермейді. */
function rng(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(list, seed) {
  const a = [...list], r = rng(seed);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function mixOptions(q, seed) {
  const s = `${seed}|${q.id}`;
  return q.type === "match" ? { ...q, right: shuffle(q.right, s) } : { ...q, options: shuffle(q.options, s) };
}

export function orderFor(questions, seed) {
  const blocks = new Map(); // ортақ мәтіні бар сұрақтар бір блокта қалады
  for (const q of questions) {
    const g = q.group ? "g:" + q.group : "q:" + q.id;
    if (!blocks.has(g)) blocks.set(g, []);
    blocks.get(g).push(q);
  }
  return shuffle([...blocks], seed).flatMap(([g, qs]) => shuffle(qs, `${seed}|${g}`)).map((q) => mixOptions(q, seed));
}
