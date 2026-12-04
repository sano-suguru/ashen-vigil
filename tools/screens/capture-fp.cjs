// 一人称の絵（雰囲気を見るだけ。src/render/firstperson.ts）：主人公の目の高さから、村・村の外・夜の村を撮る。
// 先に npm run dev を起動しておく。出力は tools/screens/out/fp/。
// 使い方：npm run shots:fp                  （種 12345）
//        npm run shots:fp -- --seed 7 night （種を選ぶ・場面の名前の一部で絞る）
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const OUT = path.join(__dirname, 'out', 'fp');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE_URL || 'http://localhost:5173';
const ARGS = process.argv.slice(2);
const opt = (k, d) => { const i = ARGS.indexOf(k); return i >= 0 ? ARGS[i + 1] : d; };
const SEED = Number(opt('--seed', '12345'));
const PICK = ARGS.filter((a, i) => !a.startsWith('--') && !ARGS[i - 1]?.startsWith('--'));
const want = (n) => !PICK.length || PICK.some((t) => n.includes(t));
const [VW, VH] = (process.env.SHOTS_SIZE || '1600x900').split('x').map(Number);

// 場面：主人公の置き場所（村の中心から）・見る向き・時刻（day / night）。
const SCENES = [
  { name: 'village_n', dx: 0, dy: 140, yaw: -Math.PI / 2, time: 'day' },
  { name: 'village_e', dx: -160, dy: 30, yaw: 0, time: 'day' },
  { name: 'outside', dx: 0, dy: 420, yaw: -Math.PI / 2, time: 'day' },
  { name: 'away', dx: 0, dy: 420, yaw: Math.PI / 2, time: 'day' },
  { name: 'village_night', dx: 0, dy: 140, yaw: -Math.PI / 2, time: 'night' },
];

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${BASE}/?seed=${SEED}&birth=knight`);
  await p.waitForFunction(() => window.__av && window.__av.game, null, { timeout: 30000 });
  await p.waitForTimeout(500);
  for (const s of SCENES) {
    if (!want(s.name)) continue;
    const url = await p.evaluate(async (s) => {
      const Ti = await import('/src/game/time.ts');
      const g = window.__av.game;
      g.body.x = g.world.vx + s.dx; g.body.y = g.world.vy + s.dy;
      g.weather = 'clear';
      g.clock.t = s.time === 'night' ? Ti.dayLen(g.clock.day) + 60 : 160;
      return window.__av.firstPerson({ yaw: s.yaw, width: innerWidth, height: innerHeight });
    }, s);
    fs.writeFileSync(path.join(OUT, `${SEED}_${s.name}.png`), Buffer.from(url.split(',')[1], 'base64'));
    console.log(`${SEED}_${s.name}.png`);
  }
  if (errs.length) console.log('エラー:', errs.join('\n'));
  await b.close();
})();
