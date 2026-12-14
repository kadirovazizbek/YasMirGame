// Проверки механики и проходимости уровней.
// Запуск: node tools/test.js
'use strict';
const A = require('./harness.js');
const { game, keys, hit, T, setup, step } = A;

let failed = 0;
function check(name, ok, info = '') {
  console.log(`${ok ? 'OK  ' : 'FAIL'}  ${name}${info ? '  (' + info + ')' : ''}`);
  if (!ok) failed++;
}

// Простой бот: всегда бежит вправо, прыгает перед ямой, стеной и врагом.
// Платформы ждать не умеет, поэтому проходит только уровни 1 и 2.
function botRun(wi, maxT = 150) {
  A.startLevel(wi);
  const L = game.L;
  let t = 0;
  while (t < maxT && game.state === 'play') {
    const p = game.p;
    keys.right = true; keys.left = false;
    const ft = Math.floor((p.y + p.h + 2) / T), ahead = Math.floor((p.x + p.w + 30) / T);
    const gapAhead = !(A.isSolid(ahead, ft) || A.tileAt(ahead, ft) === '=') && p.ground && !p.ride;
    const wallAhead = A.isSolid(Math.floor((p.x + p.w + 6) / T), Math.floor((p.y + p.h - 10) / T));
    const crit = L.crit.some(c => !c.dead && c.x > p.x && c.x - p.x < 90 && Math.abs(c.y - p.y) < 60);
    if ((gapAhead || wallAhead || crit) && p.ground) hit.jump = true;
    A.updatePlay(1 / 60);
    for (const k in hit) delete hit[k];
    t += 1 / 60;
  }
  return game.state;
}

// ---------- Мир ----------
A.setHero('mir');

check('Уровень 1 проходится ботом', botRun(0) === 'win');
check('Уровень 2 проходится ботом', botRun(1) === 'win');

setup(2, 55); step(200, () => { keys.right = true; });
check('Ур.3: цифра 5 берётся пружинкой на бегу', game.L.seqs[4].got);

setup(2, 38); { let ph = 0; step(1200, p => {
  const m = game.L.movers[0];
  if (ph === 0) { keys.right = p.x < 39.6 * T; if (m.x <= 41 * T + 2 && p.ground && p.x > 39 * T) { hit.jump = true; ph = 1; } }
  else if (ph === 1) { keys.right = p.x < 41.3 * T; if (p.ride) ph = 2; }
  else if (m.x >= 47 * T - 2) keys.right = true;
}); }
check('Ур.3: цифра 4 берётся на движущейся платформе', game.L.seqs[3].got);

setup(2, 63); step(120, () => { keys.right = true; });
check('Ур.3: закрытая дверь не пускает', game.state === 'play' && game.p.x < 66 * T, game.bubble && game.bubble.text);
game.L.seqs.forEach(s => { s.got = true; }); game.seqGot = 5; game.doorOpen = true;
step(300, () => { keys.right = true; });
check('Ур.3: открытая дверь пускает к детальке', game.state === 'win');

setup(3, 57); step(240, () => { keys.right = true; });
check('Ур.4: пружинка забрасывает на платформу с буквой Р', game.L.seqs[2].got);

setup(3, 33); game.L.crit.length = 0; { let ph = 0; step(900, p => {
  const m = game.L.movers[0];
  if (ph === 0) { if (m.y >= 9 * T - 1) { hit.jump = true; keys.right = true; ph = 1; } }
  else if (ph === 1) { keys.right = p.x + p.w / 2 < m.x + m.w / 2; if (p.ride) ph = 2; if (p.ground && !p.ride) ph = 0; }
  else if (ph === 2) { if (m.y <= 4 * T + 1) { keys.right = true; hit.jump = true; ph = 3; } }
  else keys.right = p.x < 40 * T;
}); }
check('Ур.4: лифт поднимает к букве И', game.L.seqs[1].got);

