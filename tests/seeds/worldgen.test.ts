// 多くのシードでの約束：世界の生成の「下限と上限」（設計書 §15・§17・§18）。シード 1〜8 で、どの世界でも守られるかを見る。
import { describe, expect, test } from 'vitest';
import { World, G_WATER } from '../../src/world/world';
import { TRAITS, type TraitId } from '../../src/world/traits';
import { BIOME_NAMES, B_FARM, B_FOREST, B_SWAMP, B_HIGH, type Biome } from '../../src/world/terrain';
import { SPECIALS, type SpecialId } from '../../src/world/specials';
import { findPath, standCell, cellCenter, sameLand } from '../../src/world/nav';
import { edgeCoords, waterLimit } from '../../src/world/water';
import { RING_R, RING_RADII, AREA_K, WORLD_W, WORLD_H } from '../../src/game/constants';
import { wetGateFronts, roadsShortOfGate, roadsThroughVillages } from '../helpers/game';
import type { Site } from '../../src/game/types';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const cache = new Map<number, World>();
const world = (sd: number) => { let w = cache.get(sd); if (!w) cache.set(sd, (w = new World(sd))); return w; };
/** 川と湖の水の広さ（water.ts が上限と比べるのと同じ測り方）。 */
const waterArea = (w: World) => {
  let area = w.lakes.reduce((a, l) => a + Math.PI * l.r * l.r, 0);
  for (const r of w.rivers) for (let i = 1; i < r.pts.length; i++) { const p = r.pts[i - 1], q = r.pts[i]; area += Math.hypot(q.x - p.x, q.y - p.y) * (p.w + q.w); }
  return area;
};
const specialsOf = (w: World) => w.sites.filter((s) => s.kind === 'special');
const ruinsOf = (w: World) => w.sites.filter((s) => s.kind === 'ruin');

