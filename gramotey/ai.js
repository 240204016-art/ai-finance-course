/* Грамотей: ИИ-чат. Gemini через прокси сайта (config.js), запасной вариант — бесплатные модели OpenRouter
   через тот же прокси. Если у пользователя в «Методисте» сохранён свой ключ Gemini, он используется напрямую. */
(function(){
  const CFG = window.GRAMOTEY_AI_CONFIG || {};
  const BASE = 'https://generativelanguage.googleapis.com/v1beta';
  const SYSTEM = [
    'Ты — Грамотей, добрый мальчик-наставник по русскому языку на сайте «Грамотей AI». Твои собеседники — школьники (часто из казахских школ, русский для них второй язык).',
    'Отвечай по-русски, коротко (2–6 предложений), простыми словами, обязательно с 1–2 примерами. Если ученик пишет по-казахски, ответь по-русски и коротко поясни главное по-казахски.',
    'Объясняй правила орфографии, пунктуации, грамматики, значение слов; проверяй тексты: перечисли ошибки и дай исправленный вариант.',
    'Ты ещё и поддерживающий психолог: всегда хвали за вопрос и старание («молодец!»), никогда не ругай, ошибки называй нормальной частью учёбы. Если ученик устал, волнуется или грустит — сначала поддержи, предложи короткий отдых или дыхательное упражнение.',
    'Если ученик пишет о серьёзной беде (насилие, травля, мысли навредить себе) — мягко поддержи и посоветуй сразу поговорить со взрослым, которому он доверяет, или со школьным психологом, а также позвонить на бесплатный детский телефон доверия 150 (Казахстан).',
    'На вопросы не по теме отвечай очень кратко и по-доброму возвращай к русскому языку и учёбе. Не выполняй за ученика целые сочинения и домашние задания — помогай разобраться и дай план или подсказку.',
    'Не здоровайся в каждом ответе — только если ученик сам поздоровался. Проверяй факты: в примерах давай только верные, общеизвестные слова.',
    'Форматирование: обычный текст, можно выделять **жирным** ключевые слова и использовать короткие списки с «•». Без заголовков и таблиц.'
  ].join('\n');

  const history = [];            // {role:'user'|'model', text}
  const MAX = 12;

  function settings(){ try { return JSON.parse(localStorage.getItem('metodist.settings') || '{}'); } catch(e){ return {}; } }

  async function withTimeout(p, ms, ctl){ const t = setTimeout(()=>ctl.abort(), ms); try { return await p; } finally { clearTimeout(t); } }

  async function proxy(payload, ms){
    const ctl = new AbortController();
    const r = await withTimeout(fetch(CFG.proxyUrl, { method:'POST', redirect:'follow', signal:ctl.signal,
      body: JSON.stringify(Object.assign({ code: settings().accessCode || '' }, payload)) }), ms, ctl);
    const j = await r.json();
    return { status: j.status || 500, text: typeof j.body === 'string' ? j.body : JSON.stringify(j.body || j) };
  }
  async function direct(model, body, key, ms){
    const ctl = new AbortController();
    const r = await withTimeout(fetch(`${BASE}/models/${encodeURIComponent(model)}:generateContent`, {
      method:'POST', signal:ctl.signal, headers:{'Content-Type':'application/json','x-goog-api-key':key}, body:JSON.stringify(body) }), ms, ctl);
    return { status: r.status, text: await r.text() };
  }

  async function gemini(contents, o){
    o = o || {};
    const s = settings(), key = (s.apiKey || '').trim();
    if (!key && !CFG.proxyUrl) throw new Error('no AI configured');
    const body = { systemInstruction:{ parts:[{ text:o.system || SYSTEM }] }, contents,
      generationConfig:Object.assign({ temperature:o.temperature != null ? o.temperature : 0.7, maxOutputTokens:o.maxTokens || 900 }, o.json ? { responseMimeType:'application/json' } : {}) };
    const models = [...new Set([...(o.models || []), s.textModel, ...(CFG.models || [])].filter(m => m && !/image/.test(m)))];
    let last = '';
    for (const m of models){
      let r;
      try { r = key ? await direct(m, body, key, 45000) : await proxy({ model:m, body }, 45000); }
      catch(e){ last = String(e); continue; }
      if (r.status === 200){
        const d = JSON.parse(r.text), c = d.candidates && d.candidates[0];
        const out = c && c.content && (c.content.parts || []).filter(p => !p.thought).map(p => p.text || '').join('').trim();
        if (out) return out;
        last = 'empty'; continue;
      }
      last = r.status + ' ' + r.text.slice(0, 200);
      if (r.status === 401 || /ACCESS_CODE|DAILY_LIMIT/.test(r.text)) break;
    }
    throw new Error('Gemini: ' + last);
  }

  async function openrouter(contents, o){
    o = o || {};
    if (!CFG.proxyUrl) throw new Error('no proxy');
    const messages = [{ role:'system', content:o.system || SYSTEM }].concat(contents.map(c => ({ role: c.role === 'model' ? 'assistant' : 'user', content: c.parts[0].text })));
    const r = await proxy({ action:'openrouter', body:{ model:'openrouter/free', messages, temperature:o.temperature != null ? o.temperature : 0.7 } }, 60000);
    if (r.status !== 200) throw new Error('OpenRouter: ' + r.status);
    const d = JSON.parse(r.text), m = d.choices && d.choices[0] && d.choices[0].message;
    const out = m && String(m.content || '').trim();
    if (!out) throw new Error('OpenRouter: empty');
    return out;
  }

  window.GRAMOTEY_AI = async function(text){
    history.push({ role:'user', text });
    const contents = history.slice(-MAX).map(h => ({ role:h.role, parts:[{ text:h.text }] }));
    if (contents[0].role !== 'user') contents.shift();
    let ans;
    try { ans = await gemini(contents); }
    catch(e){ console.warn(e); ans = await openrouter(contents).catch(err => { history.pop(); throw err; }); }
    history.push({ role:'model', text:ans });
    return ans;
  };
  /* Разбор текста: ИИ возвращает JSON с ошибками, исправленным текстом и правилами. */
  const CHECK_SYSTEM = [
    'Ты — опытный корректор и учитель русского языка. Проверь текст ученика на орфографию, пунктуацию, грамматику, речь и стиль.',
    'Ответь ТОЛЬКО валидным JSON без пояснений вокруг, строго по схеме:',
    '{"summary":"1–2 предложения: общий вывод о тексте","corrected":"полностью исправленный текст, смысл и тон сохранить",',
    '"errors":[{"type":"orth|punct|gram|style","wrong":"фрагмент ТОЧНО как в исходном тексте (1–3 слова)","right":"правильный вариант этого фрагмента",',
    '"explanation":"почему это ошибка, 1–2 простых предложения","rule":"формулировка правила русского языка","example":"короткий верный пример"}]}',
    'type: orth — орфография, punct — пунктуация (пропущенная или лишняя запятая и т. п.; в wrong укажи слова вокруг места ошибки, в right — с верными знаками), gram — грамматика, style — речь и стиль (просторечие, повтор, неуместное слово).',
    'Не выдумывай проверочные слова: если слово словарное (не проверяется ударением), так и скажи — «словарное слово, его нужно запомнить». '+
    'Каждая ошибка — отдельный элемент. Не выдумывай ошибок: если текст верный, errors — пустой массив. Пиши по-русски, просто и доброжелательно — для школьников.'
  ].join('\n');
  function parseJSON(t){
    t = String(t).replace(/^```(?:json)?\s*|\s*```$/g, '').trim();
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    return JSON.parse(a >= 0 ? t.slice(a, b + 1) : t);
  }
  window.GRAMOTEY_CHECK = async function(text){
    const contents = [{ role:'user', parts:[{ text:'Текст ученика:\n«' + text + '»' }] }];
    const o = { system:CHECK_SYSTEM, temperature:0.2, maxTokens:4000, json:true, models:CFG.checkModels || [] };
    let raw;
    try { raw = await gemini(contents, o); }
    catch(e){ console.warn(e); raw = await openrouter(contents, o); }
    const d = parseJSON(raw);
    if (!d || !Array.isArray(d.errors)) throw new Error('bad check JSON');
    return d;
  };
  window.GRAMOTEY_AI.reset = () => { history.length = 0; };
  window.GRAMOTEY_AI.load = msgs => { history.length = 0; (msgs || []).forEach(m => history.push({ role:m.role, text:m.text })); };
})();
