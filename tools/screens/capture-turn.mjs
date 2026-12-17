// 一つのモデルを 16 の向きで並べて撮る（devshots.html の turn）。窓や屋根を直した時に、隠れる向き・崩れる向きがないかを一枚で見る。
// 先に npm run dev を起動しておく。出力は tools/screens/out/turn/。
//   npm run shots:turn                       # 家のすべての型
//   npm run shots:turn -- house 1            # 家の型 1 だけ（0,5 のように幾つでも）
//   npm run shots:turn -- chapel --snow 3    # 雪の段（1〜4）を積もらせて
//   npm run shots:turn -- house 0 --k 4      # 拡大の倍率（省略時は 3）
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
const OUT = path.join(import.meta.dirname, 'out', 'turn');
fs.mkdirSync(OUT, { recursive: true });
const BASE = process.env.BASE_URL || 'http://localhost:5173';
const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
const snow = flag('--snow'), k = flag('--k');
const [model = 'house', v = 'all'] = args;
const q = new URLSearchParams({ view: 'turn', model, v, ...(snow ? { snow } : {}), ...(k ? { k } : {}) });
const b = await chromium.launch();
const errs = [];
// 拡大は画像の中で済ませているので、等倍で撮る。
const p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
p.on('pageerror', (e) => errs.push(e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto(`${BASE}/tools/screens/devshots.html?${q}`);
await p.waitForFunction(() => window.done, null, { timeout: 120000 });
const box = await p.evaluate(() => { const c = document.getElementById('c'); return { w: c.width, h: c.height }; });
await p.setViewportSize({ width: box.w, height: box.h });
await p.waitForTimeout(200);
const file = path.join(OUT, `${model}-${v.replace(/,/g, '_')}${snow ? '-snow' + snow : ''}.png`);
await p.screenshot({ path: file, clip: { x: 0, y: 0, width: box.w, height: box.h } });
console.log(errs.join('\n') || `no errors → ${path.relative(process.cwd(), file)}`);
await b.close();
