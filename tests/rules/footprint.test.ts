// モデルの上から見た形（足あと）の表が、いまのモデルと合っているか（設計書 §31「見た目とマス」）。
// モデルを作り直して食い違ったら、npm run gen:footprints で表（src/game/footprint-data.ts）を作り直す。
import { hasSourceThing } from '../../src/world/source';
import { describe, expect, test } from 'vitest';
import { MODEL_VARIANTS, type ModelName } from '../../src/art/models';
import { BUILDING_SCALE, PROP_SCALE } from '../../src/game/constants';
import { footSources, footprint } from '../../src/game/footprint';
import { FOOTPRINT_DATA, MODEL_DATA } from '../../src/game/footprint-data';
import { footprintTable, modelTable } from '../helpers/footprint';
import type { Game } from '../../src/game/game';
import type { Prop } from '../../src/game/types';
import { CELL, GRID_W } from '../../src/game/constants';
import { G_GRASS, N_BLOCK, N_FREE, N_WALL, propRot } from '../../src/world/world';
import { friendlyPassable, residentPassable } from '../../src/world/nav';
import { hasStair, stairOf } from '../../src/game/watch';
import * as Village from '../../src/game/village';
import { newGame, fieldSpot } from '../helpers/game';
import { Rng } from '../../src/core/rng';

/** 野に、物も水もない平らな所を作る（半径 r）。 */
function clearField(g: Game, r = 160): { x: number; y: number } {
  const p = fieldSpot(g, g.home, 700);
  const w = g.world;
  for (const q of w.props) if (Math.hypot(q.x - p.x, q.y - p.y) < r + 120) q.hidden = true;
  for (const s of w.sites) if (Math.hypot(s.sourceX - p.x, s.sourceY - p.y) < r + 80) { s.sourceX += 4000; s.sourceY += 0; }
  for (let gy = Math.floor((p.y - r) / CELL); gy <= Math.floor((p.y + r) / CELL); gy++)
    for (let gx = Math.floor((p.x - r) / CELL); gx <= Math.floor((p.x + r) / CELL); gx++) w.ground[gx + gy * GRID_W] = G_GRASS;
  return { x: Math.round(p.x / CELL) * CELL + 3, y: Math.round(p.y / CELL) * CELL + 5 };
}

/** マスの真ん中が、形の膝より高い所の上にあるか。 */
function overTall(key: string, x: number, y: number, rot: number, k: number): boolean {
  const f = footprint(key)!;
  const dx = (k % GRID_W) * CELL + CELL / 2 - x, dy = Math.floor(k / GRID_W) * CELL + CELL / 2 - y;
  const ca = Math.cos(rot), sa = Math.sin(rot);
  const lx = Math.floor((dx * ca + dy * sa) / f.s + f.w / 2), ly = Math.floor((-dx * sa + dy * ca) / f.s + f.d / 2);
  return lx >= 0 && ly >= 0 && lx < f.w && ly < f.d && f.bits[lx + ly * f.w] === 1;
}

describe('モデルの上から見た形', () => {
  test('表はモデルから作った形と同じ（食い違ったら npm run gen:footprints）', () => {
    const want = footprintTable();
    expect(Object.keys(FOOTPRINT_DATA).sort()).toEqual(Object.keys(want).sort());
    for (const [k, v] of Object.entries(want)) {
      expect(v, `${k} の型は同じ大きさ`).not.toBeNull();
      expect([...FOOTPRINT_DATA[k]], k).toEqual(v);
    }
    // 建物のモデルの大きさ・体・灯り（敷地・当たり・灯りの位置に使う）も、モデルから作った物と同じ。
    expect(JSON.parse(JSON.stringify(MODEL_DATA))).toEqual(modelTable());
  });

  test('表の型の数と大きさは、描く時と同じ', () => {
    for (const [key, model, variants, s] of footSources()) {
      const name = model as ModelName;
      expect(Math.max(...variants), key).toBeLessThan(MODEL_VARIANTS[name]);
      expect(s, key).toBe(key.includes(':') && name !== 'house' ? PROP_SCALE[name] ?? 1 : BUILDING_SCALE);
    }
    // 型を通して一つの形にした建物は、すべての型を重ねている。
    for (const [key, model, variants] of footSources()) if (!key.includes(':')) expect(variants.length, key).toBe(MODEL_VARIANTS[model as ModelName]);
  });

  test('形は戻せて、真ん中から端までの距離がわかる', () => {
    const f = footprint('chapel')!;
    expect(f.w).toBe(56);
    expect(f.bits.some((b) => b)).toBe(true);
    expect(f.reach).toBeGreaterThan(50);
    expect(footprint('nothing')).toBeNull();
  });
});

