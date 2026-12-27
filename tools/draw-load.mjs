// 実際のブラウザで、敵 0 体と 100 体の時の描画にかかるメインスレッドの時間を測る。npm run bench:draw
import { openGame } from './lib/page.mjs';

// 通常はゲームを動かしたまま15秒間。ソフトウェア描画で時間内にコマが足りない環境では、
// --frames 80 で固定の時刻・配置を一コマずつ描ける。後者はゲームループの速度ではない。
const read = (key, def) => {
  const i = process.argv.indexOf(key), n = Number(process.argv[i + 1]);
  return i >= 0 && Number.isInteger(n) && n > 0 ? n : def;
};
const frames = read('--frames', 0), width = read('--width', 1600), height = read('--height', 900);
const g = await openGame({ width, height });
try {
  if (frames) {
    g.page.setDefaultTimeout(240000);
    await g.page.addInitScript(() => Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }));
    await g.page.goto(g.url + '?zone=home&seed=42');
    await g.page.waitForFunction('window.lychgate?.game', null, { polling: 250 });
  } else await g.start({ zone: 'home', seed: '42' });
  console.log({ width, height, frames: frames || '15秒' });
  for (const n of [0, 100]) {
    const r = await g.page.evaluate(async ([n, frames]) => {
      const { game, renderer } = window.lychgate, { makeFoe } = await import('/src/game/foe-ai.ts'), h = game.hero;
      game.time = 140; game.foes = [];
      for (let i = 0; i < n; i++) {
        const a = i * 0.7, d = 60 + i * 2.2, p = game.zone.near(h.x + Math.cos(a) * d, h.y + Math.sin(a) * d, 6), f = makeFoe(game, 'zombie', p.x, p.y, 1);
        f.state = 'chase'; f.leash = 1e9; f.max = f.hp = 1e9; game.foes.push(f);
      }
      const draw = renderer.render, ms = [], gap = []; let last = 0;
      renderer.render = function (...a) {
        const t = performance.now(); draw.apply(this, a); ms.push(performance.now() - t); if (last) gap.push(t - last); last = t; h.hp = 1e9;
      };
      try {
        if (frames) {
          renderer.cam.jump(h.x, h.y);
          for (let i = 0; i < frames + 20; i++) {
            renderer.render(game, { time: 20 + i / 60, dt: 1 / 60, real: 1 / 60, hint: false });
            await new Promise(resolve => requestAnimationFrame(resolve));
          }
        } else await new Promise(resolve => setTimeout(resolve, 15000));
      } finally { renderer.render = draw; }
      if (ms.length < 22) throw new Error('20コマの準備が終わらなかった。--frames 80 を指定してコマ数を固定する。');
      const q = (a, k) => +[...a].sort((x, y) => x - y)[Math.floor(a.length * k)].toFixed(1);
      ms.splice(0, 20); gap.splice(0, 20);
      return { 画質: renderer.level, コマ: ms.length, 描画の中央: q(ms, 0.5), 描画のp95: q(ms, 0.95), 間隔の中央: q(gap, 0.5) };
    }, [n, frames]);
    console.log(`敵${n}体`, JSON.stringify(r));
  }
  if (g.errors.length) throw new Error(g.errors.join('\n'));
} finally { await g.close(); }
