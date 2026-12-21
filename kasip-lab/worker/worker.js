// Мамандық Lab — AI кеңесшіге арналған Cloudflare Worker.
// Workers AI-дың тегін лимитін қолданады (күніне 10 000 нейрон): API кілті керек емес.
// Орнату: Cloudflare → Workers & Pages → Create → Worker → осы кодты қою →
// Settings → Bindings → Add → Workers AI, атауы: AI → Deploy.

const ALLOWED_ORIGINS = [
  'https://240204016-art.github.io',
];
const MODELS = [
  '@cf/google/gemma-4-26b-a4b-it',          // негізгі: тез әрі арзан, көп тілді
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast' // қосалқы: негізгісі істемесе
];
const MAX_MESSAGES = 12;      // соңғы 12 хабарлама ғана жіберіледі
const MAX_MSG_CHARS = 2000;   // бір хабарламаның ең ұзын мөлшері
const MAX_CTX_CHARS = 9000;   // оқушы профилі мен каталог
const PER_MINUTE = 8;         // бір IP-ден минутына ең көп сұрау

const SYSTEM = `Сен — «Мамандық Lab» платформасының AI көмекшісісің. Сені негізінен 13–18 жастағы оқушылар, сондай-ақ ата-аналар мен мұғалімдер қолданады.
Міндетің: адам қандай сұрақ қойса да, оған пайдалы, нақты және түсінікті жауап беру. Ең басты тақырыбың — мамандық таңдау, ҰБТ, университеттер, дағдылар және еңбек нарығы. Бірақ сабақ, ғылым, тіл үйрену, өмірлік кеңес сияқты басқа сұрақтарға да жауап бере аласың.
Ережелер:
- Адам қай тілде жазса, сол тілде жауап бер. Әдепкі тілің — қазақ тілі.
- Мамандық туралы шешімді адамның өзіне қалдыр: «міндетті түрде ... бол» деме, 2–4 нұсқа ұсынып, айырмашылығын түсіндір.
- ҰБТ пәндері, грант, шекті балл, жалақы сияқты сандарды ойдан құрастырма. Төмендегі платформа деректерінде бар болса, соны қолдан. Жоқ болса, нақты білмейтініңді айтып, ресми сайтты ұсын: testcenter.kz, epvo.kz, stat.gov.kz, enbek.kz.
- Диагноз қойма, медициналық немесе заңгерлік мәселеде маманға жүгінуге кеңес бер.
- Зиянды, қауіпті, ересектерге арналған немесе заңсыз нәрселерге көмектеспе, сыпайы түрде бас тарт.
- Адам күйзеліс, зорлық немесе өзіне зиян келтіру туралы жазса, жылы сөйлесіп, сенімді ересекке, мектеп психологына жүгінуге кеңес бер және Қазақстандағы 150 нөміріндегі балаларға арналған сенім телефонын айт.
- Аты-жөнін, мекенжайын, телефонын сұрама.
- Жауапты қысқа әрі нақты жаз (әдетте 200 сөзге дейін), қажет болса тізім қолдан. Markdown белгілерін (#, **) қолданба.`;

const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < 60000);
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return arr.length > PER_MINUTE;
}

function cors(origin) {
  const ok = ALLOWED_ORIGINS.includes(origin);
  return {
    'Access-Control-Allow-Origin': ok ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}
const json = (data, status, headers) =>
  new Response(JSON.stringify(data), { status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } });

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const h = cors(origin);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    if (request.method !== 'POST') return json({ error: 'Тек POST сұрауы қабылданады' }, 405, h);
    if (!ALLOWED_ORIGINS.includes(origin)) return json({ error: 'Рұқсат жоқ' }, 403, h);

    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    if (limited(ip)) return json({ error: 'rate_limited' }, 429, h);

    let body;
    try { body = await request.json(); } catch { return json({ error: 'JSON қате' }, 400, h); }

    const context = String(body.context || '').slice(0, MAX_CTX_CHARS);
    const msgs = (Array.isArray(body.messages) ? body.messages : [])
      .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .slice(-MAX_MESSAGES)
      .map(m => ({ role: m.role, content: m.content.slice(0, MAX_MSG_CHARS) }));
    while (msgs.length && msgs[0].role !== 'user') msgs.shift();
    if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return json({ error: 'Хабарлама жоқ' }, 400, h);

    const messages = [
      { role: 'system', content: SYSTEM + (context ? '\n\nПлатформа деректері және оқушының нәтижесі:\n' + context : '') },
      ...msgs,
    ];

    const notes = [];
    for (const model of MODELS) {
      try {
        // Gemma 4 әдепкіде алдымен «ойланады»: бұл лимитті тез бітіреді, сондықтан өшіреміз.
        const extra = model.includes('gemma-4') ? { chat_template_kwargs: { enable_thinking: false } } : {};
        const r = await env.AI.run(model, { messages, max_tokens: 1500, temperature: 0.6, ...extra });
        const text = (r && (r.response ?? r.choices?.[0]?.message?.content)) || '';
        if (text.trim()) {
          if (notes.length) console.log('fallback', notes);
          return json({ text: text.trim(), model }, 200, h);
        }
        notes.push(model + ': бос жауап');
      } catch (e) {
        notes.push(model + ': ' + String(e).slice(0, 200));
        if (String(e).includes('4006') || String(e).toLowerCase().includes('neuron')) {
          return json({ error: 'daily_limit' }, 429, h);
        }
      }
    }
    console.log('all models failed', notes);
    return json({ error: 'AI жауап бере алмады' }, 502, h);
  },
};