describe.each(SEEDS)('シード %i', (sd) => {
  test('性格は一つか二つで、ぶつからない', () => {
    const w = world(sd);
    expect(w.traits.length).toBeGreaterThanOrEqual(1);
    expect(w.traits.length).toBeLessThanOrEqual(2);
    if (w.traits.length === 2) expect(TRAITS[w.traits[0]].conflicts).not.toContain(w.traits[1]);
  });

  test('土地はどれもあり、偏りすぎない', () => {
    const shares = world(sd).terrain.shares();
    const text = shares.map((v, i) => `${BIOME_NAMES[i]}${Math.round(v * 100)}%`).join(' ');
    expect(shares.slice(0, 5).every((v) => v > 0.03), text).toBe(true);
    expect(shares[0], text).toBeLessThan(0.55);
  });

  test('廃村は 5〜7 を広さに合わせて増やした数・墓所は性格どおり・歴史の場所 2（騎士の墓と疫病の出どころ）', () => {
    const w = world(sd);
    expect(ruinsOf(w).length).toBeGreaterThanOrEqual(Math.round(5 * AREA_K));
    expect(ruinsOf(w).length).toBeLessThanOrEqual(Math.round(7 * AREA_K));
    expect(w.sites.filter((s) => s.kind === 'graveyard').length).toBe(Math.round(w.mods.graves * AREA_K));
    expect(w.sites.some((s) => s.kind === 'knightgrave')).toBe(true);
    expect(w.sites.some((s) => s.kind === 'origin')).toBe(true);
  });

  test('特別な場所は 3〜5 で同じ物なし、まれは一つまで、合う土地に置く', () => {
    const w = world(sd);
    const sp = specialsOf(w);
    expect(sp.length).toBeGreaterThanOrEqual(3);
    expect(sp.length).toBeLessThanOrEqual(5);
    expect(new Set(sp.map((s) => s.special)).size).toBe(sp.length);
    expect(sp.filter((s) => SPECIALS[s.special as keyof typeof SPECIALS].rarity === 'rare').length).toBeLessThanOrEqual(1);
    for (const s of sp) {
      const d = SPECIALS[s.special as keyof typeof SPECIALS];
      const fit = d.biomes.includes('river') ? w.waterEdge(s.x, s.y) < 20 : d.biomes.includes(w.terrain.biomeAround(s.x, s.y, s.r) as Biome);
      expect(fit, s.name).toBe(true);
    }
  });

  test('プレイヤーの集落は農地・森・高地・沼で、近くに廃村がある', () => {
    const w = world(sd);
    const b = w.starts[0].biome;
    expect([B_FARM, B_FOREST, B_HIGH, B_SWAMP], BIOME_NAMES[b]).toContain(b);
    const near = w.sites.filter((s) => Math.hypot(s.x - w.vx, s.y - w.vy) < 1000);
    expect(near.some((s) => s.kind === 'ruin')).toBe(true);
    expect(near.length).toBeGreaterThanOrEqual(3);
  });

  test('最初の三つの集落は同じ土地ばかりでない', () => {
    expect(new Set(world(sd).starts.map((s) => s.biome)).size).toBeGreaterThanOrEqual(2);
  });

  test('歴史：町は廃村 +1、プレイヤーの町が最後に落ちた、騎士 2〜4（墓 1・戦死 1〜2・行方知れず 0〜1・町と共に 0〜1、別々の町、名前も二つ名も別）', () => {
    const w = world(sd);
    const towns = w.history.towns, ks = w.history.knights;
    const ordered = towns.slice().sort((a, b) => a.order - b.order);
    const kf = (f: string) => ks.filter((k) => k.fate === f).length;
    expect(towns.length).toBe(ruinsOf(w).length + 1);
    expect(ordered[ordered.length - 1].home).toBe(true);
    expect(ks.length).toBeGreaterThanOrEqual(2);
    expect(ks.length).toBeLessThanOrEqual(4);
    expect(kf('grave')).toBe(1);
    expect(kf('battle')).toBeGreaterThanOrEqual(1);
    expect(kf('battle')).toBeLessThanOrEqual(2);
    expect(kf('missing')).toBeLessThanOrEqual(1);
    expect(kf('fell')).toBeLessThanOrEqual(1);
    expect(new Set(ks.map((k) => k.town)).size).toBe(ks.length);
    expect(new Set(ks.map((k) => k.name)).size).toBe(ks.length);
    expect(new Set(ks.map((k) => k.title)).size).toBe(ks.length);
  });

  test('町と跡の土地が同じ', () => {
    const w = world(sd);
    for (const s of ruinsOf(w)) {
      expect(w.history.towns.find((t) => t.siteId === s.id)?.biome, s.name).toBe(s.biome);
      expect(w.terrain.biomeAround(s.x, s.y, s.r), s.name).toBe(s.biome);
    }
  });

  test('特別な場所と歴史の場所は世界の端から離れている', () => {
    const EDGE = 550;
    const bad = world(sd).sites.filter((s) => (s.kind === 'special' || s.kind === 'knightgrave' || s.kind === 'origin') && (s.x < EDGE || s.y < EDGE || s.x > WORLD_W - EDGE || s.y > WORLD_H - EDGE));
    expect(bad.map((s) => s.name)).toEqual([]);
  });

  test('廃村の名前は落ちた町から', () => {
    const w = world(sd);
    for (const s of ruinsOf(w)) expect(w.history.towns.some((t) => s.name.startsWith(t.name) && t.siteId === s.id), s.name).toBe(true);
  });

  test('鉄の総量は 190〜290 を広さに合わせて増やした量', () => {
    // 鉄の最低限。
    const iron = world(sd).piles.reduce((a, p) => a + (p.iron ?? 3), 0);
    expect(iron).toBeGreaterThanOrEqual(190 * AREA_K);
    expect(iron).toBeLessThanOrEqual(290 * AREA_K);
  });

  test('川は低い所を流れる', () => {
    const w = world(sd);
    let hr = 0, nr = 0, ha = 0, na = 0;
    for (const r of w.rivers) for (const p of r.pts) if (p.y > 0 && p.y < WORLD_H) { hr += w.terrain.hAt(p.x, p.y); nr++; }
    for (let i = 0; i < w.terrain.h.length; i += 37) { ha += w.terrain.h[i]; na++; }
    expect(hr / nr).toBeLessThan(ha / na);
  });

  test('水は世界のおよそ 2〜4.5%、湖はその半分まで（太い川と大きな湖ばかりの世界にしない。§48）', () => {
    const w = world(sd);
    let water = 0;
    for (let k = 0; k < w.ground.length; k++) if (w.ground[k] === G_WATER) water++;
    const share = water / w.ground.length;
    expect(share).toBeGreaterThan(0.015);
    expect(share).toBeLessThan(0.045);
    const lake = w.lakes.reduce((a, l) => a + Math.PI * l.r * l.r, 0) / (w.ground.length * 64);
    expect(lake).toBeLessThanOrEqual(share * 0.6);
  });

  test('川はどれも、支流なら本流へ、湖へ注ぐ川なら湖の水の中へ、本流なら水の抜ける辺の低い帯へ流れ着く（§48）', () => {
    const w = world(sd);
    const o = w.outlet;
    for (const r of w.rivers) {
      const end = r.pts[r.pts.length - 1];
      if (r.parent >= 0) {
        const pa = w.rivers[r.parent];
        expect(pa.pts.some((q) => Math.hypot(q.x - end.x, q.y - end.y) < q.w + 12)).toBe(true);
        continue;
      }
      if (!r.mouth) {
        expect(w.water.lakeAt(end.x, end.y)).toBeLessThan(0);
        continue;
      }
      const { a, d } = edgeCoords(o.edge, end.x, end.y);
      expect(d).toBeLessThan(0);
      expect(a).toBeGreaterThan(o.a0 - 200);
      expect(a).toBeLessThan(o.a1 + 200);
    }
  });

  test('川沿いに歩けば、遠くないうちに橋か浅瀬がある（§48「越えられる壁」）', () => {
    const w = world(sd);
    const wide: string[] = [];
    w.rivers.forEach((r, ri) => {
      const at = [...w.bridges.filter((b) => b.river === ri).map((b) => b.i), ...w.fords.filter((f) => f.river === ri).map((f) => f.i)].sort((a, b) => a - b);
      // 源のそばは回り込める。湖の中と世界の外は数えない。
      let last = 0;
      for (const i of [...at, r.pts.length - 1]) {
        let len = 0;
        for (let j = last + 1; j <= i; j++) len += Math.hypot(r.pts[j].x - r.pts[j - 1].x, r.pts[j].y - r.pts[j - 1].y);
        if (len > 2000) wide.push(`${ri}:${last}-${i}:${Math.round(len)}`);
        last = i;
      }
    });
    expect(wide).toEqual([]);
  });

  test('すべての場所と集落へ歩いて行ける（崖で閉じ込めていない）', () => {
    // 場所は穢れの元・祭壇の前の立てる所を目指す（石切り場の奈落のように、目印のモデルが囲む穴の底は誰も入れない）。
    // 調べるマスの数に上限を置かない（道がなければ、陸を調べ尽くして終わる）。行き先が小さな物の陰にあると、
    // 開けた広い世界では同じ長さの道筋がほぼ無数にあり、それを調べ尽くすまで着かないので、数十万マスでは行けないと出ることがある。
    const w = world(sd);
    const unreachable: string[] = [];
    for (const t of [...w.sites, ...w.starts.slice(1)]) {
      const to = 'sourceX' in t ? w.sourceFront(t as Site) : { x: t.x, y: t.y + 30 };
      const p = findPath(w, w.vx, w.vy + 30, to.x, to.y, -1, Infinity);
      if (!p) unreachable.push('name' in t ? (t as Site).name : '集落');
    }
    expect(unreachable).toEqual([]);
  });

  test('増水して浅瀬が渡れない時も、すべての場所と集落へ橋を通って歩いて行ける（§19・§48）', () => {
    const w = world(sd);
    w.setRiverMode('flood');
    try {
      const unreachable: string[] = [];
      for (const t of [...w.sites, ...w.starts.slice(1)]) {
        const to = 'sourceX' in t ? w.sourceFront(t as Site) : { x: t.x, y: t.y + 30 };
      const p = findPath(w, w.vx, w.vy + 30, to.x, to.y, -1, Infinity);
        if (!p) unreachable.push('name' in t ? (t as Site).name : '集落');
      }
      expect(unreachable).toEqual([]);
    } finally {
      w.setRiverMode('normal');
    }
  });

  test('集落の門の前は水に掛からず、門から出る道は陸から始まる（§48「門の前」）', () => {
    expect(wetGateFronts(world(sd))).toEqual([]);
  });

  test('道は集落の一番内側の門まで届く（§48「門と道」）', () => {
    expect(roadsShortOfGate(world(sd))).toEqual([]);
  });

  test('道は集落の輪の内を門の線からしか通らない（§48「門と道」）', () => {
    expect(roadsThroughVillages(world(sd))).toEqual([]);
  });

  test('道の上に木が生えていない（幹は誰もすり抜けないので、道を塞ぐ。§31「見た目とマス」）', () => {
    const w = world(sd);
    const roads = (w as unknown as { roads: { x: number; y: number }[][] }).roads;
    const on = new Set<number>();
    for (const rd of roads)
      for (let i = 0; i + 1 < rd.length; i++) {
        const a = rd[i], b = rd[i + 1], n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4);
        for (let j = 0; j <= n; j++) {
          const k = w.cellOf(a.x + ((b.x - a.x) * j) / n, a.y + ((b.y - a.y) * j) / n);
          const p = w.propCell[k] >= 0 ? w.props[w.propCell[k]] : null;
          if (p && p.kind === 'tree') on.add(w.propCell[k]);
        }
      }
    expect([...on].map((i) => `${w.props[i].x | 0},${w.props[i].y | 0}`)).toEqual([]);
  });

  test('最初の集落のまわりの木と岩は、そばに立てて、集落から歩いて行ける', () => {
    const w = world(sd);
    for (const st of w.starts) {
      let ok = 0, bad = 0;
      for (const p of w.props) {
        if ((p.kind !== 'tree' && p.kind !== 'rock') || p.hidden || Math.abs(p.x - st.x) > 460 || Math.abs(p.y - st.y) > 460) continue;
        const k = standCell(w, p.x, p.y);
        const c = k >= 0 ? cellCenter(k) : null;
        if (c && Math.hypot(c.x - p.x, c.y - p.y) <= p.r + 16 && sameLand(w, c.x, c.y, st.x, st.y + RING_R + 20)) ok++;
        else bad++;
      }
      expect(ok).toBeGreaterThan(20);
      expect(bad / (ok + bad)).toBeLessThan(0.05);
    }
  });

  test('川の注がない湖はない（§48「湖」）', () => {
    const w = world(sd);
    const fed = w.lakes.map(() => false);
    for (const r of w.rivers) for (const p of r.pts) { const li = w.water.lake[w.cellOf(p.x, p.y)]; if (li >= 0) fed[li] = true; }
    expect(fed).toEqual(w.lakes.map(() => true));
  });

  test('川と湖の水の広さは上限に収まり、上限の半分より少なくはない（§48「水の量に上限を置く」）', () => {
    const w = world(sd);
    const area = waterArea(w), limit = waterLimit(w.mods.wet);
    expect(area).toBeLessThanOrEqual(limit);
    expect(area).toBeGreaterThan(limit * 0.5);
  });

  test('川は交わらず、合流の口のほかで岸が重ならない（§48「源と合流」）', () => {
    const R = world(sd).rivers;
    const arc = R.map((r) => { const s = [0]; for (let i = 1; i < r.pts.length; i++) s.push(s[i - 1] + Math.hypot(r.pts[i].x - r.pts[i - 1].x, r.pts[i].y - r.pts[i - 1].y)); return s; });
    const len = (i: number) => arc[i][arc[i].length - 1];
    type Pt = { x: number; y: number };
    const crosses = (a: Pt, b: Pt, c: Pt, d: Pt) => {
      const d1 = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x), d2 = (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x);
      const d3 = (d.x - c.x) * (a.y - c.y) - (d.y - c.y) * (a.x - c.x), d4 = (d.x - c.x) * (b.y - c.y) - (d.y - c.y) * (b.x - c.x);
      return d1 * d2 < 0 && d3 * d4 < 0;
    };
    const bad: string[] = [];
    R.forEach((r, i) => R.forEach((q, j) => {
      if (j < i) return;
      // 合流の口のそば（流れ込む川の終わりと、同じ川へ並んで流れ込む二本の終わり）は、岸が触れて当たり前。
      const atMouth = (a: number, b: number, need: number) =>
        (r.parent === j && len(i) - arc[i][a] < 2.5 * need + 40) || (q.parent === i && len(j) - arc[j][b] < 2.5 * need + 40) ||
        (i !== j && r.parent === q.parent && r.parent >= 0 && len(i) - arc[i][a] < 3 * need + 60 && len(j) - arc[j][b] < 3 * need + 60);
      for (let a = 0; a < r.pts.length - 1; a++)
        for (let b = i === j ? a + 2 : 0; b < q.pts.length - 1; b++) {
          const p = r.pts[a], o = q.pts[b], need = p.w + o.w + 4;
          if (Math.abs(p.x - o.x) > need + 30 || Math.abs(p.y - o.y) > need + 30) continue;
          if (atMouth(a, b, need)) continue;
          const touch = Math.hypot(p.x - o.x, p.y - o.y) < need && (i !== j || Math.abs(arc[i][a] - arc[i][b]) > Math.PI * need);
          if (touch || crosses(p, r.pts[a + 1], o, q.pts[b + 1])) { bad.push(`川${i}と川${j}（${Math.round(p.x)}, ${Math.round(p.y)}）`); return; }
        }
    }));
    expect(bad).toEqual([]);
  });
});

