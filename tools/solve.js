// Бот-решатель: поиском по ходам (beam search) проверяет, что уровень можно пройти
// без падений в яму и без потери всех сердечек (сердечки терять можно).
// Запуск: node tools/solve.js [уровни 1..10 через запятую] [mir|yas|both]
//   node tools/solve.js            — все уровни, оба героя
//   node tools/solve.js 7,9 yas    — уровни 7 и 9 за Ясмину
'use strict';
const A = require('./harness.js');
const { game, keys, hit, T } = A;

const ACTIONS = [
  { d: 1 }, { d: 1, j: 0 }, { d: 0 }, { d: 0, j: 0 }, { d: -1 }, { d: -1, j: 0 },
  { d: 1, a: 0 }, { d: -1, a: 0 }, { d: 1, j: 0, a: 5 }, { d: -1, j: 0, a: 5 }, { d: 0, j: 0, a: 5 }
];
const HOLD = 10; // кадров на один ход

const bossOn = () => game.L.boss && game.L.boss.state !== 'idle';
const snap = () => { const fx = game.fx; game.fx = []; const s = structuredClone(game); game.fx = fx; return s; };
const restore = s => Object.assign(game, structuredClone(s));

function score() {
  const L = game.L, p = game.p, Wd = A.WORLDS[game.wi];
  const px = p.x + p.w / 2, py = p.y + p.h / 2;
  let sc = px;
  if (Wd.seq && game.seqGot < Wd.seq.length) {
    let best = 1e9;
    for (const s of L.seqs) if (!s.got) best = Math.min(best, Math.hypot(s.x - px, (s.y - py) * 1.5));
    sc = game.seqGot * 4000 - best;
  } else if (Wd.seq) sc += 30000;
  if (L.boss) {
    sc += (L.boss.maxHp - L.boss.hp) * 4000;
    if (L.boss.state === 'fight') sc -= Math.abs(L.boss.x - px) * 0.3 + Math.abs(L.boss.y + 60 - p.y) * 0.3;
  }
  // ниже уровня земли — уже падаем в яму: такие варианты в конец очереди
  if (p.y + p.h > 10 * T + 24) sc -= 1e6;
  return sc - (3 - p.hp) * 250 - game.falls * 1500;
}

// Бой с боссом: перебор ходов тут слишком медленный, поэтому дерёмся простым скриптом
// (бежим к боссу, прыгаем и бьём в воздухе). Возвраты к флажку разрешены — так и у ребёнка.
function fightBoss(step) {
  const b = game.L.boss, ranged = A.save.hero === 'yas';
  const range = ranged ? 150 : 40, near = ranged ? 260 : 90;
  let f = 0;
  for (; f < 60 * 240 && game.state === 'play'; f++) {
    const p = game.p, dx = b.x - (p.x + p.w / 2);
    keys.left = keys.right = false;
    if (b.state === 'fight') {
      keys.right = dx > range; keys.left = dx < -range;
      if (p.ground && Math.abs(dx) < near) hit.jump = true;
      if (!p.ground && p.vy > -300 && Math.abs(dx) < near + 20) { if (ranged) p.face = Math.sign(dx) || 1; hit.attack = true; }
    } else keys.right = true;
    A.updatePlay(1 / 60);
    for (const k in hit) delete hit[k];
  }
  const t = ((step + 1) * HOLD + f) / 60;
  return game.state === 'win'
    ? { ok: true, t: t.toFixed(0), hp: game.p.hp, falls: game.falls }
    : { ok: false, why: 'не победил босса', hp: b.hp };
}

function solve(wi, hero, beam = 40, maxSteps = 1400) {
  A.setHero(hero);
  A.startLevel(wi);
  game.falls = 0;
  let states = [{ s: snap(), sc: 0 }];
  for (let step = 0; step < maxSteps; step++) {
    const cand = new Map();
    for (const st of states) {
      for (const act of ACTIONS) {
        restore(st.s);
        for (let f = 0; f < HOLD; f++) {
          keys.left = act.d < 0; keys.right = act.d > 0;
          if (act.j === f) hit.jump = true;
          if (act.a === f) hit.attack = true;
          A.updatePlay(1 / 60);
          for (const k in hit) delete hit[k];
          if (game.state !== 'play' || (game.falls > 0 && !bossOn())) break;
        }
        // до босса возвращаться к флажку нельзя; в бою с боссом можно — его сердечки не восстанавливаются
        if (game.falls > 0 && !bossOn()) continue;
        if (bossOn()) return fightBoss(step);
        if (game.state === 'win') return { ok: true, t: ((step + 1) * HOLD / 60).toFixed(0), hp: game.p.hp, falls: game.falls };
        const p = game.p, b = game.L.boss;
        const key = [game.falls, game.L.movers.map(m => Math.round((m.axis === 'y' ? m.y : m.x) / 24) + (m.fall ? 'f' : '')).join(':'), Math.round(p.x / 12), Math.round(p.y / 12), Math.round(p.vy / 200), game.seqGot, b ? b.hp : 0, game.L.crit.filter(c => c.dead).length].join(',');
        const sc = score();
        const prev = cand.get(key);
        if (!prev || prev.sc < sc) cand.set(key, { s: snap(), sc });
      }
    }
    if (!cand.size) { restore(states[0].s); return { ok: false, why: 'все варианты погибают', x: (game.p.x / T).toFixed(1), y: (game.p.y / T).toFixed(1), hp: game.p.hp, t: (step * HOLD / 60).toFixed(0) }; }
    // не больше 3 вариантов на колонку уровня — иначе «жду у края» вытесняется прыжками вперёд
    const per = new Map(); states = [];
    for (const c of [...cand.values()].sort((a, b) => b.sc - a.sc)) {
      const col = Math.round(c.s.p.x / T) + (c.s.p.ride ? 'r' : '');
      const n = per.get(col) || 0;
      if (n >= 3) continue;
      per.set(col, n + 1); states.push(c);
      if (states.length >= beam) break;
    }
  }
  restore(states[0].s);
  return { ok: false, why: 'не дошёл', x: (game.p.x / T).toFixed(1), seq: game.seqGot };
}

if (require.main === module) {
  const lv = (process.argv[2] || '1,2,3,4,5,6,7,8,9,10').split(',').map(n => +n - 1);
  const heroes = process.argv[3] && process.argv[3] !== 'both' ? [process.argv[3]] : ['mir', 'yas'];
  let bad = 0;
  for (const h of heroes) for (const wi of lv) {
    const t0 = Date.now();
    let r = solve(wi, h);
    if (!r.ok) r = solve(wi, h, 160); // узкий поиск иногда «зажимается» — пробуем шире
    if (!r.ok) bad++;
    console.log(`${r.ok ? 'OK  ' : 'FAIL'}  ${h} ур.${wi + 1} ${A.WORLDS[wi].name}: ${r.ok ? `пройден за ~${r.t} с игры, сердечек ${r.hp}${r.falls ? ', возвратов у босса ' + r.falls : ''}` : JSON.stringify(r)}  [${((Date.now() - t0) / 1000).toFixed(0)} с]`);
  }
  process.exit(bad ? 1 : 0);
}
module.exports = { solve };
