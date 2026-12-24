// 実際のブラウザで、敵 0 体と 100 体の時の描画にかかるメインスレッドの時間を測る。npm run bench:draw
import { openGame } from './lib/page.mjs';

const g = await openGame();
await g.start({ zone: 'home', seed: '42' });
for (const n of [0, 100]) {
  const r = await g.page.evaluate(async (n) => {
    const { game, renderer } = window.lychgate, { makeFoe } = await import('/src/game/foe-ai.ts'), h = game.hero;
    game.time = 140; game.foes = [];
    for (let i = 0; i < n; i++) { const a = i * 0.7, d = 60 + i * 2.2, p = game.zone.near(h.x + Math.cos(a) * d, h.y + Math.sin(a) * d, 6), f = makeFoe(game, 'zombie', p.x, p.y, 1); f.state = 'chase'; f.leash = 1e9; f.max = f.hp = 1e9; game.foes.push(f); }
    const draw = renderer.render, ms = [], gap = []; let last = 0;
    renderer.render = function (...a) { const t = performance.now(); draw.apply(this, a); ms.push(performance.now() - t); if (last) gap.push(t - last); last = t; h.hp = 1e9; };
    await new Promise((f) => { setTimeout(f, 15000); });
    renderer.render = draw;
    const q = (a, k) => +[...a].sort((x, y) => x - y)[Math.floor(a.length * k)].toFixed(1);
    ms.splice(0, 20); gap.splice(0, 20);
    return { コマ: ms.length, 描画の中央: q(ms, 0.5), 描画のp95: q(ms, 0.95), 間隔の中央: q(gap, 0.5) };
  }, n);
  console.log(`敵${n}体`, JSON.stringify(r));
}
await g.close();
