// 町の土地と、その跡（廃村）の土地を突き合わせる（設計書 §15 の 5：一つの歴史から全部を導く）。
// 使い方：npm run check:townland -- [種...]（省略時は 1〜10）
//   npm run sim:worlds の出力を読み、歴史の町「◯◯（◯◯の町・土地）」と、場所の一覧の跡「◯◯◯◯跡[廃・土地]」を名前で結んで比べる。
//   プレイヤーの町（←プレイヤーの集落）は、集落の行（◆）の土地と比べる。
//   食い違いが一つでもあれば終了コード 1。
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
let seeds = process.argv.slice(2).filter((a) => /^\d+$/.test(a));
if (!seeds.length) seeds = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];

const r = spawnSync(process.execPath, [path.join(here, 'run.mjs'), '--worlds', ...seeds], { encoding: 'utf8', maxBuffer: 64 << 20 });
if (r.status !== 0) {
  process.stderr.write(r.stderr || r.stdout);
  process.exit(2);
}

let seed = '?';
let towns = [];
let homeLand = null;
let total = 0, bad = 0;
const report = [];
const flush = (sites) => {
  for (const t of towns) {
    let land = null, where = '';
    if (t.home) {
      land = homeLand;
      where = '集落';
    } else {
      // 跡の名前は町の名前で始まる。町の名前どうしが前方で重なる時に備え、一番長く合う町に結ぶ。
      const ruin = sites.filter((s) => s.kind === '廃' && s.name.startsWith(t.name)).find((s) => !towns.some((o) => o !== t && o.name.length > t.name.length && s.name.startsWith(o.name)));
      if (ruin) { land = ruin.land; where = ruin.name; }
    }
    total++;
    const ok = land === t.land;
    if (!ok) bad++;
    report.push(`${ok ? '○' : '×'} 種${seed} ${t.name}（${t.kind}・${t.land}）→ ${where || '跡が見つからない'}${land ? `（${land}）` : ''}`);
  }
};

for (const line of r.stdout.split('\n')) {
  let m;
  if ((m = line.match(/^■ 種 (\d+)/))) { seed = m[1]; towns = []; homeLand = null; continue; }
  if ((m = line.match(/^ {2}集落：.*（[^・]+・(.+)）◆/))) { homeLand = m[1]; continue; }
  if ((m = line.match(/^ {4}\d+\. (\S+?)（(.+?)・(.+?)）/))) { towns.push({ name: m[1], kind: m[2], land: m[3], home: line.includes('←プレイヤーの集落') }); continue; }
  if ((m = line.match(/^ {2}場所 \d+（近く \d+）：(.*)$/))) {
    const sites = [...m[1].matchAll(/([^、]+?)\[(.)・([^\]]+)\]/g)].map((x) => ({ name: x[1], kind: x[2], land: x[3] }));
    flush(sites);
  }
}

const verbose = process.argv.includes('-v');
for (const l of report) if (verbose || l.startsWith('×')) console.log(l);
console.log(`町 ${total}（種 ${seeds.join(',')}）のうち、町と跡の土地の食い違い ${bad}`);
process.exit(bad ? 1 : 0);
