/* Word (.docx) құжаттарын браузердің өзінде жасау (docx кітапханасы, vendor/docx.iife.js). */
(function () {
  const D = window.docx;
  const FONT = 'Times New Roman';
  const SIZE = 24; // 12 pt
  const BORDER = { style: D.BorderStyle.SINGLE, size: 4, color: '000000' };
  const BORDERS = { top: BORDER, bottom: BORDER, left: BORDER, right: BORDER };
  const SHADE = { type: D.ShadingType.CLEAR, color: 'auto', fill: 'EDE7DB' };

  const s = v => (v == null ? '' : Array.isArray(v) ? v.join('\n') : String(v));

  function runs(text, opt) {
    opt = opt || {};
    const lines = s(text).split('\n');
    const out = [];
    lines.forEach((ln, i) => {
      // **жуан** белгісін қолдаймыз; жаңа жол — break
      const chunks = ln.split(/(\*\*[^*]+\*\*)/).filter(Boolean);
      if (!chunks.length) chunks.push('');
      chunks.forEach((chunk, j) => {
        const bold = /^\*\*.*\*\*$/.test(chunk);
        out.push(new D.TextRun({
          text: bold ? chunk.slice(2, -2) : chunk,
          bold: opt.bold || bold, italics: opt.italics, font: FONT, size: opt.size || SIZE, color: opt.color,
          break: i > 0 && j === 0 ? 1 : undefined,
        }));
      });
    });
    return out;
  }

  function P(text, opt) {
    opt = opt || {};
    return new D.Paragraph({
      children: runs(text, opt),
      alignment: opt.align === 'center' ? D.AlignmentType.CENTER : opt.align === 'right' ? D.AlignmentType.RIGHT : D.AlignmentType.LEFT,
      spacing: { after: opt.after == null ? 80 : opt.after, before: opt.before || 0 },
      heading: opt.heading,
    });
  }
  const H1 = t => P(t, { bold: true, size: 32, align: 'center', after: 200, before: 120 });
  const H2 = t => P(t, { bold: true, size: 28, after: 140, before: 240 });
  const H3 = t => P(t, { bold: true, size: 24, after: 80, before: 160 });

  /* Кесте ендері twips (DXA) бірлігінде: iPhone Pages / Quick Look пайызды енді түсінбейді. */
  let PAGE_W = 10056; // беттің жұмыс ені; альбомдық бет үшін doc() алдында өзгертіледі
  function cell(content, opt) {
    opt = opt || {};
    const children = Array.isArray(content) && content.length && content[0] instanceof D.Paragraph
      ? content
      : s(content).split(/\n{2,}/).map(par => P(par, { bold: opt.bold, after: 40 }));
    return { children: children.length ? children : [P('')], opt };
  }
  function table(rows, widths) {
    const n = Math.max(...rows.map(r => r.length));
    let pct = widths || (rows[0] || []).map(c => c.opt.w || 0);
    if (pct.length !== n) pct = Array(n).fill(0);
    const given = pct.reduce((a, b) => a + b, 0), free = pct.filter(x => !x).length;
    pct = pct.map(x => x || Math.max(5, (100 - given) / (free || 1)));
    const sum = pct.reduce((a, b) => a + b, 0);
    const cols = pct.map(x => Math.round(PAGE_W * x / sum));
    return new D.Table({
      width: { size: PAGE_W, type: D.WidthType.DXA },
      columnWidths: cols,
      layout: D.TableLayoutType.FIXED,
      rows: rows.map(r => new D.TableRow({
        cantSplit: false,
        children: r.map((c, i) => new D.TableCell({
          children: c.children,
          columnSpan: c.opt.span,
          width: { size: cols[i] || cols[cols.length - 1], type: D.WidthType.DXA },
          shading: c.opt.shade ? SHADE : undefined,
          borders: BORDERS,
          margins: { top: 60, bottom: 60, left: 100, right: 100 },
        })),
      })),
    });
  }
  const gap = () => P('', { after: 120 });

  function bulletList(items) {
    return (items || []).filter(Boolean).map(t => P('• ' + s(t), { after: 40 }));
  }

  /* ---------- КСП ---------- */
  function kspBlocks(project) {
    const p = project.passport, k = project.sections.ksp || {};
    const full = p.kspForm !== 'short';
    const objectives = s(p.objectives).trim() || '[укажите коды целей обучения из долгосрочного плана]';
    const lang = k.languageGoals || {};
    const tri = (lang.trilingual || []).map(t => `${t.kk || ''} — ${t.ru || ''} — ${t.en || ''}`);
    const langText = [
      lang.vocabulary && lang.vocabulary.length ? 'Лексика: ' + lang.vocabulary.join(', ') : '',
      lang.phrases && lang.phrases.length ? 'Полезные фразы: ' + lang.phrases.join('; ') : '',
      tri.length ? 'Трёхъязычие (қаз. — рус. — англ.):\n' + tri.join('\n') : '',
    ].filter(Boolean).join('\n\n');

    const L = (label, value) => [cell(label, { bold: true, shade: true, w: 30 }), cell(value, { w: 70 })];
    const head = [
      L('Раздел (сквозная тема):', k.section || p.section),
      L('ФИО педагога', p.teacher),
      L('Дата:', /^\d{4}-\d\d-\d\d$/.test(p.date || '') ? p.date.split('-').reverse().join('.') : p.date),
      L('Класс: ' + (p.grade || ''), 'Количество присутствующих:            отсутствующих:'),
      L('Тема урока', k.theme || p.theme),
      L('Цели обучения в соответствии с учебной программой', objectives),
      L('Цели урока', s(k.lessonGoals)),
    ];
    if (full) {
      head.push(
        L('Критерии оценивания', s((k.criteria || []).map((c, i) => `${i + 1}. ${c}`))),
        L('Языковые цели', langText),
        L('Привитие ценностей', k.values),
        L('Межпредметные связи', k.crossCurricular),
        L('Предварительные знания', k.priorKnowledge),
      );
    }
    if (p.school) head.unshift(L('Школа', p.school));

    const stageRows = [[
      cell('Этап урока / время', { bold: true, shade: true, w: 14 }),
      cell('Действия педагога', { bold: true, shade: true, w: 30 }),
      cell('Действия ученика', { bold: true, shade: true, w: 24 }),
      cell('Оценивание', { bold: true, shade: true, w: 17 }),
      cell('Ресурсы', { bold: true, shade: true, w: 15 }),
    ]];
    (k.stages || []).forEach(st => stageRows.push([
      cell(`${s(st.stage)}\n\n${st.minutes ? st.minutes + ' мин' : ''}`),
      cell(st.teacher), cell(st.students), cell(st.assessment), cell(st.resources),
    ]));

    const blocks = [
      P('Краткосрочный план', { bold: true, size: 28, align: 'center', after: 160 }),
      table(head, [30, 70]),
      gap(),
      P('Ход урока', { bold: true, size: 26, align: 'center', after: 120 }),
      table(stageRows),
    ];
    if (full) {
      blocks.push(gap(), table([
        [cell('Дифференциация – каким образом Вы планируете оказать больше поддержки? Какие задачи Вы планируете поставить перед более способными учащимися?', { bold: true, shade: true, w: 34 }),
         cell('Оценивание – как Вы планируете проверить уровень усвоения материала учащимися?', { bold: true, shade: true, w: 33 }),
         cell('Здоровье и соблюдение техники безопасности', { bold: true, shade: true, w: 33 })],
        [cell(k.differentiation), cell(k.assessmentPlan), cell(k.health)],
      ]), gap(), table([
        [cell('Рефлексия по уроку', { bold: true, shade: true })],
        [cell(k.reflection || 'Были ли цели урока/цели обучения реалистичными?\nВсе ли учащиеся достигли цели обучения?\nВыдерживалось ли время обучения?\nКакие изменения из данного плана я реализовал и почему?')],
      ]));
    }
    return blocks;
  }

  /* ---------- Тапсырмалар ---------- */
  function taskBlocks(project, forStudents) {
    const t = (project.sections.tasks || {}).tasks || [];
    const out = [];
    t.forEach((x, i) => {
      out.push(H3(`Задание ${i + 1}. ${s(x.title)}`));
      out.push(P(`Уровень: ${s(x.level)} · Форма работы: ${s(x.form)}${x.skill ? ' · ' + s(x.skill) : ''}`, { italics: true, size: 22 }));
      if (!forStudents && x.goal) out.push(P('Цель: ' + s(x.goal)));
      out.push(P('Инструкция: ' + s(x.instruction)));
      if (x.material) out.push(table([[cell(x.material)]]), gap());
      if (!forStudents && x.expected) out.push(P('Ожидаемый результат: ' + s(x.expected)));
      const desc = x.descriptors || [];
      const rows = [[cell('Критерий оценивания', { bold: true, shade: true, w: 30 }), cell('Дескрипторы', { bold: true, shade: true, w: 55 }), cell('Балл', { bold: true, shade: true, w: 15 })]];
      desc.forEach((d, j) => rows.push([j === 0 ? cell(x.criterion) : cell(''), cell(d.text), cell(String(d.points == null ? '' : d.points))]));
      if (desc.length) out.push(table(rows), gap());
      if (forStudents) {
        if (x.support) out.push(P('Подсказка: ' + s(x.support), { italics: true }));
        out.push(P('_______________________________________________________________________________'));
        out.push(P('_______________________________________________________________________________', { after: 200 }));
      } else {
        if (x.answer) out.push(P('Ответы / пример выполнения: ' + s(x.answer)));
        if (x.support) out.push(P('Поддержка: ' + s(x.support)));
      }
    });
    return out;
  }

  function sheetBlocks(project) {
    const r = project.sections.reflection || {};
    const out = [];
    const self = r.selfAssessment || [];
    if (self.length) {
      out.push(H2('Лист самооценивания'), P('Имя, фамилия: ______________________________'));
      const rows = [[cell('Критерий', { bold: true, shade: true, w: 35 }), cell('Я умею / Я смог', { bold: true, shade: true, w: 41 }), cell('😊', { bold: true, shade: true, w: 8 }), cell('😐', { bold: true, shade: true, w: 8 }), cell('🙁', { bold: true, shade: true, w: 8 })]];
      self.forEach(x => rows.push([cell(x.criterion), cell(x.descriptor), cell(''), cell(''), cell('')]));
      out.push(table(rows), gap());
    }
    const peer = r.peerAssessment || [];
    if (peer.length) {
      out.push(H2('Лист взаимооценивания'), P('Оценивает: ____________________   Кого: ____________________'));
      const rows = [[cell('Что оцениваем', { bold: true, shade: true, w: 50 }), cell('Шкала', { bold: true, shade: true, w: 30 }), cell('Отметка', { bold: true, shade: true, w: 20 })]];
      peer.forEach(x => rows.push([cell(x.criterion), cell(x.scale), cell('')]));
      out.push(table(rows), gap());
    }
    return out;
  }

  /* ---------- Суреттер ---------- */
  function dataUrlToBytes(url) {
    const b64 = url.split(',')[1] || '';
    const bin = atob(b64);
    const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  function imgSize(url) {
    return new Promise(res => {
      const im = new Image();
      im.onload = () => res({ w: im.naturalWidth, h: im.naturalHeight });
      im.onerror = () => res({ w: 1024, h: 1024 });
      im.src = url;
    });
  }
  async function imageParagraph(url, maxW) {
    const { w, h } = await imgSize(url);
    const scale = Math.min(1, maxW / w);
    const type = /image\/jpe?g/.test(url) ? 'jpg' : 'png';
    return new D.Paragraph({
      alignment: D.AlignmentType.CENTER,
      children: [new D.ImageRun({ type, data: dataUrlToBytes(url), transformation: { width: Math.round(w * scale), height: Math.round(h * scale) } })],
      spacing: { after: 120 },
    });
  }

  /* ---------- Толық пакет ---------- */
  async function fullBlocks(project) {
    const p = project.passport, S = project.sections;
    const out = [
      P('Открытый урок', { size: 28, align: 'center', after: 60, before: 1200 }),
      P('Русский язык и литература · ' + (p.grade || '') + ' класс', { size: 26, align: 'center', after: 300 }),
      P('«' + s(p.theme) + '»', { bold: true, size: 40, align: 'center', after: 300 }),
    ];
    const c = S.concepts && S.concepts.concepts && S.concepts.concepts[project.chosenConcept];
    if (c) out.push(P('Концепция: ' + s(c.title) + ' (' + s(c.format) + ')', { italics: true, align: 'center', after: 600 }));
    if (p.teacher) out.push(P('Учитель: ' + p.teacher, { align: 'center' }));
    if (p.school) out.push(P(p.school, { align: 'center' }));

    if (c) {
      out.push(new D.Paragraph({ children: [new D.PageBreak()] }), H1('Концепция урока'));
      out.push(P('**Вау-момент:** ' + s(c.hook)), P('**Суть:** ' + s(c.essence)), P('**Образовательная ценность:** ' + s(c.value)));
      if (c.stages) out.push(H3('Сюжет урока'), ...bulletList(c.stages));
      if (c.materials) out.push(H3('Материалы'), ...bulletList(c.materials));
    }
    if (S.ksp) out.push(new D.Paragraph({ children: [new D.PageBreak()] }), ...kspBlocks(project));
    if (S.tasks) out.push(new D.Paragraph({ children: [new D.PageBreak()] }), H1('Задания и дескрипторы'), ...taskBlocks(project, false));

    if (S.script) {
      const sc = S.script;
      out.push(new D.Paragraph({ children: [new D.PageBreak()] }), H1('Сценарий урока'));
      if (sc.opening) out.push(H3('Вступительное слово'), P(sc.opening));
      (sc.script || []).forEach(st => {
        out.push(H3(`${s(st.stage)}${st.minutes ? ' (' + st.minutes + ' мин)' : ''}`));
        (st.lines || []).forEach(l => out.push(P(`**${s(l.who)}:** ${s(l.text)}`, { after: 50 })));
        if (st.tip) out.push(P('Подсказка учителю: ' + s(st.tip), { italics: true, color: '6B5E4A' }));
      });
      if (sc.closing) out.push(H3('Заключительное слово'), P(sc.closing));
    }

    if (S.slides) {
      const sl = S.slides;
      out.push(new D.Paragraph({ children: [new D.PageBreak()] }), H1('Презентация'));
      if (sl.design && sl.design.style) out.push(P('Стиль: ' + s(sl.design.style), { italics: true }));
      const slideText = x => {
        const t = x.task || {};
        return [s(x.subtitle), s(x.body || x.text),
          (x.bullets || []).map(b => '• ' + b).join('\n'),
          x.example ? 'Пример: ' + s(x.example) : '',
          x.left ? s(x.left.heading) + ':\n' + (x.left.items || []).map(b => '• ' + b).join('\n') : '',
          x.right ? s(x.right.heading) + ':\n' + (x.right.items || []).map(b => '• ' + b).join('\n') : '',
          t.instruction ? s(t.label) + '\n' + s(t.instruction) + '\n' + (t.items || []).map((b, j) => (j + 1) + '. ' + b).join('\n') : '',
          x.table ? [(x.table.head || []).join(' | '), ...(x.table.rows || []).map(r => r.join(' | '))].join('\n') : '',
        ].filter(Boolean).join('\n\n');
      };
      const rows = [[cell('№', { bold: true, shade: true, w: 6 }), cell('Слайд', { bold: true, shade: true, w: 60 }), cell('Заметки учителя', { bold: true, shade: true, w: 34 })]];
      (sl.slides || []).forEach((x, i) => rows.push([cell(String(i + 1)), cell(`**${s(x.title)}**\n${slideText(x)}`), cell(x.notes)]));
      out.push(table(rows));
    }

    if (S.visuals) {
      const v = S.visuals;
      out.push(new D.Paragraph({ children: [new D.PageBreak()] }), H1('Визуальные материалы и медиа'));
      for (const x of (v.visuals || [])) {
        out.push(H3(s(x.title)), P(s(x.purpose), { italics: true }));
        if (x.image) out.push(await imageParagraph(x.image, 420));
        out.push(P('Промт: ' + s(x.prompt), { size: 20 }));
        if (x.labels) out.push(P('Надписи: ' + s(x.labels), { size: 20 }));
      }
      if ((v.media || []).length) {
        out.push(H2('Готовые материалы — поисковые запросы'));
        (v.media || []).forEach(m => out.push(P(`• ${s(m.title)} (${s(m.kind)}) — ${s(m.why)}\n  Запрос: «${s(m.query)}»\n  YouTube: ${App.links(m.query).youtube}`, { size: 20 })));
      }
      if ((v.videoPrompts || []).length) {
        out.push(H2('Промты для генерации видео'));
        v.videoPrompts.forEach(m => out.push(P(`**${s(m.title)}:** ${s(m.prompt)}`, { size: 20 })));
      }
      if ((v.platforms || []).length) {
        out.push(H2('Интерактивные платформы'));
        v.platforms.forEach(m => out.push(H3(s(m.name)), P(s(m.use)), P(s(m.content), { size: 20 })));
      }
    }

    if (S.reflection) {
      const r = S.reflection;
      out.push(new D.Paragraph({ children: [new D.PageBreak()] }), H1('Рефлексия и оценивание'));
      (r.reflection || []).forEach(x => { out.push(H3(s(x.title)), P(s(x.how)), P('Материалы: ' + s(x.materials))); out.push(...bulletList(x.questions)); });
      if ((r.feedback || []).length) out.push(H3('Обратная связь'), ...bulletList(r.feedback));
      if ((r.teacherChecklist || []).length) out.push(H3('Чек-лист наблюдения учителя'), ...bulletList(r.teacherChecklist.map(x => '☐ ' + x)));
      out.push(...sheetBlocks(project));
    }

    if (S.defense) {
      const d = S.defense;
      out.push(new D.Paragraph({ children: [new D.PageBreak()] }), H1('Методическая защита урока'));
      out.push(H3('Обоснование'), P(d.rationale));
      if ((d.technologies || []).length) out.push(H3('Технологии и приёмы'), ...d.technologies.map(t => P(`• **${s(t.name)}** — ${s(t.why)}`)));
      if (d.goalsLink) out.push(H3('Связь заданий с целями'), P(d.goalsLink));
      if ((d.results || []).length) out.push(H3('Ожидаемые результаты'), ...bulletList(d.results));
      if (d.selfAnalysis) out.push(H3('Самоанализ урока'), P(d.selfAnalysis));
      if ((d.questions || []).length) {
        out.push(H3('Возможные вопросы и ответы'));
        d.questions.forEach((q, i) => out.push(P(`**${i + 1}. ${s(q.q)}**`, { after: 30 }), P(s(q.a), { after: 120 })));
      }
    }
    return out;
  }

  function doc(children, landscape) {
    return new D.Document({
      creator: 'Методист ИИ',
      styles: { default: { document: { run: { font: FONT, size: SIZE } } } },
      sections: [{
        properties: {
          page: {
            size: { width: 11906, height: 16838, orientation: landscape ? D.PageOrientation.LANDSCAPE : D.PageOrientation.PORTRAIT },
            margin: { top: 850, bottom: 850, left: 1000, right: 850 },
          },
        },
        children,
      }],
    });
  }

  const Export = {
    ksp: p => { PAGE_W = 14988; try { return D.Packer.toBlob(doc(kspBlocks(p), true)); } finally { PAGE_W = 10056; } },
    handout: p => D.Packer.toBlob(doc([H1('Раздаточный материал'), P('«' + s(p.passport.theme) + '»', { align: 'center', italics: true, after: 240 }), ...taskBlocks(p, true), ...sheetBlocks(p)], false)),
    full: async p => D.Packer.toBlob(doc(await fullBlocks(p), false)),
  };
  window.DocxExport = Export;
})();