setup(4, 34); game.L.crit.length = 0; { let ph = 0; step(1200, p => {
  const m = game.L.movers[0];
  if (ph === 0) { if (m.x <= 37 * T + 1) { hit.jump = true; keys.right = true; ph = 1; } }
  else if (ph === 1) { keys.right = p.x + p.w / 2 < m.x + m.w / 2; if (p.ride) ph = 2; if (p.ground && !p.ride) ph = 0; }
  else if (m.x >= 43 * T - 1) keys.right = true;
}); }
check('Ур.5: платформа перевозит через большую яму', game.p.x > 46 * T, 'x=' + (game.p.x / T).toFixed(1));

setup(0, 20); { const c = game.L.crit[0]; c.x = 21.3 * T; c.vx = 0; step(30, (p, i) => { if (i === 5) hit.attack = true; });
check('Меч побеждает врага', c.dead); }

setup(0, 20); { const c = game.L.crit[0]; c.x = 21 * T; step(60, () => { keys.right = true; }); }
check('Касание врага отнимает сердечко', game.p.hp === 2);

setup(0, 30); { const cp = { ...game.cp };
  for (let k = 0; k < 3; k++) { game.p.inv = 0; const e = game.L.crit[1]; e.dead = false; e.x = game.p.x; e.y = game.p.y + 20; step(1); }
  check('Три удара: возврат к флажку с полными сердечками', game.p.hp === 3 && Math.abs(game.p.x + game.p.w / 2 - cp.x) < 2); }

setup(1, 63); { let shots = 0; step(240, () => { shots = Math.max(shots, game.L.shots.length); });
check('Ур.2: жук кидается шишками', shots > 0); }

setup(2, 30); { const h = game.L.crit.find(c => c.kind === 'hop'); let minY = h.y; step(120, () => { minY = Math.min(minY, h.y); });
check('Ур.3: «Ноль» прыгает', h.baseY - minY > 80, Math.round(h.baseY - minY) + 'px'); }

setup(4, 99); { const b = game.L.boss; step(3600, p => {
  p.inv = 0.5;
  const dx = b.x - (p.x + p.w / 2); keys.right = dx > 40; keys.left = dx < -40;
  if (p.ground && Math.abs(dx) < 90) hit.jump = true;
  if (!p.ground && p.vy > -200 && Math.abs(dx) < 110) hit.attack = true;
  if (b.state === 'sorry') { keys.left = false; keys.right = true; }
});
check('Мир побеждает босса и забирает детальку', b.state === 'sorry' && game.state === 'win'); }

// ---------- Ясмина ----------
A.setHero('yas');

setup(0, 18); { const c = game.L.crit[0]; c.x = 21.5 * T; c.vx = 0; step(40, (p, i) => { if (i === 3) hit.attack = true; });
check('Звёздочка палочки сбивает врага издалека', c.dead); }

setup(3, 2);
check('Ур.4 у Ясмины: 6 букв ЯСМИНА', game.L.seqs.length === 6 && A.WORLDS[3].seq.join('') === 'ЯСМИНА');
for (const [col, idx, letter] of [[11, 1, 'С'], [31, 2, 'М'], [72, 5, 'А']]) {
  setup(3, col); step(60, () => { keys.right = true; });
  check(`Ур.4 у Ясмины: буква ${letter} достаётся`, game.L.seqs[idx].got);
}

setup(4, 99); { const b = game.L.boss; step(3600, p => {
  p.inv = 0.5;
  const dx = b.x - (p.x + p.w / 2); keys.right = dx > 150; keys.left = dx < -150;
  if (p.ground && Math.abs(dx) < 260) hit.jump = true;
  if (!p.ground && p.vy > -300) { p.face = Math.sign(dx) || 1; hit.attack = true; }
  if (b.state === 'sorry') { keys.left = false; keys.right = true; }
});
check('Ясмина побеждает босса и забирает детальку', b.state === 'sorry' && game.state === 'win'); }

A.setHero('mir');
console.log(failed ? `\nНе прошло проверок: ${failed}` : '\nВсе проверки прошли.');
process.exit(failed ? 1 : 0);
