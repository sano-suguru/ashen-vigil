// 戦いの手応えを数で見る：組み立てごとに、一撃の大きさ・当たる回数・敵一体を倒すまでの秒を、土地ごとに出す。npm run sim:tempo -- [組み立て] [seed]
import { Game } from '../src/game/game';
import type { Foe, Hit } from '../src/game/types';
import { hypot } from '../src/core/math';
import { PLANS } from './lib/bot';
import { Player } from './lib/play';

const [which, seed] = [process.argv[2] ?? 'counter', +(process.argv[3] ?? 11)];
const plan = PLANS.find((p) => p.id === which)!, g = new Game({ seed, origin: plan.origin, hard: 1 }), p = new Player(g, plan);
interface Row { basic: number[]; skill: number[]; far: number[]; dot: number; sum: Record<string, number>; hits: number; t: number; ttk: number[]; kills: number; boss: number[] }
const rows = new Map<string, Row>(), born = new Map<number, { t: number; lv: number; rank: number }>(), LANDS = ['field', 'marsh', 'high', 'city'];
const land = (): string => (g.horde ? '大群' : LANDS[g.zoneLevel() < 11 ? 0 : g.zoneLevel() < 19 ? 1 : g.zoneLevel() < 27 ? 2 : 3]);
const row = (): Row => { const k = land(); let r = rows.get(k); if (!r) rows.set(k, r = { basic: [], skill: [], far: [], dot: 0, sum: {}, hits: 0, t: 0, ttk: [], kills: 0, boss: [] }); return r; };
g.probe = (f: Foe, h: Hit | null, dmg: number) => {
  const r = row(), d = Math.min(dmg, Math.max(0, f.hp + dmg)), key = h ? (h.basic ? '通常' : h.skill ?? (h.far ? '自動' : 'ほか')) : '継続';
  r.sum[key] = (r.sum[key] ?? 0) + d;
  if (!born.has(f.id)) born.set(f.id, { t: g.tally.time, lv: f.level, rank: f.rank });
  if (!h) r.dot += d; else { r.hits++; (h.basic ? r.basic : h.far ? r.far : r.skill).push(dmg); }
  if (f.hp <= 0) { const b = born.get(f.id)!; born.delete(f.id); r.kills++; const t = g.tally.time - b.t; if (f.rank === 0) r.ttk.push(t); else if (f.rank === 3) r.boss.push(t); }
};
const fell: Record<string, number> = {}; let deaths = 0;
p.onStep = () => { const h = g.hero; if (g.tally.deaths > deaths) { deaths = g.tally.deaths; const k = g.horde ? '大群' : g.boss ? g.boss.kind : g.zone.id; fell[k] = (fell[k] ?? 0) + 1; } if (g.foes.some((f) => f.state !== 'dead' && f.state !== 'sleep' && hypot(f.x - h.x, f.y - h.y) < 260)) row().t += 1 / 60; };
g.enter('home');
const ok = p.campaign(), q = (l: number[], k: number): string => { l.sort((a, b) => a - b); return (l[Math.min(l.length - 1, Math.floor(l.length * k))] ?? 0).toFixed(l === l && k < 0 ? 0 : 1); };
for (const [k, r] of rows) {
  const all = Object.values(r.sum).reduce((a, b) => a + b, 0), top = Object.entries(r.sum).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, v]) => `${n}${((v / all) * 100).toFixed(0)}`).join(' ');
  const s = (l: number[]): string => `${(+q(l, 0.5)).toFixed(0)}/${(+q(l, 0.99)).toFixed(0)}/${(+q(l, 1)).toFixed(0)}`;
  console.log(`${plan.id}\t${seed}\t${k}\t通常${s(r.basic)}\t技${s(r.skill)}\t自動${s(r.far)}\t当${(r.hits / r.t).toFixed(1)}/秒\t倒${((r.kills / r.t) * 60).toFixed(0)}/分\t一体${q(r.ttk, 0.5)}/${q(r.ttk, 0.9)}秒\t主${r.boss.map((x) => x.toFixed(0)).join(',')}\t${top}`);
}
console.log(`${plan.id}\t${seed}\t通し\t${ok ? '到達' : p.why}\t${(g.tally.time / 60).toFixed(0)}分\t倒れた${g.tally.deaths}\t大群${p.hordes.filter((h) => h.won).length}/${p.hordes.length}\tレベル${g.level}\t${Object.entries(fell).map(([k, n]) => `${k}${n}`).join(' ')}\t${p.hordes.map((h) => `${h.won ? '○' : '×'}${h.kind}${h.level}/${Math.round(h.keep * 100)}`).join(' ')}`);
