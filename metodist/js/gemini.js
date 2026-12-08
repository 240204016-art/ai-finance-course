/* Gemini API: браузерден тікелей шақыру. Кілт тек осы құрылғының localStorage-ында сақталады. */
(function () {
  const BASE = 'https://generativelanguage.googleapis.com/v1beta';
  const LS = 'metodist.settings';

  const DEFAULTS = {
    apiKey: '',
    textModel: 'gemini-2.5-flash',
    imageModel: 'gemini-2.5-flash-image',
  };

  function getSettings() {
    try { return Object.assign({}, DEFAULTS, JSON.parse(localStorage.getItem(LS) || '{}')); }
    catch (e) { return Object.assign({}, DEFAULTS); }
  }
  function saveSettings(s) { localStorage.setItem(LS, JSON.stringify(s)); }

  class GeminiError extends Error {
    constructor(msg, status) { super(msg); this.status = status; }
  }

  function friendly(status, raw) {
    const t = String(raw || '');
    if (status === 400 && /API key not valid|API_KEY_INVALID/i.test(t)) return 'Ключ Gemini не подходит. Проверьте его в «Настройках».';
    if (status === 400 && /location is not supported|User location/i.test(t)) return 'Gemini API недоступен из вашего региона/сети.';
    if (status === 403) return 'Доступ запрещён (403). Проверьте ключ и включён ли Gemini API в Google AI Studio.';
    if (status === 404) return 'Модель не найдена (404). Выберите другую модель в «Настройках».';
    if (status === 429) return 'Превышен лимит запросов Gemini (429). Подождите минуту и повторите — бесплатный тариф ограничен.';
    if (status >= 500) return 'Сервер Gemini временно не отвечает (' + status + '). Повторите через минуту.';
    return 'Ошибка Gemini (' + status + '): ' + t.slice(0, 300);
  }

  async function call(model, body, signal) {
    const s = getSettings();
    if (!s.apiKey) throw new GeminiError('Нет ключа Gemini. Откройте «Настройки» и вставьте ключ из Google AI Studio.', 0);
    let res;
    try {
      res = await fetch(`${BASE}/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': s.apiKey },
        body: JSON.stringify(body),
        signal,
      });
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      throw new GeminiError('Нет связи с Gemini. Проверьте интернет.', 0);
    }
    const text = await res.text();
    if (!res.ok) throw new GeminiError(friendly(res.status, text), res.status);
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
  async function generateJSON({ system, prompt, history, temperature, signal }) {
    const s = getSettings();
    const contents = (history || []).concat([{ role: 'user', parts: [{ text: prompt }] }]);
    const cand = await call(s.textModel, {
      systemInstruction: { parts: [{ text: system }] },
      contents,
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: temperature == null ? 0.8 : temperature,
        maxOutputTokens: 16384,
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
    try { cand = await call(s.imageModel, body, signal); }
    catch (e) {
      // Ескі модельдер imageConfig білмеуі мүмкін — онсыз қайталаймыз
      if (aspect && e.status === 400 && !/key/i.test(e.message)) {
        delete body.generationConfig.imageConfig;
        cand = await call(s.imageModel, body, signal);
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
    const res = await fetch(`${BASE}/models?pageSize=200`, { headers: { 'x-goog-api-key': key } });
    const text = await res.text();
    if (!res.ok) throw new GeminiError(friendly(res.status, text), res.status);
    const data = JSON.parse(text);
    return (data.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map(m => ({ id: m.name.replace(/^models\//, ''), label: m.displayName || m.name }));
  }

  window.Gemini = { getSettings, saveSettings, generateJSON, generateImage, listModels, GeminiError, parseJSON };
})();
