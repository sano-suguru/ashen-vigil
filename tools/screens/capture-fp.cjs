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
  // 人物とアンデッドを、主人公の前に並べて撮る（cast：people・undead）。
  { name: 'people', dx: 0, dy: 160, yaw: -Math.PI / 2, time: 'day', cast: 'people' },
  { name: 'undead_day', dx: 0, dy: 300, yaw: Math.PI / 2, time: 'day', cast: 'undead' },
  { name: 'undead_night', dx: 0, dy: 160, yaw: -Math.PI / 2, time: 'night', cast: 'undead' },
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
      g.body.offhand = s.time === 'night' ? 'torch' : g.body.offhand;
      g.undead.length = 0;
      // 前の場面で前に並べた住民は、元の場所へ戻す。
      for (const [x, o] of window.__fpMoved ?? []) Object.assign(x, o);
      window.__fpMoved = [];
      // 前に並べる：i 番目を、前へ d・横へ w の所に、主人公の方を向けて置く。
      const fx = Math.cos(s.yaw), fy = Math.sin(s.yaw);
      const at = (d, w) => ({ x: g.body.x + fx * d - fy * w, y: g.body.y + fy * d + fx * w });
      const face = (o) => Math.atan2(g.body.y - o.y, g.body.x - o.x);
      if (s.cast === 'people') {
        const rs = g.residents.filter((x) => x.alive && !x.inside).slice(0, 7);
        rs.forEach((x, i) => {
          window.__fpMoved.push([x, { x: x.x, y: x.y, heading: x.heading, moving: x.moving, state: x.state }]);
          const p = at(34 + (i % 3) * 22 + Math.floor(i / 3) * 6, (i - (rs.length - 1) / 2) * 16);
          x.x = p.x; x.y = p.y; x.heading = face(p) + (i % 2 ? 0.5 : -0.4); x.moving = false; x.state = 'idle';
        });
      }
      if (s.cast === 'undead') {
        // 手前から奥へ 3 列。列の幅は視野に収まるよう、遠いほど広く。
        const rows = [
          [['zombie'], ['skeleton'], ['zombie', 'drowned'], ['dog']],
          [['bloated'], ['zombie', 'ashen'], ['deadknight'], ['armor'], ['zombie', 'frost']],
          [['werewolf'], ['wraith'], ['horse'], ['banner'], ['beetle'], ['skeleton']],
        ];
        rows.forEach((row, j) => row.forEach(([k, v], i) => {
          const d = 46 + j * 34, w = (i - (row.length - 1) / 2) * (d * 1.2 / row.length);
          const p = at(d + ((i * 5) % 3) * 4, w);
          try {
            const u = g.spawnUndead(k, p.x, p.y, -1);
            if (v) u.variant = v;
            u.heading = face(p) + ((i + j) % 3 - 1) * 0.35; u.moving = (i + j) % 2 === 0;
          } catch (e) { console.warn(k, e); }
        }));
      }
      return window.__av.firstPerson({ yaw: s.yaw, width: innerWidth, height: innerHeight });
    }, s);
    fs.writeFileSync(path.join(OUT, `${SEED}_${s.name}.png`), Buffer.from(url.split(',')[1], 'base64'));
    console.log(`${SEED}_${s.name}.png`);
  }
  if (errs.length) console.log('エラー:', errs.join('\n'));
  await b.close();
})();
