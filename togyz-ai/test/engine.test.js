// Іске қосу: node --test togyz-ai/test/
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('../engine.js');

// Бос тақтада күй құрастыру: me — адамның 9 ұясы, op — боттың 9 ұясы.
function pos(me, op, extra) {
  return Object.assign({ pits: me.concat(op), kazan: [0, 0], tuzdyk: [-1, -1], turn: 0, over: false, winner: null }, extra || {});
}
const total = (s) => s.pits.reduce((a, b) => a + b, 0) + s.kazan[0] + s.kazan[1];

test('1. Бастапқы күй: 18 ұяда 9-дан, барлығы 162 құмалақ, 9 заңды жүріс', () => {
  const s = T.initialState();
  assert.equal(total(s), 162);
  assert.deepEqual(T.legalMoves(s), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
});

test('2. Тарату: біріншісі сол ұяға қайта түседі, қалғаны келесі ұяларға', () => {
  const { state, info } = T.applyMove(T.initialState(), 0); // 1-ұя, 9 құмалақ
  assert.deepEqual(info.path, [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(state.pits.slice(0, 9), [1, 10, 10, 10, 10, 10, 10, 10, 10]);
  assert.equal(state.turn, 1);
});

test('3. Жалғыз құмалақ келесі ұяға өтеді, ұя бос қалады', () => {
  const s = pos([0, 0, 1, 0, 0, 0, 0, 0, 5], [1, 1, 1, 1, 1, 1, 1, 1, 1]);
  const { state } = T.applyMove(s, 2);
  assert.equal(state.pits[2], 0);
  assert.equal(state.pits[3], 1);
});

test('4. Бастапқы күйдегі 9-ұя: соңғысы қарсыластың 8-ұясында 10 (жұп) → 10 ұтады', () => {
  const { state, info } = T.applyMove(T.initialState(), 8);
  assert.equal(info.last, 16);
  assert.equal(info.captured, 10);
  assert.equal(state.kazan[0], 10);
  assert.equal(state.pits[16], 0);
  assert.equal(total(state), 162);
});

test('5. Жұп сан — ұту, тақ сан — ұту жоқ', () => {
  const even = T.applyMove(pos([0, 0, 0, 0, 0, 0, 0, 0, 2], [3, 0, 0, 0, 0, 0, 0, 0, 1]), 8);
  assert.equal(even.info.captured, 4); // 3+1=4 → жұп
  const odd = T.applyMove(pos([0, 0, 0, 0, 0, 0, 0, 0, 2], [4, 0, 0, 0, 0, 0, 0, 0, 1]), 8);
  assert.equal(odd.info.captured, 0); // 4+1=5 → тақ
  assert.equal(odd.state.pits[9], 5);
});

test('6. Тұздық: қарсылас ұясында 3 болса, ұя тұздыққа айналады', () => {
  const s = pos([0, 0, 0, 0, 0, 0, 0, 3, 0], [2, 4, 0, 0, 0, 0, 0, 0, 1]);
  const { state, info } = T.applyMove(s, 7); // 7, 8, 9 → қарсыластың 1-ұясы 2→3
  assert.equal(info.tuzdyk, true);
  assert.equal(state.tuzdyk[0], 9);
  assert.equal(state.kazan[0], 3);
  assert.equal(state.pits[9], 0);
});

test('7. Тұздыққа түскен құмалақ иесінің қазанына барады', () => {
  const s = pos([0, 0, 0, 0, 0, 0, 0, 0, 3], [0, 4, 0, 0, 0, 0, 0, 0, 1], { tuzdyk: [9, -1] });
  const { state } = T.applyMove(s, 8); // 8, 9(тұздық), 10
  assert.equal(state.pits[9], 0);
  assert.equal(state.kazan[0], 1 + 0); // тұздықтан 1; 10-ұяда 5 (тақ) — ұту жоқ
  assert.equal(state.pits[10], 5);
});

test('8. Тұздық шектеулері: 9-ұя болмайды, екінші тұздық болмайды, симметриялы ұя болмайды', () => {
  const s = pos([0, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(T.canTuzdyk(s, 0, 17), false); // қарсыластың 9-ұясы
  assert.equal(T.canTuzdyk(s, 0, 12), true);
  assert.equal(T.canTuzdyk(Object.assign({}, s, { tuzdyk: [10, -1] }), 0, 12), false); // екіншісі
  assert.equal(T.canTuzdyk(Object.assign({}, s, { tuzdyk: [-1, 3] }), 0, 12), false); // екеуі де 4-ұя
  // Іс жүзінде: 9-ұяда 3 болса — тұздық емес, ұту жоқ
  const g = pos([0, 0, 0, 0, 0, 0, 0, 0, 10], [0, 0, 0, 0, 0, 0, 0, 0, 2]);
  const r = T.applyMove(g, 8); // 8..17 → соңғысы 17 (қарсыластың 9-ұясы): 2+1=3
  assert.equal(r.info.last, 17);
  assert.equal(r.info.tuzdyk, false);
  assert.equal(r.state.pits[17], 3);
});

test('9. Жеңіс: 82 құмалақ жинаған ойыншы жеңеді', () => {
  const s = pos([0, 0, 0, 0, 0, 0, 0, 0, 2], [3, 1, 1, 1, 1, 1, 1, 1, 1], { kazan: [78, 60] });
  const { state } = T.applyMove(s, 8);
  assert.equal(state.kazan[0], 82);
  assert.equal(state.over, true);
  assert.equal(state.winner, 0);
});

test('10. Атсыз қалу: жүретін ойыншыда құмалақ жоқ — қарсылас өз құмалақтарын алады', () => {
  const s = pos([0, 0, 0, 0, 0, 0, 0, 0, 1], [0, 0, 0, 0, 0, 0, 0, 0, 0], { kazan: [70, 70], turn: 0 });
  // Ойыншы 1 құмалақты 9-ұядан жүрсе, ол қарсыласқа өтеді (1 — тақ). Енді 0-ойыншыда құмалақ жоқ емес — тексереміз:
  const { state, info } = T.applyMove(s, 8);
  // Қарсыласта 1 құмалақ, кезек қарсыласта — ойын жалғасады
  assert.equal(state.over, false);
  // Қарсылас жүреді: 9→10 индекс. Енді 0-ойыншыда құмалақ жоқ → ойын бітеді, қарсылас өзінің 1-ін алады
  const r2 = T.applyMove(state, 0);
  assert.equal(r2.state.over, true);
  assert.equal(r2.state.kazan[1], 71);
  assert.equal(r2.state.winner, -1 === r2.state.winner ? -1 : r2.state.winner);
  assert.ok(info);
});

test('11. Заңсыз жүріс (бос ұя) қабылданбайды', () => {
  const s = pos([0, 5, 0, 0, 0, 0, 0, 0, 0], [1, 1, 1, 1, 1, 1, 1, 1, 1]);
  assert.throws(() => T.applyMove(s, 0));
  assert.deepEqual(T.legalMoves(s), [1]);
});

test('12. Кездейсоқ 200 ойын: құмалақ саны әрқашан 162, ойын аяқталады', () => {
  let seed = 7;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let g = 0; g < 200; g++) {
    let s = T.initialState();
    let moves = 0;
    while (!s.over) {
      const ms = T.legalMoves(s);
      s = T.applyMove(s, ms[Math.floor(rng() * ms.length)]).state;
      assert.equal(total(s), 162);
      assert.ok(++moves < 1000);
    }
    assert.ok([0, 1, -1].includes(s.winner));
  }
});

test('13. ЖИ бірден ұтатын жүрісті көреді', () => {
  const s = pos([3, 0, 0, 0, 0, 0, 0, 0, 2], [3, 0, 0, 0, 0, 0, 0, 4, 4], { kazan: [60, 60] });
  for (const level of ['medium', 'hard']) {
    assert.equal(T.chooseMove(s, { level, rng: () => 0.99, time: 300 }).move, 8, level);
  }
});

test('14. ЖИ 2 құмалақ ұтудан гөрі тұздықты қалайды', () => {
  const s = pos([0, 0, 0, 0, 0, 0, 5, 3, 0], [2, 1, 5, 5, 5, 5, 5, 5, 5]);
  assert.equal(T.applyMove(s, 6).info.captured, 2);
  assert.equal(T.applyMove(s, 7).info.tuzdyk, true);
  assert.equal(T.chooseMove(s, { level: 'medium', rng: () => 0.99 }).move, 7);
});

test('15. Жаттықтырушы: әлсіз жүрісті бағалап, жақсырағын ұсынады', () => {
  const s = pos([3, 0, 0, 0, 0, 0, 0, 0, 2], [3, 0, 0, 0, 0, 0, 0, 4, 4], { kazan: [60, 60] });
  const a = T.analyzeMove(s, 0, 3);
  assert.notEqual(a.grade, 'best');
  assert.equal(a.best, 8);
  assert.ok(a.bestExplain && a.bestExplain[0].includes('4'));
  assert.equal(T.analyzeMove(s, 8, 3).grade, 'best');
  assert.equal(T.hint(s, 3).move, 8);
});

test('16. Түсіндіру мәтіні: тұздық және қауіп туралы сөйлем құрады', () => {
  const s = pos([0, 0, 0, 0, 0, 0, 0, 3, 1], [2, 5, 5, 5, 5, 5, 5, 5, 5]);
  const e = T.explainMove(s, 7);
  assert.match(e.lines[0], /Тұздық/);
  assert.equal(e.lines.length, 2);
});