describe('地形の物と祭壇は、モデルの形で塞ぐ（§31「見た目とマス」）', () => {
  test('廃墟・目印・町の印・渡し場の桟橋・野営地は、真ん中が膝より高い所の上にあるマスだけを、描く向きで塞ぐ', () => {
    const g = newGame();
    const w = g.world;
    const at = clearField(g);
    const kinds: [Prop['kind'], number, number][] = [['ruin', 6, 30], ['landmark', 19, 30], ['townmark', 9, 26], ['landing', 1, 40], ['camp', 1, 10]];
    for (const [kind, n, r] of kinds)
      for (let v = 0; v < n; v++) {
        if (kind === 'landmark' && v === 2) continue; // 大橋は川の上にかかる物で、当たりがない（r = 0）
        const p: Prop = { kind, variant: v, x: at.x, y: at.y, r, amount: 0, rot: 0.6 };
        w.props.push(p);
        const i = w.props.length - 1;
        w.rebuildBaseNav();
        const rot = propRot(p, i);
        const R = Math.ceil(footprint(`${kind}:${v}`)!.reach / CELL) + 2;
        for (let gy = Math.floor(at.y / CELL) - R; gy <= Math.floor(at.y / CELL) + R; gy++)
          for (let gx = Math.floor(at.x / CELL) - R; gx <= Math.floor(at.x / CELL) + R; gx++) {
            const k = gx + gy * GRID_W;
            expect(w.baseNav[k] === N_BLOCK, `${kind}${v} (${gx},${gy})`).toBe(overTall(`${kind}:${v}`, at.x, at.y, rot, k));
          }
        w.props.pop();
      }
  });

  test('崖は、等高線をはさむ帯（壁とその上下の縁）を塞ぎ、崖の物のそばでは帯を斜めにもすり抜けられない（§17）', () => {
    const g = newGame();
    const w = g.world;
    const levels = w.terrain.cliffLevels;
    const cliffs = w.props.filter((p) => p.kind === 'cliff' && !p.hidden);
    expect(cliffs.length, '崖がある').toBeGreaterThan(20);
    let checked = 0;
    for (const p of cliffs.slice(0, 60)) {
      // 崖の物のそば（崖の高さがいっぱいの所）で、高い側の空いたマスと低い側の空いたマスが、斜めにも隣り合わない。
      const L = levels[p.level!];
      const side = new Map<number, number>();
      let blocked = 0;
      const R = 2;
      for (let gy = Math.floor(p.y / CELL) - R; gy <= Math.floor(p.y / CELL) + R; gy++)
        for (let gx = Math.floor(p.x / CELL) - R; gx <= Math.floor(p.x / CELL) + R; gx++) {
          const k = gx + gy * GRID_W;
          if (w.baseNav[k] !== N_FREE) { blocked++; continue; }
          side.set(k, Math.sign(w.terrain.hAt(gx * CELL + CELL / 2, gy * CELL + CELL / 2) - L));
        }
      expect(blocked, '塞ぐマスがある').toBeGreaterThan(3);
      for (const [k, s] of side)
        for (const d of [1, -1, GRID_W, -GRID_W, GRID_W + 1, GRID_W - 1, -GRID_W + 1, -GRID_W - 1]) {
          const o = side.get(k + d);
          expect(o === undefined || o === s, `崖 (${p.x.toFixed(0)},${p.y.toFixed(0)})`).toBe(true);
        }
      checked++;
    }
    expect(checked).toBeGreaterThan(20);
  });

  test('宿屋の跡は、建物の形いっぱいに塞ぐ（以前は真ん中の丸 r = 30 だけを塞ぎ、壁の辺りをすり抜けた）', () => {
    const g = newGame();
    const w = g.world;
    const at = clearField(g);
    w.props.push({ kind: 'landmark', variant: 10, x: at.x, y: at.y, r: 30, amount: 0, rot: 0 });
    w.rebuildBaseNav();
    Village.rebuildNav(g);
    let far = 0;
    for (let gy = Math.floor(at.y / CELL) - 16; gy <= Math.floor(at.y / CELL) + 16; gy++)
      for (let gx = Math.floor(at.x / CELL) - 16; gx <= Math.floor(at.x / CELL) + 16; gx++) {
        const k = gx + gy * GRID_W;
        const d = Math.hypot(gx * CELL + CELL / 2 - at.x, gy * CELL + CELL / 2 - at.y);
        if (d > 40 && overTall('landmark:10', at.x, at.y, 0, k)) { far++; expect(friendlyPassable(w.nav[k])).toBe(false); }
      }
    expect(far, '丸の外にも建物の形がある').toBeGreaterThan(20);
  });

  test('石切り場の奈落は、縁に囲まれた穴の底も塞ぐ（底は低くても降りられず、物も置かれない）', () => {
    const g = newGame();
    const w = g.world;
    const at = clearField(g);
    w.props.push({ kind: 'landmark', variant: 8, x: at.x, y: at.y, r: 43, amount: 0, rot: 0.6 });
    w.rebuildBaseNav();
    let floor = 0;
    for (let gy = Math.floor(at.y / CELL) - 6; gy <= Math.floor(at.y / CELL) + 6; gy++)
      for (let gx = Math.floor(at.x / CELL) - 6; gx <= Math.floor(at.x / CELL) + 6; gx++) {
        if (Math.hypot(gx * CELL + CELL / 2 - at.x, gy * CELL + CELL / 2 - at.y) > 30) continue;
        floor++;
        expect(w.baseNav[gx + gy * GRID_W], `(${gx},${gy})`).toBe(N_BLOCK);
      }
    expect(floor).toBeGreaterThan(40);
    w.props.pop();
    w.rebuildBaseNav();
  });

  test('隣り合う区画の木の幹が重なった時、一本切ると残った木のうち後に置いた木の番号に戻る', () => {
    const g = newGame(), w = g.world;
    const at = clearField(g);
    // 索引の境をまたいで、東、西、東の順に置く。区画の順に塞ぎ直すと東の木の番号が残ってしまう。
    const x = Math.round(at.x / 128) * 128, y = at.y;
    // 東と西の木が32個ごとの境にもかかるよう、手前を伐採済みの木で埋める。
    while (w.props.length % 32 !== 31) w.props.push({ kind: 'tree', variant: 0, x, y, r: 4, amount: 0 });
    for (const dx of [2, -2, 1]) w.props.push({ kind: 'tree', variant: 0, x: x + dx, y, r: 4, amount: 3 });
    const last = w.props.length - 1, k = w.cellOf(x - 2, y);
    w.rebuildBaseNav();
    Village.rebuildNav(g);
    expect(w.propCell[k]).toBe(last);
    w.props[last].amount = 0;
    w.clearProp(last);
    expect(w.propCell[k]).toBe(last - 1);
    expect(w.nav[k]).toBe(N_BLOCK);
    w.props[last - 1].amount = 0;
    w.clearProp(last - 1);
    expect(w.propCell[k]).toBe(last - 2);
  });

  test('重なって立つ木の片方を切っても、残った木の幹のマスは塞がったまま', () => {
    // マスには物の番号を一つしか持てず、以前は後から置いた木を取ると、前の木の幹にも穴が開いた。
    const g = newGame();
    const w = g.world;
    const at = clearField(g);
    w.props.push({ kind: 'tree', variant: 0, x: at.x, y: at.y, r: 4, amount: 3 });
    const a = w.props.length - 1;
    w.props.push({ kind: 'tree', variant: 0, x: at.x + 6, y: at.y, r: 4, amount: 3 });
    const b = w.props.length - 1;
    w.rebuildBaseNav();
    Village.rebuildNav(g);
    const trunk = (i: number) => {
      const p = w.props[i], out = new Set<number>();
      for (let y = p.y - p.r; y <= p.y + p.r; y += CELL / 2)
        for (let x = p.x - p.r; x <= p.x + p.r; x += CELL / 2) if (Math.hypot(x - p.x, y - p.y) <= p.r) out.add(w.cellOf(x, y));
      return out;
    };
    const shared = [...trunk(a)].filter((k) => trunk(b).has(k));
    expect(shared.length, '幹のマスが重なっている').toBeGreaterThan(0);
    w.props[b].amount = 0;
    w.clearProp(b);
    for (const k of trunk(a)) {
      expect(w.baseNav[k]).toBe(N_BLOCK);
      expect(residentPassable(w, k), '残った木はすり抜けない').toBe(false);
    }
    // 残った木を切れば、どちらのマスも開く。
    w.props[a].amount = 0;
    w.clearProp(a);
    for (const k of [...trunk(a), ...trunk(b)]) expect(residentPassable(w, k)).toBe(true);
  });

  test('木は今までどおり幹の丸だけ、岩は丸に加えて大岩の形も塞ぐ。住民も木と岩をすり抜けない', () => {
    const g = newGame();
    const w = g.world;
    const at = clearField(g);
    w.props.push({ kind: 'rock', variant: 3, x: at.x, y: at.y, r: 6, amount: 4 });
    const i = w.props.length - 1;
    w.rebuildBaseNav();
    Village.rebuildNav(g);
    const rot = propRot(w.props[i], i);
    let tall = 0;
    for (let k0 = w.cellOf(at.x - 40, at.y - 40), gy = 0; gy < 11; gy++)
      for (let gx = 0; gx < 11; gx++) {
        const k = k0 + gx + gy * GRID_W;
        if (!overTall('rock:3', at.x, at.y, rot, k)) continue;
        tall++;
        expect(w.baseNav[k]).toBe(N_BLOCK);
        expect(residentPassable(w, k), '住民もすり抜けない').toBe(false);
      }
    expect(tall).toBeGreaterThan(0);
    // 岩を採り尽くして取り除くと、形の分も通れるようになる。
    w.props[i].amount = 0;
    w.clearProp(i);
    for (let k0 = w.cellOf(at.x - 40, at.y - 40), gy = 0; gy < 11; gy++)
      for (let gx = 0; gx < 11; gx++) expect(w.baseNav[k0 + gx + gy * GRID_W]).toBe(0);
  });

  test('場所の祭壇と穢れの元は、住民も主人公もすり抜けない。調べられる距離には立てる', () => {
    const g = newGame();
    const w = g.world;
    // 祭壇は、聖堂の跡のない集落が落ちた跡にだけ立つ（世界を作った時の場所は、どれも穢れの元を持つ）。
    const at = clearField(g);
    const altar = w.addSite('ruin', '跡', at.x, at.y, 0, new Rng(1));
    expect(hasSourceThing(altar)).toBe(false);
    const k = w.cellOf(altar.sourceX, altar.sourceY);
    expect(w.baseNav[k]).toBe(N_BLOCK);
    expect(residentPassable(w, k)).toBe(false);
    let near = false;
    for (let a = 0; a < 6.3; a += 0.3) if (friendlyPassable(w.nav[w.cellOf(altar.sourceX + Math.cos(a) * 28, altar.sourceY + Math.sin(a) * 28)])) near = true;
    expect(near).toBe(true);
    // 穢れの元（町の目印）は目印の形のとおりに塞ぎ（祭壇の台は足さない）、その前に立てる所がある。
    const sources = w.sites.filter((s) => hasSourceThing(s));
    expect(sources.length).toBeGreaterThan(0);
    for (const s of sources) {
      const f = w.sourceFront(s);
      expect(friendlyPassable(w.nav[w.cellOf(f.x, f.y)])).toBe(true);
      // 町の目印・聖堂の跡はすぐ前に立てる。場所の目印は大きく中を囲む物もあるので、モデルの外に立つ（調べられることは source.test.ts）。
      if (s.source) expect(Math.hypot(f.x - s.sourceX, f.y - s.sourceY)).toBeLessThan(80);
    }
  });

  test('後から足した場所（落ちた集落の跡）の祭壇も、読み込み直す前から塞ぐ。物と重なっても住民はすり抜けない', () => {
    const g = newGame();
    const w = g.world;
    const at = clearField(g);
    w.rebuildBaseNav();
    // 祭壇の上に重なる岩（物の番号が付くマス）。
    w.props.push({ kind: 'rock', variant: 0, x: at.x, y: at.y, r: 6, amount: 4 });
    w.rebuildBaseNav();
    const s = w.addSite('ruin', '跡', at.x, at.y, 0, new Rng(1));
    const k = w.cellOf(s.sourceX, s.sourceY);
    expect(w.baseNav[k]).toBe(N_BLOCK);
    expect(residentPassable(w, k)).toBe(false);
    w.rebuildBaseNav();
    expect(residentPassable(w, k), '作り直した後も同じ').toBe(false);
  });

  test('崖に重なる岩は、崖のマスに物の番号を付けない（住民がすり抜けず、岩を取っても穴が開かない）', () => {
    const g = newGame();
    const w = g.world;
    // 世界にある崖の帯のマス（崖の形は地形の等高線から取るので、平らな所には作れない）。
    const c = w.props.find((p) => p.kind === 'cliff' && !p.hidden && w.baseNav[w.cellOf(p.x, p.y)] === N_BLOCK)!;
    const at = { x: Math.floor(c.x / CELL) * CELL + CELL / 2, y: Math.floor(c.y / CELL) * CELL + CELL / 2 };
    w.props.push({ kind: 'rock', variant: 0, x: at.x, y: at.y, r: 6, amount: 4 });
    const i = w.props.length - 1;
    w.rebuildBaseNav();
    Village.rebuildNav(g);
    const k = w.cellOf(at.x, at.y);
    expect(w.baseNav[k]).toBe(N_BLOCK);
    expect(residentPassable(w, k)).toBe(false);
    w.props[i].amount = 0;
    w.clearProp(i);
    expect(w.baseNav[k], '岩を取っても崖は残る').toBe(N_BLOCK);
  });

  test('石壁が壊れたら石段も含めて持ち主が消え、別の世界の石壁には影響しない', () => {
    const g = newGame(), other = newGame();
    const at = clearField(g);
    const wall = g.addBuilding(g.home, 'stonewall', at.x, at.y, 0.3, true, 0);
    Village.rebuildNav(g);
    const owned = () => g.world.navOwner.includes(wall.id);
    expect(owned()).toBe(true);
    Village.rebuildNav(other);
    const before = other.world.navOwner.slice();
    wall.broken = true;
    Village.rebuildNav(g);
    expect(owned()).toBe(false);
    expect(other.world.navOwner.every((id, k) => id === before[k])).toBe(true);
  });

  test('石壁の内側の石段は、膝より高い所を壁として塞ぎ、低い登り口は通れる', () => {
    const g = newGame();
    const w = g.world;
    const at = clearField(g);
    w.rebuildBaseNav();
    const b = g.addBuilding(g.home, 'stonewall', at.x, at.y, 0.3, true, 0);
    expect(hasStair(b)).toBe(true);
    Village.rebuildNav(g);
    const st = stairOf(b);
    let n = 0;
    for (let gy = Math.floor(at.y / CELL) - 8; gy <= Math.floor(at.y / CELL) + 8; gy++)
      for (let gx = Math.floor(at.x / CELL) - 8; gx <= Math.floor(at.x / CELL) + 8; gx++) {
        const k = gx + gy * GRID_W;
        if (!overTall('wallstair', st.mid.x, st.mid.y, b.rot, k)) continue;
        n++;
        expect(w.nav[k]).toBe(N_WALL);
        expect(w.navOwner[k]).toBe(b.id);
      }
    expect(n).toBeGreaterThan(2);
    expect(residentPassable(w, w.cellOf(st.foot.x, st.foot.y)), '登り口').toBe(true);
  });
});
