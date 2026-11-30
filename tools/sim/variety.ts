// 世界の骨組みのばらつきを数える（設計書 §15 の「並べる試し」の数字版）。
// 使い方：npm run sim:variety -- [種...]（省略時は 1〜20）
// 種ごとに骨組み（プレイヤーの集落の性格・騎士の数と役・二つ名と名前・疫病の出どころ・落ちた町の数と最後の季節・鉄の総量）を取り出し、
// 項目ごとに「何通り出たか」「一番多い物がどれだけを占めたか」と内訳を表にする。
import { Game } from '../../src/game/game';
import { BIOME_NAMES } from '../../src/world/terrain';
import { KIND_NAMES } from '../../src/world/names';
import { SEASONS } from '../../src/world/history';

const seeds = process.argv.slice(2).map(Number).filter((n) => !Number.isNaN(n));
if (!seeds.length) for (let i = 1; i <= 20; i++) seeds.push(i);

const FATE: Record<string, string> = { battle: '戦死', grave: '墓', missing: '行方知れず', fell: '町と共に' };

/** 項目名 → 種ごとの値（一つの種で複数の値を持つ項目もある）。 */
const cols = new Map<string, string[][]>();
const add = (k: string, v: string | string[]) => {
  if (!cols.has(k)) cols.set(k, []);
  cols.get(k)!.push(Array.isArray(v) ? v : [v]);
};

const rows: string[] = [];
for (const seed of seeds) {
  const g = new Game(seed);
  const w = g.world;
  const h = w.history;
  const home = g.settlements.find((s) => s.id === g.boundSid)!;
  const ordered = h.towns.slice().sort((a, b) => a.order - b.order);
  const ruins = ordered.filter((t) => !t.home);
  const last = ruins[ruins.length - 1];
  const iron = w.piles.reduce((a, p) => a + (p.iron ?? 3), 0);
  const homeTown = h.towns.find((t) => t.home)!;
  add('プレイヤーの集落の性格', `${KIND_NAMES[home.kind]}・${BIOME_NAMES[home.biome]}`);
  add('プレイヤーの町の名前', homeTown.name);
  add('騎士の数', `${h.knights.length}人`);
  add('騎士の役（並び順）', h.knights.map((k) => FATE[k.fate] ?? k.fate).join('・'));
  add('騎士の役（組み合わせ）', h.knights.map((k) => FATE[k.fate] ?? k.fate).sort().join('・'));
  add('二つ名', h.knights.map((k) => k.title));
  add('騎士の名前', h.knights.map((k) => k.name));
  add('疫病の出どころ', h.originName);
  add('落ちた町の数', `${ruins.length}`);
  add('かかった年数', `${last ? last.year : 0}年`);
  add('最後に落ちた町の季節', last ? `${last.year}年目の${SEASONS[last.season]}` : '-');
  add('落ち方の内訳', ruins.map((t) => t.cause).sort().join(','));
  add('鉄の総量', `${iron}`);
  rows.push(`| ${seed} | ${KIND_NAMES[home.kind]}・${BIOME_NAMES[home.biome]} | ${h.knights.map((k) => `${k.title}${k.name}(${FATE[k.fate] ?? k.fate})`).join(' ')} | ${h.originName} | ${ruins.length} | ${last ? `${last.year}年目${SEASONS[last.season]}` : '-'} | ${iron} |`);
}

console.log(`# 世界の骨組みのばらつき（種 ${seeds.join(',')}、${seeds.length} 個）\n`);
console.log('## 項目ごと\n');
console.log('| 項目 | 何通り | 一番多い物（割合） | 内訳 |');
console.log('|---|---|---|---|');
for (const [k, vals] of cols) {
  const count = new Map<string, number>();
  let n = 0;
  for (const vs of vals) for (const v of vs) { count.set(v, (count.get(v) ?? 0) + 1); n++; }
  const sorted = [...count].sort((a, b) => b[1] - a[1]);
  const multi = vals.some((vs) => vs.length > 1);
  // 名前のように一つの世界に複数ある物は、「いくつの世界に出たか」で割合を出す。
  const top = sorted[0];
  const worldsWithTop = vals.filter((vs) => vs.includes(top[0])).length;
  const share = multi ? `${top[0]}（${worldsWithTop}/${vals.length} の世界）` : `${top[0]}（${Math.round((top[1] / n) * 100)}%）`;
  const detail = sorted.slice(0, 8).map(([v, c]) => `${v}×${c}`).join('、') + (sorted.length > 8 ? `、ほか${sorted.length - 8}` : '');
  console.log(`| ${k} | ${count.size} | ${share} | ${detail} |`);
}
console.log('\n## 種ごと\n');
console.log('| 種 | プレイヤーの集落 | 騎士 | 疫病の出どころ | 落ちた町 | 最後 | 鉄 |');
console.log('|---|---|---|---|---|---|---|');
for (const r of rows) console.log(r);

