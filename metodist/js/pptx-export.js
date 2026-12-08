/* Презентацияны PowerPoint (.pptx) етіп браузерде жасау (vendor/pptxgen.bundle.js, PptxGenJS 3.12, MIT).
   Сол тақырыпты (палитраны) сайттағы алдын ала көрініс те қолданады. */
(function () {
  const W = 13.333, H = 7.5;
  const HEAD = 'Georgia', BODY = 'Calibri';

  /* ---- палитра ---- */
  function hex(c) { c = String(c || '').replace('#', '').trim(); if (c.length === 3) c = c.split('').map(x => x + x).join(''); return /^[0-9a-f]{6}$/i.test(c) ? c.toUpperCase() : null; }
  function lum(c) { const n = parseInt(c, 16); const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; }
  function sat(c) { const n = parseInt(c, 16); const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx ? (mx - mn) / mx : 0; }
  function mix(a, b, t) {
    const A = parseInt(a, 16), B = parseInt(b, 16);
    const ch = s => Math.round(((A >> s) & 255) * (1 - t) + ((B >> s) & 255) * t);
    return ((1 << 24) + (ch(16) << 16) + (ch(8) << 8) + ch(0)).toString(16).slice(1).toUpperCase();
  }
  function theme(design) {
    const pal = ((design || {}).palette || []).map(hex).filter(Boolean);
    const byL = pal.slice().sort((a, b) => lum(a) - lum(b));
    let dark = byL[0] && lum(byL[0]) < 0.35 ? byL[0] : '1F4A3D';
    let light = byL[byL.length - 1] && lum(byL[byL.length - 1]) > 0.8 ? byL[byL.length - 1] : 'F7F2E8';
    const rest = pal.filter(c => c !== dark && c !== light).sort((a, b) => sat(b) - sat(a));
    const accent = rest[0] || 'C2352A';
    const accent2 = rest[1] || 'B78A2C';
    return { dark, light, accent, accent2, ink: lum(dark) < 0.2 ? dark : '1E1B16', soft: mix(light, dark, 0.08), muted: mix(dark, light, 0.45) };
  }

  /* ---- мәтін көлеміне қарай қаріп өлшемі ---- */
  function fit(chars, area) {
    // area — қораптың ауданы (дюйм²); бір дюйм² шамамен (72/size)² * 1.9 таңба сыяды
    // бір жолға ≈ w·72/(0.5·s) таңба, биіктікке ≈ h·72/(1.4·s) жол сыяды → сыйымдылық ≈ ауданы·(72/s)²·1.43; қор үшін 1.05
    for (let s = 26; s >= 12; s--) { if (chars <= area * Math.pow(72 / s, 2) * 1.15) return s; }
    return 12;
  }
  const str = v => (v == null ? '' : Array.isArray(v) ? v.join('\n') : String(v));
  const len = arr => arr.reduce((a, x) => a + str(x).length + 20, 0);

  function bulletRuns(items, size, color, numbered) {
    return (items || []).filter(Boolean).map(t => ({
      text: str(t),
      options: { bullet: numbered ? { type: 'number' } : { code: '25A0' }, fontSize: size, color, breakLine: true, paraSpaceAfter: 6, fontFace: BODY },
    }));
  }

  function build(project) {
    const sl = project.sections.slides || {};
    const T = theme(sl.design);
    const p = project.passport;
    const pptx = new window.PptxGenJS();
    pptx.layout = 'LAYOUT_WIDE';
    pptx.title = p.theme || 'Открытый урок';
    pptx.author = p.teacher || 'Методист·ИИ';

    const footer = (s, i, onDark) => {
      s.addText(`${p.grade ? p.grade + ' класс · ' : ''}${p.theme || ''}`, { x: 0.5, y: H - 0.45, w: W - 2, h: 0.3, fontSize: 10, color: onDark ? mix(T.light, T.dark, 0.35) : T.muted, fontFace: BODY });
      s.addText(String(i + 1), { x: W - 1.1, y: H - 0.45, w: 0.6, h: 0.3, fontSize: 10, color: onDark ? T.light : T.accent, bold: true, align: 'right', fontFace: BODY });
    };
    const heading = (s, title, opt) => {
      opt = opt || {};
      s.addText(str(title), { x: 0.6, y: 0.35, w: opt.w || W - 1.2, h: 0.95, fontFace: HEAD, fontSize: str(title).length > 60 ? 26 : 32, bold: true, color: opt.color || T.ink, valign: 'bottom', fit: 'shrink' });
      s.addShape('rect', { x: 0.62, y: 1.36, w: 1.3, h: 0.07, fill: { color: T.accent }, line: { color: T.accent } });
    };
    const image = (s, x, box) => { if (x.image) s.addImage({ data: x.image, x: box.x, y: box.y, w: box.w, h: box.h, sizing: { type: 'cover', w: box.w, h: box.h } }); };

    (sl.slides || []).forEach((x, i) => {
      const s = pptx.addSlide();
      const layout = x.layout || (i === 0 ? 'title' : 'content');
      const hasImg = !!x.image;
      if (layout === 'title' || layout === 'final') {
        s.background = { color: T.dark };
        s.addShape('rect', { x: 0, y: 0, w: 0.25, h: H, fill: { color: T.accent }, line: { color: T.accent } });
        if (hasImg) image(s, x, { x: W * 0.55, y: 0, w: W * 0.45, h: H });
        const tw = hasImg ? W * 0.55 - 1.2 : W - 1.6;
        s.addText(str(x.title), { x: 0.8, y: 1.6, w: tw, h: 2.2, fontFace: HEAD, fontSize: str(x.title).length > 50 ? 36 : 46, bold: true, color: T.light, valign: 'bottom', fit: 'shrink' });
        s.addShape('rect', { x: 0.82, y: 3.95, w: 1.6, h: 0.08, fill: { color: T.accent2 }, line: { color: T.accent2 } });
        if (x.subtitle) s.addText(str(x.subtitle), { x: 0.8, y: 4.15, w: tw, h: 1.0, fontFace: BODY, fontSize: 20, color: mix(T.light, T.dark, 0.15), valign: 'top', fit: 'shrink' });
        if (layout === 'final' && (x.bullets || []).length) {
          s.addText(bulletRuns(x.bullets, fit(len(x.bullets), tw * 1.6), T.light), { x: 0.8, y: 5.1, w: tw, h: 1.8, valign: 'top', fit: 'shrink' });
        } else if (layout === 'title') {
          s.addText([p.teacher, p.school].filter(Boolean).join(' · ') || 'Русский язык и литература', { x: 0.8, y: H - 1.3, w: tw, h: 0.5, fontSize: 14, color: mix(T.light, T.dark, 0.3), fontFace: BODY });
        }
        footer(s, i, true);
      } else {
        s.background = { color: T.light };
        const cw = hasImg ? W * 0.62 - 0.8 : W - 1.2;
        if (hasImg) image(s, x, { x: W * 0.62, y: 0.35, w: W * 0.38 - 0.5, h: H - 1.1 });
        if (layout === 'task') {
          const t = x.task || {};
          if (t.label) s.addText(str(t.label).toUpperCase(), { x: 0.6, y: 0.25, w: cw, h: 0.35, fontSize: 12, bold: true, color: T.accent, charSpacing: 2, fontFace: BODY });
          heading(s, x.title, { w: cw });
          const instr = str(t.instruction);
          let y = 1.6;
          if (instr) {
            const hI = Math.min(1.6, 0.45 + instr.length / 140 * 0.4);
            s.addText(instr, { x: 0.6, y, w: cw, h: hI, fontSize: instr.length > 220 ? 15 : 18, italic: true, color: T.ink, fontFace: BODY, fill: { color: T.soft }, margin: 8, valign: 'middle', fit: 'shrink' });
            y += hI + 0.2;
          }
          const items = t.items || x.bullets || [];
          if (items.length) s.addText(bulletRuns(items, fit(len(items), cw * (H - y - 0.7)), T.ink, true), { x: 0.6, y, w: cw, h: H - y - 0.7, valign: 'top' });
          if (t.time) s.addText('⏱ ' + str(t.time), { x: W - 2.2, y: 0.25, w: 1.6, h: 0.35, fontSize: 12, bold: true, color: T.accent, align: 'right', fontFace: BODY });
        } else if (layout === 'two') {
          heading(s, x.title);
          const col = (c, cx, color) => {
            c = c || {};
            s.addShape('rect', { x: cx, y: 1.7, w: (W - 1.6) / 2, h: H - 2.45, fill: { color: T.soft }, line: { color: color, width: 1.5 } });
            s.addText(str(c.heading), { x: cx + 0.2, y: 1.8, w: (W - 1.6) / 2 - 0.4, h: 0.55, fontSize: 20, bold: true, color, fontFace: HEAD });
            s.addText(bulletRuns(c.items, fit(len(c.items || []), ((W - 1.6) / 2 - 0.4) * (H - 3.2)), T.ink), { x: cx + 0.2, y: 2.4, w: (W - 1.6) / 2 - 0.4, h: H - 3.25, valign: 'top' });
          };
          col(x.left, 0.6, T.accent); col(x.right, 0.6 + (W - 1.6) / 2 + 0.4, T.accent2);
        } else if (layout === 'table' && x.table && (x.table.rows || []).length) {
          heading(s, x.title);
          const t = x.table, cols = Math.max((t.head || []).length, ...(t.rows || []).map(r => r.length));
          const cells = (t.rows || []).reduce((a, r) => a + r.join(' ').length, 0);
          const size = Math.min(20, fit(cells + 40 * cols, (W - 1.2) * (H - 2.4) * 0.6));
          const rows = [];
          if ((t.head || []).length) rows.push(t.head.map(h => ({ text: str(h), options: { bold: true, color: T.light, fill: { color: T.dark }, fontSize: size } })));
          (t.rows || []).forEach((r, ri) => rows.push(r.map(c => ({ text: str(c), options: { fontSize: size, color: T.ink, fill: { color: ri % 2 ? T.soft : T.light } } }))));
          s.addTable(rows, { x: 0.6, y: 1.7, w: W - 1.2, colW: Array(cols).fill((W - 1.2) / cols), border: { type: 'solid', pt: 0.75, color: T.muted }, fontFace: BODY, valign: 'middle', autoPage: false });
        } else {
          heading(s, x.title, { w: cw });
          const body = str(x.body || x.text), bullets = x.bullets || [], example = str(x.example);
          const exH = example ? Math.min(1.9, 0.55 + example.length / 110 * 0.32) : 0;
          const avail = H - 1.65 - 0.7 - (exH ? exH + 0.2 : 0);
          const runs = [];
          const chars = body.length + len(bullets);
          const size = fit(chars, cw * avail);
          if (body) runs.push({ text: body, options: { fontSize: size, color: T.ink, breakLine: true, paraSpaceAfter: 8, fontFace: BODY } });
          runs.push(...bulletRuns(bullets, size, T.ink, layout === 'answers'));
          if (runs.length) s.addText(runs, { x: 0.6, y: 1.65, w: cw, h: avail, valign: 'top' });
          if (example) {
            const ey = 1.65 + avail + 0.15;
            s.addShape('rect', { x: 0.6, y: ey, w: 0.08, h: exH, fill: { color: T.accent2 }, line: { color: T.accent2 } });
            s.addText([{ text: 'Пример: ', options: { bold: true, color: T.accent } }, { text: example, options: { color: T.ink } }], { x: 0.75, y: ey, w: cw - 0.15, h: exH, fontSize: Math.min(size, 18), fontFace: BODY, fill: { color: T.soft }, margin: 8, valign: 'middle' });
          }
        }
        footer(s, i, false);
      }
      if (x.notes) s.addNotes(str(x.notes));
    });
    return pptx;
  }

  window.SlideTheme = theme;
  window.PptxExport = {
    slides: p => build(p).write({ outputType: 'blob' }),
  };
})();
