// 建物の体（当たり）：モデルの壁と軒だけを塞ぎ、敷地の余白や膝より低い小物は通れる。
// 歩く人は壁の際まで寄れ、触る・叩く距離も壁から測る。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Building, BuildingType } from '../../src/game/types';
import { MODEL_VARIANTS } from '../../src/art/models';
import { BUILD_DEFS, DOOR_OUT, bodyRect, bodyDist, bodyFootKey, lotOf, turnedHalf } from '../../src/game/buildings';
import { MODEL_DATA } from '../../src/game/footprint-data';
import { footprint, eachFootCell } from '../../src/game/footprint';
import { CELL, GRID_W, BUILDING_SCALE, RING_R, WORLD_W, WORLD_H } from '../../src/game/constants';
import * as Places from '../../src/game/settlement';
import { N_FREE, N_BLOCK, N_BUILDING, friendlyPassable } from '../../src/world/nav';
import * as Village from '../../src/game/village';
import { moveFriendly } from '../../src/game/body';
import { newGame, reload, fieldSpot, place, fencedOf, noRaids, jumpToDusk, overlappingBuildings, STEP } from '../helpers/game';
import * as Residents from '../../src/game/residents';
import { KIND_HOUSES } from '../../src/game/character';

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

describe('大工が調べる建物', () => {
  test('家の完成はその場で、追加・撤去と昔の景色への差し替えは新しい一覧で数える', () => {
    const g = newGame(), s = g.home;
    const capacity = () => Village.housingCapacity(g, s);
    const before = capacity(), beds = BUILD_DEFS.house.capacity!;
    const h = g.addBuilding(s, 'house', s.x, s.y, 0, false);
    expect(capacity()).toBe(before);
    h.progress = 1;
    expect(capacity()).toBe(before + beds);
    const restored = reload(g);
    const now = g.swapBuildings([h]);
    expect(capacity()).toBe(beds);
    g.swapBuildings(now);
    expect(capacity()).toBe(before + beds);
    g.removeBuilding(h);
    expect(capacity()).toBe(before);
    expect(Village.housingCapacity(restored, restored.home)).toBe(before + beds);
  });

  test('鍛冶場は先に建てた方を見て、撤去したら次の一軒を見る', () => {
    const g = newGame(), s = g.home;
    for (const b of g.bOf(s)) if (b.type === 'smithy') g.removeBuilding(b);
    const blocker = () => Village.buildBlocker(g, s, 'smithy');
    expect(blocker()).toBeNull();
    const first = g.addBuilding(s, 'smithy', s.x, s.y, 0, false);
    const second = g.addBuilding(s, 'smithy', s.x + 120, s.y, 0, true);
    second.tier = 3;
    expect(blocker()).toBe('普請の最中');
    first.progress = 1;
    first.tier = 1;
    expect(blocker()).toBeNull();
    g.removeBuilding(first);
    expect(blocker()).toBe('これ以上は大きくできない');
    g.removeBuilding(second);
    expect(blocker()).toBeNull();
  });
});

