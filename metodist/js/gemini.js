/* Gemini API. Екі режим: (1) сайттың прокси-сервері арқылы — кілт серверде (config.js → proxyUrl);
   (2) мұғалімнің өз кілті — тек осы браузердің localStorage-ында. Өз кілті енгізілсе, ол басым. */
(function () {
  const BASE = 'https://generativelanguage.googleapis.com/v1beta';
  const LS = 'metodist.settings';

  const DEFAULTS = {
    apiKey: '',
    textModel: 'gemini-3.5-flash-lite',
    imageModel: 'gemini-2.5-flash-image',
    openrouterKey: '',
  };
  const OPENROUTER = 'https://openrouter.ai/api/v1/chat/completions';
  const POLLINATIONS = 'https://image.pollinations.ai/prompt/';

  function getSettings() {
    try { return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem(LS) || '{}')); }
    catch (e) { return Object.assign({}, DEFAULTS); }
  }
  function saveSettings(s) { localStorage.setItem(LS, JSON.stringify(s)); }
  function proxyUrl() { return ((window.METODIST_CONFIG || {}).proxyUrl || '').trim(); }
  /* 'own' — өз кілті, 'proxy' — сайттың кілті, null — ештеңе жоқ */
  function mode() { const s = getSettings(); return s.apiKey ? 'own' : (proxyUrl() ? 'proxy' : (s.openrouterKey ? 'own' : null)); }
  function hasGemini() { return !!(getSettings().apiKey || proxyUrl()); }
  function hasFallback() { return !!(getSettings().openrouterKey || proxyUrl()); }
  /* Gemini лимиті біткенде немесе ұзақ жүктелгенде оны біраз уақыт айналып өтеміз */
  let geminiPauseUntil = 0;

  async function viaProxy(payload, signal) {
    let r;
    try {
      r = await fetch(proxyUrl(), { method: 'POST', body: JSON.stringify(Object.assign({ code: getSettings().accessCode || '' }, payload)), signal, redirect: 'follow' });
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      throw new GeminiError('Нет связи с сервером сайта (прокси). Проверьте интернет.', 0);
    }
    let j;
    try { j = await r.json(); } catch (e) { throw new GeminiError('Прокси вернул непонятный ответ. Проверьте, что он развёрнут как веб-приложение с доступом «Все».', 0); }
    return new Response(j.body, { status: j.status || 500 });
  }

  class GeminiError extends Error {
    constructor(msg, status) { super(msg); this.status = status; }
  }

  function googleMsg(raw) {
    try { const j = JSON.parse(raw); return (j.error && (j.error.message || j.error.status)) || ''; }
    catch (e) { return String(raw || '').slice(0, 200); }
  }
  function friendly(status, raw) {
    const t = String(raw || '');
    const g = googleMsg(raw);
    const tail = g ? '\nОтвет Google: ' + g.slice(0, 260) : '';
    if (/API key not valid|API_KEY_INVALID/i.test(t)) return 'Ключ Gemini не подходит: скопируйте его заново целиком из Google AI Studio.' + tail;
    if (/ACCESS_CODE/.test(t)) return 'Неверный код доступа к сайту. Введите код в «Настройках».';
    if (/DAILY_LIMIT|GEMINI_API_KEY|Ошибка прокси/.test(t)) return (googleMsg(raw) || 'Ошибка прокси.');
    if (/location is not supported|User location/i.test(t)) return 'Gemini API недоступен из вашего региона или сети (попробуйте другую сеть).' + tail;
    if (/leaked/i.test(t)) return 'Google заблокировал этот ключ как «утёкший». Создайте новый ключ в Google AI Studio.' + tail;
    if (/referer|referrer|API_KEY_HTTP_REFERRER_BLOCKED|API_KEY_SERVICE_BLOCKED|blocked/i.test(t)) return 'У ключа стоят ограничения (сайты/API), и они не пускают этот сайт. Снимите ограничения ключа или создайте новый ключ в Google AI Studio.' + tail;
    if (/SERVICE_DISABLED|has not been used|is disabled/i.test(t)) return 'В проекте Google не включён Generative Language API. Создайте ключ именно в Google AI Studio (aistudio.google.com/apikey).' + tail;
    if (status === 403) return 'Доступ запрещён (403).' + (tail || ' Проверьте ключ в Google AI Studio.');
    if (status === 404) return 'Модель не найдена (404). Нажмите в «Настройках» «Проверить ключ» и выберите модель из списка.' + tail;
    if (status === 429) return (/PerDay|per day|daily/i.test(t) ? 'Дневной лимит Gemini исчерпан. Он обновится около 13:00 по времени Казахстана.' : 'Слишком много запросов в минуту (429). Подождите минуту и повторите.') + tail;
    if (status >= 500) return 'Серверы Gemini сейчас перегружены (' + status + '). Я повторил несколько раз — не помогло. Подождите 1–2 минуты и нажмите ещё раз.';
    return 'Ошибка Gemini (' + status + ').' + tail;
  }

  /* Модельдерді рейтингтеу: жаңа нұсқа, тұрақты (preview/exp емес), мәтінге flash, суретке image */
  function rankModels(kind, ids) {
    const ver = id => { const m = id.match(/gemini-(\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : 0; };
    const ok = kind === 'imageModel'
      ? ids.filter(id => /^gemini-.*image/.test(id) && !/tts|live|embedding/.test(id))
      : ids.filter(id => /^gemini-.*flash/.test(id) && !/image|tts|live|audio|embedding|thinking|computer/.test(id));
    const score = id => ver(id) * 10 - (/preview|exp/.test(id) ? 3 : 0) - (/lite/.test(id) ? 1 : 0) - (/\d{2,}$|-\d{3}$/.test(id) ? 0.5 : 0);
    return ok.sort((a, b) => score(b) - score(a));
  }
  let cachedIds = null;
  async function modelIds() {
    if (cachedIds) return cachedIds;
    try { cachedIds = (await listModels(mode() === 'own' ? getSettings().apiKey : '')).map(m => m.id); } catch (e) { cachedIds = []; }
    return cachedIds;
  }

  async function post(model, body, signal) {
    const s = getSettings();
    if (mode() === 'proxy') return viaProxy({ model, body }, signal);
    try {
      return await fetch(`${BASE}/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': s.apiKey },
        body: JSON.stringify(body),
        signal,
      });
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      throw new GeminiError('Нет связи с Gemini. Проверьте интернет.', 0);
    }
  }

  function sleep(ms, signal) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(resolve, ms);
      if (signal) signal.addEventListener('abort', () => { clearTimeout(t); reject(new DOMException('aborted', 'AbortError')); }, { once: true });
    });
  }
  function notify(msg) { window.dispatchEvent(new CustomEvent('gemini-status', { detail: msg })); }

  /* Gemini 3 Flash әдепкіде ұзақ «ойланады» — сабақ материалына бұл қажет емес, деңгейін төмендетеміз */
  const noThink = new Set();
  function withThinking(model, body) {
    if (!/^gemini-[3-9]/.test(model) || /lite|image/.test(model) || noThink.has(model) || !body.generationConfig || body.generationConfig.responseModalities) return body;
    const g = Object.assign({}, body.generationConfig, { thinkingConfig: { thinkingLevel: 'low' } });
    return Object.assign({}, body, { generationConfig: g });
  }

  /* kind: 'textModel' | 'imageModel'. Модель жабылса (404), Google ұсынған немесе ең жаңа модельге өзі ауысады. */
  async function call(kind, body, signal) {
    const s = getSettings();
    if (!mode()) throw new GeminiError('Нет ключа Gemini. Откройте «Настройки» и вставьте ключ из Google AI Studio.', 0);
    let model = s[kind];
    const tried = [];
    let res, text;
    let busy = 0, persist = model;
    for (let attempt = 0; attempt < 8; attempt++) {
      tried.push(model);
      window.dispatchEvent(new CustomEvent('ai-model', { detail: model }));
      const b = withThinking(model, body);
      res = await post(model, b, signal);
      text = await res.text();
      if (res.ok) break;
      if (res.status === 400 && b !== body && /thinking/i.test(text)) { noThink.add(model); tried.pop(); continue; }
      const gone = res.status === 404 || (res.status === 400 && /no longer available|deprecated|not found|not supported for generateContent/i.test(text));
      const perDay = /PerDay|per day|daily/i.test(text);
      const overloaded = [500, 502, 503, 504].includes(res.status) || (res.status === 429 && !perDay);
      if (!gone && !overloaded) break;
      if (overloaded) {
        busy++;
        const hinted = parseInt((text.match(/"retryDelay"\s*:\s*"(\d+)s"/) || [])[1], 10);
        const maxBusy = kind === 'textModel' && hasFallback() ? 1 : 3;
        if (busy <= maxBusy && !(res.status === 429 && busy > 1)) {
          const wait = res.status === 429 && hinted && hinted <= 45 ? hinted : [3, 6, 12][busy - 1];
          notify('Gemini перегружен (' + res.status + '), повторяю через ' + wait + ' с…');
          await sleep(wait * 1000, signal);
          tried.pop();
          continue;
        }
      }
      // модель жабылған немесе ұзақ жүктелген: басқа модельге ауысамыз
      const sugg = gone ? (text.match(/use (?:models\/)?(gemini-[a-z0-9.\-]+[a-z0-9])/i) || [])[1] : null;
      const cands = [];
      if (sugg && (kind !== 'imageModel' || /image/.test(sugg))) cands.push(sugg);
      rankModels(kind, await modelIds()).forEach(id => cands.push(id));
      const next = cands.find(id => !tried.includes(id));
      if (!next) break;
      if (!gone && kind === 'textModel' && hasFallback() && tried.length >= 2) break; // резервке өтеміз
      if (gone) persist = next; // жабылған модельді біржола ауыстырамыз; уақытша жүктемеде — жоқ
      notify(gone ? 'Модель ' + model + ' недоступна, пробую ' + next + '…' : 'Модель перегружена, пробую ' + next + '…');
      model = next; busy = 0;
    }
    if (!res.ok) {
      const perDay = /PerDay|per day|daily/i.test(text);
      if (kind !== 'textModel') { /* суреттің лимиті бөлек */ }
      else if (res.status === 429 && perDay) geminiPauseUntil = Date.now() + 60 * 60 * 1000;
      else if (res.status === 429 || res.status >= 500) geminiPauseUntil = Date.now() + 3 * 60 * 1000;
      throw new GeminiError(friendly(res.status, text), res.status);
    }
    if (res.ok && persist !== s[kind]) { const ns = getSettings(); ns[kind] = persist; saveSettings(ns); }
    let data;
    try { data = JSON.parse(text); } catch (e) { throw new GeminiError('Gemini вернул непонятный ответ.', res.status); }
    const cand = data.candidates && data.candidates[0];
    if (!cand) {
      const why = data.promptFeedback && data.promptFeedback.blockReason;
      throw new GeminiError(why ? 'Запрос заблокирован фильтром Gemini: ' + why : 'Gemini не вернул ответа.', 200);
    }
    return cand;
  }

  function parseJSON(text) {
    let t = String(text || '').trim();
    t = t.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    try { return JSON.parse(t); } catch (e) { /* ниже */ }
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a >= 0 && b > a) {
      try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { /* ниже */ }
    }
    throw new GeminiError('ИИ вернул ответ не в том формате. Нажмите «Сгенерировать» ещё раз.', 200);
  }

  /* Қосалқы ИИ — OpenRouter, тек тегін модельдер (openrouter/free маршрутизаторы өзі таңдайды) */
  async function fallbackJSON({ system, contents, temperature, signal }) {
    const s = getSettings();
    const messages = [{ role: 'system', content: system }].concat(contents.map(c => ({
      role: c.role === 'model' ? 'assistant' : 'user',
      content: (c.parts || []).map(p => p.text || '').join('\n'),
    })));
    messages[messages.length - 1].content += '\n\nОтветь строго одним JSON-объектом, без пояснений и без ```.';
    const body = { model: 'openrouter/free', messages, temperature: temperature == null ? 0.7 : temperature, response_format: { type: 'json_object' } };
    window.dispatchEvent(new CustomEvent('ai-model', { detail: 'OpenRouter' }));
    let last = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      let res;
      if (s.openrouterKey) {
        try {
          res = await fetch(OPENROUTER, { method: 'POST', signal, body: JSON.stringify(body),
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.openrouterKey, 'X-Title': 'Metodist AI' } });
        } catch (e) { if (e.name === 'AbortError') throw e; throw new GeminiError('Нет связи с OpenRouter.', 0); }
      } else if (proxyUrl()) res = await viaProxy({ action: 'openrouter', body }, signal);
      else throw new GeminiError('NO_FALLBACK', 0);
      const text = await res.text();
      if (/NO_FALLBACK/.test(text)) throw new GeminiError('NO_FALLBACK', 0);
      let data = null; try { data = JSON.parse(text); } catch (e) { /* төменде */ }
      if (!res.ok || !data || data.error) {
        const msg = (data && data.error && data.error.message) || googleMsg(text) || ('ошибка ' + res.status);
        last = new GeminiError('OpenRouter: ' + msg, res.status);
        if ([400, 401, 402, 403].includes(res.status)) throw last;
        if (res.status === 429 && /day|daily/i.test(msg)) throw new GeminiError('Дневной лимит резервного ИИ (OpenRouter) тоже исчерпан.', 429);
        await sleep(2500 * (attempt + 1), signal);
        continue;
      }
      const m = data.choices && data.choices[0] && data.choices[0].message;
      const out = m && (typeof m.content === 'string' ? m.content : (m.content || []).map(p => p.text || '').join(''));
      try { return parseJSON(out); }
      catch (e) { last = new GeminiError('Резервный ИИ вернул ответ не в том формате.', 200); notify('Резервный ИИ ответил не по формату, пробую другую модель…'); }
    }
    throw last || new GeminiError('Резервный ИИ не ответил.', 0);
  }

  /* Текст → JSON: алдымен Gemini, ол істемесе — қосалқы ИИ */
  const HEDGE_MS = (window.METODIST_CONFIG || {}).hedgeMs || 75000; // Gemini осынша уақытта жауап бермесе, резервті қатар іске қосамыз
  function linked(outer) {
    const c = new AbortController();
    if (outer) { if (outer.aborted) c.abort(); else outer.addEventListener('abort', () => c.abort(), { once: true }); }
    return c;
  }
  async function generateJSON(opts) {
    const contents = (opts.history || []).concat([{ role: 'user', parts: [{ text: opts.prompt }] }]);
    const outer = opts.signal;
    const provider = p => window.dispatchEvent(new CustomEvent('ai-provider', { detail: p }));
    const fb = (why, signal) => {
      notify((why ? why + ' ' : '') + 'Подключаю резервный ИИ (OpenRouter, бесплатные модели)…');
      return fallbackJSON(Object.assign({}, opts, { contents, signal }));
    };
    if (!hasGemini()) { const r = await fb('', outer); provider('openrouter'); return r; }
    if (Date.now() < geminiPauseUntil && hasFallback()) {
      try { const r = await fb('Gemini недавно был перегружен.', outer); provider('openrouter'); return r; }
      catch (e) { if (e.name === 'AbortError') throw e; /* Gemini-ді қайта көреміз */ }
    }
    if (!hasFallback()) { const r = await geminiJSON(Object.assign({}, opts, { signal: outer }), contents); provider('gemini'); return r; }

    const cg = linked(outer), cf = linked(outer);
    return new Promise((resolve, reject) => {
      let done = false, gErr = null, fErr = null, fStarted = false, gDone = false;
      const end = (fn, v) => { if (done) return; done = true; clearTimeout(timer); fn(v); };
      const fail = () => {
        if (outer && outer.aborted) return end(reject, new DOMException('aborted', 'AbortError'));
        if (!gDone || (fStarted && !fErr)) return; // біреуі әлі жұмыс істеп жатыр
        if (!fErr || fErr.message === 'NO_FALLBACK') return end(reject, gErr);
        end(reject, new GeminiError(gErr.message + '\n\nРезервный ИИ тоже не помог: ' + fErr.message, gErr.status));
      };
      const startF = why => {
        if (fStarted || done) return; fStarted = true;
        fb(why, cf.signal).then(v => { cg.abort(); provider('openrouter'); end(resolve, v); },
          e => { fErr = e; if (gDone || e.name === 'AbortError') fail(); });
      };
      const timer = setTimeout(() => startF('Gemini отвечает слишком долго.'), HEDGE_MS);
      geminiJSON(Object.assign({}, opts, { signal: cg.signal }), contents).then(v => { cf.abort(); provider('gemini'); end(resolve, v); },
        e => {
          gDone = true; gErr = e;
          if (e.name === 'AbortError' || /ACCESS_CODE|код доступа/.test(e.message)) {
            if (outer && outer.aborted) return fail();
            if (/ACCESS_CODE|код доступа/.test(e.message)) return end(reject, e);
            return; // резерв жеңді
          }
          if (!fStarted) startF('Gemini не ответил.'); else fail();
        });
    });
  }

  async function geminiJSON({ system, temperature, signal, maxTokens }, contents) {
    const cand = await call('textModel', {
      systemInstruction: { parts: [{ text: system }] },
      contents,
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: temperature == null ? 0.8 : temperature,
        maxOutputTokens: maxTokens || 16384,
      },
    }, signal);
    const parts = (cand.content && cand.content.parts) || [];
    const text = parts.filter(p => !p.thought && p.text).map(p => p.text).join('');
    if (!text && cand.finishReason) throw new GeminiError('Gemini прервал ответ: ' + cand.finishReason, 200);
    if (cand.finishReason === 'MAX_TOKENS') {
      try { return parseJSON(text); }
      catch (e) { throw new GeminiError('Ответ получился слишком длинным и оборвался. Попросите сократить или повторите.', 200); }
    }
    return parseJSON(text);
  }

  /* Қосалқы сурет: Pollinations.ai (кілтсіз, баяулау) */
  async function pollinations(prompt, aspect, signal) {
    const [w, h] = ({ '16:9': [1280, 720], '4:3': [1024, 768], '3:4': [768, 1024], '9:16': [720, 1280], '1:1': [1024, 1024] })[aspect] || [1024, 768];
    const url = POLLINATIONS + encodeURIComponent(String(prompt).slice(0, 700)) + `?width=${w}&height=${h}&nologo=true&seed=${Math.floor(Math.random() * 1e6)}`;
    let res;
    try { res = await fetch(url, { signal }); }
    catch (e) { if (e.name === 'AbortError') throw e; throw new GeminiError('Нет связи с Pollinations.', 0); }
    const blob = await res.blob();
    if (!res.ok || !/^image\//.test(blob.type)) throw new GeminiError('Pollinations не вернул картинку (' + res.status + ').', res.status);
    return await new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => bad(new GeminiError('Не удалось прочитать картинку.', 0)); r.readAsDataURL(blob); });
  }

  /* Сурет → dataURL: алдымен Gemini, ол істемесе — Pollinations */
  async function generateImage(opts) {
    if (!hasGemini()) return pollinations(opts.prompt, opts.aspect, opts.signal);
    try { return await geminiImage(opts); }
    catch (e) {
      if (e.name === 'AbortError' || /ACCESS_CODE|код доступа/.test(e.message)) throw e;
      notify('Gemini не нарисовал картинку — пробую резервный генератор (Pollinations)…');
      try { return await pollinations(opts.prompt, opts.aspect, opts.signal); }
      catch (e2) { if (e2.name === 'AbortError') throw e2; throw new GeminiError(e.message + '\n\nРезервный генератор тоже не помог: ' + e2.message, e.status); }
    }
  }

  async function geminiImage({ prompt, aspect, signal }) {
    const body = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
    };
    if (aspect) body.generationConfig.imageConfig = { aspectRatio: aspect };
    let cand;
    try { cand = await call('imageModel', body, signal); }
    catch (e) {
      // Ескі модельдер imageConfig білмеуі мүмкін — онсыз қайталаймыз
      if (aspect && e.status === 400 && !/key/i.test(e.message)) {
        delete body.generationConfig.imageConfig;
        cand = await call('imageModel', body, signal);
      } else throw e;
    }
    const parts = (cand.content && cand.content.parts) || [];
    const img = parts.find(p => p.inlineData || p.inline_data);
    if (!img) {
      const t = parts.map(p => p.text || '').join(' ').trim();
      throw new GeminiError('Модель не вернула изображение. ' + (t ? 'Ответ: ' + t.slice(0, 200) : 'Попробуйте изменить промт или выбрать модель с «image» в названии.'), 200);
    }
    const d = img.inlineData || img.inline_data;
    return `data:${d.mimeType || d.mime_type || 'image/png'};base64,${d.data}`;
  }

  /* Кілт пен модельдерді тексеру */
  async function listModels(key) {
    const res = key ? await fetch(`${BASE}/models?pageSize=200`, { headers: { 'x-goog-api-key': key } })
      : await viaProxy({ action: 'models' });
    const text = await res.text();
    if (!res.ok) throw new GeminiError(friendly(res.status, text), res.status);
    const data = JSON.parse(text);
    return (data.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map(m => ({ id: m.name.replace(/^models\//, ''), label: m.displayName || m.name }));
  }

  window.Gemini = { mode, proxyUrl, hasGemini, hasFallback, rankModels, getSettings, saveSettings, generateJSON, generateImage, listModels, GeminiError, parseJSON };
})();
