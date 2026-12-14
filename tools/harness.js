// Загружает игровой код из index.html в Node без браузера:
// canvas, DOM и localStorage заменены заглушками, отрисовка ничего не делает,
// а вся логика (физика, враги, уровни) работает как в игре.
'use strict';
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
let src = html.split('<script>')[1].split('</script>')[0];
src = src.replace(/requestAnimationFrame\(frame\);\s*$/, '');

const noop = new Proxy(function () {}, {
  get: (t, k) => k === 'measureText' ? (() => ({ width: 10 }))
    : (k === 'createLinearGradient' || k === 'createRadialGradient') ? () => ({ addColorStop() {} })
    : noop,
  apply: () => noop,
  set: () => true
});
global.window = global;
global.innerWidth = 960; global.innerHeight = 540; global.devicePixelRatio = 1;
global.document = { getElementById: () => ({ getContext: () => noop, style: {}, addEventListener() {}, getBoundingClientRect() { return { left: 0, top: 0, width: 960, height: 540 }; } }) };
global.addEventListener = () => {};
global.localStorage = { getItem: () => null, setItem() {} };
global.location = { search: '' };
global.requestAnimationFrame = () => {};
global.setTimeout = () => {};

const api = new Function(src + `
return {
  game, startLevel, updatePlay, renderPlay, renderMap, renderIntro, renderFinale, renderWin, keys, hit, T, ROWS, tileAt, isSolid, WORLDS, HEROES, save,
  setHero: h => { save.hero = h; applyHero(); }
};`)();

// Удобные помощники для тестов
api.setup = (wi, col, row = 9) => {
  api.startLevel(wi);
  const p = api.game.p;
  p.x = col * api.T + 10; p.y = (row + 1) * api.T - p.h; p.vx = 0; p.vy = 0;
  api.game.cp = { x: p.x + p.w / 2, y: p.y + p.h };
};
// n кадров по 1/60 с; ctl(p, i) выставляет keys.* и hit.* на кадр
api.step = (n, ctl) => {
  for (let i = 0; i < n; i++) {
    api.keys.left = api.keys.right = false;
    if (ctl) ctl(api.game.p, i);
    api.updatePlay(1 / 60);
    for (const k in api.hit) delete api.hit[k];
    if (api.game.state !== 'play') return i;
  }
  return n;
};
module.exports = api;
