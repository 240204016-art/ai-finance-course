/* ДЕҢГЕЙ AI — беттер, тапсырмалар, аудио, ҚМЖ экспорты. Мазмұны data.js ішінде. */
(function () {
  const D = window.DATA, F = window.FIGURES;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LS = 'dengei.v1';
  const store = (() => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch (e) { return {}; } })();
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(store)); } catch (e) {} };
  store.scores = store.scores || {};
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const LEVEL_COLORS = { a: 'lv-a', b: 'lv-b', c: 'lv-c', ebk: 'lv-e' };

  /* ---------------- навигация ---------------- */
  const ROUTES = {
    home: ['Басты бет', renderHome],
    diag: ['Диагностика', renderDiag],
    a: ['А · Базалық', () => renderLevel('a')],
    b: ['В · Орта', () => renderLevel('b')],
    c: ['С · Жоғары', () => renderLevel('c')],
    ebk: ['ЕБҚ формат', renderEbk],
    qmzh: ['ҚМЖ', renderQmzh],
    fix: ['ЖИ түзетулері', renderFix],
    lab: ['ЖИ-зертхана', renderLab],
    about: ['Жоба туралы', renderAbout]
  };
  function nav() {
    const cur = (location.hash.slice(1) || 'home');
    $('#nav').innerHTML = Object.entries(ROUTES).map(([k, [t]]) =>
      `<a href="#${k}" class="${LEVEL_COLORS[k] || ''}" ${k === cur ? 'aria-current="page"' : ''}>${t}</a>`).join('');
  }
  function route() {
    const k = location.hash.slice(1) || 'home';
    const r = ROUTES[k] || ROUTES.home;
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    nav();
    const main = $('#main');
    main.innerHTML = '';
    r[1](main);
    document.title = `${r[0]} — ${D.project.title}`;
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }

  /* ---------------- басты бет ---------------- */
  function progressCard(id) {
    const s = store.scores[id];
    const L = id === 'ebk' ? { letter: '♿', name: 'ЕБҚ формат', short: 'Жеңілдетілген' } : D.levels[id];
    const pct = s ? Math.round(100 * s.got / s.max) : 0;
    return `<a class="lvcard ${LEVEL_COLORS[id]}" href="#${id}">
      <span class="badge">${L.letter}</span>
      <b>${L.name}</b><small>${L.short}</small>
      <span class="bar"><i style="width:${pct}%"></i></span>
      <small>${s ? `${s.got} / ${s.max} ұпай` : 'әлі басталмады'}</small></a>`;
  }
  function renderHome(m) {
    const P = D.project;
    m.innerHTML = `
    <section class="hero">
      <div>
        <p class="kicker">${esc(P.subject)} · ${esc(P.grade)} · «${esc(P.topic)}»</p>
        <h1>Бір тақырып — <span>әр оқушыға өз жолы</span></h1>
        <p class="lead">${esc(P.subtitle)}. Дайындығы әртүрлі оқушыларға арналған үш деңгейлі материал, ерекше білім беру қажеттілігі бар оқушыға балама формат, қысқа мерзімді жоспар және ЖИ ұсынған түзетулер — бәрі бір жерде.</p>
        <div class="cta"><a class="btn primary" href="#diag">Деңгейімді анықтау →</a><a class="btn" href="#qmzh">Мұғалімге: ҚМЖ</a></div>
      </div>
      <div class="hero-fig">${F.plant}</div>
    </section>
    <h2 class="sec">Деңгейлер және менің нәтижем</h2>
    <div class="lvgrid">${['a', 'b', 'c', 'ebk'].map(progressCard).join('')}</div>
    <h2 class="sec">Әмбебап оқыту дизайны (UDL) жиынтықта қалай жүзеге асқан?</h2>
    <div class="udl">${D.udl.map(u => `<div class="card"><div class="ico">${u.i}</div><h3>${esc(u.p)}</h3><ul>${u.items.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}</div>
    <h2 class="sec">Сабақта қалай қолданылады?</h2>
    <ol class="steps">
      <li><b>Диагностика (5 мин).</b> Оқушы 8 сұраққа жауап береді, жүйе деңгей ұсынады. Оқушы оны өзі өзгерте алады.</li>
      <li><b>Деңгейлік мәтін (10 мин).</b> Мәтін, сызба, үштілді сөздік. ЕБҚ оқушысы — жеңілдетілген мәтін мен аудио.</li>
      <li><b>Тапсырмалар (12 мин).</b> Әр деңгейде 6 тапсырма, бірден тексеріледі. Ашық жауап дескриптор бойынша өзін-өзі бағалаумен.</li>
      <li><b>Рефлексия.</b> Нәтиже осы бетте сақталады (тек осы браузерде, сыртқа жіберілмейді).</li>
    </ol>
    <div class="note">🔒 Сайт оқушының аты-жөнін немесе жеке деректерін сұрамайды. Нәтижелер тек осы құрылғының браузерінде сақталады. <button class="link" id="reset">Нәтижелерді тазалау</button></div>`;
    $('#reset', m).onclick = () => { if (confirm('Барлық нәтижені өшіру керек пе?')) { store.scores = {}; delete store.diag; save(); route(); } };
  }

  /* ---------------- диагностика ---------------- */
  function renderDiag(m) {
    const Q = D.diagnostic;
    m.innerHTML = `<header class="phead"><p class="kicker">5 минут · ${Q.length} сұрақ</p><h1>Диагностика: қай деңгейден бастаймын?</h1>
      <p class="lead">Бұл бағалау емес. Тест тек сізге ыңғайлы бастау нүктесін ұсынады.</p></header>
      <form id="dg" class="tasks">${Q.map((q, i) => `<fieldset class="task"><legend><span class="num">${i + 1}</span>${esc(q.q)}</legend>
      <div class="opts">${q.opts.map((o, j) => `<label class="opt"><input type="radio" name="q${i}" value="${j}"> <span>${esc(o)}</span></label>`).join('')}</div></fieldset>`).join('')}
      <button class="btn primary" type="submit">Нәтижені көру</button></form><div id="dgres"></div>`;
    $('#dg', m).onsubmit = e => {
      e.preventDefault();
      let sc = 0, miss = 0;
      Q.forEach((q, i) => { const v = $(`input[name=q${i}]:checked`, m); if (!v) miss++; else if (+v.value === q.a) sc++; });
      if (miss) { $('#dgres', m).innerHTML = `<div class="fb bad">Тағы ${miss} сұраққа жауап беріңіз.</div>`; return; }
      Q.forEach((q, i) => $$(`input[name=q${i}]`, m).forEach(inp => { const l = inp.closest('.opt'); if (+inp.value === q.a) l.classList.add('ok'); else if (inp.checked) l.classList.add('no'); }));
      const r = D.diagnosticScale.find(s => sc <= s.max);
      store.diag = { score: sc, level: r.level }; save();
      const L = D.levels[r.level];
      $('#dgres', m).innerHTML = `<div class="result ${LEVEL_COLORS[r.level]}"><span class="badge big">${L.letter}</span>
        <div><h2>${sc} / ${Q.length} · ұсынылған деңгей: ${L.name}</h2><p>${esc(r.text)}</p>
        <div class="cta"><a class="btn primary" href="#${r.level}">${L.name} →</a>${['a', 'b', 'c'].filter(x => x !== r.level).map(x => `<a class="btn" href="#${x}">${D.levels[x].letter} деңгейін таңдау</a>`).join('')}
        <a class="btn" href="#ebk">♿ Жеңілдетілген формат</a></div>
        <p class="muted">Деңгейді өзіңіз таңдай аласыз — бұл UDL-дің «таңдау беру» қағидаты.</p></div></div>`;
      $('#dgres', m).scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  }
  function $$(s, r = document) { return [...r.querySelectorAll(s)]; }

  /* ---------------- тапсырма қозғалтқышы ---------------- */
  function taskPoints(t) {
    if (t.type === 'tf') return t.items.length;
    if (t.type === 'fill') return t.a.length;
    if (t.type === 'match') return t.left.length;
    if (t.type === 'open') return t.criteria.length;
    return t.type === 'order' ? 2 : 1;
  }
  const KINDS = {
    mcq(body, t, show) {
      const name = 'm' + Math.random().toString(36).slice(2);
      body.innerHTML = `<div class="opts">${t.opts.map((o, j) => `<label class="opt"><input type="radio" name="${name}" value="${j}"> <span>${esc(o)}</span></label>`).join('')}</div>`;
      return () => {
        const v = $('input:checked', body);
        $$('.opt', body).forEach(l => l.classList.remove('ok', 'no'));
        if (!v) { show(false, 'Жауапты таңдаңыз.'); return null; }
        const ok = +v.value === t.a;
        v.closest('.opt').classList.add(ok ? 'ok' : 'no');
        show(ok, ok ? '✅ Дұрыс!' : '❌ Қате. Мәтінге қайта қарап, тағы байқап көріңіз.' + (t.hint ? ' 💡 ' + esc(t.hint) : ''));
        return ok ? 1 : 0;
      };
    },
    tf(body, t, show) {
      body.innerHTML = t.items.map((it, j) => `<div class="tf"><span>${esc(it.s)}</span><select aria-label="${esc(it.s)}"><option value="">—</option><option value="1">Ақиқат</option><option value="0">Жалған</option></select></div>`).join('');
      return () => {
        const sel = $$('select', body); let ok = 0;
        if (sel.some(s => !s.value)) { show(false, 'Барлық тұжырымға жауап беріңіз.'); return null; }
        sel.forEach((s, j) => { const r = (s.value === '1') === t.items[j].a; s.parentNode.className = 'tf ' + (r ? 'ok' : 'no'); ok += r; });
        show(ok === sel.length, `${ok} / ${sel.length} дұрыс.` + (ok < sel.length ? ' Қызыл жолдарды қайта қараңыз.' : ' 🎉'));
        return ok;
      };
    },
    fill(body, t, show) {
      const bank = shuffle(t.bank);
      const opts = '<option value="">…</option>' + bank.map(b => `<option>${esc(b)}</option>`).join('');
      body.innerHTML = `<p class="bank">Сөздер: ${bank.map(b => `<span>${esc(b)}</span>`).join(' ')}</p><p class="filltext">${esc(t.text).replace(/\{(\d)\}/g, (_, n) => `<select data-n="${n}" aria-label="${+n + 1}-бос орын">${opts}</select>`)}</p>`;
      return () => {
        const sel = $$('select', body); let ok = 0;
        if (sel.some(s => !s.value)) { show(false, 'Барлық бос орынды толтырыңыз.'); return null; }
        sel.forEach(s => { const r = s.value === t.a[+s.dataset.n]; s.className = r ? 'ok' : 'no'; ok += r; });
        show(ok === sel.length, `${ok} / ${sel.length} дұрыс.` + (ok === sel.length ? ' 🎉' : ''));
        return ok;
      };
    },
    match(body, t, show) {
      const right = shuffle(t.right);
      body.innerHTML = t.left.map((l, j) => `<div class="match"><b>${esc(l)}</b><span>→</span><select aria-label="${esc(l)}"><option value="">таңдаңыз…</option>${right.map(r => `<option>${esc(r)}</option>`).join('')}</select></div>`).join('');
      return () => {
        const sel = $$('select', body); let ok = 0;
        if (sel.some(s => !s.value)) { show(false, 'Барлық жұпты таңдаңыз.'); return null; }
        sel.forEach((s, j) => { const r = s.value === t.right[j]; s.parentNode.className = 'match ' + (r ? 'ok' : 'no'); ok += r; });
        show(ok === sel.length, `${ok} / ${sel.length} жұп дұрыс.` + (ok === sel.length ? ' 🎉' : ''));
        return ok;
      };
    },
    order(body, t, show) {
      let cur = shuffle(t.items);
      if (cur.every((x, i) => x === t.items[i])) cur = cur.slice().reverse();
      const draw = () => {
        body.innerHTML = `<ol class="order">${cur.map((x, j) => `<li><span>${esc(x)}</span><button class="mini" data-j="${j}" data-d="-1" aria-label="Жоғары" ${j === 0 ? 'disabled' : ''}>▲</button><button class="mini" data-j="${j}" data-d="1" aria-label="Төмен" ${j === cur.length - 1 ? 'disabled' : ''}>▼</button></li>`).join('')}</ol>`;
        $$('button', body).forEach(b => b.onclick = () => { const j = +b.dataset.j, k = j + +b.dataset.d; [cur[j], cur[k]] = [cur[k], cur[j]]; draw(); });
      };
      draw();
      return () => {
        let ok = 0;
        $$('li', body).forEach((li, j) => { const r = cur[j] === t.items[j]; li.className = r ? 'ok' : 'no'; ok += r; });
        const all = ok === cur.length;
        show(all, all ? '✅ Рет дұрыс!' : `${ok} / ${cur.length} қадам өз орнында. Жасыл емес жолдарды жылжытыңыз.`);
        return all ? 2 : (ok >= cur.length / 2 ? 1 : 0);
      };
    },
    open(body, t, show) {
      body.innerHTML = `<textarea rows="4" placeholder="Жауабыңызды осында жазыңыз…"></textarea><div class="model" hidden><p><b>Үлгі жауап:</b> ${esc(t.model)}</p><p><b>Дескрипторлар — өзіңізді бағалаңыз:</b></p>${t.criteria.map(c => `<label class="opt"><input type="checkbox"> <span>${esc(c)}</span></label>`).join('')}<button class="btn primary sv">Өзін-өзі бағалауды сақтау</button></div>`;
      const ta = $('textarea', body), md = $('.model', body);
      $('.sv', body).onclick = () => {
        const n = $$('input:checked', body).length;
        show(n === t.criteria.length, `Өзін-өзі бағалау: ${n} / ${t.criteria.length}. ${n === t.criteria.length ? 'Тамаша!' : 'Жетпеген дескриптор бойынша жауабыңызды толықтырыңыз.'}`);
        body.dispatchEvent(new CustomEvent('selfscore', { bubbles: true, detail: n }));
      };
      return () => {
        if (ta.value.trim().length < 15) { show(false, 'Алдымен жауабыңызды жазыңыз (кемінде бір толық сөйлем).'); return null; }
        md.hidden = false;
        show(true, 'Жауабыңызды үлгімен салыстырып, дескрипторларды белгілеңіз, сосын «Сақтау» батырмасын басыңыз.');
        return 0;
      };
    },
    pick(body, t, show) {
      body.innerHTML = `<div class="pick">${t.opts.map((o, j) => `<button class="pk" aria-pressed="false" data-j="${j}"><span class="em">${o.e}</span>${esc(o.t)}</button>`).join('')}</div>`;
      $$('.pk', body).forEach(b => b.onclick = () => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'));
      return () => {
        const btns = $$('.pk', body); let ok = true;
        btns.forEach((b, j) => { const on = b.getAttribute('aria-pressed') === 'true'; const r = on === t.opts[j].ok; b.classList.toggle('ok', on && r); b.classList.toggle('no', on && !r); if (!r) ok = false; });
        show(ok, ok ? '🌟 Жарайсың! Бәрі дұрыс!' : '🙂 Тағы байқап көр. Жасыл — дұрыс таңдау.');
        return ok ? 1 : 0;
      };
    }
  };
  /* ашық тапсырманың өзін-өзі бағалау ұпайын жалпы санауға қосу */
  document.addEventListener('selfscore', e => {
    const task = e.target.closest('.task'), box = task.parentNode;
    const idx = $$('.task', box).indexOf(task);
    if (box._results) { box._results[idx] = e.detail; box._upd(); }
  });

  /* Тапсырмалар тізімі: әр тапсырманың ұпайы results-та, жалпы сома төменде */
  function renderTasks(box, tasks, key) {
    const results = new Array(tasks.length).fill(null);
    const total = tasks.reduce((s, t) => s + taskPoints(t), 0);
    const sumEl = document.createElement('div'); sumEl.className = 'score';
    const upd = () => {
      const got = results.reduce((s, r) => s + (r || 0), 0), done = results.filter(r => r !== null).length;
      sumEl.innerHTML = `<b>${got} / ${total}</b> ұпай · ${done}/${tasks.length} тапсырма орындалды`;
      if (done) { store.scores[key] = { got, max: total, at: Date.now() }; save(); }
    };
    box._results = results; box._upd = upd;
    tasks.forEach((t, i) => {
      const el = document.createElement('section');
      el.className = 'task';
      el.innerHTML = `<h3><span class="num">${i + 1}</span>${esc(t.title)} <small>${taskPoints(t)} ұпай</small></h3>${t.figure ? `<div class="fig">${F[t.figure]}</div>` : ''}${t.q ? `<p class="q">${esc(t.q)}</p>` : ''}<div class="body"></div><div class="row"><button class="btn primary chk">${t.type === 'open' ? 'Үлгімен салыстыру' : 'Тексеру'}</button>${t.hint ? '<button class="btn ghost hnt">💡 Кеңес</button>' : ''}<button class="btn ghost rst">↺ Қайта</button></div><div class="fb" hidden></div>`;
      box.appendChild(el);
      const body = $('.body', el), fb = $('.fb', el);
      const show = (ok, html) => { fb.hidden = false; fb.className = 'fb ' + (ok ? 'good' : 'bad'); fb.innerHTML = html; };
      let check;
      const build = () => { fb.hidden = true; check = KINDS[t.type](body, t, show); };
      build();
      $('.chk', el).onclick = () => { const r = check(); if (r !== null) { results[i] = r; upd(); } };
      $('.rst', el).onclick = () => { results[i] = null; build(); upd(); };
      if (t.hint) $('.hnt', el).onclick = () => show(true, '💡 ' + esc(t.hint));
    });
    box.appendChild(sumEl);
    upd();
  }

  /* ---------------- деңгей беті ---------------- */
  function glossaryHtml() {
    return `<details class="gloss"><summary>📖 Үштілді сөздік (қаз / орыс / ағыл)</summary><table><thead><tr><th></th><th>Қазақша</th><th>Орысша</th><th>Ағылшынша</th><th>Мағынасы</th></tr></thead><tbody>${D.glossary.map(g => `<tr><td>${g.e}</td><td><b>${esc(g.kk)}</b></td><td>${esc(g.ru)}</td><td>${esc(g.en)}</td><td>${esc(g.d)}</td></tr>`).join('')}</tbody></table></details>`;
  }
  function renderLevel(id) {
    const m = $('#main'), L = D.levels[id];
    const others = ['a', 'b', 'c'].filter(x => x !== id);
    m.innerHTML = `<header class="phead ${LEVEL_COLORS[id]}"><span class="badge big">${L.letter}</span><div><p class="kicker">${esc(D.project.topic)} · ${esc(L.short)}</p><h1>${esc(L.name)}</h1><p class="goal"><b>Мақсат:</b> ${esc(L.goal)}</p></div>
      <div class="switch">Деңгейді ауыстыру: ${others.map(x => `<a class="chip ${LEVEL_COLORS[x]}" href="#${x}">${D.levels[x].letter}</a>`).join('')}<a class="chip lv-e" href="#ebk">♿</a> <button class="btn ghost" id="pr">🖨 Жұмыс парағы</button></div></header>
      <div class="split"><article class="reading">${L.text}<div class="tools-row"><button class="btn ghost" id="say">🔊 Мәтінді тыңдау</button></div></article><aside class="fig sticky">${F[L.figure]}</aside></div>
      ${glossaryHtml()}
      <h2 class="sec">Тапсырмалар</h2><div class="tasks" id="tk"></div>`;
    renderTasks($('#tk', m), L.tasks, id);
    $('#pr', m).onclick = () => window.print();
    $('#say', m).onclick = e => speakText($('.reading', m).innerText.replace('🔊 Мәтінді тыңдау', ''), e.currentTarget);
  }

  /* ---------------- дыбыс (TTS) ---------------- */
  function pickVoice() {
    const vs = ('speechSynthesis' in window) ? speechSynthesis.getVoices() : [];
    return vs.find(v => /^kk/i.test(v.lang)) || vs.find(v => /kazakh|қазақ/i.test(v.name)) || vs.find(v => /^ru/i.test(v.lang)) || null;
  }
  function speakText(text, btn, rate = 0.9) {
    if (!('speechSynthesis' in window)) { alert('Бұл браузерде дыбыстау қолжетімсіз.'); return; }
    if (speechSynthesis.speaking) { speechSynthesis.cancel(); if (btn) btn.textContent = '🔊 Мәтінді тыңдау'; return; }
    const u = new SpeechSynthesisUtterance(text); const v = pickVoice();
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'kk-KZ';
    u.rate = rate;
    if (btn) { btn.textContent = '⏹ Тоқтату'; u.onend = u.onerror = () => btn.textContent = '🔊 Мәтінді тыңдау'; }
    speechSynthesis.speak(u);
  }
  if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => {};

  /* ---------------- ЕБҚ беті ---------------- */
  function renderEbk(m) {
    const E = D.ebk;
    m.innerHTML = `<header class="phead lv-e"><span class="badge big">♿</span><div><p class="kicker">Ерекше білім беру қажеттілігі бар оқушыға</p><h1>${esc(E.title)}</h1>
      <p class="goal">Бір сөйлем — бір ой. Әр сөйлемнің суреті бар. Мәтінді тыңдауға болады.</p></div></header>
      <div class="ebk-tools">
        <button class="btn primary" id="play">▶️ Тыңдау</button>
        <label>Жылдамдық <input type="range" id="rate" min="0.5" max="1.2" step="0.1" value="0.8"></label>
        <span id="voiceinfo" class="muted"></span>
      </div>
      <div id="audiofile"></div>
      <ol class="easy" id="easy">${E.lines.map((l, i) => `<li data-i="${i}"><span class="em">${l.e}</span><span>${esc(l.t)}</span></li>`).join('')}</ol>
      <div class="words">${E.words.map(w => `<div><span class="em">${w.e}</span>${esc(w.w)}</div>`).join('')}</div>
      <p class="ailabel">🏷 Дыбыс синтетикалық (ЖИ / компьютер дауысы). ЖИ жасаған дыбыс № 230-VIII заңы бойынша таңбаланады.</p>
      <h2 class="sec">Тапсырмалар</h2><div class="tasks" id="tk"></div>`;
    renderTasks($('#tk', m), E.tasks, 'ebk');
    const info = () => { const v = pickVoice(); $('#voiceinfo', m).textContent = v ? `Дауыс: ${v.name}` : 'Қазақша дауыс табылмады — Edge браузері немесе телефонның TTS баптауы ұсынылады.'; };
    info(); if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = info;
    /* ElevenLabs / Sozder.kz файлы бар болса, ойнатқыш шығады */
    if (E.audioFile) fetch(E.audioFile, { method: 'HEAD' }).then(r => { if (r.ok) $('#audiofile', m).innerHTML = `<div class="note">🎧 Жазылған аудио (ЖИ дауысы): <audio controls src="${esc(E.audioFile)}"></audio></div>`; }).catch(() => {});
    let playing = false;
    $('#play', m).onclick = () => {
      if (!('speechSynthesis' in window)) { alert('Бұл браузерде дыбыстау қолжетімсіз.'); return; }
      const btn = $('#play', m), items = $$('#easy li', m);
      if (playing) { speechSynthesis.cancel(); playing = false; btn.textContent = '▶️ Тыңдау'; items.forEach(li => li.classList.remove('now')); return; }
      playing = true; btn.textContent = '⏹ Тоқтату';
      const v = pickVoice(), rate = +$('#rate', m).value;
      E.lines.forEach((l, i) => {
        const u = new SpeechSynthesisUtterance(l.t);
        if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'kk-KZ';
        u.rate = rate;
        u.onstart = () => { items.forEach(li => li.classList.remove('now')); items[i].classList.add('now'); items[i].scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
        if (i === E.lines.length - 1) u.onend = () => { playing = false; btn.textContent = '▶️ Тыңдау'; items.forEach(li => li.classList.remove('now')); };
        speechSynthesis.speak(u);
      });
    };
    $$('#easy li', m).forEach(li => li.onclick = () => { speechSynthesis.cancel(); playing = false; $('#play', m).textContent = '▶️ Тыңдау'; speakText(E.lines[+li.dataset.i].t, null, +$('#rate', m).value); });
  }

  /* ---------------- ҚМЖ ---------------- */
  function qmzhHtml(editable) {
    const Q = D.qmzh, ce = editable ? ' contenteditable="true"' : '';
    const saved = store.qmzhHead || {};
    return `<table class="qmzh head"><tbody>${Q.head.map(([k, v], i) => `<tr><th>${k}</th><td${ce} data-h="${i}">${saved[i] != null ? saved[i] : v}</td></tr>`).join('')}</tbody></table>
    <h3 class="qh">Сабақтың барысы</h3>
    <table class="qmzh flow"><thead><tr><th>Сабақтың кезеңі / уақыт</th><th>Педагогтің әрекеті</th><th>Оқушының әрекеті</th><th>Бағалау</th><th>Ресурстар</th></tr></thead>
    <tbody>${Q.flow.map(r => `<tr><td><b>${r.stage}</b>${r.stage ? '<br>' : ''}${r.time}</td><td>${r.t}</td><td>${r.s}</td><td>${r.a}</td><td>${r.r}</td></tr>`).join('')}</tbody></table>
    <table class="qmzh head"><tbody>${Q.tail.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</tbody></table>`;
  }
  function renderQmzh(m) {
    m.innerHTML = `<header class="phead"><div><p class="kicker">Қысқа мерзімді жоспар · 40 минут</p><h1>ҚМЖ: «${esc(D.project.topic)}» (${esc(D.project.grade)})</h1>
      <p class="lead">Сары өрістерді (педагог, күні, сынып) тікелей осы бетте толтыруға болады — олар браузерде сақталады. Түзетулер тарихы «ЖИ түзетулері» бетінде.</p></div>
      <div class="cta"><button class="btn primary" id="doc">⬇ Word (.doc) жүктеу</button><button class="btn" id="prn">🖨 Басып шығару / PDF</button><a class="btn" href="#fix">ЖИ түзетулері →</a></div></header>
      <div class="qwrap">${qmzhHtml(true)}</div>`;
    $$('[data-h]', m).forEach(td => td.oninput = () => { store.qmzhHead = store.qmzhHead || {}; store.qmzhHead[td.dataset.h] = td.innerHTML; save(); });
    $('#prn', m).onclick = () => window.print();
    $('#doc', m).onclick = () => {
      const css = 'body{font-family:"Times New Roman";font-size:12pt}table{border-collapse:collapse;width:100%;margin:0 0 10pt}td,th{border:1px solid #000;padding:4pt;vertical-align:top;text-align:left}th{background:#eee}h1{font-size:14pt;text-align:center}';
      const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>ҚМЖ</title><style>${css}</style></head><body><h1>Қысқа мерзімді жоспар</h1>${$('.qwrap', m).innerHTML.replace(/ contenteditable="true"/g, '')}</body></html>`;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['\ufeff', html], { type: 'application/msword' }));
      a.download = `ҚМЖ_${D.project.topic}_${D.project.grade}.doc`;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
  }

  /* ---------------- ЖИ түзетулері ---------------- */
  function renderFix(m) {
    const C = D.corrections;
    const cnt = k => C.filter(c => c.kind === k).length;
    const dec = d => C.filter(c => c.dec === d).length;
    m.innerHTML = `<header class="phead"><div><p class="kicker">ЖИ ұсынған ҚМЖ-дағы түзетулер тізімі</p><h1>ЖИ не ұсынды, біз не шештік?</h1>
      <p class="lead">ҚМЖ-ның алғашқы нұсқасын ЖИ құралдарына тексертіп, әр ұсынысты топ талқылады. ЖИ қателері (галлюцинация, біржақтылық, қауіпсіздік) бөлек белгіленген: оларды фактіні оқулықпен салыстыру арқылы таптық.</p></header>
      <div class="stats"><div><b>${C.length}</b>барлық жазба</div><div><b>${cnt('suggest')}</b>ЖИ ұсынысы</div><div class="err"><b>${cnt('error')}</b>ЖИ қатесі табылды</div><div><b>${dec('Қабылданды')}</b>қабылданды</div><div><b>${dec('Ішінара')}</b>ішінара</div><div><b>${dec('Қабылданбады')}</b>қабылданбады</div></div>
      <div class="filter"><button class="chip on" data-f="all">Барлығы</button><button class="chip" data-f="suggest">ЖИ ұсыныстары</button><button class="chip" data-f="error">ЖИ қателері</button></div>
      <div class="tblwrap"><table class="fix"><thead><tr><th>№</th><th>ҚМЖ бөлімі</th><th>Бастапқы нұсқа</th><th>ЖИ ұсынысы / табылған қате</th><th>Құрал</th><th>Топ шешімі</th><th>Негіздеме</th></tr></thead>
      <tbody>${C.map((c, i) => `<tr data-k="${c.kind}" class="${c.kind}"><td>${i + 1}</td><td><b>${esc(c.part)}</b></td><td>${esc(c.was)}</td><td>${c.kind === 'error' ? '<span class="tag err">ЖИ қатесі</span> ' : '<span class="tag">ұсыныс</span> '}${esc(c.ai)}</td><td>${esc(c.tool)}</td><td><span class="dec d${['Қабылданды', 'Ішінара', 'Қабылданбады', 'Түзетілді'].indexOf(c.dec)}">${esc(c.dec)}</span></td><td>${esc(c.why)}</td></tr>`).join('')}</tbody></table></div>
      <h2 class="sec">Нәтижені қалай тексердік?</h2>
      <ul class="checks"><li>Әр фактіні мектеп оқулығымен және екінші ЖИ құралымен салыстырдық (екі көз ережесі).</li><li>Терминдерді үштілді сөздікпен тексердік.</li><li>Тәжірибе нұсқауын қауіпсіздік ережесімен салыстырдық.</li><li>Мәтіндерде оқушыны таңбалайтын, біржақты сөздердің бар-жоғын қарадық.</li><li>Аудионы толық тыңдап, екпін қателерін белгіледік.</li></ul>`;
    $$('.filter .chip', m).forEach(b => b.onclick = () => {
      $$('.filter .chip', m).forEach(x => x.classList.toggle('on', x === b));
      $$('tbody tr', m).forEach(tr => tr.hidden = b.dataset.f !== 'all' && tr.dataset.k !== b.dataset.f);
    });
  }

  /* ---------------- ЖИ-зертхана ---------------- */
  const LAB = {
    adapt: { t: 'Мәтінді деңгейге бейімдеу', ph: 'Оқулықтан мәтін үзіндісін қойыңыз…', lv: true,
      p: (txt, lv) => `Мына оқу мәтінін ${lv} үшін қазақ тілінде қайта жаз. Пәндік терминдерді сақта, фактілерді өзгертпе. Соңында 3 тексеру сұрағын жауабымен бер.\n\nМӘТІН:\n${txt}` },
    tasks: { t: 'Деңгейлік тапсырма құрастыру', ph: 'Тақырып, мысалы: «Өсімдіктің тыныс алуы», 7-сынып', lv: true,
      p: (txt, lv) => `Тақырып: ${txt}. ${lv} үшін 5 тапсырма құрастыр: 2 тест (4 нұсқа), 1 сәйкестендіру, 1 ақиқат/жалған (4 тұжырым), 1 ашық сұрақ дескрипторларымен. Әр тапсырмадан кейін дұрыс жауапты жаз. Тілі — қазақша.` },
    easy: { t: 'ЕБҚ үшін жеңілдету (easy-read)', ph: 'Жеңілдететін мәтінді қойыңыз…', lv: false,
      p: txt => `Мына мәтінді ерекше білім беру қажеттілігі бар оқушыға easy-read ережесімен қазақша қайта жаз: бір сөйлемде бір ой, сөйлем 8 сөзден аспасын, әр жолдың басында бір эмодзи-пиктограмма, күрделі терминнің орнына қарапайым сөз (терминді жақшада қалдыр). Соңында 3 өте қарапайым сұрақ.\n\nМӘТІН:\n${txt}` },
    review: { t: 'ҚМЖ-ны сыни тексеру', ph: 'ҚМЖ-ның бір бөлігін (мақсат, сабақ барысы т.б.) қойыңыз…', lv: false,
      p: txt => `Сен тәжірибелі мұғалім-әдіскерсің. Мына ҚМЖ үзіндісін деңгейлік оқыту және әмбебап оқыту дизайны (UDL) тұрғысынан тексер. Әр ескертуді осылай жаз: «• Бөлім — Мәселе — Ұсыныс — Себебі». Фактілік қате немесе қауіпсіздік қатері болса, бөлек көрсет. Тілі — қазақша.\n\nҚМЖ:\n${txt}` }
  };
  const LVNAMES = { a: 'базалық деңгейдегі (оқуы баяу, қарапайым сөйлемдер, 7-сынып) оқушы', b: 'орта деңгейдегі 7-сынып оқушысы', c: 'жоғары деңгейдегі, тереңдетіп оқитын 7-сынып оқушысы' };
  function md(s) {
    const lines = esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').split('\n');
    let out = '', inList = false;
    for (const l of lines) {
      const li = l.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)/);
      if (li) { if (!inList) { out += '<ul>'; inList = true; } out += `<li>${li[1]}</li>`; continue; }
      if (inList) { out += '</ul>'; inList = false; }
      const h = l.match(/^#{1,4}\s+(.*)/);
      out += h ? `<h4>${h[1]}</h4>` : (l.trim() ? `<p>${l}</p>` : '');
    }
    return out + (inList ? '</ul>' : '');
  }
  function renderLab(m) {
    m.innerHTML = `<header class="phead"><div><p class="kicker">Мұғалімге · Gemini негізінде</p><h1>ЖИ-зертхана</h1>
      <p class="lead">Жиынтықты басқа тақырыпқа кеңейтуге арналған құрал: кез келген мәтінді деңгейге бейімдейді, тапсырма құрастырады, ЕБҚ үшін жеңілдетеді немесе ҚМЖ-ны тексереді.</p></div></header>
      <div class="warn">⚠️ ЖИ-ге оқушылардың аты-жөнін, бағаларын не басқа жеке деректерін енгізбеңіз (№ 94-V заңы). Нәтиже — тек жоба: фактілерге ЖИ емес, мұғалім жауап береді.</div>
      <div class="lab"><div class="modes">${Object.entries(LAB).map(([k, v], i) => `<button class="chip ${i ? '' : 'on'}" data-k="${k}">${v.t}</button>`).join('')}</div>
      <textarea id="in" rows="7"></textarea>
      <div class="row"><select id="lv"><option value="a">А · Базалық</option><option value="b" selected>В · Орта</option><option value="c">С · Жоғары</option></select>
      <button class="btn primary" id="go">✨ Жасау</button><span id="st" class="muted"></span></div>
      <div id="out" class="out" hidden></div></div>`;
    let mode = 'adapt';
    const setMode = k => { mode = k; $$('.modes .chip', m).forEach(b => b.classList.toggle('on', b.dataset.k === k)); $('#in', m).placeholder = LAB[k].ph; $('#lv', m).hidden = !LAB[k].lv; };
    $$('.modes .chip', m).forEach(b => b.onclick = () => setMode(b.dataset.k));
    setMode('adapt');
    $('#go', m).onclick = async () => {
      const txt = $('#in', m).value.trim();
      if (txt.length < 5) { $('#st', m).textContent = 'Алдымен мәтін не тақырып жазыңыз.'; return; }
      const go = $('#go', m), out = $('#out', m);
      go.disabled = true; $('#st', m).textContent = '⏳ ЖИ ойлануда (15–40 секунд)…';
      try {
        const ans = await window.DENGEI_AI(LAB[mode].p(txt, LVNAMES[$('#lv', m).value]));
        out.hidden = false;
        out.innerHTML = `<p class="ailabel">🏷 ЖИ жасаған мазмұн. Сабақта қолданар алдында мұғалім тексеруі міндетті.</p>${md(ans)}<div class="row"><button class="btn ghost" id="cp">📋 Көшіру</button></div>`;
        $('#cp', m).onclick = () => navigator.clipboard && navigator.clipboard.writeText(ans);
        $('#st', m).textContent = '';
      } catch (e) {
        console.warn(e);
        $('#st', m).textContent = '❌ ЖИ қазір жауап бермеді (интернетті тексеріп, біраздан соң қайталаңыз).';
      } finally { go.disabled = false; }
    };
  }

  /* ---------------- жоба туралы ---------------- */
  function renderAbout(m) {
    const P = D.project;
    m.innerHTML = `<header class="phead"><div><p class="kicker">${esc(P.course)}</p><h1>Жоба туралы</h1>
      <p class="lead"><b>Мақсаты:</b> бір тақырыпты дайындығы әртүрлі оқушыларға бейімдеп, әмбебап оқыту дизайны (UDL) қағидаттарын жүзеге асыру. <b>Нысаналы аудитория:</b> ${esc(P.grade)} оқушылары мен ${esc(P.subject.toLowerCase())} мұғалімі.</p></div></header>
      <h2 class="sec">Топ және рөлдер</h2>
      <div class="tblwrap"><table class="fix"><thead><tr><th>Қатысушы</th><th>Рөлі</th><th>Орындаған жұмысы</th></tr></thead><tbody>${P.team.map(t => `<tr><td><b>${esc(t.name)}</b></td><td>${esc(t.role)}</td><td>${esc(t.did)}</td></tr>`).join('')}</tbody></table></div>
      <h2 class="sec">ЖИ құралдары және промпттар</h2>
      <div class="toolgrid">${D.tools.map(t => `<div class="card"><h3>${esc(t.name)} <small>${esc(t.free)}</small></h3><p><b>Не үшін:</b> ${esc(t.use)}</p><p><b>Неге таңдадық:</b> ${esc(t.why)}</p><details><summary>Промпттар</summary>${t.prompts.map(p => `<pre>${esc(p)}</pre>`).join('')}</details></div>`).join('')}</div>
      <h2 class="sec">ЖИ қолдану декларациясы</h2>
      <div class="tblwrap"><table class="fix"><thead><tr><th>Құрал</th><th>Кезең</th><th>Мақсат</th><th>Топ нені өзі өзгертті</th></tr></thead><tbody>${D.declaration.map(d => `<tr><td><b>${esc(d.tool)}</b></td><td>${esc(d.stage)}</td><td>${esc(d.aim)}</td><td>${esc(d.changed)}</td></tr>`).join('')}</tbody></table></div>
      <h2 class="sec">Этикалық және құқықтық талаптар</h2>
      <ul class="checks">
        <li><b>Дербес деректер (№ 94-V заңы).</b> ЖИ-ге нақты оқушылардың деректері енгізілмеді; мысалдардың бәрі синтетикалық. Сайт аты-жөн сұрамайды, нәтиже тек браузерде сақталады.</li>
        <li><b>ЖИ мазмұнын таңбалау (№ 230-VIII заңы).</b> ЖИ жасаған дыбыс пен ЖИ-зертхананың жауаптары «ЖИ жасаған» деп белгіленген. Бөтен адамның дауысы мен бейнесі қолданылмады.</li>
        <li><b>Тегін құралдар.</b> Барлық құрал тегін немесе тегін нұсқасы бар.</li>
        <li><b>Фактілерге жауапкершілік.</b> Мазмұнды топ оқулықпен салыстырып тексерді; ЖИ қателерінің тізімі «ЖИ түзетулері» бетінде.</li>
        <li><b>Академиялық адалдық.</b> ЖИ-дің әр кезеңдегі үлесі декларацияда ашық көрсетілген.</li>
      </ul>`;
  }

  /* ---------------- қолжетімділік панелі ---------------- */
  function a11y() {
    const A = store.a11y = store.a11y || { fs: 0, sp: false, hc: false };
    const apply = () => {
      document.documentElement.style.fontSize = (100 + A.fs * 12) + '%';
      document.body.classList.toggle('spaced', A.sp);
      document.body.classList.toggle('hc', A.hc);
      $('#a-sp').setAttribute('aria-pressed', A.sp); $('#a-hc').setAttribute('aria-pressed', A.hc);
      save();
    };
    $('#a-plus').onclick = () => { A.fs = Math.min(3, A.fs + 1); apply(); };
    $('#a-minus').onclick = () => { A.fs = Math.max(-1, A.fs - 1); apply(); };
    $('#a-sp').onclick = () => { A.sp = !A.sp; apply(); };
    $('#a-hc').onclick = () => { A.hc = !A.hc; apply(); };
    apply();
  }

  window.addEventListener('hashchange', route);
  document.addEventListener('DOMContentLoaded', () => {
    $('#brand-sub').textContent = D.project.subtitle;
    a11y();
    route();
  });
})();