describe('置き場所探し', () => {
  test('畑を探し直す条件は浄化した場所の数だけでなく、場所の入れ替わりと集落の陥落も見る', () => {
    const g = newGame(), s = g.home;
    const [a, b, c] = g.world.sites;
    a.purified = b.purified = true;
    c.purified = false;
    const key = () => Village.failKey(g, s, g.bOf(s));
    const first = key();
    const farm = first('sitefarm');
    b.purified = false;
    c.purified = true;
    const next = key()('sitefarm');
    expect(next).not.toBe(farm);
    g.settlements.find((o) => o !== s && !o.fallen)!.fallen = true;
    expect(key()('sitefarm')).not.toBe(next);
    expect(key()('house')).toBe(first('house'));
  });

  test('置き場所の見つからなかった計画は、その日は探し直さない。自分の集落の建物が変わった時と、日が変わった時は探し直す', () => {
    const g = newGame();
    const s = g.home;
    const other = g.settlements.find((o) => o.id !== s.id && !o.fallen)!;
    for (const b of g.bOf(s)) { if (b.progress < 1) g.removeBuilding(b); else { b.hp = b.maxHp; b.broken = false; } }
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
    // 日が変われば探し直し、前の日のキャッシュは捨てる。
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
  test('敷地はモデルの大きさから決まる（見張り台・篝火もモデルどおり）', () => {
    for (const [type, def] of Object.entries(BUILD_DEFS)) {
      const size = MODEL_DATA[def.model].size;
      expect([def.w, def.d], type).toEqual([Math.round(size[0] * BUILDING_SCALE), Math.round(size[1] * BUILDING_SCALE)]);
    }
  });

  test('家の敷地は、その型のモデルの大きさ（型を先に選んで、その大きさで置き場所を探す）', () => {
    const rows = MODEL_DATA.house.body!;
    for (let v = 0; v < MODEL_VARIANTS.house; v++)
      expect(lotOf('house', v), `型 ${v}`).toEqual({ w: Math.round(rows[v][0] * BUILDING_SCALE), d: Math.round(rows[v][1] * BUILDING_SCALE) });
    const g = newGame();
    noRaids(g);
    const s = g.home;
    s.stock.wood += 500; s.stock.stone += 500;
    const hs: Building[] = [];
    for (let i = 0; i < 6; i++) { const b = Village.plan(g, s, 'house'); if (b) hs.push(b); }
    expect(hs.length).toBeGreaterThan(2);
    for (const b of hs) expect({ w: b.w, d: b.d }, `型 ${b.variant}`).toEqual(lotOf('house', b.variant));
  });

  test('家は、ランダムに引いた型が入らなくても、集落に合うほかの型が入るなら建てる', () => {
    const g = newGame();
    noRaids(g);
    const s = g.home;
    const area = (v: number) => lotOf('house', v).w * lotOf('house', v).d;
    // 型の大きさのばらつきが一番大きい性格の集落にする。
    const spread = (k: keyof typeof KIND_HOUSES) => { const a = KIND_HOUSES[k].map(area); return Math.max(...a) - Math.min(...a); };
    s.kind = (Object.keys(KIND_HOUSES) as (keyof typeof KIND_HOUSES)[]).reduce((a, k) => (spread(k) > spread(a) ? k : a));
    const kinds = [...new Set(KIND_HOUSES[s.kind])];
    const big = kinds.reduce((a, v) => (area(v) > area(a) ? v : a)), small = kinds.reduce((a, v) => (area(v) < area(a) ? v : a));
    expect(area(big)).toBeGreaterThan(area(small));
    // 乱数はいつも一番大きい型を引く。その型が入らなくなるまで建てる。
    g.houseVariant = () => big;
    for (let at = Village.findSpot(g, s, 'house', false, lotOf('house', big)); at; at = Village.findSpot(g, s, 'house', false, lotOf('house', big)))
      g.addBuilding(s, 'house', at.x, at.y, 0, true, undefined, big);
    // テストの前提：大きい型は入らないが、小さい型なら入る所が残っている。
    expect(Village.findSpot(g, s, 'house', false, lotOf('house', small))).not.toBeNull();
    const h = Village.findHouseSpot(g, s);
    expect(h).not.toBeNull();
    expect(h!.variant).not.toBe(big);
  });

  test('篝火は、まわりの建物から離して建てる（木の壁のすぐ脇で火を燃やさない）', () => {
    const g = newGame();
    noRaids(g);
    const s = g.home;
    s.stock.wood += 500; s.stock.stone += 500;
    const fires: Building[] = [];
    for (let i = 0; i < 4; i++) { const b = Village.plan(g, s, 'brazier'); if (b) fires.push(b); }
    expect(fires.length).toBeGreaterThan(0);
    for (const f of fires)
      for (const b of g.bOf(s)) {
        if (b === f || b.type === 'palisade' || b.type === 'palisade_gate' || b.type === 'stonewall' || b.type === 'stonewall_gate' || b.type === 'wallstub') continue;
        const gap = Math.max(Math.abs(b.x - f.x) - (b.w + f.w) / 2, Math.abs(b.y - f.y) - (b.d + f.d) / 2);
        expect(gap, `${b.type} との間`).toBeGreaterThanOrEqual(15);
      }
  });

  test('家・聖堂・見張り台は、真ん中がモデルの膝より高い所の上にあるマスだけを、向きに合わせて塞ぐ', () => {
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

  test('聖堂の後陣の脇の隅（外枠の内だが、モデルは空いている所）は通れる', () => {
    const g = newGame();
    const b = buildIn(g, 'chapel');
    const r = bodyRect(b);
    // 外枠の右上の隅（後陣の北の脇）。
    const k = g.world.cellOf(r.x1 - 6, r.y0 + 5);
    expect(friendlyPassable(g.world.nav[k])).toBe(true);
    // 真ん中は塞がる。
    expect(g.world.nav[g.world.cellOf(b.x, b.y)]).toBe(N_BUILDING);
  });

  test('建物が動いた・向きを変えた・形が変わった後に作り直すと、塞ぐマスも付いてくる（前のマスを使い回さない）', () => {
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

  test('建物の重なりが解けた時と地形が変わった時に、歩行格子を全部作り直した場合と一致する', () => {
    const g = newGame(), w = g.world;
    const house = buildIn(g, 'house');
    const k = w.navOwner.indexOf(house.id);
    expect(k).toBeGreaterThanOrEqual(0);
    const other = g.addBuilding(g.home, 'house', house.x, house.y, house.rot, true);
    other.variant = house.variant;
    Village.rebuildNav(g, 'buildings');
    expect(w.navOwner[k]).toBe(other.id);
    // 末尾の建物がなくなると、その下の動いていない建物がまたマスを塞ぐ。
    other.progress = 0;
    Village.rebuildNav(g, 'buildings');
    expect(w.navOwner[k]).toBe(house.id);
    expect(w.nav[k]).toBe(N_BUILDING);
    other.progress = 1;
    Village.rebuildNav(g, 'buildings');
    expect(w.navOwner[k]).toBe(other.id);
    other.x += CELL * 10;
    Village.rebuildNav(g, 'buildings');
    expect(w.navOwner[k]).toBe(house.id);
    house.progress = 0;
    Village.rebuildNav(g, 'buildings');
    expect(w.navOwner[k]).toBe(-1);
    expect(w.nav[k]).toBe(N_FREE);

    // 直前に建物がなかった場所にも、新しい地形を反映する。
    w.baseNav[k] = N_BLOCK;
    w.baseVersion++;
    Village.rebuildNav(g, 'buildings');
    expect(w.nav[k]).toBe(N_BLOCK);
    const nav = w.nav.slice(), owner = w.navOwner.slice();
    Village.rebuildNav(g);
    expect(w.nav.every((v, i) => v === nav[i])).toBe(true);
    expect(w.navOwner.every((id, i) => id === owner[i])).toBe(true);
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

  test('回して建てた建物（斜めの見張り台）も、触る・叩く距離は回した体の縁から測る', () => {
    const g = newGame();
    const s = g.home;
    const rot = Math.PI / 4;
    const b = g.addBuilding(s, 'watchtower', s.x + 2000, s.y, rot, true);
    const r = bodyRect(b), c = Math.cos(rot), sn = Math.sin(rot);
    // 体の手元の角のすぐ内と、その角から外へ 5 出た所（建物の向きに回してワールドへ）。
    const at = (lx: number, ly: number) => ({ x: b.x + c * lx - sn * ly, y: b.y + sn * lx + c * ly });
    const inside = at(r.x1 - b.x - 1, r.y1 - b.y - 1), out = at(r.x1 - b.x + 5, (r.y0 + r.y1) / 2 - b.y);
    expect(bodyDist(b, inside.x, inside.y)).toBe(0);
    expect(bodyDist(b, out.x, out.y)).toBeCloseTo(5);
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
  test('速く答える足もとのチェック（groundCheck）は、一つずつ調べるチェック（blockedGround）と同じ答えを出す（世界の端・はみ出すクエリも）', () => {
    const g = newGame();
    const s = g.home;
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    // 集落のまわりの実際の地面（川・木・岩を含む）と、世界の左上の隅（マスの外へはみ出す所）。
    const boxes = [
      { x0: s.x - 700, y0: s.y - 700, x1: s.x + 700, y1: s.y + 700 },
      { x0: -60, y0: -60, x1: 300, y1: 300 },
    ];
    let yes = 0, no = 0;
    for (const b of boxes) {
      const check = Village.groundCheck(g, b.x0, b.y0, b.x1, b.y1);
      for (let i = 0; i < 4000; i++) {
        const bw = 4 + rnd() * 90, bd = 4 + rnd() * 70;
        // 範囲より少し外までクエリする（はみ出すクエリは一つずつ調べる方に任せる）。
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

  test('足もとのチェックは、足場の東と南の縁の下のマスも見る（調べる点が縁の手前で止まっても）', () => {
    const g = newGame();
    const p = fieldSpot(g, g.home);
    // 西の縁をマスの境に合わせ、幅 17：点は 0・6・12 で止まり、東の縁 17 だけが二つ先のマスに入る。南も同じ。
    const cx = Math.floor(p.x / CELL), cy = Math.floor(p.y / CELL), w = 17, x = cx * CELL + w / 2, y = cy * CELL + w / 2;
    for (let gy = cy - 2; gy <= cy + 4; gy++) for (let gx = cx - 2; gx <= cx + 4; gx++) { g.world.baseNav[gx + gy * GRID_W] = N_FREE; g.world.water.edge[gx + gy * GRID_W] = Math.max(0, g.world.water.edge[gx + gy * GRID_W]); }
    expect(Village.blockedGround(g, x, y, w, w)).toBe(false);
    for (const k of [cx + 2 + cy * GRID_W, cx + (cy + 2) * GRID_W]) {
      g.world.baseNav[k] = N_BLOCK;
      expect(Village.blockedGround(g, x, y, w, w)).toBe(true);
      expect(Village.groundCheck(g, x - 100, y - 100, x + 100, y + 100)(x, y, w, w)).toBe(true);
      g.world.baseNav[k] = N_FREE;
    }
    // 縁がマスの境にぴったり重なる時（幅 16）は、境の向こうのマスに触れるだけなので数えない。
    const x16 = cx * CELL + 8, y16 = cy * CELL + 8;
    for (const k of [cx + 2 + cy * GRID_W, cx + (cy + 2) * GRID_W]) {
      g.world.baseNav[k] = N_BLOCK;
      expect(Village.blockedGround(g, x16, y16, 16, 16)).toBe(false);
      expect(Village.groundCheck(g, x16 - 100, y16 - 100, x16 + 100, y16 + 100)(x16, y16, 16, 16)).toBe(false);
      g.world.baseNav[k] = N_FREE;
    }
  });

  test('見張り台を建てるたびに次の候補を離し、取り除くと元と同じ場所を選ぶ', () => {
    const g = newGame(), s = fencedOf(g);
    const first = Village.findSpot(g, s, 'watchtower')!;
    const tower = g.addBuilding(s, 'watchtower', first.x, first.y, Village.towerRot(s, first.x, first.y), true);
    const next = Village.findSpot(g, s, 'watchtower')!;
    expect(Math.hypot(next.x - first.x, next.y - first.y)).toBeGreaterThanOrEqual(280);
    g.removeBuilding(tower);
    expect(Village.findSpot(g, s, 'watchtower')).toEqual(first);
  });

  /** 輪の斜めに次の見張り台が建つまで、見つけた所に見張り台を建てていく。under：点が (bx, by) に向き r で建つ見張り台の体の下か。 */
  function diagonalTower() {
    const g = newGame();
    const s = fencedOf(g);
    const def = BUILD_DEFS.watchtower;
    const spot = () => { const p = Village.findSpot(g, s, 'watchtower'); expect(p).not.toBeNull(); return p!; };
    let p = spot();
    for (let i = 0; i < 8 && Math.abs(Math.sin(2 * Village.towerRot(s, p.x, p.y))) < 0.8; i++) {
      g.addBuilding(s, 'watchtower', p.x, p.y, Village.towerRot(s, p.x, p.y), true);
      p = spot();
    }
    const rot = Village.towerRot(s, p.x, p.y);
    expect(Math.abs(Math.sin(2 * rot))).toBeGreaterThan(0.8);
    /** 点が、(bx, by) に向き r で建つ見張り台の体の下か。ladder を渡すと、梯子側（モデルの南）へその幅だけ延ばした所まで。 */
    const under = (bx: number, by: number, r: number, x: number, y: number, ladder = 0) => {
      const ox = x - bx, oy = y - by, lx = Math.cos(r) * ox + Math.sin(r) * oy, ly = -Math.sin(r) * ox + Math.cos(r) * oy;
      return Math.abs(lx) <= def.w / 2 && ly >= -def.d / 2 && ly <= def.d / 2 + ladder;
    };
    /**
     * マス k の中のどこかが、under の内か（隣のマスとの境の線は数えない）。
     * 点を並べて調べると、体の縁がマスの隅をわずかにかすめる所を見落とすので、回した四角とマスの四角が重なるかを分離軸で見る。
     */
    const C = CELL, GW = GRID_W;
    const touches = (k: number, bx: number, by: number, r: number, ladder = 0) => {
      const x0 = (k % GW) * C, y0 = Math.floor(k / GW) * C;
      const cell = [[x0, y0], [x0 + C, y0], [x0 + C, y0 + C], [x0, y0 + C]];
      const c = Math.cos(r), sn = Math.sin(r), lyA = -def.d / 2, lyB = def.d / 2 + ladder, lx = def.w / 2;
      const body = [[-lx, lyA], [lx, lyA], [lx, lyB], [-lx, lyB]].map(([a, b]) => [bx + c * a - sn * b, by + sn * a + c * b]);
      const axes = [[1, 0], [0, 1], [c, sn], [-sn, c]];
      return axes.every(([ax, ay]) => {
        const pa = cell.map(([x, y]) => x * ax + y * ay), pb = body.map(([x, y]) => x * ax + y * ay);
        return Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)) > 1e-6;
      });
    };
    return { g, s, def, p, rot, spot, under, touches };
  }

  test('斜めに建つ見張り台は、回した体の角の下だけが塞がった所にも建たない', () => {
    const { g, s, def, spot, under } = diagonalTower();
    // 回した体の角の下にあって、回さない敷地（の調べる点）からは外れるマスを、いちばん角寄りに一つ選ぶ。
    const cornerCell = (p: { x: number; y: number }) => {
      const rot = Village.towerRot(s, p.x, p.y), straight = new Set<number>();
      for (let yy = p.y - def.d / 2; yy <= p.y + def.d / 2; yy += 2) for (let xx = p.x - def.w / 2; xx <= p.x + def.w / 2; xx += 2) straight.add(g.world.cellOf(xx, yy));
      let k = -1, far = 0;
      for (let cy = Math.floor((p.y - def.d) / CELL); cy <= Math.floor((p.y + def.d) / CELL); cy++)
        for (let cx = Math.floor((p.x - def.w) / CELL); cx <= Math.floor((p.x + def.w) / CELL); cx++) {
          const mx = cx * CELL + CELL / 2, my = cy * CELL + CELL / 2, key = cx + cy * GRID_W;
          if (straight.has(key) || !under(p.x, p.y, rot, mx, my)) continue;
          if (Math.hypot(mx - p.x, my - p.y) > far) { far = Math.hypot(mx - p.x, my - p.y); k = key; }
        }
      return k;
    };
    // 角の三角は小さく、真ん中がそこに入るマスがあるかはマスとの位置合わせによる。出る置き場所まで、見張り台を建てていく。
    let p = spot(), k = cornerCell(p);
    for (let i = 0; i < 12 && k < 0; i++) {
      g.addBuilding(s, 'watchtower', p.x, p.y, Village.towerRot(s, p.x, p.y), true);
      p = spot();
      k = cornerCell(p);
    }
    expect(k).toBeGreaterThanOrEqual(0);
    g.world.baseNav[k] = N_BLOCK;
    const q = spot();
    expect(q).not.toEqual(p);
    // 新しい置き場所の回した体は、塞いだマスの真ん中に掛からない。
    expect(under(q.x, q.y, Village.towerRot(s, q.x, q.y), ((k % GRID_W) + 0.5) * CELL, (Math.floor(k / GRID_W) + 0.5) * CELL)).toBe(false);
  });

  test('斜めに建つ見張り台は、回した体の角が囲む四角の奥の縁にだけ掛かるマスが塞がった所にも建たない', () => {
    const { g, s, def, spot } = diagonalTower();
    // 回した体の角が入るマスのうち、囲む四角を 6 おきに奥の縁の手前まで調べる点が一つも入らないもの
    // （囲む四角を縁まで調べないと、ここの角を見落として、回した足場で調べ直す所へ進まない）。
    /** p に建つ見張り台の、回した体の四つの角が入るマス。 */
    const corners = (p: { x: number; y: number }) => {
      const rot = Village.towerRot(s, p.x, p.y), c = Math.cos(rot), sn = Math.sin(rot);
      return [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => {
        const ox = c * (a * def.w) / 2 - sn * (b * def.d) / 2, oy = sn * (a * def.w) / 2 + c * (b * def.d) / 2;
        return g.world.cellOf(p.x + ox * 0.999, p.y + oy * 0.999);
      });
    };
    const missed = (p: { x: number; y: number }) => {
      const { hw, hd } = turnedHalf(def.w, def.d, Village.towerRot(s, p.x, p.y));
      const box = new Set<number>();
      for (let yy = p.y - hd; yy <= p.y + hd; yy += 6) for (let xx = p.x - hw; xx <= p.x + hw; xx += 6) box.add(g.world.cellOf(xx, yy));
      return corners(p).find((k) => !box.has(k)) ?? -1;
    };
    // そういうマスが出る置き場所まで、見張り台を建てていく（どの置き場所でも出るとは限らない）。
    let p = spot(), k = missed(p);
    for (let i = 0; i < 12 && k < 0; i++) {
      g.addBuilding(s, 'watchtower', p.x, p.y, Village.towerRot(s, p.x, p.y), true);
      p = spot();
      k = missed(p);
    }
    expect(k).toBeGreaterThanOrEqual(0);
    g.world.baseNav[k] = N_BLOCK;
    const q = spot();
    expect(q).not.toEqual(p);
    // 新しい置き場所の回した体の角は、塞いだマスに入らない。
    expect(corners(q)).not.toContain(k);
  });

  test('斜めに建つ見張り台は、梯子の下だけが塞がった所にも建たない', () => {
    const { g, s, def, p, rot, spot, under, touches } = diagonalTower();
    // 置いた時の梯子の下（戸口）は、体から DOOR_OUT 外。
    const t = g.addBuilding(s, 'watchtower', p.x, p.y, rot, true);
    const door = { x: t.doorX, y: t.doorY };
    g.removeBuilding(t);
    expect(under(p.x, p.y, rot, door.x, door.y, DOOR_OUT + 0.01)).toBe(true);
    expect(under(p.x, p.y, rot, door.x, door.y)).toBe(false);
    // 梯子側の帯にあって、体には掛からないマスを塞ぐ（戸口のマスが体にも掛かる時は、帯のほかのマス）。
    let k = g.world.cellOf(door.x, door.y);
    if (touches(k, p.x, p.y, rot)) {
      k = -1;
      const c = Math.cos(rot), sn = Math.sin(rot), ly = def.d / 2 + DOOR_OUT - 0.5;
      for (let lx = -def.w / 2; lx <= def.w / 2 && k < 0; lx += 1) {
        const kk = g.world.cellOf(p.x + c * lx - sn * ly, p.y + sn * lx + c * ly);
        if (!touches(kk, p.x, p.y, rot)) k = kk;
      }
    }
    expect(k).toBeGreaterThanOrEqual(0);
    g.world.baseNav[k] = N_BLOCK;
    const q = spot();
    expect(q).not.toEqual(p);
    expect(under(q.x, q.y, Village.towerRot(s, q.x, q.y), ((k % GRID_W) + 0.5) * CELL, (Math.floor(k / GRID_W) + 0.5) * CELL, DOOR_OUT)).toBe(false);
  });

  test('斜めに建つ見張り台は、回した体と梯子の下さえ空いていれば、まわり（柵の外も）が塞がっていても輪の上に建つ', () => {
    const { g, p, rot, spot, touches } = diagonalTower();
    let n = 0;
    for (let cy = Math.floor((p.y - 60) / CELL); cy <= Math.floor((p.y + 60) / CELL); cy++)
      for (let cx = Math.floor((p.x - 60) / CELL); cx <= Math.floor((p.x + 60) / CELL); cx++) {
        const k = cx + cy * GRID_W;
        if (touches(k, p.x, p.y, rot, DOOR_OUT)) continue;
        g.world.baseNav[k] = N_BLOCK;
        n++;
      }
    expect(n).toBeGreaterThan(100);
    expect(spot()).toEqual(p);
  });
});

describe('門から聖堂への通り道', () => {
  test('斜めに向けて建てる見張り台は、道に直角な向きに体が届く長さで道から離す（角が道へ出ない）', () => {
    const g = newGame();
    const s = fencedOf(g);
    const ch = Places.chapelOf(g, s)!;
    // 門を一つにして、ほかの門からの道に紛れないようにする（道はどれも聖堂の前で一つに集まる）。
    s.gates = [s.gates[0]];
    const gate = s.gates[0], ex = ch.x, ey = ch.y + ch.d / 2 + 8;
    const dx = ex - gate.x, dy = ey - gate.y, l = Math.hypot(dx, dy), along = Math.atan2(dy, dx);
    // 道の真ん中から、道に直角に 35 離れた所（回さない幅の半分 20 と間 10 より遠く、45° に回した角の届く 28 と間 10 より近い）。
    const { w, d } = BUILD_DEFS.watchtower;
    const x = (gate.x + ex) / 2 - (dy / l) * 35, y = (gate.y + ey) / 2 + (dx / l) * 35;
    expect(Village.onStreet(g, s, x, y, w, d, ch)).toBe(false);
    // 面を道に揃えれば届くのは幅の半分なので、空いている。
    expect(Village.onStreet(g, s, x, y, w, d, ch, along)).toBe(false);
    // 道に対して 45° に回すと、角が道へ出る。
    expect(Village.onStreet(g, s, x, y, w, d, ch, along + Math.PI / 4)).toBe(true);
    // 道の端（聖堂の前）より先の所では、いちばん近いのは端の点なので、面を道に揃えても角の届く長さで離す。
    const px = ex + (dx / l) * 35, py = ey + (dy / l) * 35;
    expect(Village.onStreet(g, s, px, py, w, d, ch)).toBe(false);
    expect(Village.onStreet(g, s, px, py, w, d, ch, along)).toBe(true);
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

  test('篝火と見張り台は日暮れに木材を燃やして灯る。足りなければ、家々の間の篝火から灯らない', () => {
    const g = newGame();
    const s = fencedOf(g);
    const ring = g.bOf(s).filter((b) => b.type === 'brazier' && b.progress >= 1);
    expect(ring.length).toBeGreaterThan(0);
    const tp = Village.findSpot(g, s, 'watchtower')!;
    const tower = g.addBuilding(s, 'watchtower', tp.x, tp.y, 0, true);
    const edge = [...ring, ...g.bOf(s).filter((b) => b.type === 'watchtower' && b.progress >= 1)];
    expect(edge).toContain(tower);
    const p = Village.findSpot(g, s, 'brazier', true)!;
    const extra = g.addBuilding(s, 'brazier', p.x, p.y, 0, true);
    extra.amongHouses = true;
    // 木材が足りれば、すべて灯り、一つにつき木材を燃やす。
    s.stock.wood = 100;
    Village.onDusk(g);
    expect([...edge, extra].every((b) => !b.unlit)).toBe(true);
    expect(s.stock.wood).toBe(100 - (edge.length + 1) * Village.FIRE_FUEL);
    // 柵の際の分しかなければ、家々の間の篝火は灯らない。
    s.stock.wood = edge.length * Village.FIRE_FUEL;
    s.fireDay = undefined; // 次の日の夕暮れとして
    Village.onDusk(g);
    expect(edge.every((b) => !b.unlit)).toBe(true);
    expect(extra.unlit).toBe(true);
    // 木材がなければ、見張り台も灯らない。
    s.stock.wood = 0;
    s.fireDay = undefined;
    Village.onDusk(g);
    expect(tower.unlit).toBe(true);
  });

  test.each(['brazier', 'watchtower'] as const)('夜に建った火（%s）は、その時に薪をくべて灯る', (type) => {
    const g = newGame();
    noRaids(g);
    jumpToDusk(g);
    const s = g.home;
    const p = Village.findSpot(g, s, type)!;
    const b = g.addBuilding(s, type, p.x, p.y, 0, false);
    b.progress = 1;
    s.stock.wood = 10;
    Residents.completed(g, b, null);
    expect(b.unlit).toBe(false);
    expect(s.stock.wood).toBe(10 - Village.FIRE_FUEL);
  });
});

/** from から 1500 ほどの、ほかの集落と場所から離れた空いた土地（広い世界では最初の集落がいくつもある）。 */
function openLand(g: Game, from: { x: number; y: number }): { x: number; y: number } {
  for (let a = 0; a < Math.PI * 2; a += 0.2) {
    const x = from.x + Math.cos(a) * 1500, y = from.y + Math.sin(a) * 1500;
    if (x < 900 || y < 900 || x > WORLD_W - 900 || y > WORLD_H - 900) continue;
    if (g.settlements.some((o) => Math.hypot(o.x - x, o.y - y) < RING_R * 3)) continue;
    if (g.world.sites.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + RING_R + 100)) continue;
    if (Residents.canStand(g, x, y)) return { x, y };
  }
  throw new Error('空いた土地がない');
}

describe('建物は重ならない（ほかの集落の建物とも）', () => {
  test('浄化した場所の畑は、水が引けば同じ所を選び、岩が増えれば避ける', () => {
    const g = newGame(), w = g.world, s = g.home;
    const site = w.sites[0];
    for (const o of w.sites) o.purified = o === site;
    Object.assign(site, { x: s.x + 850, y: s.y, r: 130, sourceX: s.x + 850, sourceY: s.y });
    for (const p of w.props) if (Math.hypot(p.x - site.x, p.y - site.y) < 350) p.r = 0;
    w.baseNav.fill(N_FREE);
    w.water.edge.fill(0);
    for (const b of g.bOf(s)) {
      if (b.progress < 1) g.removeBuilding(b);
      else b.hp = b.maxHp;
    }
    s.stock.wood = 100;
    // ほかの計画は今日置けなかったことにして、浄化した場所を毎日調べる。
    const choose = () => {
      g.planFailDay = ++g.clock.day;
      const key = Village.failKey(g, s, g.bOf(s));
      for (const { t } of Village.wishes(g, s, g.bOf(s)).wants) if (t !== 'sitefarm') g.planFail.set(key(t), g.clock.day);
      const b = Village.chooseConstruction(g, s);
      if (!b) return null;
      expect(b.type).toBe('farm');
      g.removeBuilding(b);
      return { x: b.x, y: b.y };
    };
    const first = choose()!;
    expect(first).not.toBeNull();
    w.water.edge.fill(-1);
    expect(choose()).toBeNull();
    // 大工の残した記録を、掲示板と同じキーで引ける。
    expect(g.planFail.get(Village.failKey(g, s, g.bOf(s))('sitefarm'))).toBe(g.clock.day);
    w.water.edge.fill(0);
    expect(choose()).toEqual(first);
    w.props.push({ ...first, kind: 'rock', variant: 0, r: 12, amount: 1 });
    expect(choose()).not.toEqual(first);
  });

  test('畑は同点なら北から西の順で選び、回した建物との間隔がちょうど足りる所にも置ける', () => {
    const g = newGame();
    const p = openLand(g, g.home);
    const s = { ...g.home, x: Math.round(p.x), y: Math.round(p.y), ringLv: 0, ringRadii: [205], ringShapes: undefined, ringGrow: undefined, gates: [] };
    g.world.baseNav.fill(N_FREE);
    g.world.water.edge.fill(0);
    // 半径 205 の輪の 75 外。格子の上でちょうど 280 離れた所は東西南北の 4 か所。
    const spot = () => Village.findSpot(g, s, 'farm', false, { w: 30, d: 40 });
    const north = { x: s.x, y: s.y - 280 };
    const other = g.settlements.find((o) => o.id !== s.id)!;
    const b = g.addBuilding(other, 'farm', north.x, north.y + 56, Math.PI / 2, true);
    // 回した後の奥行き 40 と、畑の奥行き 40 に 12 を足した分の半分ずつに、間隔 10 を足す。
    Object.assign(b, { w: 40, d: 20 });
    expect(spot()).toEqual(north);
    b.y -= 0.01;
    expect(spot()).toEqual({ x: s.x - 280, y: s.y });
    b.x += 35; // 回した後の幅 20 と畑の幅 30 の半分ずつに、間隔 10 を足す。
    expect(spot()).toEqual(north);
    b.x -= 0.01;
    expect(spot()).toEqual({ x: s.x - 280, y: s.y });
    // 西から続けて何マスも塞いだ時も、間隔がちょうど足りる最初の候補を飛ばさない。
    b.x = north.x - 35;
    expect(spot()).toEqual(north);
    b.x += 0.01;
    expect(spot()).toEqual({ x: s.x - 280, y: s.y });
  });

  test('置き場所を探す時は、ほかの集落の建物も避ける', () => {
    const g = newGame();
    const s = g.home;
    const other = g.settlements.find((o) => o !== s)!;
    const p = Village.findSpot(g, s, 'storehouse')!;
    // 自分の集落が選ぶはずの所に、ほかの集落の畑がある（浄化した場所の畑など）。
    g.addBuilding(other, 'farm', p.x, p.y, 0, true);
    const q = Village.findSpot(g, s, 'storehouse')!;
    g.addBuilding(s, 'storehouse', q.x, q.y, 0, true);
    expect(overlappingBuildings(g)).toEqual([]);
  });

  test('住み直した所にあったほかの集落の畑は取り払われ、聖堂や墓地と重ならない', () => {
    const g = newGame();
    const from = g.home;
    const { x, y } = openLand(g, from);
    // 聖堂が建つ所にかかる畑と、輪の外の畑。
    const under = g.addBuilding(from, 'farm', x, y - 40, 0, true);
    const far = g.addBuilding(from, 'farm', x + RING_R + 200, y, 0, true);
    // 開拓者だけを作る（addAdults は家を決まった所に建てるので使わない）。
    const founders = [0, 1].map((i) => g.makeResident(from.id, i ? 'm' : 'f', 24, 'farmer', 'founder', from.x, from.y + 50));
    const s = Places.found(g, x, y, founders, from);
    expect(g.buildings.includes(under)).toBe(false);
    expect(g.buildings.includes(far)).toBe(true);
    // 墓地と最初の畑は続くフレームで縄を張る。
    g.update(STEP, null);
    g.update(STEP, null);
    expect(g.bOf(s).some((b) => b.type === 'graveplot')).toBe(true);
    expect(overlappingBuildings(g)).toEqual([]);
  });

  test('開いた 1 フレームでは墓地と最初の畑の縄を張らず、続くフレームで一つずつ張る（開く 1 フレームを軽くする）', () => {
    const g = newGame();
    const from = g.home;
    const founders = [0, 1].map((i) => g.makeResident(from.id, i ? 'm' : 'f', 24, 'farmer', 'founder', from.x, from.y + 50));
    const at = openLand(g, from);
    const s = Places.found(g, at.x, at.y, founders, from);
    const has = (t: BuildingType) => g.bOf(s).some((b) => b.type === t);
    expect(has('chapel')).toBe(true);
    expect(has('graveplot')).toBe(false);
    expect(has('farm')).toBe(false);
    g.update(STEP, null);
    expect(has('graveplot')).toBe(true);
    expect(has('farm')).toBe(false);
    g.update(STEP, null);
    expect(has('farm')).toBe(true);
    expect(s.startPlans).toBeUndefined();
  });

  test('縄を張る前に大工が畑の縄を張っていれば、最初の畑は足さない（畑が二つにならない）', () => {
    const g = newGame();
    const from = g.home;
    const founders = [0, 1].map((i) => g.makeResident(from.id, i ? 'm' : 'f', 24, 'farmer', 'founder', from.x, from.y + 50));
    const at = openLand(g, from);
    const s = Places.found(g, at.x, at.y, founders, from);
    Village.plan(g, s, 'farm');
    g.update(STEP, null);
    g.update(STEP, null);
    expect(g.bOf(s).filter((b) => b.type === 'farm')).toHaveLength(1);
  });

  test('住み直しても、近くの生きている集落が自分の田畑に作った畑には触れない', () => {
    const g = newGame();
    const from = g.home;
    // 自分の田畑の内（中心から FIELD_R まで）で、新しい集落の輪にもかかる畑。
    const own = g.addBuilding(from, 'farm', from.x + 380, from.y, 0, true);
    const founders = [0, 1].map((i) => g.makeResident(from.id, i ? 'm' : 'f', 24, 'farmer', 'founder', from.x, from.y + 50));
    Places.found(g, from.x + 700, from.y, founders, from);
    expect(g.buildings.includes(own)).toBe(true);
  });

  test('同じ所に何度住み直しても、前に落ちた集落の建物は残らない（名は一番新しく落ちた集落から継ぐ）', () => {
    const g = newGame();
    const from = g.home;
    const { x, y } = openLand(g, from);
    const settle = () => Places.found(g, x, y, [0, 1].map((i) => g.makeResident(from.id, i ? 'm' : 'f', 24, 'farmer', 'founder', from.x, from.y + 50)), from);
    const first = settle();
    Places.fall(g, first);
    first.fallenDay = (first.fallenDay ?? 0) - 3; // 一つ目は先に落ちた
    const second = settle();
    second.name = '二度目の村';
    Places.fall(g, second);
    const third = settle();
    expect(third.name).toBe('二度目の村');
    expect(g.buildings.filter((b) => b.type === 'noticeboard' && Math.hypot(b.x - x, b.y - y) < RING_R)).toHaveLength(1);
    expect(overlappingBuildings(g)).toEqual([]);
  });

  test('斜めに建つ見張り台は、回した自分の敷地で空きを見る（角をほかの建物の敷地に入れない）', () => {
    const g = newGame(1);
    const s = g.settlement(2)!;
    const towers: Building[] = [];
    for (const t of ['house', 'house', 'house', 'well', 'storehouse', 'house', 'house', 'watchtower', 'watchtower', 'watchtower', 'watchtower'] as const) {
      const b = Village.plan(g, s, t);
      if (!b) continue;
      b.progress = 1;
      if (t === 'watchtower') towers.push(b);
    }
    // 輪の斜めにも建つ（回さない枠と回した枠が食い違う）。
    expect(towers.some((b) => Math.abs(Math.sin(2 * b.rot)) > 0.5)).toBe(true);
    for (const b of towers) {
      const { hw, hd } = turnedHalf(b.w, b.d + 12, b.rot);
      expect(Village.overlapsAny(g, s, b.x, b.y, hw * 2, hd * 2, 0, g.bOf(s).filter((o) => o !== b)), `${Math.round((b.rot * 180) / Math.PI)}°の見張り台`).toBe(false);
    }
  });
});

describe('崩れる音', () => {
  test('建物が壊れると崩れる音が鳴る（木の柵は木、石壁は石）。集落が落ちた時は数を限ってずらして鳴らす', () => {
    const g = newGame();
    const s = fencedOf(g);
    noRaids(g);
    g.body.x = s.x; g.body.y = s.y;
    const fence = g.bOf(s).find((b) => b.type === 'palisade' && b.progress >= 1 && !b.broken)!;
    g.sfx.length = 0;
    Village.damageBuilding(g, fence, fence.hp + 1);
    expect(g.sfx.filter((e) => e.name === 'collapse_wood').length).toBe(1);
    const stone = { ...fence, type: 'stonewall' as BuildingType };
    g.sfx.length = 0;
    Village.collapseSound(g, [stone]);
    expect(g.sfx.map((e) => e.name)).toEqual(['collapse_stone']);
    g.sfx.length = 0;
    Places.fall(g, s);
    const falls = g.sfx.filter((e) => e.name.startsWith('collapse_'));
    expect(falls.length).toBeGreaterThan(1);
    expect(falls.length).toBeLessThanOrEqual(8);
    expect(new Set(falls.map((e) => e.delay)).size).toBe(falls.length);
  });
});
