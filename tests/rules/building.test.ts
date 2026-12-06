// 建物の体（当たり）：模型の壁と軒だけを塞ぎ、敷地の余白や膝より低い小物は通れる。
// 歩く人は壁の際まで寄れ、触る・叩く距離も壁から測る。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Building, BuildingType } from '../../src/game/types';
import { buildModel, MODEL_VARIANTS } from '../../src/art/models';
import { BUILD_DEFS, BODY_VOX, BODY_MIN_Z, bodyRect, bodyDist, isWall, bodyFootKey } from '../../src/game/buildings';
import { footprint, eachFootCell } from '../../src/game/footprint';
import { CELL, GRID_W } from '../../src/game/constants';
import { N_FREE, N_BUILDING, friendlyPassable } from '../../src/world/nav';
import * as Village from '../../src/game/village';
import { moveFriendly } from '../../src/game/body';
import { newGame, fieldSpot, place, fencedOf, noRaids, toDusk } from '../helpers/game';
import * as Residents from '../../src/game/residents';

/** 野に平らな空き地を作り、そこに完成した建物を一つ建てる。 */
function buildIn(g: Game, type: BuildingType, variant = 0, rot = 0): Building {
  const p = fieldSpot(g, g.home);
  const x = Math.round(p.x / CELL) * CELL + 3, y = Math.round(p.y / CELL) * CELL + 5; // マス目からずらして置く
  const w = g.world;
  for (let gy = Math.floor((y - 120) / CELL); gy <= Math.floor((y + 120) / CELL); gy++)
    for (let gx = Math.floor((x - 120) / CELL); gx <= Math.floor((x + 120) / CELL); gx++) w.baseNav[gx + gy * GRID_W] = N_FREE;
  const b = g.addBuilding(g.home, type, x, y, rot, true);
  b.variant = variant;
  Village.rebuildNav(g);
  return b;
}

const cellCenter = (gx: number, gy: number) => ({ x: gx * CELL + CELL / 2, y: gy * CELL + CELL / 2 });

describe('置き場所探し', () => {
  test('置き場所の見つからなかった計画は、その日は探し直さない。自分の集落の建物が変わった時と、日が変わった時は探し直す', () => {
    const g = newGame();
    const s = g.home;
    const other = g.settlements.find((o) => o.id !== s.id && !o.fallen)!;
    for (const b of g.bOf(s)) { if (b.progress < 1) g.removeBuilding(b); else { b.hp = b.maxHp; b.broken = false; } }
    s.priority = null;
    s.stock.wood = s.stock.stone = s.stock.food = 9999;
    // 地面をすべて塞ぎ、置き場所探しが必ず失敗するようにする。探したかは、地面を読んだ回数で見る。
    const w = g.world;
    const base = w.baseNav;
    base.fill(N_BUILDING);
    let reads = 0;
    Object.defineProperty(w, 'baseNav', { get: () => { reads++; return base; }, configurable: true });
    const choose = () => {
      s.cramped = false;
      // 置き場所の要らない計画（柵の区画など）は建ったことにして、置き場所の要る計画だけが残るまで選ぶ。
      for (let n = 0; n < 60; n++) { const b = Village.chooseConstruction(g, s); if (!b) return; b.progress = 1; }
      throw new Error('選び終わらない');
    };
    choose();
    expect(g.planFail.size).toBeGreaterThan(0);
    // ほかの集落に建物が建っても、探し直さない。
    g.addBuilding(other, 'brazier', other.x + 40, other.y + 40, 0, true);
    Village.rebuildNav(g);
    reads = 0;
    choose();
    expect(reads, 'ほかの集落の建物では探し直さない').toBe(0);
    // 自分の集落に建物が建てば、探し直す。
    g.addBuilding(s, 'brazier', s.x + 40, s.y + 40, 0, true);
    Village.rebuildNav(g);
    reads = 0;
    choose();
    expect(reads, '自分の集落の建物が変われば探し直す').toBeGreaterThan(0);
    // 日が変われば探し直し、前の日の覚えは捨てる。
    reads = 0;
    choose();
    expect(reads).toBe(0);
    g.clock.day++;
    choose();
    expect(reads).toBeGreaterThan(0);
    expect([...g.planFail.values()].every((d) => d === g.clock.day)).toBe(true);
  });
});

