// Бот деңгейлерінің күшін өлшеу: әр жұп N ойын ойнайды (кезекпен бастайды).
// Іске қосу: node togyz-ai/tools/benchmark.js [N]
'use strict';
const T = require('../engine.js');

const N = Number(process.argv[2]) || 20;
let seed = 12345;
const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const players = {
  random: (s) => { const m = T.legalMoves(s); return m[Math.floor(rng() * m.length)]; },
  easy: (s) => T.chooseMove(s, { level: 'easy', rng }).move,
  medium: (s) => T.chooseMove(s, { level: 'medium', rng }).move,
  hard: (s) => T.chooseMove(s, { level: 'hard', rng, time: 250 }).move
};

function play(a, b) {
  let s = T.initialState();
  const who = [a, b];
  let plies = 0;
  while (!s.over) { s = T.applyMove(s, players[who[s.turn]](s)).state; plies++; }
  return { winner: s.winner, kazan: s.kazan, plies };
}

function match(a, b) {
  const r = { win: 0, draw: 0, loss: 0, diff: 0, plies: 0 };
  for (let g = 0; g < N; g++) {
    const flip = g % 2 === 1;
    const res = flip ? play(b, a) : play(a, b);
    const me = flip ? 1 : 0;
    if (res.winner === -1) r.draw++; else if (res.winner === me) r.win++; else r.loss++;
    r.diff += res.kazan[me] - res.kazan[1 - me];
    r.plies += res.plies;
  }
  return r;
}

const pairs = [['easy', 'random'], ['medium', 'random'], ['hard', 'random'], ['medium', 'easy'], ['hard', 'easy'], ['hard', 'medium']];
const t0 = Date.now();
console.log(`Әр жұпта ${N} ойын\n`);
console.log('| Бот | Қарсылас | Жеңіс | Тең | Жеңіліс | Жеңіс % | Орт. айырма | Орт. жүріс |');
console.log('| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |');
for (const [a, b] of pairs) {
  const r = match(a, b);
  console.log(`| ${a} | ${b} | ${r.win} | ${r.draw} | ${r.loss} | ${Math.round((100 * r.win) / N)}% | ${(r.diff / N).toFixed(1)} | ${Math.round(r.plies / N)} |`);
}
console.log(`\nУақыт: ${((Date.now() - t0) / 1000).toFixed(0)} с`);
