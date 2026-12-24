// 場所と時刻を決めてスクリーンショットを撮る。npm run shots -- <場所[@印]>[,…] [時刻（秒）] [出力先] [--scale 2]
import { mkdirSync } from 'node:fs';
import { openGame } from './lib/page.mjs';

const args = process.argv.slice(2), at = args.indexOf('--scale'), scale = at >= 0 ? +args.splice(at, 2)[1] : 1;
const [places = 'home,field,gallows', time = '140', out = 'tools/out/shots'] = args;
mkdirSync(out, { recursive: true });
const g = await openGame({ scale });
for (const p of places.split(',')) {
  const [zone, mark] = p.split('@');
  await g.start({ zone, seed: '42' });
  await g.page.evaluate(([time, mark]) => {
    const { game, renderer } = window.lychgate; game.time = +time;
    if (!mark) return;
    const b = mark === 'boss' ? game.zone.packs.find((q) => q.boss) : game.zone.marks.get(mark) ?? game.zone.spots.find((s) => s.id === mark), q = game.zone.near(b.x - (mark === 'boss' ? 60 : 0), b.y + (mark === 'boss' ? 90 : 20), 6);
    game.hero.x = q.x; game.hero.y = q.y; renderer.cam.jump(q.x, q.y);
  }, [time, mark]);
  await g.page.waitForTimeout(2500);
  await g.page.screenshot({ path: `${out}/${zone}${mark ? `-${mark}` : ''}-${time}.png` });
  console.log(`${zone}${mark ? `@${mark}` : ''}`);
}
await g.close();
process.exitCode = g.errors.length ? 1 : 0;