describe('建物の体', () => {
  test('体の表は模型の高さ 4 段より上の外枠と合っている（家は型ごと、ほかは型を通して一つ）', () => {
    for (const [type, def] of Object.entries(BUILD_DEFS)) {
      if (def.walkable || isWall(type as BuildingType)) continue;
      const rows = BODY_VOX[def.model];
      expect(rows, `${def.name}の体がある`).toBeDefined();
      const n = MODEL_VARIANTS[def.model];
      const boxes: number[][] = [];
      for (let v = 0; v < n; v++) {
        const m = buildModel(def.model, v);
        let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
        for (let z = BODY_MIN_Z; z < m.h; z++)
          for (let yy = 0; yy < m.d; yy++)
            for (let xx = 0; xx < m.w; xx++)
              if (m.get(xx, yy, z)) { x0 = Math.min(x0, xx); y0 = Math.min(y0, yy); x1 = Math.max(x1, xx + 1); y1 = Math.max(y1, yy + 1); }
        boxes.push([m.w, m.d, x0, y0, x1, y1]);
      }
      if (rows!.length > 1) expect(rows!.map((r) => [...r]), def.name).toEqual(boxes);
      else {
        const u = boxes.reduce((a, b) => [a[0], a[1], Math.min(a[2], b[2]), Math.min(a[3], b[3]), Math.max(a[4], b[4]), Math.max(a[5], b[5])]);
        expect([...rows![0]], def.name).toEqual(u);
      }
    }
  });

  test('家・聖堂・見張り台は、真ん中が模型の膝より高い所の上にある升目だけを、向きに合わせて塞ぐ', () => {
    const g = newGame();
    const w = g.world;
    const cases: [BuildingType, number, number][] = [];
    for (let v = 0; v < MODEL_VARIANTS.house; v++) cases.push(['house', v, 0]);
    cases.push(['chapel', 0, 0], ['storehouse', 0, 0], ['watchtower', 0, 0], ['watchtower', 0, 0.7], ['watchtower', 0, -1.31]);
    for (const [type, v, rot] of cases) {
      const b = buildIn(g, type, v, rot);
      const f = footprint(bodyFootKey(b))!;
      const ca = Math.cos(rot), sa = Math.sin(rot);
      let blocked = 0, freeInLot = 0;
      const R = Math.ceil(f.reach / CELL) + 2;
      for (let gy = Math.floor(b.y / CELL) - R; gy <= Math.floor(b.y / CELL) + R; gy++)
        for (let gx = Math.floor(b.x / CELL) - R; gx <= Math.floor(b.x / CELL) + R; gx++) {
          const c = cellCenter(gx, gy);
          const dx = c.x - b.x, dy = c.y - b.y;
          const lx = Math.floor((dx * ca + dy * sa) / f.s + f.w / 2), ly = Math.floor((-dx * sa + dy * ca) / f.s + f.d / 2);
          const tall = lx >= 0 && ly >= 0 && lx < f.w && ly < f.d && f.bits[lx + ly * f.w] === 1;
          const k = gx + gy * GRID_W;
          expect(w.nav[k] === N_BUILDING && w.navOwner[k] === b.id, `${type}${v} 向き${rot} (${gx},${gy})`).toBe(tall);
          if (tall) blocked++;
          else if (Math.abs(dx) < b.w / 2 && Math.abs(dy) < b.d / 2) freeInLot++;
        }
      expect(blocked, `${type}${v}は塞ぐ`).toBeGreaterThan(0);
      if (type === 'house') expect(freeInLot, `型${v}は敷地の中に通れる余白がある`).toBeGreaterThan(0);
      g.removeBuilding(b);
    }
  });

  test('聖堂の後陣の脇の隅（外枠の内だが、絵は空いている所）は通れる', () => {
    const g = newGame();
    const b = buildIn(g, 'chapel');
    const r = bodyRect(b);
    // 外枠の右上の隅（後陣の北の脇）。
    const k = g.world.cellOf(r.x1 - 6, r.y0 + 5);
    expect(friendlyPassable(g.world.nav[k])).toBe(true);
    // 真ん中は塞がる。
    expect(g.world.nav[g.world.cellOf(b.x, b.y)]).toBe(N_BUILDING);
  });

  test('建物が動いた・向きを変えた・形が変わった後に作り直すと、塞ぐ升目も付いてくる（前の升目を使い回さない）', () => {
    const g = newGame();
    const b = buildIn(g, 'house', 0, 0);
    const w = g.world;
    const owned = () => { const out: number[] = []; for (let k = 0; k < w.navOwner.length; k++) if (w.navOwner[k] === b.id) out.push(k); return out; };
    const expected = () => { const out: number[] = []; eachFootCell(footprint(bodyFootKey(b))!, b.x, b.y, b.rot, (k) => { out.push(k); }); return [...new Set(out)].sort((a, c) => a - c); };
    expect(owned()).toEqual(expected());
    const before = owned();
    b.x += CELL * 4;
    Village.rebuildNav(g);
    expect(owned()).toEqual(expected());
    for (const k of before.filter((k) => !owned().includes(k))) expect(w.nav[k]).toBe(N_FREE);
    b.rot = Math.PI / 2;
    Village.rebuildNav(g);
    expect(owned()).toEqual(expected());
    b.variant = MODEL_VARIANTS.house - 1;
    expect(bodyFootKey(b)).not.toBe('house:0');
    Village.rebuildNav(g);
    expect(owned()).toEqual(expected());
  });

  test('小さな体（灰の碑）でも一マスは塞ぐ', () => {
    const g = newGame();
    const b = buildIn(g, 'ashstele');
    expect(g.world.navOwner.some((o) => o === b.id)).toBe(true);
  });

  test('南から家へ歩くと、体の縁から一マスより近くまで寄れる', () => {
    const g = newGame();
    const b = buildIn(g, 'house', 0);
    const r = bodyRect(b);
    place(g, b.x, r.y1 + 40);
    for (let i = 0; i < 200; i++) moveFriendly(g, g.body, 0, -1);
    expect(g.body.y).toBeGreaterThanOrEqual(r.y1 - CELL / 2);
    expect(g.body.y - r.y1, '壁の手前に見えない帯がない').toBeLessThan(CELL);
    // 前のように敷地の縁で止まらない。
    expect(g.body.y).toBeLessThan(b.y + b.d / 2);
  });

  test('触る・叩く距離は体の縁から測り、戸口は体の南の外の通れる所にある', () => {
    const g = newGame();
    const b = buildIn(g, 'house', 0);
    const r = bodyRect(b);
    expect(bodyDist(b, b.x, r.y1 + 5)).toBeCloseTo(5);
    expect(bodyDist(b, b.x, b.y)).toBe(0);
    const fresh = g.addBuilding(g.home, 'house', b.x, b.y, 0, true);
    expect(fresh.doorY).toBeCloseTo(bodyRect(fresh).y1 + 6);
    g.removeBuilding(fresh);
    Village.rebuildNav(g);
    b.doorY = r.y1 + 6;
    expect(friendlyPassable(g.world.nav[g.world.cellOf(b.doorX, b.doorY)])).toBe(true);
  });
});