// ---- 第6段階（設計書 §26）：生まれ・務め・経歴のばらつき ----
import * as Birth from '../../src/game/birth';
import * as Hero from '../../src/game/hero';
import * as Flow from '../../src/game/flow';
import * as Review from '../../src/game/review';
import * as Milestones from '../../src/game/milestones';
import * as Events from '../../src/game/events';
import { JOB_NAMES } from '../../src/game/lines';
import { Rng } from '../../src/core/rng';

const tally = (title: string, m: Map<string, number>, total: number) => {
  console.log(`\n### ${title}（${total}）\n`);
  console.log('| 物 | 数 | 割合 |');
  console.log('|---|---|---|');
  for (const [k, n] of [...m].sort((a, b) => b[1] - a[1])) console.log(`| ${k} | ${n} | ${Math.round((n / total) * 100)}% |`);
};
const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);

console.log('\n## 一生（第6段階）\n');
// 生まれのくじ：種ごとの世界で、二度目からの一生として千回ずつ引く。
const births = new Map<string, number>();
let drawn = 0;
for (const seed of seeds) {
  const g = new Game(seed);
  const rng = new Rng(seed * 31);
  for (let i = 0; i < 1000; i++) { bump(births, Birth.BIRTHS[Birth.draw(g, rng, false)].name); drawn++; }
}
tally('生まれのくじ（二度目からの一生）', births, drawn);

// 一生を流してみる：最初の 8 つの種で、くじの生まれから死ぬまで（家で時を流し続け、問いと分かれ道は一つ目を選ぶ）。
const jobs = new Map<string, number>(), titles = new Map<string, number>(), causes = new Map<string, number>(), ages: number[] = [];
const lifeRows: string[] = [];
let livesN = 0;
for (const seed of seeds.slice(0, 8)) {
  const g = new Game(seed, undefined, { birth: 'lottery' });
  const r = Hero.heroOf(g)!;
  for (let guard = 0; guard < 40 && r.alive && !g.fallen; guard++) {
    const p = Hero.restPlace(g);
    if (p) { g.knight.x = p.x; g.knight.y = p.y; }
    g.life.flowDay = -99;
    const f = Flow.run(g, 5);
    if (f.stop?.kind === 'milestone') {
      Milestones.answer(g, r, Milestones.questionFor(g, r, f.stop.age!), (seed + f.stop.age!) % 3);
      if (f.stop.age === 15 && !r.sworn) { const cs = Events.pathChoices(g, r); Events.choosePath(g, r, cs[seed % cs.length]); if (r.job === 'none') Flow.setHeroJob(g, 'gatherer'); }
    }
    if (f.stop?.kind === 'proposal') Flow.marry(g, r, g.resident(f.stop.rid!)!);
    if (f.stop?.kind === 'oldage') { while (r.alive && g.clock.day <= (g.life.lastDay ?? g.clock.day)) g.update(5, null); }
    if (r.sworn) break;
  }
  livesN++;
  bump(jobs, r.sworn ? '騎士' : JOB_NAMES[r.job] || '村人');
  const rv = Review.review(g, r);
  for (const t of rv.titles) bump(titles, t.text.replace(/[0-9０-９]+/g, '◯'));
  if (!r.alive) { bump(causes, r.deathCause ?? '?'); ages.push(Math.floor(r.age)); }
  lifeRows.push(`| ${seed} | ${Birth.birthName(r.birth)} | ${r.sworn ? '騎士' : JOB_NAMES[r.job] || '村人'} | ${r.alive ? `${Math.floor(r.age)}歳で生きている` : `${Math.floor(r.age)}歳・${r.deathCause}`} | ${rv.titles.map((t) => t.text).join('・') || '-'} |`);
}
tally('一生の終わりの務め', jobs, livesN);
tally('珍しい経歴', titles, livesN);
if (ages.length) console.log(`\n死んだ年齢：平均 ${Math.round(ages.reduce((a, b) => a + b, 0) / ages.length)}歳（${Math.min(...ages)}〜${Math.max(...ages)}）`);
tally('死因', causes, Math.max(1, ages.length));
console.log('\n| 種 | 生まれ | 務め | 終わり | 経歴 |');
console.log('|---|---|---|---|---|');
for (const r of lifeRows) console.log(r);
