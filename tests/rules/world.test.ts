// 区画の作り：どの場所も、入口から出入口・仕掛け・櫃・敵の群れまで歩いて行ける。奥の門は仕掛けを解くまで閉じている。
import { describe, expect, test } from 'vitest';
import { WORLD, LANDS, buildZone, noteSite } from '../../src/game/places';
import { eachFootCell, footprint } from '../../src/game/footprint';
import { BRAZIER_FIRE_Z, BUILDING_SCALE, GRID_W, CELL, MILL_WHEEL } from '../../src/game/constants';
import { Flow } from '../../src/game/flow';
import { FREE, SHUT, SOLID, propScale, type Zone } from '../../src/world/zone';
import { Game } from '../../src/game/game';
import { makeLapse } from '../../src/lapse';
import { FOES } from '../../src/game/foes';
import { testimony } from '../../src/world/land/testimony';
import { regionOf } from '../../src/game/rewards';
import { TRACES } from '../../src/game/heirlooms';
import { BOSSES } from '../../src/game/deep-bosses';
import { MODEL_VARIANTS, type ModelName } from '../../src/art/models';
import { NOTES, PEOPLE, KEEPS, noteText } from '../../src/game/story';

const f = new Flow(false, 60000);
const walk = (z: Zone): ((x: number, y: number, r?: number) => boolean) => { const m = z.mark('in'); f.begin(z, m.x, m.y); f.step(z, 1e9); return (x, y, r = 46) => { const p = z.near(x, y, 4, r); return f.dist(p.x, p.y) < 65535; }; };

describe.each(Object.keys(WORLD))('%s', (id) => {
  test.each([1, 2, 3, 4, 5, 6, 7, 8])('シード %i：すべてへ歩いて行ける', (seed) => {
    const z = buildZone(id, seed), bad: string[] = [], boss = [...z.packs].reverse().find((p) => p.boss) ?? z.packs.at(-1);
    if (z.marks.has('bossgate')) { const ok = walk(z); if (ok(boss!.x, boss!.y)) bad.push('奥の門が閉じていない'); z.open('bossgate'); for (let k = 0; k < z.nav.length; k++) if (z.nav[k] === SHUT) z.nav[k] = FREE; z.navStamp++; }
    const ok = walk(z);
    for (const s of z.spots) if (!ok(s.x, s.y, s.r + 14)) bad.push(`${s.kind} ${s.id}`);
    expect(z.portals.map(p => p.to).sort()).toEqual([...WORLD[id].roads].sort());
    for (const p of z.portals) if (!ok(p.x, p.y)) bad.push(`道 ${p.to}`);
    for (const p of z.packs) if (!ok(p.x, p.y)) bad.push(`群れ ${p.foes}`);
    for (const [k, p] of z.marks) if (!ok(p.x, p.y, 60)) bad.push(`印 ${k}`);
    expect(bad).toEqual([]);
  });
  test('置いた物・敵・人・文は、どれも実在する', () => {
    const z = buildZone(id, 1), bad = new Set<string>();
    for (const p of [...z.props, ...z.decor, ...z.pots]) if (p.kind !== 'cliff' && !(p.variant < (MODEL_VARIANTS[p.kind as ModelName] ?? 0))) bad.add(`${p.kind}:${p.variant}`);
    for (const p of z.packs) for (const k of p.foes) if (!(p.boss ? BOSSES[k] : FOES[k])) bad.add(k);
    for (const s of z.spots) { if (s.kind === 'note' && !NOTES[s.data!]) bad.add(s.data!); if (s.kind === 'npc' && !PEOPLE[s.data!]) bad.add(s.data!); if (s.kind === 'keep' && !KEEPS[s.data!]) bad.add(s.data!); }
    for (const s of z.spots) if (s.kind === 'note') {
      const site = noteSite(s.data!);
      const { look, label } = testimony(s.data!);
      expect(s.label).toBe(label);
      expect(s.look?.slice(0, 2)).toEqual(look.slice(0, 2));
      if (site !== z.id) bad.add('手記の地名 ' + s.data);
      const land = LANDS.some(l => l.id === id) ? id : WORLD[id].land;
      if (regionOf(site) !== land) bad.add('手記の地方 ' + s.data);
    }
    for (const t of TRACES) if (t.place === id && !z.spots.some(s => s.kind === 'note' && s.data === t.note)) bad.add(t.note);
    for (const p of z.portals) if (!WORLD[p.to] && !['marsh', 'high'].includes(p.to)) bad.add(`道 ${p.to}`);
    expect([...bad]).toEqual([]);
  });
  test('同じシードなら同じ区画になり、違うシードなら変わる', () => {
    const key = (s: number): string => { const z = buildZone(id, s); return JSON.stringify([z.props.slice(0, 400), z.packs]); };
    expect(key(5)).toBe(key(5)); expect(key(5)).not.toBe(key(6));
  });
});