describe('置き場所探しの足もと', () => {
  test('速く答える足もとの確かめ（groundCheck）は、一つずつ調べる確かめ（blockedGround）と同じ答えを出す（世界の端・はみ出す問いも）', () => {
    const g = newGame();
    const s = g.home;
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    // 集落のまわりの実際の地面（川・木・岩を含む）と、世界の左上の隅（升目の外へはみ出す所）。
    const boxes = [
      { x0: s.x - 700, y0: s.y - 700, x1: s.x + 700, y1: s.y + 700 },
      { x0: -60, y0: -60, x1: 300, y1: 300 },
    ];
    let yes = 0, no = 0;
    for (const b of boxes) {
      const check = Village.groundCheck(g, b.x0, b.y0, b.x1, b.y1);
      for (let i = 0; i < 4000; i++) {
        const bw = 4 + rnd() * 90, bd = 4 + rnd() * 70;
        // 範囲より少し外まで問う（はみ出す問いは一つずつ調べる方に任せる）。
        const x = b.x0 - 40 + rnd() * (b.x1 - b.x0 + 80), y = b.y0 - 40 + rnd() * (b.y1 - b.y0 + 80);
        const want = Village.blockedGround(g, x, y, bw, bd);
        expect(check(x, y, bw, bd), `(${x}, ${y}) ${bw}×${bd}`).toBe(want);
        if (want) yes++;
        else no++;
      }
    }
    expect(yes).toBeGreaterThan(200);
    expect(no).toBeGreaterThan(200);
  });
});

