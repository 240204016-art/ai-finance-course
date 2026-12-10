/* Методист ИИ — негізгі логика: беттер, генерация, түзету чаты, экспорт. */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const txt = v => esc(Array.isArray(v) ? v.join('\n') : v).replace(/\n/g, '<br>');

  const CHAPTERS = [
    { id: 'passport', n: 'I', title: 'Паспорт урока', hint: 'класс, тема, цели' },
    { id: 'concepts', n: 'II', title: 'Концепции', hint: 'идея открытого урока' },
    { id: 'ksp', n: 'III', title: 'КСП', hint: 'краткосрочный план' },
    { id: 'tasks', n: 'IV', title: 'Задания', hint: 'дескрипторы, ответы' },
    { id: 'script', n: 'V', title: 'Сценарий', hint: 'реплики учителя' },
    { id: 'slides', n: 'VI', title: 'Презентация', hint: 'слайды и дизайн' },
    { id: 'visuals', n: 'VII', title: 'Визуал и медиа', hint: 'картинки, видео, ссылки' },
    { id: 'reflection', n: 'VIII', title: 'Рефлексия', hint: 'оценочные листы' },
    { id: 'defense', n: 'IX', title: 'Защита урока', hint: 'вопросы коллег' },
    { id: 'export', n: 'X', title: 'Скачать', hint: 'Word .docx' },
  ];
  const STEP_LABEL = { concepts: 'концепции', ksp: 'КСП', tasks: 'задания', script: 'сценарий', slides: 'презентацию', visuals: 'визуальные материалы', reflection: 'рефлексию', defense: 'материалы к защите' };
  const SECTION_NAME = { concepts: 'Концепции', ksp: 'КСП', tasks: 'Задания', script: 'Сценарий', slides: 'Презентация', visuals: 'Визуал', reflection: 'Рефлексия', defense: 'Защита' };
  const EQUIPMENT = ['Проектор', 'Интерактивная доска', 'Ноутбук учителя', 'Телефоны учащихся', 'Планшеты/ноутбуки учащихся', 'Интернет', 'Принтер', 'Колонки'];
  const FORMATS = ['любой — на выбор ИИ', 'квест', 'расследование', 'телепередача', 'суд над героем', 'пресс-конференция', 'литературный клуб', 'путешествие', 'редакция журнала', 'музей', 'мастерская'];
  const LOADING = ['Листаю учебную программу…', 'Подбираю приёмы формативного оценивания…', 'Сверяю цели с дескрипторами…', 'Придумываю вау-момент…', 'Пишу на полях…', 'Считаю минуты урока…'];

  let project = null;
  let current = 'passport';
  let busy = null; // {step, ctrl}
  let chatBusy = false;
  let aiModel = '';
  const undo = [];
  let saveTimer = null;

  /* ---------- утилиты ---------- */
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function blank() {
    return {
      id: uid(), created: Date.now(), updated: Date.now(), title: 'Новый урок',
      passport: { teacher: '', school: '', date: new Date().toISOString().slice(0, 10), grade: '7', focus: 'lang', section: '', theme: '', objectives: '', duration: 45, students: '', features: '', equipment: ['Проектор', 'Интернет'], format: 'любой — на выбор ИИ', wishes: '', kspForm: 'full', slidesDetail: 'full' },
      chosenConcept: null, sections: {}, chat: [],
    };
  }
  function save() {
    project.updated = Date.now();
    project.title = project.passport.theme ? project.passport.theme : project.title;
    localStorage.setItem('metodist.last', project.id);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => Store.put(project).catch(e => toast('Не удалось сохранить: ' + e.message, 'bad')), 300);
    $('#docTitle').textContent = project.title;
  }
  function toast(msg, kind) {
    const t = document.createElement('div');
    t.className = 'toast ' + (kind || '');
    t.textContent = msg;
    const box = $('#toasts');
    while (box.children.length >= 2) box.firstChild.remove();
    box.appendChild(t);
    setTimeout(() => t.classList.add('out'), kind === 'bad' ? 7000 : 3200);
    setTimeout(() => t.remove(), kind === 'bad' ? 7600 : 3800);
  }
  function getPath(path) { return path.split('.').reduce((o, k) => (o == null ? o : o[k]), project.sections); }
  function setPath(path, value) {
    const ks = path.split('.'); let o = project.sections;
    for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = /^\d+$/.test(ks[i + 1]) ? [] : {}; o = o[ks[i]]; }
    o[ks[ks.length - 1]] = value;
  }
  function snapshot(label) {
    undo.push({ label, sections: JSON.stringify(project.sections), chosen: project.chosenConcept });
    if (undo.length > 15) undo.shift();
  }
  function restore() {
    const s = undo.pop(); if (!s) return;
    project.sections = JSON.parse(s.sections); project.chosenConcept = s.chosen;
    save(); render(); toast('Отменено: ' + s.label);
  }

  /* editable поле: data-path — жол sections ішінде; data-kind="lines" массивті жолдарға бөледі */
  function ed(path, value, opt) {
    opt = opt || {};
    const kind = opt.kind || (Array.isArray(value) ? 'lines' : (typeof value === 'number' ? 'num' : 'text'));
    const tag = opt.tag || 'div';
    const inner = kind === 'lines' && Array.isArray(value) ? value.map(v => `<div>${esc(v)}</div>`).join('') : txt(value);
    return `<${tag} class="ed ${opt.cls || ''}" contenteditable="true" spellcheck="true" data-path="${esc(path)}" data-kind="${kind}" ${opt.ph ? `data-ph="${esc(opt.ph)}"` : ''}>${inner}</${tag}>`;
  }
  function onEdit(e) {
    const el = e.target.closest('.ed'); if (!el) return;
    let v = el.innerText.replace(/ /g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    const kind = el.dataset.kind;
    if (kind === 'lines') v = v.split('\n').map(x => x.trim()).filter(Boolean);
    else if (kind === 'num') v = parseInt(v, 10) || 0;
    setPath(el.dataset.path, v);
    save();
    if (current === 'ksp') renderCheck();
  }

  const Links = {
    youtube: q => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q),
    images: q => 'https://www.google.com/search?tbm=isch&q=' + encodeURIComponent(q),
    commons: q => 'https://commons.wikimedia.org/w/index.php?title=Special:MediaSearch&type=image&search=' + encodeURIComponent(q),
    bilimland: q => 'https://www.google.com/search?q=' + encodeURIComponent('site:bilimland.kz ' + q),
    wordwall: q => 'https://www.google.com/search?q=' + encodeURIComponent('site:wordwall.net ' + q),
    web: q => 'https://www.google.com/search?q=' + encodeURIComponent(q),
  };
  function links(q) { const o = {}; Object.keys(Links).forEach(k => { o[k] = Links[k](q); }); return o; }

  /* ---------- навигация ---------- */
  function sectionDone(id) {
    if (id === 'passport') return !!(project.passport.theme && project.passport.objectives);
    if (id === 'concepts') return project.chosenConcept != null;
    if (id === 'export') return false;
    return !!project.sections[id];
  }
  function renderNav() {
    $('#chapters').innerHTML = CHAPTERS.map(c => `
      <button class="chap ${c.id === current ? 'on' : ''} ${sectionDone(c.id) ? 'done' : ''} ${busy && busy.step === c.id ? 'busy' : ''}" data-go="${c.id}">
        <span class="num">${c.n}</span><span class="ct"><b>${c.title}</b><small>${c.hint}</small></span><span class="mark" aria-hidden="true"></span>
      </button>`).join('');
  }
  function go(id) {
    current = id; render();
    $('#main').scrollTo({ top: 0, behavior: 'smooth' });
    document.body.classList.remove('nav-open');
  }

  /* ---------- генерация ---------- */
  function needs(step) {
    const p = project.passport;
    if (!p.theme.trim()) return 'Сначала заполните тему урока в «Паспорте урока».';
    if (step !== 'concepts' && step !== 'ksp' && !project.sections.ksp) return 'Сначала создайте КСП — остальные материалы строятся по нему.';
    return null;
  }
  async function generate(step) {
    if (busy) return toast('Подождите — ИИ ещё пишет ' + STEP_LABEL[busy.step] + '.');
    const why = needs(step); if (why) return toast(why, 'bad');
    const extra = ($(`#extra-${step}`) || {}).value || '';
    const ctrl = new AbortController();
    busy = { step, ctrl };
    render();
    const t0 = Date.now(); aiModel = '';
    const tick = setInterval(() => {
      const sec = Math.round((Date.now() - t0) / 1000);
      const el = $('.writing small'); if (el && sec % 3 === 0) el.textContent = LOADING[(sec / 3) % LOADING.length];
      const tm = $('.writing .wtime'); if (tm) tm.textContent = sec + ' с' + (aiModel ? ' · ' + aiModel : '') + (sec > 40 && sec < 75 ? ' · большой раздел пишется 1–2 минуты' : '');
    }, 1000);
    try {
      const res = await Gemini.generateJSON({ system: Prompts.SYSTEM, prompt: Prompts.buildStep(step, project, extra.trim()), signal: ctrl.signal, temperature: step === 'concepts' ? 1 : 0.7, maxTokens: step === 'slides' ? 32768 : undefined });
      snapshot(SECTION_NAME[step] + ' (генерация)');
      if (step === 'visuals' && project.sections.visuals) {
        // бұрын жасалған суреттерді аты сәйкес келсе сақтаймыз
        const old = {}; (project.sections.visuals.visuals || []).forEach(v => { if (v.image) old[v.title] = v.image; });
        (res.visuals || []).forEach(v => { if (old[v.title]) v.image = old[v.title]; });
      }
      if (step === 'slides' && project.sections.slides) {
        const old = {}; (project.sections.slides.slides || []).forEach(v => { if (v.image) old[v.title] = v.image; });
        (res.slides || []).forEach(v => { if (old[v.title]) v.image = old[v.title]; });
      }
      if (step === 'ksp') (res.stages || []).forEach(s => { s.minutes = parseInt(s.minutes, 10) || 0; });
      project.sections[step] = res;
      if (step === 'concepts') project.chosenConcept = null;
      save();
      toast('Готово: ' + SECTION_NAME[step]);
    } catch (e) {
      if (e.name !== 'AbortError') toast(e.message, 'bad');
    } finally {
      clearInterval(tick); busy = null; render();
    }
  }

  function genBar(step, opts) {
    opts = opts || {};
    const has = !!project.sections[step];
    const isBusy = busy && busy.step === step;
    const why = needs(step);
    return `<div class="genbar ${has ? 'has' : ''}">
      <input id="extra-${step}" class="extra" placeholder="${esc(opts.ph || 'Пожелание к генерации (необязательно): например, «больше игровых заданий»')}">
      <button class="btn ${has ? 'ghost' : 'primary'}" data-gen="${step}" ${isBusy ? 'disabled' : ''}>${isBusy ? 'Пишу…' : has ? '↻ Пересоздать' : '✦ Сгенерировать ' + STEP_LABEL[step]}</button>
      ${why && !has ? `<p class="warn">${esc(why)}</p>` : ''}
    </div>
    ${isBusy ? `<div class="writing"><div class="quill"><svg viewBox="0 0 64 64"><path d="M54 6C34 10 18 26 12 48l-4 10 9-6C34 44 50 28 58 8z" fill="currentColor" opacity=".9"/><path d="M12 48 30 28" stroke="var(--paper)" stroke-width="2"/></svg></div><p>ИИ пишет ${STEP_LABEL[step]}</p><small>${LOADING[0]}</small><span class="wtime">0 с</span><em class="wstat"></em><button class="btn ghost sm" data-abort>Остановить</button></div>` : ''}`;
  }

  /* ---------- беттер ---------- */
  const V = {};

  V.passport = () => {
    const p = project.passport;
    const opt = (list, val) => list.map(x => `<option ${x == val ? 'selected' : ''}>${esc(x)}</option>`).join('');
    return `
    <header class="chead"><span class="kicker">Глава I</span><h1>Паспорт урока</h1>
    <p class="lead">Заполните главное — остальное ИИ-методист предложит сам. Цели обучения скопируйте из <b>долгосрочного плана</b> с кодами: ИИ использует их дословно и не придумывает своих.</p></header>
    <form class="paper form" id="passportForm" autocomplete="off">
      <div class="grid3">
        <label>Класс<select name="grade">${opt(['5', '6', '7', '8', '9', '10', '11'], p.grade)}</select></label>
        <label>Фокус урока<select name="focus">
          <option value="lang" ${p.focus === 'lang' ? 'selected' : ''}>Русский язык</option>
          <option value="lit" ${p.focus === 'lit' ? 'selected' : ''}>Литература</option>
          <option value="mixed" ${p.focus === 'mixed' ? 'selected' : ''}>Язык + литература</option></select></label>
        <label>Длительность, мин<input name="duration" type="number" min="20" max="90" value="${esc(p.duration)}"></label>
      </div>
      <label><span>Тема урока <em>*</em></span><input name="theme" required value="${esc(p.theme)}" placeholder="Например: Имя прилагательное в описании родного края"></label>
      <label>Раздел / сквозная тема<input name="section" value="${esc(p.section)}" placeholder="Из долгосрочного плана"></label>
      <label><span>Цели обучения из учебной программы <em>*</em></span><textarea name="objectives" rows="3" placeholder="Каждая цель с новой строки, вместе с кодом — как в долгосрочном плане">${esc(p.objectives)}</textarea></label>
      <div class="grid3">
        <label>ФИО педагога<input name="teacher" value="${esc(p.teacher)}"></label>
        <label>Школа<input name="school" value="${esc(p.school)}"></label>
        <label>Дата<input name="date" type="date" value="${esc(p.date)}"></label>
      </div>
      <div class="grid3">
        <label>Учащихся в классе<input name="students" type="number" min="1" value="${esc(p.students)}"></label>
        <label>Желаемый формат<select name="format">${opt(FORMATS, p.format)}</select></label>
        <label>Форма КСП<select name="kspForm"><option value="full" ${p.kspForm !== 'short' ? 'selected' : ''}>Расширенная</option><option value="short" ${p.kspForm === 'short' ? 'selected' : ''}>Краткая</option></select></label>
      </div>
      <fieldset><legend>Оборудование и цифровые ресурсы</legend>
        <div class="chips">${EQUIPMENT.map(x => `<label class="chip"><input type="checkbox" name="equipment" value="${esc(x)}" ${(p.equipment || []).includes(x) ? 'checked' : ''}><span>${esc(x)}</span></label>`).join('')}</div>
      </fieldset>
      <label>Особенности класса<textarea name="features" rows="2" placeholder="Уровень владения русским, активность, кому нужна поддержка…">${esc(p.features)}</textarea></label>
      <label>Пожелания по стилю и формату<textarea name="wishes" rows="2" placeholder="Например: хочу, чтобы урок запомнился гостям; без телефонов">${esc(p.wishes)}</textarea></label>
      <div class="formfoot"><button type="button" class="btn primary" data-next="concepts">Далее: концепции →</button></div>
    </form>`;
  };

  V.concepts = () => {
    const c = project.sections.concepts;
    const list = (c && c.concepts) || [];
    return `<header class="chead"><span class="kicker">Глава II</span><h1>Концепции открытого урока</h1>
      <p class="lead">ИИ анализирует тему и цели и предлагает несколько нешаблонных идей. Выберите одну — по ней строится КСП и все материалы.</p></header>
      ${genBar('concepts', { ph: 'Например: «хочу формат телепередачи» или «без гаджетов»' })}
      <div class="concepts">${list.map((k, i) => `
        <article class="concept ${project.chosenConcept === i ? 'chosen' : ''}">
          <div class="cnum">${['А', 'Б', 'В', 'Г', 'Д', 'Е'][i] || i + 1}</div>
          <span class="tag">${esc(k.format)}</span>
          <h2>${ed(`concepts.concepts.${i}.title`, k.title, { tag: 'span' })}</h2>
          <p class="hook"><b>Вау-момент.</b> ${ed(`concepts.concepts.${i}.hook`, k.hook, { tag: 'span' })}</p>
          ${ed(`concepts.concepts.${i}.essence`, k.essence)}
          <details><summary>Подробнее</summary>
            <p><b>Ценность:</b> ${esc(k.value)}</p>
            <p><b>Ход:</b></p><ol>${(k.stages || []).map(s => `<li>${esc(s)}</li>`).join('')}</ol>
            <p><b>Подготовить:</b> ${esc((k.materials || []).join(', '))}</p>
            ${(k.tech || []).length ? `<p><b>Цифровые инструменты:</b> ${esc(k.tech.join('; '))}</p>` : ''}
            <p><b>Сложность подготовки:</b> ${esc(k.difficulty)}</p>
          </details>
          <button class="btn ${project.chosenConcept === i ? 'primary' : 'ghost'}" data-choose="${i}">${project.chosenConcept === i ? '✓ Выбрана' : 'Выбрать эту концепцию'}</button>
        </article>`).join('')}</div>
      ${project.chosenConcept != null ? `<div class="formfoot"><button class="btn primary" data-next="ksp">Далее: КСП →</button></div>` : ''}`;
  };

  function checkKsp() {
    const k = project.sections.ksp; if (!k) return [];
    const p = project.passport, out = [];
    const sum = (k.stages || []).reduce((a, s) => a + (parseInt(s.minutes, 10) || 0), 0);
    const dur = parseInt(p.duration, 10) || 45;
    out.push(sum === dur ? { ok: true, t: `Время этапов: ${sum} из ${dur} мин` } : { ok: false, t: `Сумма минут этапов — ${sum}, а урок длится ${dur} мин. Исправьте минуты.` });
    out.push(p.objectives.trim() ? { ok: !/пример|укажите/i.test(p.objectives), t: /пример|укажите/i.test(p.objectives) ? 'Цели обучения — пример-заглушка. Вставьте коды из долгосрочного плана в паспорт.' : 'Цели обучения взяты дословно из паспорта (ИИ их не меняет)' } : { ok: false, t: 'Не указаны цели обучения — добавьте их в паспорт урока.' });
    const crit = k.criteria || [];
    out.push(crit.length ? { ok: true, t: `Критериев оценивания: ${crit.length}` } : { ok: false, t: 'Нет критериев оценивания.' });
    const lg = k.lessonGoals || [];
    out.push(lg.length >= 3 ? { ok: true, t: 'Цели урока: все / большинство / некоторые' } : { ok: false, t: 'Цели урока лучше сформулировать на трёх уровнях: все / большинство / некоторые.' });
    const noAssess = (k.stages || []).filter(s => !String(s.assessment || '').trim() || String(s.assessment).trim() === '—').length;
    out.push(noAssess <= 2 ? { ok: true, t: 'Оценивание есть почти на всех этапах' } : { ok: false, t: `На ${noAssess} этапах не указано оценивание.` });
    const t = project.sections.tasks && project.sections.tasks.tasks;
    if (t) {
      const lost = t.filter(x => !(x.descriptors || []).length).map(x => x.title);
      out.push(lost.length ? { ok: false, t: 'Задания без дескрипторов: ' + lost.join(', ') } : { ok: true, t: 'У всех заданий есть дескрипторы' });
      const norm = s => String(s || '').toLowerCase().replace(/[^а-яёa-zәіңғүұқөһ0-9]/gi, '').slice(0, 24);
      const cs = crit.map(norm);
      const unlinked = t.filter(x => x.criterion && !cs.some(c => c && (norm(x.criterion).startsWith(c.slice(0, 16)) || c.startsWith(norm(x.criterion).slice(0, 16))))).length;
      out.push(unlinked ? { ok: false, t: `${unlinked} заданий ссылаются на критерий, которого нет в КСП. Попросите в чате согласовать.` } : { ok: true, t: 'Задания связаны с критериями КСП' });
    }
    if (!(k.languageGoals && (k.languageGoals.vocabulary || []).length)) out.push({ ok: false, t: 'Нет языковых целей (лексика) — важно для казахской школы.' });
    return out;
  }
  function renderCheck() {
    const box = $('#kspCheck'); if (!box) return;
    const list = checkKsp();
    const bad = list.filter(x => !x.ok).length;
    box.innerHTML = `<h3>${bad ? 'Проверка: замечаний — ' + bad : 'Проверка пройдена'}</h3><ul>${list.map(x => `<li class="${x.ok ? 'ok' : 'no'}">${esc(x.t)}</li>`).join('')}</ul>`;
    box.className = 'check ' + (bad ? 'has-bad' : 'all-ok');
  }

  V.ksp = () => {
    const k = project.sections.ksp, p = project.passport;
    let html = `<header class="chead"><span class="kicker">Глава III</span><h1>Краткосрочный план</h1>
      <p class="lead">Все ячейки можно править прямо здесь — щёлкните по тексту. Или попросите ИИ в чате «на полях». Готовый КСП скачивается отдельным файлом Word.</p></header>
      ${genBar('ksp')}`;
    if (!k) return html;
    const lang = k.languageGoals || {};
    const row = (label, inner) => `<tr><th>${label}</th><td>${inner}</td></tr>`;
    html += `<div class="ksp-tools"><button class="btn primary" data-dl="ksp">⬇ Скачать КСП (.docx)</button><span class="muted">Форма: ${p.kspForm === 'short' ? 'краткая' : 'расширенная'} · изменить можно в паспорте</span></div>
    <aside id="kspCheck" class="check"></aside>
    <div class="paper sheet">
      <h2 class="sheet-title">Краткосрочный план</h2>
      <table class="kt"><tbody>
        ${row('Раздел (сквозная тема)', ed('ksp.section', k.section || p.section))}
        ${row('ФИО педагога', esc(p.teacher) || '<span class="muted">— из паспорта</span>')}
        ${row('Дата', esc(p.date))}
        ${row('Класс: ' + esc(p.grade), 'Количество присутствующих: &nbsp;&nbsp;&nbsp; отсутствующих:')}
        ${row('Тема урока', ed('ksp.theme', k.theme || p.theme))}
        ${row('Цели обучения в соответствии с учебной программой', `<div class="locked" title="Берётся из паспорта урока">${txt(p.objectives || '—')}</div>`)}
        ${row('Цели урока', ed('ksp.lessonGoals', k.lessonGoals || [], { kind: 'lines' }))}
        ${p.kspForm !== 'short' ? `
        ${row('Критерии оценивания', ed('ksp.criteria', k.criteria || [], { kind: 'lines' }))}
        ${row('Языковые цели', `<p class="sub">Лексика</p>${ed('ksp.languageGoals.vocabulary', lang.vocabulary || [], { kind: 'lines' })}
            <p class="sub">Полезные фразы</p>${ed('ksp.languageGoals.phrases', lang.phrases || [], { kind: 'lines' })}
            ${(lang.trilingual || []).length ? `<p class="sub">Трёхъязычие</p><table class="tri"><tr><th>қазақша</th><th>русский</th><th>English</th></tr>${lang.trilingual.map((t, i) => `<tr><td>${ed(`ksp.languageGoals.trilingual.${i}.kk`, t.kk)}</td><td>${ed(`ksp.languageGoals.trilingual.${i}.ru`, t.ru)}</td><td>${ed(`ksp.languageGoals.trilingual.${i}.en`, t.en)}</td></tr>`).join('')}</table>` : ''}`)}
        ${row('Привитие ценностей', ed('ksp.values', k.values))}
        ${row('Межпредметные связи', ed('ksp.crossCurricular', k.crossCurricular))}
        ${row('Предварительные знания', ed('ksp.priorKnowledge', k.priorKnowledge))}` : ''}
      </tbody></table>
      <h3 class="sheet-sub">Ход урока</h3>
      <div class="scrollx"><table class="kt stages"><thead><tr><th>Этап урока / время</th><th>Действия педагога</th><th>Действия ученика</th><th>Оценивание</th><th>Ресурсы</th></tr></thead><tbody>
      ${(k.stages || []).map((s, i) => `<tr>
        <td>${ed(`ksp.stages.${i}.stage`, s.stage)}<div class="min">${ed(`ksp.stages.${i}.minutes`, s.minutes, { kind: 'num', tag: 'span' })} мин</div></td>
        <td>${ed(`ksp.stages.${i}.teacher`, s.teacher)}</td>
        <td>${ed(`ksp.stages.${i}.students`, s.students)}</td>
        <td>${ed(`ksp.stages.${i}.assessment`, s.assessment)}</td>
        <td>${ed(`ksp.stages.${i}.resources`, s.resources)}</td></tr>`).join('')}
      </tbody></table></div>
      ${p.kspForm !== 'short' ? `<div class="scrollx"><table class="kt three"><thead><tr><th>Дифференциация</th><th>Оценивание</th><th>Здоровье и соблюдение ТБ</th></tr></thead>
        <tbody><tr><td>${ed('ksp.differentiation', k.differentiation)}</td><td>${ed('ksp.assessmentPlan', k.assessmentPlan)}</td><td>${ed('ksp.health', k.health)}</td></tr></tbody></table></div>
      <table class="kt"><tbody>${row('Рефлексия по уроку', ed('ksp.reflection', k.reflection))}</tbody></table>` : ''}
    </div>`;
    return html;
  };

  V.tasks = () => {
    const t = project.sections.tasks;
    let html = `<header class="chead"><span class="kicker">Глава IV</span><h1>Задания и дескрипторы</h1>
      <p class="lead">Задания разного уровня с инструкциями, критериями, баллами и ответами. Раздаточный вариант (без ответов) — в главе «Скачать».</p></header>${genBar('tasks')}`;
    if (!t) return html;
    html += `<div class="tasks">${(t.tasks || []).map((x, i) => `
      <article class="task paper">
        <header><span class="tn">${i + 1}</span><div><h2>${ed(`tasks.tasks.${i}.title`, x.title, { tag: 'span' })}</h2>
        <p class="meta"><span class="lvl lvl-${/повыш/i.test(x.level) ? 3 : /сред/i.test(x.level) ? 2 : 1}">${esc(x.level)}</span> · ${esc(x.form)} · ${esc(x.skill || '')} · <i>${esc(x.stage || '')}</i></p></div></header>
        <dl>
          <dt>Цель</dt><dd>${ed(`tasks.tasks.${i}.goal`, x.goal)}</dd>
          <dt>Инструкция</dt><dd>${ed(`tasks.tasks.${i}.instruction`, x.instruction)}</dd>
          ${x.material ? `<dt>Материал</dt><dd class="mat">${ed(`tasks.tasks.${i}.material`, x.material)}</dd>` : ''}
          <dt>Ожидаемый результат</dt><dd>${ed(`tasks.tasks.${i}.expected`, x.expected)}</dd>
          <dt>Критерий</dt><dd>${ed(`tasks.tasks.${i}.criterion`, x.criterion)}</dd>
          <dt>Дескрипторы</dt><dd><table class="desc">${(x.descriptors || []).map((d, j) => `<tr><td>${ed(`tasks.tasks.${i}.descriptors.${j}.text`, d.text)}</td><td class="pts">${ed(`tasks.tasks.${i}.descriptors.${j}.points`, d.points, { kind: 'num', tag: 'span' })} б.</td></tr>`).join('')}</table></dd>
          <dt>Ответы</dt><dd class="ans">${ed(`tasks.tasks.${i}.answer`, x.answer)}</dd>
          <dt>Поддержка</dt><dd>${ed(`tasks.tasks.${i}.support`, x.support)}</dd>
        </dl>
      </article>`).join('')}</div>`;
    return html;
  };

  V.script = () => {
    const sc = project.sections.script;
    let html = `<header class="chead"><span class="kicker">Глава V</span><h1>Сценарий урока</h1>
      <p class="lead">Реплики учителя, переходы между этапами и возможные ответы учеников.</p></header>${genBar('script')}`;
    if (!sc) return html;
    html += `<div class="script">
      ${sc.opening != null ? `<section class="scene open"><h3>Вступительное слово</h3>${ed('script.opening', sc.opening, { cls: 'speech' })}</section>` : ''}
      ${(sc.script || []).map((st, i) => `<section class="scene"><h3>${esc(st.stage)} <small>${esc(st.minutes || '')} мин</small></h3>
        ${(st.lines || []).map((l, j) => `<div class="line ${/учит/i.test(l.who) ? 't' : 's'}"><span class="who">${esc(l.who)}</span>${ed(`script.script.${i}.lines.${j}.text`, l.text, { cls: 'speech' })}</div>`).join('')}
        ${st.tip ? `<p class="tip">✎ ${ed(`script.script.${i}.tip`, st.tip, { tag: 'span' })}</p>` : ''}</section>`).join('')}
      ${sc.closing != null ? `<section class="scene open"><h3>Заключительное слово</h3>${ed('script.closing', sc.closing, { cls: 'speech' })}</section>` : ''}
    </div>`;
    return html;
  };

  function slideHTML(x, i, T) {
    const P = `slides.slides.${i}`;
    const layout = x.layout || (i === 0 ? 'title' : 'content');
    const dark = layout === 'title' || layout === 'final';
    const img = x.image ? `<div class="s-img"><img src="${x.image}" alt=""></div>` : '';
    let inner = '';
    if (dark) {
      inner = `<div class="s-main"><h3 class="s-big">${ed(P + '.title', x.title, { tag: 'span' })}</h3><i class="s-rule"></i>
        ${ed(P + '.subtitle', x.subtitle || '', { cls: 's-sub', ph: 'подзаголовок' })}
        ${layout === 'final' ? ed(P + '.bullets', x.bullets || [], { kind: 'lines', cls: 's-list', ph: 'итоги, домашнее задание' }) : ''}</div>`;
    } else if (layout === 'task') {
      const t = x.task || {};
      inner = `<div class="s-main"><span class="s-label">${ed(P + '.task.label', t.label || '', { tag: 'span', ph: 'Задание' })}${t.time ? ` · ⏱ ${esc(t.time)}` : ''}</span>
        <h3>${ed(P + '.title', x.title, { tag: 'span' })}</h3>
        ${ed(P + '.task.instruction', t.instruction || '', { cls: 's-instr', ph: 'инструкция' })}
        ${ed(P + '.task.items', t.items || [], { kind: 'lines', cls: 's-list num' })}</div>`;
    } else if (layout === 'two') {
      const col = (k, c) => `<div class="s-col"><b>${ed(`${P}.${k}.heading`, (c || {}).heading || '', { tag: 'span' })}</b>${ed(`${P}.${k}.items`, (c || {}).items || [], { kind: 'lines', cls: 's-list' })}</div>`;
      inner = `<div class="s-main"><h3>${ed(P + '.title', x.title, { tag: 'span' })}</h3><div class="s-two">${col('left', x.left)}${col('right', x.right)}</div></div>`;
    } else if (layout === 'table' && x.table) {
      const t = x.table;
      inner = `<div class="s-main"><h3>${ed(P + '.title', x.title, { tag: 'span' })}</h3><table class="s-table">
        ${(t.head || []).length ? `<tr>${t.head.map((h, j) => `<th>${ed(`${P}.table.head.${j}`, h, { tag: 'span' })}</th>`).join('')}</tr>` : ''}
        ${(t.rows || []).map((r, ri) => `<tr>${r.map((c, j) => `<td>${ed(`${P}.table.rows.${ri}.${j}`, c, { tag: 'span' })}</td>`).join('')}</tr>`).join('')}</table></div>`;
    } else {
      inner = `<div class="s-main"><h3>${ed(P + '.title', x.title, { tag: 'span' })}</h3>
        ${x.text && !x.body ? ed(P + '.text', x.text, { cls: 's-body' }) : ed(P + '.body', x.body || '', { cls: 's-body', ph: 'основной текст' })}
        ${ed(P + '.bullets', x.bullets || [], { kind: 'lines', cls: 's-list' + (layout === 'answers' ? ' num' : ''), ph: 'пункты' })}
        ${x.example ? `<div class="s-ex"><b>Пример:</b> ${ed(P + '.example', x.example, { tag: 'span' })}</div>` : ''}</div>`;
    }
    return `<div class="slide2 ${dark ? 'dark' : ''} ${x.image ? 'has-img' : ''} l-${esc(layout)}" style="--d:#${T.dark};--l:#${T.light};--a:#${T.accent};--a2:#${T.accent2};--ink:#${T.ink};--soft:#${T.soft}">${inner}${img}<span class="s-n">${i + 1}</span></div>`;
  }

  V.slides = () => {
    const sl = project.sections.slides;
    const detail = project.passport.slidesDetail === 'short' ? 'short' : 'full';
    let html = `<header class="chead"><span class="kicker">Глава VI</span><h1>Презентация</h1>
      <p class="lead">Готовые слайды с полным текстом: правила, примеры, задания и ответы. Любой текст можно исправить прямо на слайде. Скачайте файл PowerPoint — откроется в PowerPoint, Google Slides, Keynote и Canva.</p></header>
      <div class="detail"><span>Объём текста на слайдах:</span>
        <label class="chip"><input type="radio" name="slidesDetail" value="full" ${detail === 'full' ? 'checked' : ''}><span>Подробно — полный текст</span></label>
        <label class="chip"><input type="radio" name="slidesDetail" value="short" ${detail === 'short' ? 'checked' : ''}><span>Кратко — тезисы</span></label></div>
      ${genBar('slides')}`;
    if (!sl) return html;
    const T = SlideTheme(sl.design);
    html += `<div class="ksp-tools"><button class="btn primary" data-dl="pptx">⬇ Скачать презентацию (.pptx)</button>
      <span class="muted">${(sl.slides || []).length} слайдов · ${esc((sl.design || {}).style || '')}</span></div>
      <div class="slides2">${(sl.slides || []).map((x, i) => `
        <article class="sc">
          ${slideHTML(x, i, T)}
          <div class="sc-tools">
            ${x.imagePrompt ? `<button class="btn ghost sm" data-simg="${i}" ${busy ? 'disabled' : ''}>${busy && busy.step === 'simg' + i ? 'Рисую…' : x.image ? '↻ Другая картинка' : '🖼 Картинка на слайд'}</button>` : ''}
            ${x.image ? `<button class="btn ghost sm" data-simgdel="${i}">Убрать картинку</button>` : ''}
            <details><summary>Заметки учителя</summary>${ed(`slides.slides.${i}.notes`, x.notes || '', { ph: 'что говорить на этом слайде' })}</details>
          </div>
        </article>`).join('')}</div>`;
    return html;
  };

  V.visuals = () => {
    const v = project.sections.visuals;
    let html = `<header class="chead"><span class="kicker">Глава VII</span><h1>Визуал и медиа</h1>
      <p class="lead">Картинки в едином стиле генерирует Gemini прямо здесь. Для готовых видео и картинок ИИ даёт <b>поисковые запросы</b> — ссылки ведут на реальный поиск, а не на выдуманные адреса.</p></header>${genBar('visuals')}`;
    if (!v) return html;
    html += `<h2 class="h2">Изображения</h2><div class="visuals">${(v.visuals || []).map((x, i) => `
      <article class="visual paper">
        <div class="frame ${x.image ? 'has' : ''}" style="aspect-ratio:${esc(String(x.aspect || '16:9').replace(':', '/'))}">
          ${x.image ? `<img src="${x.image}" alt="${esc(x.title)}">` : `<span>${busy && busy.step === 'img' + i ? 'Рисую…' : 'Нет изображения'}</span>`}
        </div>
        <h3>${esc(x.title)}</h3><p class="muted">${esc(x.purpose)}</p>
        <details><summary>Промт (можно править)</summary>${ed(`visuals.visuals.${i}.prompt`, x.prompt, { cls: 'mono' })}</details>
        ${x.labels ? `<p class="small"><b>Надписи:</b> ${esc(x.labels)}</p>` : ''}
        <div class="row"><button class="btn ${x.image ? 'ghost' : 'primary'} sm" data-img="${i}" ${busy ? 'disabled' : ''}>${x.image ? '↻ Ещё вариант' : '✦ Сгенерировать'}</button>
        ${x.image ? `<a class="btn ghost sm" download="${esc(x.title)}.png" href="${x.image}">⬇ PNG</a><button class="btn ghost sm" data-imgdel="${i}">✕</button>` : ''}
        <button class="btn ghost sm" data-copy="${esc(x.prompt)}">Копировать промт</button></div>
      </article>`).join('')}</div>
      <h2 class="h2">Готовые видео и картинки — поиск</h2>
      <div class="media">${(v.media || []).map(m => { const L = links(m.query); return `
        <article class="m paper"><span class="kind">${esc(m.kind)}</span><h3>${esc(m.title)}</h3><p class="muted">${esc(m.why)}</p><p class="q">«${esc(m.query)}»</p>
        <div class="row">${/video/i.test(m.kind) ? `<a class="lnk" target="_blank" rel="noopener" href="${L.youtube}">YouTube</a><a class="lnk" target="_blank" rel="noopener" href="${L.bilimland}">Bilimland</a>` : /interactive/i.test(m.kind) ? `<a class="lnk" target="_blank" rel="noopener" href="${L.wordwall}">Wordwall</a><a class="lnk" target="_blank" rel="noopener" href="${L.web}">Google</a>` : `<a class="lnk" target="_blank" rel="noopener" href="${L.images}">Google Картинки</a><a class="lnk" target="_blank" rel="noopener" href="${L.commons}">Wikimedia Commons</a>`}
        <a class="lnk" target="_blank" rel="noopener" href="${L.web}">Поиск</a></div></article>`; }).join('')}</div>
      ${(v.videoPrompts || []).length ? `<h2 class="h2">Промты для генерации видео</h2><p class="muted">Видео Gemini здесь не генерирует (это платно и долго). Вставьте промт в видеогенератор — например, Google Veo во Flow/AI Studio, если он вам доступен.</p>
      <div class="vp">${v.videoPrompts.map((m, i) => `<article class="paper"><h3>${esc(m.title)}</h3>${ed(`visuals.videoPrompts.${i}.prompt`, m.prompt, { cls: 'mono' })}<button class="btn ghost sm" data-copy="${esc(m.prompt)}">Копировать</button></article>`).join('')}</div>` : ''}
      ${(v.platforms || []).length ? `<h2 class="h2">Интерактивные платформы</h2><div class="vp">${v.platforms.map((m, i) => `<article class="paper"><h3>${esc(m.name)}</h3><p>${esc(m.use)}</p>${ed(`visuals.platforms.${i}.content`, m.content, { cls: 'mono' })}</article>`).join('')}</div>` : ''}`;
    return html;
  };

  V.reflection = () => {
    const r = project.sections.reflection;
    let html = `<header class="chead"><span class="kicker">Глава VIII</span><h1>Рефлексия и оценивание</h1>
      <p class="lead">Необычные приёмы рефлексии, связанные с концепцией, и готовые листы само- и взаимооценивания.</p></header>${genBar('reflection')}`;
    if (!r) return html;
    html += `<div class="refl">${(r.reflection || []).map((x, i) => `<article class="paper"><h3>${ed(`reflection.reflection.${i}.title`, x.title, { tag: 'span' })}</h3>${ed(`reflection.reflection.${i}.how`, x.how)}<p class="small"><b>Подготовить:</b> ${esc(x.materials)}</p><ul>${(x.questions || []).map(q => `<li>${esc(q)}</li>`).join('')}</ul></article>`).join('')}</div>
      <div class="sheets">
        ${(r.selfAssessment || []).length ? `<article class="paper"><h3>Лист самооценивания</h3><table class="desc">${r.selfAssessment.map((x, i) => `<tr><td>${ed(`reflection.selfAssessment.${i}.criterion`, x.criterion)}</td><td>${ed(`reflection.selfAssessment.${i}.descriptor`, x.descriptor)}</td><td class="pts">😊 😐 🙁</td></tr>`).join('')}</table></article>` : ''}
        ${(r.peerAssessment || []).length ? `<article class="paper"><h3>Взаимооценивание</h3><table class="desc">${r.peerAssessment.map((x, i) => `<tr><td>${ed(`reflection.peerAssessment.${i}.criterion`, x.criterion)}</td><td>${ed(`reflection.peerAssessment.${i}.scale`, x.scale)}</td></tr>`).join('')}</table></article>` : ''}
        ${(r.teacherChecklist || []).length ? `<article class="paper"><h3>Чек-лист учителя</h3>${ed('reflection.teacherChecklist', r.teacherChecklist, { kind: 'lines' })}</article>` : ''}
        ${(r.feedback || []).length ? `<article class="paper"><h3>Обратная связь</h3>${ed('reflection.feedback', r.feedback, { kind: 'lines' })}</article>` : ''}
        ${(r.motivation || []).length ? `<article class="paper"><h3>Эмоциональный настрой</h3>${ed('reflection.motivation', r.motivation, { kind: 'lines' })}</article>` : ''}
      </div>`;
    return html;
  };

  V.defense = () => {
    const d = project.sections.defense;
    let html = `<header class="chead"><span class="kicker">Глава IX</span><h1>Защита урока</h1>
      <p class="lead">Обоснование методов, самоанализ и ответы на вопросы коллег и администрации после урока.</p></header>${genBar('defense')}`;
    if (!d) return html;
    html += `<div class="paper prose"><h3>Обоснование</h3>${ed('defense.rationale', d.rationale)}
      <h3>Технологии и приёмы</h3><ul>${(d.technologies || []).map(t => `<li><b>${esc(t.name)}</b> — ${esc(t.why)}</li>`).join('')}</ul>
      <h3>Связь заданий с целями</h3>${ed('defense.goalsLink', d.goalsLink)}
      <h3>Ожидаемые результаты</h3>${ed('defense.results', d.results || [], { kind: 'lines' })}
      <h3>Самоанализ урока</h3>${ed('defense.selfAnalysis', d.selfAnalysis)}</div>
      <h2 class="h2">Вопросы после урока</h2><div class="qa">${(d.questions || []).map((q, i) => `<details class="paper"><summary>${esc(q.q)}</summary>${ed(`defense.questions.${i}.a`, q.a)}</details>`).join('')}</div>`;
    return html;
  };

  V.export = () => {
    const S = project.sections;
    const st = CHAPTERS.slice(1, 9).map(c => `<li class="${sectionDone(c.id) ? 'ok' : ''}">${c.title}</li>`).join('');
    const imgs = ((S.visuals || {}).visuals || []).filter(v => v.image).length;
    return `<header class="chead"><span class="kicker">Глава X</span><h1>Скачать в Word</h1>
      <p class="lead">Файлы .docx собираются прямо в браузере. Шрифт Times New Roman 12, таблицы — по форме КСП.</p></header>
      <div class="dl">
        <button class="dlcard paper" data-dl="ksp" ${S.ksp ? '' : 'disabled'}><span class="ico">КСП</span><b>Краткосрочный план</b><small>Отдельный файл, альбомная ориентация</small></button>
        <button class="dlcard paper" data-dl="handout" ${S.tasks ? '' : 'disabled'}><span class="ico">✂</span><b>Раздаточный материал</b><small>Карточки заданий без ответов + листы оценивания</small></button>
        <button class="dlcard paper" data-dl="pptx" ${S.slides ? '' : 'disabled'}><span class="ico">▶</span><b>Презентация</b><small>PowerPoint .pptx — полный текст, дизайн урока, картинки, заметки учителя</small></button>
        <button class="dlcard paper" data-dl="full" ${S.ksp ? '' : 'disabled'}><span class="ico">❖</span><b>Полный пакет урока</b><small>Концепция, КСП, задания, сценарий, слайды, визуал${imgs ? ` (${imgs} изобр.)` : ''}, рефлексия, защита</small></button>
      </div>
      <div class="paper status"><h3>Что готово</h3><ul class="done-list">${st}</ul></div>`;
  };

  /* ---------- рендер ---------- */
  function render() {
    renderNav();
    const v = V[current] || V.passport;
    $('#view').innerHTML = v();
    $('#docTitle').textContent = project.title;
    $('#demoBadge').hidden = !project.demo;
    if (current === 'ksp') renderCheck();
    renderChat();
  }

  /* ---------- чат ---------- */
  const QUICK = ['Упрости инструкции заданий для учеников с низким уровнем русского', 'Добавь трёхъязычный словарик и опорные фразы', 'Сделай начало урока ярче', 'Проверь, согласованы ли цели, критерии и дескрипторы', 'Добавь задание с использованием ИИ'];
  function renderChat() {
    const box = $('#chatLog');
    const msgs = project.chat || [];
    box.innerHTML = (msgs.length ? '' : `<div class="note intro">Я — ИИ-методист на полях. Попросите исправить любой раздел: «сократи 3-й этап до 5 минут», «перепиши задание 2 для групповой работы», «добавь физминутку». Изменения сразу появятся в материалах.</div>`)
      + msgs.map((m, i) => `<div class="note ${m.role}">${m.role === 'user' ? '' : '<span class="sig">ИИ</span>'}${txt(m.text)}${m.changed && m.changed.length ? `<div class="changed">Изменено: ${m.changed.map(k => `<button class="tagbtn" data-go="${k}">${SECTION_NAME[k] || k}</button>`).join(' ')}${i === msgs.length - 1 && undo.length ? ' <button class="tagbtn undo" data-undo>↶ Отменить</button>' : ''}</div>` : ''}</div>`).join('')
      + (chatBusy ? '<div class="note bot typing"><span></span><span></span><span></span></div>' : '');
    $('#quick').innerHTML = QUICK.map(q => `<button class="qchip" data-q="${esc(q)}">${esc(q)}</button>`).join('');
    box.scrollTop = box.scrollHeight;
    $('#chatSend').disabled = chatBusy;
  }
  async function sendChat(text) {
    text = (text || '').trim(); if (!text || chatBusy) return;
    if (!project.passport.theme) return toast('Сначала заполните паспорт урока.', 'bad');
    project.chat.push({ role: 'user', text });
    chatBusy = true; renderChat(); $('#chatInput').value = '';
    try {
      const history = project.chat.slice(-9, -1).map(m => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.role === 'user' ? m.text : JSON.stringify({ reply: m.text }) }] }));
      const res = await Gemini.generateJSON({ system: Prompts.CHAT_SYSTEM, prompt: Prompts.buildChat(project, text), history, temperature: 0.5 });
      const changes = res.changes && typeof res.changes === 'object' ? res.changes : {};
      const valid = Object.keys(changes).filter(k => SECTION_NAME[k] && changes[k] && typeof changes[k] === 'object');
      if (valid.length) {
        snapshot('правка из чата');
        valid.forEach(k => {
          if (k === 'visuals' && project.sections.visuals) {
            const old = {}; (project.sections.visuals.visuals || []).forEach(v => { if (v.image) old[v.title] = v.image; });
            (changes[k].visuals || []).forEach(v => { if (old[v.title]) v.image = old[v.title]; });
          }
          project.sections[k] = changes[k];
        });
      }
      project.chat.push({ role: 'bot', text: res.reply || (valid.length ? 'Готово.' : 'Не понял просьбу — уточните, пожалуйста.'), changed: valid });
      save();
    } catch (e) {
      project.chat.push({ role: 'bot', text: '⚠ ' + e.message });
    } finally {
      chatBusy = false;
      render();
    }
  }

  /* ---------- сурет ---------- */
  async function genImage(i) {
    if (busy) return;
    const v = project.sections.visuals.visuals[i];
    const style = project.sections.slides && project.sections.slides.design ? ` Keep a unified visual style: ${project.sections.slides.design.style || ''}; palette ${(project.sections.slides.design.palette || []).join(', ')}.` : '';
    busy = { step: 'img' + i }; render();
    try {
      const allowed = ['1:1', '16:9', '9:16', '4:3', '3:4'];
      const aspect = allowed.includes(String(v.aspect).trim()) ? String(v.aspect).trim() : '16:9';
      v.image = await Gemini.generateImage({ prompt: v.prompt + style + ' Educational material for a school lesson, high quality, no watermark.', aspect });
      save(); toast('Изображение готово');
    } catch (e) { toast(e.message, 'bad'); } finally { busy = null; render(); }
  }

  async function genSlideImage(i) {
    if (busy) return;
    const sl = project.sections.slides, x = sl.slides[i];
    const d = sl.design || {};
    busy = { step: 'simg' + i }; render();
    try {
      x.image = await Gemini.generateImage({ prompt: `${x.imagePrompt}. Style: ${d.style || 'clean modern educational illustration'}; colour palette ${(d.palette || []).join(', ')}. Illustration for a school presentation slide, no text, no letters, no watermark.`, aspect: (x.layout === 'title' || x.layout === 'final') ? '3:4' : '3:4' });
      save(); toast('Картинка добавлена на слайд ' + (i + 1));
    } catch (e) { toast(e.message, 'bad'); } finally { busy = null; render(); }
  }

  /* ---------- жүктеу ---------- */
  async function download(kind) {
    const names = { ksp: 'КСП', handout: 'Раздатка', full: 'Открытый урок', pptx: 'Презентация' };
    try {
      const blob = kind === 'pptx' ? await PptxExport.slides(project) : await DocxExport[kind](project);
      const a = document.createElement('a');
      const nm = `${names[kind]} — ${project.passport.grade} класс — ${(project.passport.theme || 'урок').slice(0, 60)}.${kind === 'pptx' ? 'pptx' : 'docx'}`.replace(/[\\/:*?"<>|]/g, '');
      a.href = URL.createObjectURL(blob); a.download = nm;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast('Файл скачан: ' + nm);
    } catch (e) { console.error(e); toast('Не удалось собрать документ: ' + e.message, 'bad'); }
  }

  /* ---------- баптаулар мен жобалар ---------- */
  function openSettings() {
    const s = Gemini.getSettings();
    $('#setKey').value = s.apiKey; $('#setText').value = s.textModel; $('#setImage').value = s.imageModel;
    $('#setStatus').textContent = '';
    $('#setCode').value = s.accessCode || '';
    $('#setOr').value = s.openrouterKey || '';
    $('#altInfo').textContent = Gemini.proxyUrl() ? 'Ключ OpenRouter можно хранить в прокси сайта (OPENROUTER_API_KEY) — тогда здесь ничего вводить не нужно.' : '';
    const px = !!Gemini.proxyUrl();
    $('#proxyInfo').hidden = !px; $('#codeWrap').hidden = !px;
    $('#keyLabel').firstChild.textContent = px ? 'Свой API-ключ Gemini (необязательно — по умолчанию работает ключ сайта)' : 'API-ключ Gemini';
    $('#setKey').addEventListener('input', () => { $('#setStatus').textContent = ''; }, { once: true });
    $('#settings').showModal();
  }
  async function checkKey() {
    const key = $('#setKey').value.trim(); const st = $('#setStatus');
    if (!key && !Gemini.proxyUrl()) { st.textContent = 'Вставьте ключ.'; return; }
    if (!key) Gemini.saveSettings(Object.assign(Gemini.getSettings(), { apiKey: '', accessCode: $('#setCode').value.trim() }));
    st.textContent = 'Проверяю…';
    try {
      const models = await Gemini.listModels(key);
      $('#modelList').innerHTML = models.map(m => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('');
      const ids = models.map(m => m.id);
      const t = Gemini.rankModels('textModel', ids), im = Gemini.rankModels('imageModel', ids);
      if (t.length && !ids.includes($('#setText').value)) $('#setText').value = t[0];
      if (im.length && !im.includes($('#setImage').value)) $('#setImage').value = im[0];
      Gemini.saveSettings(Object.assign(Gemini.getSettings(), { apiKey: key, accessCode: $('#setCode').value.trim(), textModel: $('#setText').value.trim() || 'gemini-3.5-flash-lite', imageModel: $('#setImage').value.trim() || 'gemini-2.5-flash-image' }));
      updateKeyBadge();
      st.textContent = (key ? '✓ Ключ работает и сохранён.' : '✓ Ключ сайта работает.') + ` Доступно моделей: ${models.length}.`;
    } catch (e) { st.textContent = '✕ ' + e.message; }
  }
  async function openProjects() {
    const list = await Store.all();
    $('#projList').innerHTML = list.length ? list.map(p => `<li class="${p.id === project.id ? 'cur' : ''}"><button class="plink" data-open="${p.id}"><b>${esc(p.title)}</b><small>${esc(p.passport.grade)} класс · ${new Date(p.updated).toLocaleDateString('ru-RU')}${p.demo ? ' · демо' : ''}</small></button><button class="btn ghost sm" data-del="${p.id}" title="Удалить">✕</button></li>`).join('') : '<li class="muted">Пока нет сохранённых уроков.</li>';
    $('#projects').showModal();
  }
  async function openProject(id) {
    const p = await Store.get(id); if (!p) return;
    project = p; undo.length = 0; current = 'passport'; localStorage.setItem('metodist.last', id); render();
  }

  /* ---------- оқиғалар ---------- */
  function bind() {
    document.addEventListener('click', e => {
      const t = e.target.closest('button, a'); if (!t) return;
      const d = t.dataset;
      if (d.go) go(d.go);
      else if (d.next) go(d.next);
      else if (d.gen) generate(d.gen);
      else if ('abort' in d) { if (busy && busy.ctrl) busy.ctrl.abort(); }
      else if (d.choose != null) { project.chosenConcept = +d.choose; save(); render(); toast('Концепция выбрана — теперь создайте КСП'); }
      else if (d.dl) download(d.dl);
      else if (d.img != null) genImage(+d.img);
      else if (d.simg != null) genSlideImage(+d.simg);
      else if (d.simgdel != null) { snapshot('удаление картинки'); delete project.sections.slides.slides[+d.simgdel].image; save(); render(); }
      else if (d.imgdel != null) { snapshot('удаление картинки'); delete project.sections.visuals.visuals[+d.imgdel].image; save(); render(); }
      else if (d.copy != null) { navigator.clipboard.writeText(d.copy).then(() => toast('Скопировано')); }
      else if (d.q) sendChat(d.q);
      else if ('undo' in d) restore();
      else if (d.open) { $('#projects').close(); openProject(d.open); }
      else if (d.del) { if (confirm('Удалить этот урок?')) Store.remove(d.del).then(() => { if (d.del === project.id) { project = blank(); save(); render(); } openProjects(); }); }
    });
    $('#view').addEventListener('input', e => {
      if (e.target.closest('.ed')) return onEdit(e);
      if (e.target.name === 'slidesDetail') { project.passport.slidesDetail = e.target.value; save(); return; }
      const f = e.target.closest('#passportForm'); if (!f) return;
      const el = e.target;
      if (el.name === 'equipment') project.passport.equipment = $$('input[name=equipment]:checked', f).map(x => x.value);
      else if (el.name) project.passport[el.name] = el.type === 'number' ? (parseInt(el.value, 10) || '') : el.value;
      save(); renderNav();
    });
    $('#view').addEventListener('change', e => { if (e.target.closest('#passportForm')) save(); });
    $('#view').addEventListener('paste', e => {
      // мәтінді формат­сыз қоямыз
      if (!e.target.closest('.ed')) return;
      e.preventDefault();
      document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain'));
    });
    $('#chatForm').addEventListener('submit', e => { e.preventDefault(); sendChat($('#chatInput').value); });
    $('#chatInput').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChat(e.target.value); } });
    $('#btnSettings').onclick = openSettings;
    $('#btnProjects').onclick = openProjects;
    $('#btnCheck').onclick = checkKey;
    $('#setSave').onclick = e => {
      e.preventDefault();
      Gemini.saveSettings({ apiKey: $('#setKey').value.trim(), openrouterKey: $('#setOr').value.trim(), accessCode: $('#setCode').value.trim(), textModel: $('#setText').value.trim() || 'gemini-3.5-flash-lite', imageModel: $('#setImage').value.trim() || 'gemini-2.5-flash-image' });
      $('#settings').close(); toast('Настройки сохранены'); updateKeyBadge();
    };
    $('#btnNew').onclick = () => { $('#projects').close(); project = blank(); undo.length = 0; current = 'passport'; save(); render(); };
    $('#btnDemo').onclick = () => { $('#projects').close(); project = Object.assign(blank(), SAMPLE_PROJECT()); undo.length = 0; current = 'ksp'; save(); render(); toast('Открыт демо-урок'); };
    $('#navToggle').onclick = () => document.body.classList.toggle('nav-open');
    $('#chatToggle').onclick = () => document.body.classList.toggle('chat-open');
    $('#chatClose').onclick = () => document.body.classList.remove('chat-open');
    $$('dialog [data-close]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });
  }
  function updateKeyBadge() {
    const has = !!Gemini.mode();
    $('#btnSettings').classList.toggle('nokey', !has);
    $('#btnSettings').title = has ? 'Настройки Gemini' : 'Нужен ключ Gemini';
  }

  async function init() {
    bind();
    const last = localStorage.getItem('metodist.last');
    let p = null;
    try { if (last) p = await Store.get(last); } catch (e) { /* IndexedDB жоқ */ }
    project = p || blank();
    // Басты беттен: app.html#demo — демо-сабақ, app.html#new — жаңа сабақ
    const h = location.hash; if (h) history.replaceState(null, '', location.pathname);
    if (h === '#demo') { project = Object.assign(blank(), SAMPLE_PROJECT()); current = 'ksp'; save(); }
    else if (h === '#new') { project = blank(); current = 'passport'; save(); }
    render(); updateKeyBadge();
    if (h === '#demo') toast('Открыт демо-урок');
    if (!Gemini.mode()) setTimeout(() => toast('Чтобы ИИ заработал, вставьте ключ Gemini в «Настройках» (значок ⚙). Посмотреть пример — «Уроки» → «Демо-урок».'), 600);
  }

  window.addEventListener('ai-model', e => { aiModel = e.detail === 'OpenRouter' && aiModel && !/OpenRouter/.test(aiModel) ? aiModel + ' + OpenRouter' : e.detail; });
  window.addEventListener('ai-provider', e => {
    if (e.detail === 'openrouter') toast('Ответ подготовил резервный ИИ (OpenRouter), а не Gemini — проверьте текст внимательнее.');
  });
  window.addEventListener('gemini-status', e => {
    const el = $('.writing .wstat');
    if (el) el.textContent = e.detail; else if (chatBusy) toast(e.detail);
  });

  window.App = { links };
  document.addEventListener('DOMContentLoaded', init);
})();