// 場所の目玉（landmark の型と数）。部屋の道は中心どうしを結ぶので、道に掛かる物をただ退けると、中心に据えた目玉から消える。
test.each([['gallows', 1, 3], ['fort', 11, 1], ['swords', 6, 1], ['abbey', 0, 1], ['inn', 10, 1], ['tree', 7, 1], ['chapel', 4, 1], ['quarry', 8, 1], ['valley', 3, 4], ['tower', 9, 1], ['manor', 5, 1]] as const)('%s の目玉の建物は、どのシードでも残る', (id, v, n) => {
  for (const seed of [1, 2, 3, 4, 5, 6]) expect(buildZone(id, seed).props.filter((p) => p.kind === 'landmark' && p.variant === v).length, `シード ${seed}`).toBe(n);
});

test.each([1, 42, 123456])('農地 %i の車輪は軸受けと同じ位置にあり、羽根を歩き抜けたり射抜いたりできない', seed => {
  const z = buildZone('field', seed), mill = z.props.find(p => p.kind === 'townmark' && p.variant === 0)!;
  const wheel = z.props.find(p => p.kind === 'millwheel')!, f = footprint('millwheel:0')!;
  expect(propScale('millwheel')).toBe(f.s);
  expect(f.height).toBe(44);
  expect(wheel.x - mill.x).toBeCloseTo((MILL_WHEEL.x + 0.5 - MILL_WHEEL.w / 2) * BUILDING_SCALE);
  expect(wheel.y - mill.y).toBeCloseTo((MILL_WHEEL.y + 0.5 - MILL_WHEEL.d / 2) * BUILDING_SCALE);
  const n = eachFootCell(f, wheel.x, wheel.y, wheel.rot ?? 0, k => {
    const x = (k % GRID_W + 0.5) * CELL, y = (Math.floor(k / GRID_W) + 0.5) * CELL;
    expect(z.free(x, y)).toBe(false);
    expect(z.blocksShot(x, y)).toBe(true);
  });
  expect(n).toBeGreaterThan(1);
});

test('塚の石の入口と騎士の墓は、道に橋が掛かるシードでも残る', () => {
  // 橋の両脇は水で、何を退けても道は広がらない。その道に掛かっただけの建物まで退けない。
  for (const seed of [5, 7, 9, 26]) { const z = buildZone('field', seed), gate = z.portals.find((p) => p.to === 'barrows')!; expect(z.props.some((p) => p.kind === 'landmark' && p.variant === 2), `墓 ${seed}`).toBe(true); expect(z.props.some((p) => p.kind === 'cryptgate' && Math.hypot(p.x - gate.x, p.y - gate.y) < 60), `入口 ${seed}`).toBe(true); }
});

test('退けた篝火の灯は残らない', () => {
  // 火鉢の炎の高さは土地の型で違う。灯だけが残れば、その高さの火の近くに物がない。
  const fires = new Set<number>(BRAZIER_FIRE_Z);
  for (const [id, seed] of [['oldmine', 1], ['city', 3], ['watchpost', 2]] as const) { const z = buildZone(id, seed); for (const l of z.lights) if (l.fire && fires.has(l.z)) expect(z.props.some((p) => Math.hypot(p.x - l.x, p.y - l.y) < 40), `${id} ${l.x},${l.y}`).toBe(true); }
});

