/* ЖИ-зертхана: Gemini сайттың прокси-сервері арқылы (config.js → proxyUrl), кілт серверде сақталады.
   Gemini жауап бермесе — сол прокси арқылы OpenRouter-дің тегін модельдері.
   Мұғалімнің өз Gemini кілті «Методист» сайтында сақталған болса, ол тікелей қолданылады. */
(function () {
  const CFG = window.DENGEI_CONFIG || {};
  const BASE = 'https://generativelanguage.googleapis.com/v1beta';
  const SYSTEM = [
    'Сен — «ДЕҢГЕЙ AI» жиынтығының ЖИ-көмекшісі, тәжірибелі мұғалім-әдіскерсің. Деңгейлік оқыту және әмбебап оқыту дизайны (UDL) бойынша кеңес бересің.',
    'Әрқашан әдеби қазақ тілінде жаз. Пәндік терминдерді дұрыс қолдан. Фактілерді ойдан шығарма: сенімді болмасаң, «мұғалім тексеруі керек» деп жаз.',
    'Оқушыларды «әлсіз», «күшті» деп атама — деңгей тапсырмаға беріледі.',
    'Пішімі: қарапайым мәтін, **жуан** тек кілт сөздерге, тізім «- » белгісімен, тақырыпшалар «### » белгісімен. Кесте қолданба.'
  ].join('\n');

  function settings() { try { return JSON.parse(localStorage.getItem('metodist.settings') || '{}'); } catch (e) { return {}; } }
  async function timed(p, ms, ctl) { const t = setTimeout(() => ctl.abort(), ms); try { return await p; } finally { clearTimeout(t); } }

  async function proxy(payload, ms) {
    const ctl = new AbortController();
    const r = await timed(fetch(CFG.proxyUrl, { method: 'POST', redirect: 'follow', signal: ctl.signal,
      body: JSON.stringify(Object.assign({ code: settings().accessCode || '' }, payload)) }), ms, ctl);
    const j = await r.json();
    return { status: j.status || 500, text: typeof j.body === 'string' ? j.body : JSON.stringify(j.body || j) };
  }
  async function direct(model, body, key, ms) {
    const ctl = new AbortController();
    const r = await timed(fetch(`${BASE}/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) }), ms, ctl);
    return { status: r.status, text: await r.text() };
  }

  async function gemini(prompt) {
    const s = settings(), key = (s.apiKey || '').trim();
    if (!key && !CFG.proxyUrl) throw new Error('ЖИ бапталмаған');
    const body = { systemInstruction: { parts: [{ text: SYSTEM }] }, contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.6, maxOutputTokens: 2500 } };
    let last = '';
    for (const m of (CFG.models || ['gemini-2.5-flash'])) {
      let r;
      try { r = key ? await direct(m, body, key, 60000) : await proxy({ model: m, body }, 60000); }
      catch (e) { last = String(e); continue; }
      if (r.status === 200) {
        const d = JSON.parse(r.text), c = d.candidates && d.candidates[0];
        const out = c && c.content && (c.content.parts || []).filter(p => !p.thought).map(p => p.text || '').join('').trim();
        if (out) return out;
        last = 'бос жауап'; continue;
      }
      last = r.status + ' ' + r.text.slice(0, 200);
      if (r.status === 401 || /ACCESS_CODE|DAILY_LIMIT/.test(r.text)) break;
    }
    throw new Error('Gemini: ' + last);
  }

  async function openrouter(prompt) {
    if (!CFG.proxyUrl) throw new Error('прокси жоқ');
    const r = await proxy({ action: 'openrouter', body: { model: 'openrouter/free', temperature: 0.6,
      messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: prompt }] } }, 90000);
    if (r.status !== 200) throw new Error('OpenRouter: ' + r.status);
    const d = JSON.parse(r.text), m = d.choices && d.choices[0] && d.choices[0].message;
    const out = m && String(m.content || '').trim();
    if (!out) throw new Error('OpenRouter: бос жауап');
    return out;
  }

  window.DENGEI_AI = async function (prompt) {
    try { return await gemini(prompt); }
    catch (e) { console.warn(e); return await openrouter(prompt); }
  };
})();