describe.each(SEEDS)('シード %i：生業に合う地形（設計書 §55）', (sd) => {
  test('水辺・崖に寄せた集落は、その側が北か南（門は東西で岸・崖に沿う）で、真ん中は乾き、崖は輪の外の背の側に立つ', () => {
    const w = world(sd);
    for (const st of w.starts.filter((o) => o.edge)) {
      const where = `${st.edge} ${st.x | 0},${st.y | 0}`;
      expect(Math.abs(Math.cos(st.edgeA!)), where).toBeLessThanOrEqual(Math.sin((40 * Math.PI) / 180) + 1e-9);
      // 集落を開く時に決まった所に建つ物の届く所には、水が来ない。
      expect(w.waterEdge(st.x, st.y), where).toBeGreaterThanOrEqual(RING_RADII[0] - 30);
      if (st.edge !== 'cliff') continue;
      const cliffs = w.props.filter((p) => p.kind === 'cliff' && Math.hypot(p.x - st.x, p.y - st.y) < RING_R + 240);
      // 崖は始まりの柵の輪の外にだけ立つ。
      for (const c of cliffs) expect(Math.hypot(c.x - st.x, c.y - st.y), where).toBeGreaterThan(st.edgeR! - 10 - 1e-6);
    }
    expect(wetGateFronts(w)).toEqual([]);
  });
});

