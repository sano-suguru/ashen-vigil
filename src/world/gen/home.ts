// 本拠地：聖堂と門（lychgate）、そのまわりの墓地。東・西・北の三つの道から、旅にも出れば大群も来る。
import { Zone } from '../zone';
import { Build, dress, B_FARM, G_ROAD, G_GRAVE, G_VILLAGE, G_BRIDGE, G_PAVE } from './site';
import { plainGround, bridgeCells } from './carve';
import { B_FOREST } from '../terrain';

const C = 2048;
/** 三つの道の向き（東・西・北）。土地の順と同じ。 */
export const GATE_ROADS = ['field','marsh','high'] as const;
export const ROADS = [{ ang: 0.12, d: 1120 }, { ang: 3.05, d: 1150 }, { ang: -1.42, d: 1100 }] as const;

// 門から灯へ向かう道が鍛冶屋の軒先で折れる。最初の案内と道に同じ位置を使う。
export const FORECOURT = [{ x: C, y: C + 146 }, { x: C + 166, y: C + 146 }, { x: C + 314, y: C + 139 }] as const;

export function buildHome(seed: number): Zone {
  const z = new Zone({ id: 'home', seed, name: '聖堂', level: 1 });
  const ends = ROADS.map((r) => ({ x: C + Math.cos(r.ang) * r.d, y: C + Math.sin(r.ang) * r.d }));
  const b = new Build(z, { biome: B_FARM, land: 'home', stages: { yard: [C, C, 700], in: [C, C + 265, 60] } }, false), c = b.c;
  c.room(C, C, 720, 0.16);
  const roads = ends.map((e) => c.path({ x: C, y: C + 90 }, e, 78, 0.05));
  ends.forEach((e, i) => { c.room(e.x, e.y, 130, 0.2); z.marks.set(`road${i}`, e); });
  c.measure();
  z.terrain.biome.fill(B_FARM);
  const plain = plainGround(z, B_FARM);
  c.paint((x, y) => plain(x, y));
  z.terrain.h.fill(0.4);
  // 西の川：北の丘から南へ。聖堂の井戸も墓地の湿りも、この川の水。
  const pts = Array.from({ length: 74 }, (_, i) => { const y = -60 + i * 58; return { x: C - 830 + Math.sin(y / 330) * 60 + Math.sin(y / 141) * 18, y, w: 23 + Math.sin(y / 210) * 4, v: 0.8 }; });
  z.rivers = [{ pts, parent: -1, mouth: true, seed: seed + 5 }];
  z.water.build(z.rivers, [], z.terrain.h, new Int32Array(z.terrain.h.length));
  const road = roads[1], i = pts.reduce((best, p, k) => { const d = Math.min(...road.map((q) => Math.hypot(q.x - p.x, q.y - p.y))); return d < best.d ? { d, k } : best; }, { d: 1e9, k: 0 }).k, p = pts[i];
  const near = road.reduce((a, q) => (Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(a.x - p.x, a.y - p.y) ? q : a));
  const bridge = { x: p.x, y: near.y, ang: Math.atan2(road[road.length - 1].y - road[0].y, road[road.length - 1].x - road[0].x), half: 46, broad: true, kind: 'stone' as const, river: 0, i };
  z.bridges.push(bridge);
  // 聖堂への荷車がすれ違った石橋。川から上がる巨体が脚を置ける幅を取る。
  bridgeCells(z, bridge, (k) => { z.ground[k] = G_BRIDGE; }, 30);
  z.wet();
  c.shut();
  for (const r of roads) c.road(r, 17, G_ROAD);
  c.patch(C, C + 70, 175, G_VILLAGE, [G_ROAD]);
  c.road([{ x: C, y: C + 60 }, { x: C, y: C + 300 }], 20, G_PAVE);

  // 聖堂と、扉の前の灯。
  b.put('chapel', 4, C, C - 40, 0);
  z.marks.set('chapel', { x: C, y: C - 40 });
  z.marks.set('lamp', { x: C, y: C + 104 });
  z.disc(C, C + 104, 9, 1);
  // 門：棺の置き場。ここで起き上がる。
  b.put('lychgate', 1, C, C + 330, 0);
  z.marks.set('gate', { x: C, y: C + 330 });
  z.marks.set('in', { x: C, y: C + 284 });
  // 門の両脇の、低く崩れた石塀と墓地。
  b.wall('stonewall', [{ x: C - 330, y: C + 336 }, { x: C - 54, y: C + 336 }], { gap: 0.42 });
  b.wall('stonewall', [{ x: C + 54, y: C + 336 }, { x: C + 330, y: C + 336 }], { gap: 0.42 });
  c.patch(C - 230, C + 215, 130, G_GRAVE); c.patch(C + 225, C + 230, 100, G_GRAVE);
  b.graves({ x: C - 235, y: C + 215 }, 5, 4, 0.04, 0.3);
  b.graves({ x: C + 230, y: C + 235 }, 4, 3, -0.05, 0.4);
  // 立てこもった者たちの寝床と荷。
  b.put('house', 1, C - 215, C - 60, 0.12, { ruin: 0.35 });
  b.put('camp', 0, C + 205, C + 28, 0.4);
  b.light(C + 209, C + 36, 150);
  b.put('stall', 0, C + 158, C + 100, -0.2);
  b.pots({ x: C + 118, y: C - 60 }, 4, 24);
  for (const [dx, dy] of [[-34, 0], [34, 0]] as const) b.relic('candles', C + dx, C + 104 + dy);
  b.relic('flowers', C + 40, C + 300); b.relic('bouquet', C - 30, C + 350);
  b.light(C, C + 104, 230, 14, [1, 0.72, 0.42], { k: 1.15 });
  b.light(C, C + 330, 110, 26, [0.75, 0.8, 0.95], { k: 0.6, fire: false });

  // 人と、触れる物。
  b.spot('rest', { x: C, y: C + 124 }, '灯の前で休む', { id: 'lamp', r: 30 });
  b.spot('gate', { x: C, y: C + 318 }, '門に触れる', { id: 'gate', r: 34 });
  b.spot('npc', { x: C + 172, y: C + 126 }, '話す', { id: 'smith', data: 'smith', r: 30 });
  b.spot('npc', { x: C - 150, y: C + 40 }, '話す', { id: 'herbalist', data: 'herbalist', r: 30 });
  b.spot('npc', { x: C + 70, y: C + 190 }, '話す', { id: 'lookout', data: 'lookout', r: 30 });
  b.spot('npc', { x: C - 96, y: C + 150 }, '話す', { id: 'priest', data: 'priest', r: 30 });
  b.spot('npc', { x: C + 236, y: C + 70 }, '話す', { id: 'ferry', data: 'ferry', r: 28, when: 'join:ferry' });
  b.spot('npc', { x: C - 262, y: C + 34 }, '話す', { id: 'miner', data: 'miner', r: 28, when: 'join:miner' });
  b.spot('npc', { x: C + 118, y: C + 170 }, '話す', { id: 'deserter', data: 'deserter', r: 28, when: 'join:deserter' });
  b.spot('npc', { x: C - 43, y: C + 197 }, '話す', { id: 'child', data: 'child', r: 28, when: 'join:child' });
  const need = ['', 'land:marsh', 'land:high'], to = GATE_ROADS, label = ['農地と古戦場へ', '沼と森へ', '高地と灰の荒野へ'];
  ends.forEach((e, k) => { z.portals.push({ id: to[k], x: e.x + Math.cos(ROADS[k].ang) * 40, y: e.y + Math.sin(ROADS[k].ang) * 40, r: 92, to: to[k], at: 'home', label: label[k], look: 'road', ...(need[k] ? { need: need[k] } : {}) }); });

  b.clear.push({ x: C, y: C, r: 640 });
  c.thicket((x, y) => (y < C - 500 || x < C - 700 ? B_FOREST : B_FARM));
  c.groves(0.5, [{ x: C, y: C + 60, r: 420 }, ...ends.map((e) => ({ ...e, r: 120 })), ...roads.flat().map((q) => ({ ...q, r: 60 }))], () => B_FARM);
  // 荷車が店の裏を抜けていた頃の道はそのまま。今通れる表の石畳を、東の街道まで延ばす。
  c.road(FORECOURT, 15, G_PAVE);
  // 東の道はシードで曲がる。街道に合流する所と、その先の道筋を残す。
  const east = roads[0].filter(q => q.x >= FORECOURT[2].x + 170);
  c.road([FORECOURT[2], east[0]], 17, G_ROAD);
  for (let i = 0; i < east.length; i += 3) z.marks.set('east' + i / 3, east[i]);
  dress(z, c, 1, 60);
  const at = z.near(C, C + 284, 6);
  z.marks.set('in', at);
  c.reach(at);
  return z;
}