test('タイムラプスに置く物は、どの時も実在する姿になる', () => {
  // 描く側は番号を姿の数で割った余りで引くので、姿を減らすと、秋に実るはずの畑が芽に戻るような誤りが黙って起きる。
  const real = new Game({ seed: 1 }), fx = new Proxy({}, { get: () => () => {} }) as never, bad = new Set<string>();
  for (const kind of ['fall', 'rider', 'lampkeeper', 'manor', 'sleep', 'keep'] as const) { const at = LANDS.find((q) => q.lord === kind)?.at; if (at) real.enter(at); const l = makeLapse(kind, real), z = l.g.zone; for (let t = 0; t <= 1; t += 0.02) { l.step(t, l.secs * 0.02, fx); for (const p of [...z.props, ...z.decor]) if (p.kind !== 'cliff' && !(p.variant < (MODEL_VARIANTS[p.kind as ModelName] ?? 0))) bad.add(`${kind} ${p.kind}:${p.variant}`); } }
  expect([...bad]).toEqual([]);
});

// 幅が一マスの隙間は、体が真ん中に揃わないと通れない。敵も主人公の仲間も自動プレイも通れると数えるので、押し続ければ抜けられないと、目の前で止まる。
test('一マスの隙間は、進む向きへ押し続ければ抜けられる', () => {
  const g = new Game({ seed: 1 }), h = g.hero; g.enter('fort'); g.foes = [];
  const z = g.zone, x0 = 2080, y0 = 3400;
  for (let j = -6; j <= 6; j++) for (let i = -12; i <= 12; i++) z.nav[z.cellOf(x0 + i * 8, y0 + j * 8)] = j === 0 && i !== 0 ? SOLID : FREE;
  for (const off of [-3.4, -1, 0.7, 3.2]) { h.x = x0 + 4 + off; h.y = y0 - 20; for (let i = 0; i < 40; i++) g.heroMove(0, 1.7); expect(h.y, `ずれ ${off}`).toBeGreaterThan(y0 + 12); }
});

test('出入口は往復できる', () => {
  // すべての区画を生成して双方を照合する。照合中に84区画分の高さ・水辺・障害物の表を同時に抱えない。
  const zones = Object.fromEntries(Object.keys(WORLD).map((id) => {
    const { portals, marks } = buildZone(id, 1);
    return [id, { portals, marks }] as const;
  }));
  for (const id in zones) for (const p of zones[id].portals) { const to = zones[p.to]; expect(to.marks.has(p.at), `${id}→${p.to} の ${p.at}`).toBe(true); expect(to.portals.some((q) => q.to === id), `${p.to} から ${id} へ戻れない`).toBe(true); }
});
test('土地の主は、その土地の場所にいる', () => { for (const l of LANDS) if (WORLD[l.at]) expect(buildZone(l.at, 1).packs.some((p) => p.boss === l.lord)).toBe(true); });

test.each([42, 9377, 123456, 11])('反転した土地の道しるべを手記でも同じ方角で読める %s', seed => {
  const f = buildZone('field', seed), m = buildZone('marsh', seed);
  const cross = f.mark('cross'), fork = m.mark('fork');
  const inn = m.spots.find(p => p.data === 'marsh-fork')!.look![2];
  expect(Math.sin(inn)).toBeCloseTo(Math.sign(m.mark('toinn').y - fork.y));
  const heading = f.spots.find(p => p.data === 'field-cross')!.look![2];
  expect(Math.cos(heading)).toBeCloseTo(Math.sign(f.mark('tobridge').x - cross.x));
  const lines = (key: string) => noteText(seed, key).split('\n').slice(0, 2).map(line => line[0]);
  expect(lines('field-cross')).toEqual([f.mark('tobridge').x > cross.x ? '東' : '西', f.mark('togallows').y < cross.y ? '北' : '南']);
  expect(lines('marsh-fork')).toEqual([m.mark('toinn').y > fork.y ? '南' : '北', m.mark('wood').y < fork.y ? '北' : '南']);
});