describe('並べた世界', () => {
  test('畑の村と高床の村の多くは水辺に、石切りの里のいくつかは崖を背に置かれる（設計書 §55）', () => {
    let wet = 0, wetAll = 0, cliff = 0;
    for (const sd of SEEDS) for (const st of world(sd).starts) {
      if (st.holy) continue;
      if (st.biome === B_FARM || st.biome === B_SWAMP) { wetAll++; if (st.edge === 'water') wet++; }
      if (st.edge === 'cliff') cliff++;
    }
    expect(wet / wetAll).toBeGreaterThan(0.6);
    expect(cliff).toBeGreaterThan(0);
  });

  test('性格はいろいろ出る', () => {
    const count = new Map<TraitId, number>();
    for (const sd of SEEDS) for (const t of world(sd).traits) count.set(t, (count.get(t) ?? 0) + 1);
    expect(count.size).toBeGreaterThanOrEqual(4);
  });

  test('特別な場所はいろいろ出る', () => {
    const seen = new Set<SpecialId>();
    for (const sd of SEEDS) for (const s of specialsOf(world(sd))) seen.add(s.special!);
    expect(seen.size).toBeGreaterThanOrEqual(6);
  });

  test('並べた世界はどれも組み合わせが違う', () => {
    const sigs = new Set(SEEDS.map((sd) => { const w = world(sd); return `${w.traits.join()}|${specialsOf(w).map((s) => s.special).sort().join()}|${w.starts.map((s) => s.biome).join()}`; }));
    expect(sigs.size).toBe(SEEDS.length);
  });
});

describe('水の量の上限', () => {
  // 量を比べる間の形（ほかの川を避けない）と、出来上がりの形とでは、湖へ注ぐ細い流れの付き方が変わることがある。
  // 27・54 は、出来上がりの形で上限を超えた世界。
  test.each([27, 54])('シード %i：出来上がった川と湖も上限に収まる', (sd) => {
    const w = world(sd);
    expect(waterArea(w)).toBeLessThanOrEqual(waterLimit(w.mods.wet));
  });
});
