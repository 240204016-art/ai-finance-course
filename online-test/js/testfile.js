/* Мұғалім жүктейтін JSON-ды тексереді және екіге бөледі:
   questions (дұрыс жауапсыз, tests/ жазбасына) және answers (keys/ жазбасына). */

const TYPES = ["single", "context", "multi", "match"];
const IMG = /^img\/[\w-]+(\/[\w-]+)*\.(webp|png|jpe?g)$/i;
const isStr = (s) => typeof s === "string" && s.trim() !== "";

export function splitTestFile(file) {
  const errors = [];
  const questions = [];
  const answers = {};
  if (!file || typeof file !== "object" || !Array.isArray(file.questions)) return { errors: ["Файл пішімі дұрыс емес: questions тізімі жоқ."] };
  if (!/^[a-z0-9-]{1,60}$/.test(file.id || "")) errors.push("id тек кіші латын әрпі, сан және сызықшадан тұруы керек.");
  if (!isStr(file.title)) errors.push("Тест аты (title) жоқ.");
  if (file.minutes !== undefined && !(Number.isInteger(file.minutes) && file.minutes >= 1 && file.minutes <= 600)) errors.push("minutes 1 мен 600 аралығындағы бүтін сан болуы керек.");
  if (!file.questions.length) errors.push("Бірде-бір сұрақ жоқ.");

  const seen = new Set();
  file.questions.forEach((q, i) => {
    const at = `${i + 1}-сұрақ: `;
    const bad = (m) => errors.push(at + m);
    if (!q || typeof q !== "object") return bad("бос.");
    if (!/^q\d+$/.test(q.id || "")) return bad("id жоқ немесе қате.");
    if (seen.has(q.id)) return bad(`id қайталанған (${q.id}).`);
    seen.add(q.id);
    if (!TYPES.includes(q.type)) return bad("түрі белгісіз.");
    if (!isStr(q.text)) bad("мәтіні жоқ.");
    if (q.img && !IMG.test(q.img)) bad("сурет жолы қате.");
    if (q.type === "context" && !isStr(q.context)) bad("ортақ мәтіні жоқ.");

    const items = (list, name) => {
      if (!Array.isArray(list) || list.length < (name === "сол жақ" ? 1 : 2)) { bad(`${name} нұсқалары жеткіліксіз.`); return []; }
      const ids = new Set();
      return list.map((o) => {
        if (!o || !isStr(o.id) || ids.has(o.id)) bad(`${name} нұсқасының id мәні қате.`);
        else ids.add(o.id);
        if (!isStr(o?.text) && !o?.img) bad(`${name} нұсқасы бос.`);
        if (o?.img && !IMG.test(o.img)) bad("нұсқа суретінің жолы қате.");
        return { id: String(o?.id), text: String(o?.text ?? ""), ...(o?.img ? { img: o.img } : {}) };
      });
    };

    // Тек белгілі өрістер көшіріледі: correct өрісі tests/ жазбасына түсе алмайды.
    const clean = { id: q.id, type: q.type, text: String(q.text ?? "") };
    if (q.img) clean.img = q.img;
    if (isStr(q.context)) { clean.context = q.context; clean.group = String(q.group || q.id); }

    if (q.type === "match") {
      clean.left = items(q.left, "сол жақ");
      clean.right = items(q.right, "оң жақ");
      const c = q.correct && !Array.isArray(q.correct) && typeof q.correct === "object" ? q.correct : {};
      const pairs = {};
      for (const l of clean.left) {
        if (!clean.right.some((r) => r.id === c[l.id])) bad("жұбы белгіленбеген.");
        else pairs[l.id] = c[l.id];
      }
      answers[q.id] = pairs;
    } else {
      clean.options = items(q.options, "жауап");
      const c = Array.isArray(q.correct) ? [...new Set(q.correct)] : [];
      if (!c.length) bad("дұрыс жауабы белгіленбеген.");
      if (c.some((id) => !clean.options.some((o) => o.id === id))) bad("дұрыс жауабы нұсқалар ішінде жоқ.");
      if (q.type !== "multi" && c.length > 1) bad("бір жауапты сұрақта бірнеше дұрыс жауап тұр.");
      answers[q.id] = c;
    }
    questions.push(clean);
  });
  return { errors, id: file.id, title: file.title, minutes: file.minutes, questions, answers };
}

export const TYPE_NAMES = { single: "Бір жауапты", context: "Контекстік", multi: "Көп жауапты", match: "Сәйкестендіру" };
