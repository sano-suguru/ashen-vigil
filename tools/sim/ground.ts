// 地面の塊を世界じゅう焼き、塊ごとの画素の指紋と、焼くのにかかった時間を出す。地面の焼き方を軽くした時に、見た目が変わっていないかを前後で比べる。
// 使い方：npm run sim:ground -- save <名前> [シード...]   … 指紋を tools/sim/out/ground/<名前>.json に書き出す
//        npm run sim:ground -- compare <名前> [シード...] … いまの指紋を、書き出してある <名前> と比べ、違う塊を並べる
// シードを省くと 1 2 3 12345 1987654321。最後のシードでは、穢れ・穢れの入らない所・焦げ跡を集落のそばに置き、凍った川と増水でも焼く。
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Game } from '../../src/game/game';
import { Ground } from '../../src/render/ground';

const [cmd, name, ...rest] = process.argv.slice(2);
if ((cmd !== 'save' && cmd !== 'compare') || !name) {
  console.log('使い方：npm run sim:ground -- save|compare <名前> [シード...]');
  process.exit(1);
}
const seeds = rest.length ? rest.map(Number) : [1, 2, 3, 12345, 1987654321];
const file = `tools/sim/out/ground/${name}.json`;
if (cmd === 'compare' && !existsSync(file)) {
  console.log(`${file} がない。先に npm run sim:ground -- save ${name} で書き出す`);
  process.exit(1);
}

// 焼いた画素を受け取る（run.mjs の土台は putImageData を捨てるので、ここで差し替える）。
let put: Uint8ClampedArray[] = [];
const ctx2d = new Proxy({}, {
  get: (_t, p) => p === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
    : p === 'putImageData' ? (img: { data: Uint8ClampedArray }) => { put.push(img.data); } : () => {},
  set: () => true,
});
(globalThis as unknown as { document: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };

const prints: Record<string, string> = {};
let ms = 0, n = 0;
for (const seed of seeds) {
  const g = new Game(seed);
  const w = g.world;
  const decor = seed === seeds[seeds.length - 1];
  for (const mode of decor ? ['normal', 'frozen', 'flood'] as const : ['normal'] as const) {
    if (mode !== 'normal') {
      w.blights = g.settlements.map((s, i) => ({ x: s.x + 150, y: s.y + 90, r: 220 + i * 40, site: s.id }));
      w.blightSafe = [{ x: g.home.x + 60, y: g.home.y + 40, r: 110 }];
      w.scorches = g.settlements.flatMap((s, i) => [{ x: s.x - 120, y: s.y - 80, r: 30, age: i }, { x: s.x + 40, y: s.y - 160, r: 45, age: 3 + i, regrow: true }]);
      w.riverMode = mode;
    }
    const ground = new Ground(w);
    const bake = (ground as unknown as { bakeChunk(w: unknown, cx: number, cy: number): unknown }).bakeChunk.bind(ground);
    for (let cy = 0; cy < ground.rows; cy++)
      for (let cx = 0; cx < ground.cols; cx++) {
        put = [];
        const a = performance.now();
        bake(w, cx, cy);
        ms += performance.now() - a;
        n++;
        if (!put.length) throw new Error('焼いた画素を受け取れなかった（bakeChunk が putImageData で書かなくなった？）');
        const h = createHash('sha1');
        for (const d of put) h.update(d);
        prints[`${seed}/${mode}/${cx},${cy}`] = h.digest('hex').slice(0, 16);
      }
  }
}
console.log(`塊 ${n} 個を ${Math.round(ms)}ms で焼いた（1 個 ${(ms / n).toFixed(1)}ms）`);

if (cmd === 'save') {
  mkdirSync('tools/sim/out/ground', { recursive: true });
  writeFileSync(file, JSON.stringify(prints));
  console.log(`指紋を ${file} に書き出した`);
} else {
  const was = JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>;
  const both = Object.keys(prints).filter((k) => k in was);
  const diff = both.filter((k) => was[k] !== prints[k]);
  const onlyNow = Object.keys(prints).length - both.length, onlyWas = Object.keys(was).length - both.length;
  if (!both.length) console.log(`${name} と重なる塊がない（シードが違う？）`);
  else console.log(diff.length ? `違う塊 ${diff.length} 個：${diff.slice(0, 20).join(' ')}${diff.length > 20 ? ' …' : ''}` : `重なる塊 ${both.length} 個の画素はすべて同じ`);
  if (onlyNow || onlyWas) console.log(`片方にしかない塊：今だけ ${onlyNow} 個・${name} だけ ${onlyWas} 個（シードが違う？）`);
}