describe('篝火（§6・§36）', () => {
  test('死霊に人を奪われた集落は、家々の間に篝火を足す', () => {
    const g = newGame();
    const s = fencedOf(g);
    s.stock.wood = 400; s.stock.stone = 400; s.stock.food = 400;
    const before = g.bOf(s).filter((b) => b.amongHouses).length;
    expect(before).toBe(0);
    s.wraithDead = 1;
    let fire = null as ReturnType<typeof Village.chooseConstruction>;
    for (let i = 0; i < 40 && !fire; i++) {
      const b = Village.chooseConstruction(g, s);
      if (!b) break;
      if (b.amongHouses) fire = b; else { b.progress = 1; b.hp = b.maxHp; b.broken = false; }
    }
    expect(fire?.type).toBe('brazier');
    // 柵の際ではなく、家のそば。
    const near = Math.min(...g.bOf(s).filter((b) => b.type === 'house').map((b) => Math.hypot(b.x - fire!.x, b.y - fire!.y)));
    expect(near).toBeLessThan(80);
  });

  test('篝火は日暮れに木材を燃やして灯る。足りなければ、家々の間の篝火から灯らない', () => {
    const g = newGame();
    const s = fencedOf(g);
    const ring = g.bOf(s).filter((b) => b.type === 'brazier' && b.progress >= 1);
    expect(ring.length).toBeGreaterThan(0);
    const p = Village.findSpot(g, s, 'brazier', true)!;
    const extra = g.addBuilding(s, 'brazier', p.x, p.y, 0, true);
    extra.amongHouses = true;
    // 木材が足りれば、すべて灯り、一つにつき木材を燃やす。
    s.stock.wood = 100;
    Village.onDusk(g);
    expect([...ring, extra].every((b) => !b.unlit)).toBe(true);
    expect(s.stock.wood).toBe(100 - (ring.length + 1) * Village.BRAZIER_FUEL);
    // 柵の際の分しかなければ、家々の間の篝火は灯らない。
    s.stock.wood = ring.length * Village.BRAZIER_FUEL;
    s.fireDay = undefined; // 次の日の夕暮れとして
    Village.onDusk(g);
    expect(ring.every((b) => !b.unlit)).toBe(true);
    expect(extra.unlit).toBe(true);
  });

  test('夜に建った篝火は、その時に薪をくべて灯る', () => {
    const g = newGame();
    noRaids(g);
    toDusk(g);
    const s = g.home;
    const p = Village.findSpot(g, s, 'brazier')!;
    const b = g.addBuilding(s, 'brazier', p.x, p.y, 0, false);
    b.progress = 1;
    s.stock.wood = 10;
    Residents.completed(g, b, null);
    expect(b.unlit).toBe(false);
    expect(s.stock.wood).toBe(10 - Village.BRAZIER_FUEL);
  });
});
