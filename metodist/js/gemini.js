/* Gemini API. Екі режим: (1) сайттың прокси-сервері арқылы — кілт серверде (config.js → proxyUrl);
   (2) мұғалімнің өз кілті — тек осы браузердің localStorage-ында. Өз кілті енгізілсе, ол басым. */
(function () {
  const BASE = 'https://generativelanguage.googleapis.com/v1beta';
  const LS = 'metodist.settings';

  const DEFAULTS = {
    apiKey: '',
    textModel: 'gemini-3.5-flash-lite',
    imageModel: 'gemini-2.5-flash-image',
  };

  function getSettings() {
    try { return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem(LS) || '{}')); }
    catch (e) { return Object.assign({}, DEFAULTS); }
  }
  function saveSettings(s) { localStorage.setItem(LS, JSON.stringify(s)); }
  function proxyUrl() { return ((window.METODIST_CONFIG || {}).proxyUrl || '').trim(); }
  /* 'own' — өз кілті, 'proxy' — сайттың кілті, null — ештеңе жоқ */
  function mode() { const s = getSettings(); return s.apiKey ? 'own' : (proxyUrl() ? 'proxy' : null); }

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
      res = await post(model, body, signal);
      text = await res.text();
      if (res.ok) break;
      const gone = res.status === 404 || (res.status === 400 && /no longer available|deprecated|not found|not supported for generateContent/i.test(text));
      const perDay = /PerDay|per day|daily/i.test(text);
      const overloaded = [500, 502, 503, 504].includes(res.status) || (res.status === 429 && !perDay);
      if (!gone && !overloaded) break;
      if (overloaded) {
        busy++;
        const hinted = parseInt((text.match(/"retryDelay"\s*:\s*"(\d+)s"/) || [])[1], 10);
        if (busy <= 3 && !(res.status === 429 && busy > 1)) {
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
      if (gone) persist = next; // жабылған модельді біржола ауыстырамыз; уақытша жүктемеде — жоқ
      notify(gone ? 'Модель ' + model + ' недоступна, пробую ' + next + '…' : 'Модель перегружена, пробую ' + next + '…');
      model = next; busy = 0;
    }
    if (!res.ok) throw new GeminiError(friendly(res.status, text), res.status);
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

  /* Текст → JSON */
  async function generateJSON({ system, prompt, history, temperature, signal, maxTokens }) {
    const s = getSettings();
    const contents = (history || []).concat([{ role: 'user', parts: [{ text: prompt }] }]);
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

  /* Сурет → dataURL */
  async function generateImage({ prompt, aspect, signal }) {
    const s = getSettings();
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

  window.Gemini = { mode, proxyUrl, rankModels, getSettings, saveSettings, generateJSON, generateImage, listModels, GeminiError, parseJSON };
})();
