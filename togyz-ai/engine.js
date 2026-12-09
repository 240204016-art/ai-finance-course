/*
 * Тоғыз AI — тоғызқұмалақ ойынының қозғалтқышы (ережелер + ЖИ + жаттықтырушы).
 *
 * Бұл файл браузерде де (window.Togyz), Node.js-те де (require) жұмыс істейді.
 *
 * Тақтаның индекстері:
 *   0..8   — 1-ойыншының (адамның) ұялары, өз сол жағынан 1..9
 *   9..17  — 2-ойыншының (боттың) ұялары, өз сол жағынан 1..9
 * Құмалақ индекс өсетін бағытта (сағат тіліне қарсы) таратылады: 8-ден кейін 9, 17-ден кейін 0.
 *
 * ЖИ бөлігі: Minimax (negamax түрі) + альфа-бета кесу + итеративті тереңдету.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Togyz = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const PITS = 9;
  const TOTAL = 162;
  const HALF = 81; // 81-ден көп жинаған жеңеді, 81:81 — тең ойын

  // ---------- Ережелер ----------

  function initialState() {
    return { pits: Array(18).fill(9), kazan: [0, 0], tuzdyk: [-1, -1], turn: 0, over: false, winner: null };
  }

  function clone(s) {
    return {
      pits: s.pits.slice(), kazan: s.kazan.slice(), tuzdyk: s.tuzdyk.slice(),
      turn: s.turn, over: s.over, winner: s.winner
    };
  }

  const ownerOf = (i) => (i < PITS ? 0 : 1);

  function sideSum(s, p) {
    let r = 0;
    for (let i = p * PITS; i < p * PITS + PITS; i++) r += s.pits[i];
    return r;
  }

  function legalMoves(s) {
    if (s.over) return [];
    const r = [];
    const b = s.turn * PITS;
    for (let m = 0; m < PITS; m++) if (s.pits[b + m] > 0) r.push(m);
    return r;
  }

  // Тұздық алуға бола ма: әр ойыншыда бір ғана тұздық, 9-ұя тұздық болмайды,
  // қарсыластың тұздығымен бірдей нөмірлі ұя да тұздық болмайды.
  function canTuzdyk(s, p, pos) {
    const o = 1 - p;
    if (s.tuzdyk[p] !== -1) return false;
    if (pos % PITS === PITS - 1) return false;
    if (s.tuzdyk[o] !== -1 && s.tuzdyk[o] % PITS === pos % PITS) return false;
    return true;
  }

  // Жүріс жасау. m — ағымдағы ойыншының ұясы (0..8). Жаңа күй мен жүріс туралы мәлімет қайтарады.
  function applyMove(s, m) {
    const t = s.turn, o = 1 - t;
    const idx = t * PITS + m;
    const k = s.pits[idx];
    if (s.over || m < 0 || m >= PITS || !(k > 0)) throw new Error('Заңсыз жүріс: ' + (m + 1));
    const n = clone(s);
    n.pits[idx] = 0;
    // Бір құмалақ болса — келесі ұяға өтеді; көп болса — біріншісі сол ұяның өзіне қайта салынады.
    let pos = k === 1 ? (idx + 1) % 18 : idx;
    const path = [];
    for (let i = 0; i < k; i++) {
      if (i > 0) pos = (pos + 1) % 18;
      if (n.tuzdyk[0] === pos) n.kazan[0]++;
      else if (n.tuzdyk[1] === pos) n.kazan[1]++;
      else n.pits[pos]++;
      path.push(pos);
    }
    const info = { move: m, player: t, from: idx, count: k, path, last: pos, lastCount: 0, captured: 0, tuzdyk: false, collected: null };
    const isTuz = n.tuzdyk[0] === pos || n.tuzdyk[1] === pos;
    if (ownerOf(pos) === o && !isTuz) {
      const c = n.pits[pos];
      info.lastCount = c;
      if (c % 2 === 0) {
        n.kazan[t] += c; n.pits[pos] = 0; info.captured = c;
      } else if (c === 3 && canTuzdyk(n, t, pos)) {
        n.tuzdyk[t] = pos; n.kazan[t] += 3; n.pits[pos] = 0; info.captured = 3; info.tuzdyk = true;
      }
    } else if (!isTuz) {
      info.lastCount = n.pits[pos];
    }
    n.turn = o;
    finish(n, info);
    return { state: n, info };
  }

  function finish(n, info) {
    if (n.kazan[0] > HALF || n.kazan[1] > HALF || (n.kazan[0] === HALF && n.kazan[1] === HALF)) {
      n.over = true;
    } else if (sideSum(n, n.turn) === 0) {
      // «Атсыз қалу»: жүретін ойыншыда құмалақ жоқ — қарсылас өз жағындағыларды қазанына алады.
      const p = 1 - n.turn;
      const r = sideSum(n, p);
      n.kazan[p] += r;
      for (let i = p * PITS; i < p * PITS + PITS; i++) n.pits[i] = 0;
      n.over = true;
      if (info) info.collected = { player: p, stones: r };
    }
    if (n.over) n.winner = n.kazan[0] > n.kazan[1] ? 0 : n.kazan[1] > n.kazan[0] ? 1 : -1;
  }

  // ---------- ЖИ: бағалау функциясы ----------

  const WIN_SCORE = 10000;

  // Күйді p ойыншының көзқарасымен бағалау (оң — p үшін жақсы).
  function evaluate(s, p) {
    const o = 1 - p;
    if (s.over) return s.winner === p ? WIN_SCORE : s.winner === -1 ? 0 : -WIN_SCORE;
    let v = s.kazan[p] - s.kazan[o];
    // Тұздық ойынның соңына дейін табыс әкеледі: тақтада құмалақ көп болса, құны жоғары.
    const onBoard = TOTAL - s.kazan[0] - s.kazan[1];
    const tuzValue = 1 + 7 * onBoard / TOTAL;
    if (s.tuzdyk[p] !== -1) v += tuzValue;
    if (s.tuzdyk[o] !== -1) v -= tuzValue;
    // Өз жағыңдағы құмалақтар — болашақ жүріс мүмкіндігі (шағын салмақ).
    v += 0.04 * (sideSum(s, p) - sideSum(s, o));
    return v;
  }

  function now() {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  // Жүрістерді ретке келтіру: алдымен көп ұтатындары — альфа-бета тезірек кеседі.
  function orderedChildren(s, first) {
    const t = s.turn;
    const list = legalMoves(s).map((m) => {
      const r = applyMove(s, m);
      let key = r.state.kazan[t] - s.kazan[t] + (r.info.tuzdyk ? 6 : 0);
      if (m === first) key += 1000;
      return { m, st: r.state, key };
    });
    list.sort((a, b) => b.key - a.key);
    return list;
  }

  function negamax(s, depth, alpha, beta, ctx, ply) {
    ctx.nodes++;
    if (s.over) {
      const e = evaluate(s, s.turn);
      return e > 0 ? e - ply : e < 0 ? e + ply : 0; // жылдам жеңісті қалау
    }
    if (depth === 0) return evaluate(s, s.turn);
    if (ctx.deadline && (ctx.nodes & 1023) === 0 && now() > ctx.deadline) ctx.timeout = true;
    if (ctx.timeout) return 0;
    let best = -Infinity;
    for (const c of orderedChildren(s, -1)) {
      const v = -negamax(c.st, depth - 1, -beta, -alpha, ctx, ply + 1);
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }

  // Әр жүрістің нақты бағасы (толық терезе) — жаттықтырушыға керек.
  function scoreMoves(s, depth) {
    const ctx = { nodes: 0 };
    const t = s.turn;
    return legalMoves(s).map((m) => {
      const st = applyMove(s, m).state;
      const score = depth <= 1 ? evaluate(st, t) : -negamax(st, depth - 1, -Infinity, Infinity, ctx, 1);
      return { move: m, score };
    });
  }

  function rootSearch(s, depth, ctx, first) {
    let alpha = -Infinity, best = null, bestScore = -Infinity;
    const ties = [];
    for (const c of orderedChildren(s, first)) {
      // Тең жүрістерді табу үшін терезені аздап кеңейтеміз.
      const v = -negamax(c.st, depth - 1, -Infinity, -(alpha - 0.01), ctx, 1);
      if (ctx.timeout) break;
      if (v > bestScore + 0.01) { bestScore = v; best = c.m; ties.length = 0; ties.push(c.m); }
      else if (Math.abs(v - bestScore) <= 0.01) ties.push(c.m);
      if (v > alpha) alpha = v;
    }
    return { move: best, score: bestScore, ties };
  }

  const LEVELS = {
    easy: { key: 'easy', name: 'Бастаушы', depth: 1, random: 0.35, note: '1 жүріс алға қарайды, кейде кездейсоқ жүреді' },
    medium: { key: 'medium', name: 'Орта', depth: 3, random: 0, note: '3 жүріс алға қарайды' },
    hard: { key: 'hard', name: 'Шебер', depth: 12, time: 900, random: 0, note: '≈1 секундта 8–12 жүріс алға есептейді' }
  };

  // Боттың жүрісін таңдау. opts: { level, rng, depth, time }
  function chooseMove(s, opts) {
    opts = opts || {};
    const lv = LEVELS[opts.level] || LEVELS.medium;
    const rng = opts.rng || Math.random;
    const moves = legalMoves(s);
    if (!moves.length) return null;
    if (moves.length === 1) return { move: moves[0], score: 0, depth: 0, nodes: 0 };
    if (lv.random && rng() < lv.random) {
      return { move: moves[Math.floor(rng() * moves.length)], score: 0, depth: 0, nodes: 0, random: true };
    }
    const maxDepth = opts.depth || lv.depth;
    const time = opts.time !== undefined ? opts.time : lv.time;
    const ctx = { nodes: 0, deadline: time ? now() + time : 0, timeout: false };
    let res = null, reached = 0, first = -1;
    for (let d = 1; d <= maxDepth; d++) {
      const r = rootSearch(s, d, ctx, first);
      if (ctx.timeout) break;
      res = r; reached = d; first = r.move;
      if (Math.abs(r.score) > WIN_SCORE / 2) break; // жеңіс/жеңіліс анық
    }
    const pick = res.ties.length > 1 ? res.ties[Math.floor(rng() * res.ties.length)] : res.move;
    return { move: pick, score: res.score, depth: reached, nodes: ctx.nodes };
  }

  // ---------- Жаттықтырушы: жүрісті түсіндіру ----------

  const num = (i) => (i % PITS) + 1;

  // p ойыншы қазір жүрсе, бір жүрісте ең көп қанша ұта алады.
  function bestImmediate(s, p) {
    if (s.over) return { gain: 0, move: -1, tuzdyk: false };
    const x = clone(s);
    x.turn = p;
    let best = { gain: 0, move: -1, tuzdyk: false };
    for (const m of legalMoves(x)) {
      const r = applyMove(x, m);
      const g = r.state.kazan[p] - x.kazan[p];
      if (g > best.gain || (g === best.gain && r.info.tuzdyk && !best.tuzdyk)) best = { gain: g, move: m, tuzdyk: r.info.tuzdyk };
    }
    return best;
  }

  // Жүріс туралы түсінікті сөйлемдер (қазақша).
  function explainMove(s, m) {
    const t = s.turn, o = 1 - t;
    const { state: n, info } = applyMove(s, m);
    const lines = [];
    const landOpp = ownerOf(info.last) === o;
    if (info.tuzdyk) {
      lines.push(`Тұздық! Қарсыластың ${num(info.last)}-ұясы енді сіздікі: оған түскен әр құмалақ ойын соңына дейін сіздің қазаныңызға барады.`);
    } else if (info.captured) {
      lines.push(`Соңғы құмалақ қарсыластың ${num(info.last)}-ұясына түсіп, ондағы санды жұп етті (${info.captured}) — ${info.captured} құмалақ қазанға.`);
    } else if (n.tuzdyk[0] === info.last || n.tuzdyk[1] === info.last) {
      lines.push('Соңғы құмалақ тұздыққа түсті — ол бірден тұздық иесінің қазанына барады.');
    } else if (landOpp) {
      lines.push(`Соңғы құмалақ қарсыластың ${num(info.last)}-ұясында тақ сан (${info.lastCount}) қалдырды — ұту жоқ.`);
    } else {
      lines.push(`Соңғы құмалақ өз жағыңыздағы ${num(info.last)}-ұяға түсті — бұл жүрісте ұту болмайды.`);
    }
    if (n.over) return { lines, gain: n.kazan[t] - s.kazan[t], threat: 0 };
    const before = bestImmediate(s, o);
    const after = bestImmediate(n, o);
    if (after.gain >= 4 || after.tuzdyk) {
      lines.push(after.tuzdyk
        ? `Абай болыңыз: қарсылас ${after.move + 1}-ұядан жүріп, тұздық алуы мүмкін.`
        : `Абай болыңыз: қарсылас ${after.move + 1}-ұядан жүріп, ${after.gain} құмалақ ұтуы мүмкін.`);
    } else if (before.gain >= 4 && after.gain < before.gain) {
      lines.push(`Жақсы қорғаныс: қарсыластың ${before.gain} құмалақ ұту мүмкіндігін жойдыңыз.`);
    } else {
      lines.push('Қарсыластың бірден көп ұтатын жауабы жоқ.');
    }
    return { lines, gain: n.kazan[t] - s.kazan[t], threat: after.gain };
  }

  const GRADES = [
    { key: 'best', name: 'Үздік жүріс', max: 0.5 },
    { key: 'good', name: 'Жақсы жүріс', max: 3 },
    { key: 'inaccuracy', name: 'Дәлсіздік', max: 8 },
    { key: 'mistake', name: 'Қате', max: Infinity }
  ];

  // Адамның жүрісін ең жақсы жүріспен салыстырып бағалау.
  function analyzeMove(s, m, depth) {
    depth = depth || 4;
    const scored = scoreMoves(s, depth);
    let best = scored[0];
    for (const x of scored) if (x.score > best.score) best = x;
    const mine = scored.find((x) => x.move === m);
    const cap = (v) => Math.max(-60, Math.min(60, v));
    const loss = Math.max(0, cap(best.score) - cap(mine.score));
    const grade = GRADES.find((g) => loss <= g.max);
    return {
      move: m, best: best.move, loss: Math.round(loss * 10) / 10, grade: grade.key, gradeName: grade.name,
      explain: explainMove(s, m).lines,
      bestExplain: best.move !== m && grade.key !== 'best' ? explainMove(s, best.move).lines : null,
      scores: scored
    };
  }

  // «Кеңес» батырмасы: қазіргі күйдегі ең жақсы жүріс және себебі.
  function hint(s, depth) {
    const scored = scoreMoves(s, depth || 5);
    let best = scored[0];
    for (const x of scored) if (x.score > best.score) best = x;
    return { move: best.move, explain: explainMove(s, best.move).lines };
  }

  // Жүрістің алдын ала нәтижесі (тышқанмен үстінен өткенде).
  function preview(s, m) {
    const { state: n, info } = applyMove(s, m);
    return { last: info.last, path: info.path, gain: n.kazan[s.turn] - s.kazan[s.turn], tuzdyk: info.tuzdyk };
  }

  return {
    PITS, TOTAL, HALF, LEVELS, GRADES,
    initialState, clone, legalMoves, applyMove, sideSum, canTuzdyk, evaluate,
    scoreMoves, chooseMove, explainMove, analyzeMove, hint, preview, bestImmediate
  };
});
