// 踏み台（設計書 §36）：叩かれた丸太の柵の内側に大工が据え、上に立つ守り手は柵に取りついた敵を柵越しに手の武器で突く。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Building, Settlement } from '../../src/game/types';
import { BUILD_DEFS, bodyRect, isGate, turnedHalf, DOOR_OUT } from '../../src/game/buildings';
import { chooseConstruction, damageBuilding, overlapsAny, tidySteps } from '../../src/game/village';
import * as Watch from '../../src/game/watch';
import * as Height from '../../src/game/height';
import * as Work from '../../src/game/work';
import { standCell, N_BLOCK } from '../../src/world/nav';
import { CELL, GRID_W } from '../../src/game/constants';
import { addAdults, fencedOf, jumpToDawn, jumpToDusk, newGame, noRaids, overlappingBuildings, run, teleport, toDay } from '../helpers/game';

/** 主人公のそばの柵の村（夜の襲撃は止める）。 */
function village(g: Game): Settlement {
  noRaids(g);
  const s = fencedOf(g);
  addAdults(g, s, 4);
  teleport(g, s.x, s.y);
  run(g, 1);
  return s;
}

/** 門でない、立っている丸太の柵で、内側に建物のない物。 */
function openFence(g: Game, s: Settlement): Building {
  return g.bOf(s).find((b) => b.type === 'palisade' && !isGate(b.type) && b.progress >= 1 && !b.broken
    && !g.bOf(s).some((o) => o !== b && !o.type.startsWith('palisade') && !o.type.startsWith('stonewall') && Math.abs(o.x - b.x) < o.w / 2 + 40 && Math.abs(o.y - b.y) < o.d / 2 + 40))!;
}

/** 柵 f を叩かれた柵にして、大工に踏み台を選ばせる（先に選ぶ建物は建て上げて進める）。建てかけのまま返す。 */
function planStep(g: Game, s: Settlement, f: Building): Building {
  f.struckNights = 3;
  for (const b of g.bOf(s)) if (b.progress < 1) g.removeBuilding(b);
  for (let i = 0; i < 12; i++) {
    s.stock.wood = 300; s.stock.stone = 0; s.stock.food = 300; // 石がなければ石壁に建て直さない（柵が残る）
    const b = chooseConstruction(g, s);
    if (!b || b.type === 'fencestep') { expect(b?.type, '大工が踏み台を選ぶ').toBe('fencestep'); return b!; }
    b.progress = 1;
  }
  throw new Error('踏み台を選ばない');
}

/** 柵 f の踏み台を建て上げる。 */
function buildStep(g: Game, s: Settlement, f: Building): Building {
  const st = planStep(g, s, f);
  st.progress = 1;
  g.navDirty = true;
  run(g, 0.1);
  return st;
}

/** 動かない、倒れない屍者。 */
function dummy(g: Game, at: { x: number; y: number }): Game['undead'][number] {
  const u = g.spawnUndead('zombie', at.x, at.y, -1);
  u.hp = 1e6; u.spd = 0;
  return u;
}

/** 柵の真ん中から外向きに d 離れた所。 */
function out(s: Settlement, b: { x: number; y: number }, d: number): { x: number; y: number } {
  const ox = b.x - s.x, oy = b.y - s.y, l = Math.hypot(ox, oy);
  return { x: b.x + (ox / l) * d, y: b.y + (oy / l) * d };
}

describe('踏み台を据える（§36）', () => {
  test('夜に叩かれた柵は、叩かれた夜の数を覚える（一晩に一度）', () => {
    const g = newGame();
    const s = village(g);
    const f = openFence(g, s);
    jumpToDusk(g);
    run(g, 1);
    const n0 = f.struckNights ?? 0;
    for (let i = 0; i < 5; i++) damageBuilding(g, f, 0.01);
    expect(f.struckNights).toBe(n0 + 1);
    jumpToDawn(g);
    jumpToDusk(g);
    run(g, 1);
    damageBuilding(g, f, 0.01);
    expect(f.struckNights).toBe(n0 + 2);
  });

  test('大工は、いちばん多く叩かれた丸太の柵の内側に、柵と同じ向きで踏み台を据える。踏み台は歩いて通れる', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const f = openFence(g, s);
    const st = buildStep(g, s, f);
    expect(st.fence).toBe(f.id);
    expect(st.rot).toBe(f.rot);
    expect(Math.hypot(st.x - s.x, st.y - s.y)).toBeLessThan(Math.hypot(f.x - s.x, f.y - s.y));
    // 踏み台の上も、柵のすぐ内側も、歩ける升目のまま（寄る所・塞ぐ所・継ぎはぎの立つ所が崩れない）。
    expect(standCell(g.world, st.x, st.y)).toBe(g.world.cellOf(st.x, st.y));
    // 同じ柵に二つ目は据えない。
    expect(chooseConstruction(g, s)?.type).not.toBe('fencestep');
  });

  test('踏み台は、横長の体の分だけ空いた所にしか据えない（脇の建物に重ねない）', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    // 南北の柵：踏み台は柵と同じ向きなので、長い辺が東西に向く。
    const f = g.bOf(s).find((b) => b.type === 'palisade' && b.progress >= 1 && !b.broken && Math.abs(Math.sin(Math.atan2(b.y - s.y, b.x - s.x))) > 0.9)!;
    for (const b of g.bOf(s)) if (b !== f && !b.type.startsWith('palisade') && Math.hypot(b.x - f.x, b.y - f.y) < 120) g.removeBuilding(b);
    // 据える所を確かめてから、踏み台の端に掛かる（細い向きの幅だけ見ると掛からない）所に篝火を建てておく。
    const at = planStep(g, s, f);
    const { x, y } = at, body = bodyRect(at);
    g.removeBuilding(at);
    const fire = g.addBuilding(s, 'brazier', body.x1 + BUILD_DEFS.brazier.w / 2 - 6, y, 0, true);
    expect(fire.x - x, '細い向きの幅だけ見ると掛からない所').toBeGreaterThan((at.d + fire.w) / 2 + 2);
    for (let i = 0; i < 12; i++) {
      s.stock.wood = 300; s.stock.stone = 0; s.stock.food = 300;
      const b = chooseConstruction(g, s);
      if (!b) break;
      b.progress = 1;
    }
    expect(g.building(fire.id)).toBeDefined();
    expect(overlappingBuildings(g).filter((o) => o.includes('fencestep'))).toEqual([]);
  });

  test('東西の柵の踏み台は、回した向きで空きを見る（南北に長い体を脇の建物に重ねない）', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    // 門の脇（東西）の柵：踏み台は柵と同じ向きに回るので、長い辺が南北に向く。
    const f = g.bOf(s).find((b) => b.type === 'palisade' && b.progress >= 1 && !b.broken && Math.abs(Math.cos(Math.atan2(b.y - s.y, b.x - s.x))) > 0.9)!;
    for (const b of g.bOf(s)) if (b !== f && !b.type.startsWith('palisade') && Math.hypot(b.x - f.x, b.y - f.y) < 120) g.removeBuilding(b);
    const at = planStep(g, s, f);
    const { x, y, w, d } = at, c = Math.abs(Math.cos(at.rot)), sn = Math.abs(Math.sin(at.rot));
    const hx = (c * w + sn * d) / 2, hy = (sn * w + c * d) / 2;
    expect(hy).toBeGreaterThan(hx);
    g.removeBuilding(at);
    // 踏み台の南北の端に掛かる所に篝火を建てる（回さない幅で見ると、掛からない）。
    const fire = g.addBuilding(s, 'brazier', x, y - hy - BUILD_DEFS.brazier.d / 2 + 6, 0, true);
    for (let i = 0; i < 12; i++) {
      s.stock.wood = 300; s.stock.stone = 0; s.stock.food = 300;
      const b = chooseConstruction(g, s);
      if (!b) break;
      b.progress = 1;
    }
    const r = bodyRect(fire);
    const hit = g.bOf(s).filter((b) => b.type === 'fencestep' && b.x + hx > r.x0 && b.x - hx < r.x1 && b.y + hy > r.y0 && b.y - hy < r.y1);
    expect(hit).toEqual([]);
  });

  test('ほかの建物を置く時も、東西の柵の踏み台は回した向きで見る（南北の脇に重ねない・東西の脇は塞がない）', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const f = g.bOf(s).find((b) => b.type === 'palisade' && b.progress >= 1 && !b.broken && Math.abs(Math.cos(Math.atan2(b.y - s.y, b.x - s.x))) > 0.9)!;
    const st = g.addBuilding(s, 'fencestep', f.x - Math.sign(f.x - s.x) * 20, f.y, f.rot, true);
    // 回した踏み台は南北に長い（回した枠の半分の幅 hx・半分の長さ hy）。
    const { hw: hx, hd: hy } = turnedHalf(st.w, st.d, st.rot);
    expect(hy).toBeGreaterThan(hx);
    const lot = BUILD_DEFS.well, margin = 10;
    // 南北の端に掛かる所：回さない枠（南北に細い）で見ると離れて見える。
    const north = st.y - hy - lot.d / 2 - margin + 4;
    expect(overlapsAny(g, s, st.x, north, lot.w, lot.d, margin, [st])).toBe(true);
    // 東西の脇の空いた所：回さない枠（東西に長い）で見ると塞がって見える。
    const side = st.x - Math.sign(f.x - s.x) * (hx + lot.w / 2 + margin + 4);
    expect(overlapsAny(g, s, side, st.y, lot.w, lot.d, margin, [st])).toBe(false);
  });

  test('重なりの助けは、回した踏み台の体の南北の端に建物が重なるのを見つける', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const f = g.bOf(s).find((b) => b.type === 'palisade' && b.progress >= 1 && !b.broken && Math.abs(Math.cos(Math.atan2(b.y - s.y, b.x - s.x))) > 0.9)!;
    for (const b of g.bOf(s)) if (b !== f && !b.type.startsWith('palisade') && Math.hypot(b.x - f.x, b.y - f.y) < 160) g.removeBuilding(b);
    const st = g.addBuilding(s, 'fencestep', f.x - Math.sign(f.x - s.x) * 20, f.y, f.rot, true);
    const well = g.addBuilding(s, 'well', st.x, 0, 0, true);
    const r = bodyRect(well);
    // 井戸の体の北の縁を、踏み台の南の端より 6 だけ内に入れる。
    well.y = st.y + st.w / 2 - 6 - (r.y0 - well.y);
    expect(overlappingBuildings(g).filter((o) => o.includes('fencestep'))).toHaveLength(1);
  });

  test('前の柵が無くなった（建て直した・輪を広げた）踏み台は片づけ、資材の半分が戻る', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const f = openFence(g, s);
    const st = buildStep(g, s, f);
    const w = s.stock.wood;
    g.removeBuilding(f);
    tidySteps(g, s);
    expect(g.building(st.id)).toBeUndefined();
    expect(s.stock.wood).toBeGreaterThan(w);
  });

  test.each([['北', -Math.PI / 2], ['南', Math.PI / 2], ['東', 0], ['西', Math.PI]])('%sの柵の踏み台も、大工は柵の線から外へ出ずに建て上げる（戸口が村の内側を向く）', (_, a) => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const turn = (b: Building) => Math.abs(Math.atan2(Math.sin(Math.atan2(b.y - s.y, b.x - s.x) - a), Math.cos(Math.atan2(b.y - s.y, b.x - s.x) - a)));
    const f = g.bOf(s).filter((b) => b.type === 'palisade' && b.progress >= 1 && !b.broken).sort((p, q) => turn(p) - turn(q))[0];
    expect(turn(f)).toBeLessThan(0.4);
    for (const b of g.bOf(s)) if (b !== f && !b.type.startsWith('palisade') && Math.hypot(b.x - f.x, b.y - f.y) < 120) g.removeBuilding(b);
    const st = planStep(g, s, f);
    const ox = f.x - s.x, oy = f.y - s.y, l = Math.hypot(ox, oy);
    // 柵の線から外向きに測った遠さ（負なら内側）。
    const outward = (p: { x: number; y: number }) => ((p.x - f.x) * ox + (p.y - f.y) * oy) / l;
    expect(outward({ x: st.doorX, y: st.doorY }), '戸口は柵の内側').toBeLessThan(-f.d / 2);
    // 建てる者がどこから歩き出すかを世界の成り行きに任せない（柵の外で仕事を取った者を数えない）。
    for (const r of g.rOf(s)) if (r.inside == null) { r.x = s.x; r.y = s.y; r.task = null; } // 建物の中の者は、もう村の中
    let far = -Infinity, builders = 0;
    const built = run(g, 90, {
      until: () => st.progress >= 1,
      each: () => {
        s.stock.wood = 300;
        for (const r of g.rOf(s)) if (r.task?.kind === 'build' && r.task.targetId === st.id) { builders++; far = Math.max(far, outward(r)); }
      },
    });
    expect(built, '建て上がる').toBe(true);
    expect(builders).toBeGreaterThan(0);
    expect(far, '大工は柵の線から外へ出ない').toBeLessThan(0);
  });

  test('主人公は、建てかけの踏み台をほかの普請と同じく手伝える', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const f = openFence(g, s);
    const st = planStep(g, s, f);
    expect(Work.buildBlocker(g, st)).toBeNull();
    const p0 = st.progress;
    expect(Work.startBuild(g, st)).toBeNull();
    run(g, 6, { until: () => g.body.channel == null });
    expect(st.progress).toBeGreaterThan(p0);
  });

  test.each(['体', '戸口'] as const)('踏み台は、%sの下が水や物で塞がった柵には据えず、次に多く叩かれた柵に据える', (part) => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    // 東西の柵（踏み台を回して据える）と、離れたもう一つの柵。
    const standing = g.bOf(s).filter((b) => b.type === 'palisade' && !isGate(b.type) && b.progress >= 1 && !b.broken);
    const f1 = standing.find((b) => Math.abs(Math.cos(Math.atan2(b.y - s.y, b.x - s.x))) > 0.9)!;
    const f2 = standing.find((b) => Math.hypot(b.x - f1.x, b.y - f1.y) > 200)!;
    for (const f of [f1, f2]) for (const b of g.bOf(s)) if (b !== f && !b.type.startsWith('palisade') && Math.hypot(b.x - f.x, b.y - f.y) < 120) g.removeBuilding(b);
    // f1 に据える所を確かめてから、体の真ん中か戸口のマスを塞ぐ。
    const at = planStep(g, s, f1);
    const { x, y, w, d, rot, doorX, doorY } = at;
    g.removeBuilding(at);
    let k = part === '体' ? g.world.cellOf(x, y) : g.world.cellOf(doorX, doorY);
    if (part === '戸口') {
      // 塞ぐのは、踏み台の体には掛からない戸口の側のマス（体だけを見ても塞がって見えない）。
      // 戸口のマスが体にも掛かるか（マスとの位置合わせによる）の時は、戸口の側の帯のほかのマス。
      const c = Math.cos(rot), sn = Math.sin(rot), side = Math.sign(-sn * (doorX - x) + c * (doorY - y)) || 1;
      const touchesBody = (kk: number) => {
        const x0 = (kk % GRID_W) * CELL, y0 = Math.floor(kk / GRID_W) * CELL;
        const cell = [[x0, y0], [x0 + CELL, y0], [x0 + CELL, y0 + CELL], [x0, y0 + CELL]];
        const body = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([a, b]) => [x + c * a - sn * b, y + sn * a + c * b]);
        return [[1, 0], [0, 1], [c, sn], [-sn, c]].every(([ax, ay]) => {
          const pa = cell.map(([px, py]) => px * ax + py * ay), pb = body.map(([px, py]) => px * ax + py * ay);
          return Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb)) > 1e-6;
        });
      };
      if (touchesBody(k)) {
        k = -1;
        const ly = side * (d / 2 + DOOR_OUT - 0.5);
        for (let lx = -w / 2; lx <= w / 2 && k < 0; lx += 1) {
          const kk = g.world.cellOf(x + c * lx - sn * ly, y + sn * lx + c * ly);
          if (!touchesBody(kk)) k = kk;
        }
      }
      expect(k).toBeGreaterThanOrEqual(0);
    }
    g.world.baseNav[k] = N_BLOCK;
    f1.struckNights = 3;
    f2.struckNights = 1;
    let st: Building | null = null;
    for (let i = 0; i < 12 && !st; i++) {
      s.stock.wood = 300; s.stock.stone = 0; s.stock.food = 300;
      const b = chooseConstruction(g, s);
      if (!b) break;
      if (b.type === 'fencestep') st = b;
      else b.progress = 1;
    }
    expect(st?.fence).toBe(f2.id);
  });

});

describe('踏み台の上から戦う（§36）', () => {
  test('叩かれている柵に踏み台があれば、夜番はその上に立ち、柵に取りついた敵を柵越しに手の武器で突く（矢を使わない）', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const f = openFence(g, s);
    buildStep(g, s, f);
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o) && o.job !== 'carpenter')!;
    g.watchDuty.set(s.id, { day: g.clock.day, rids: [r.id] });
    const post = Watch.postOf(g, s, r);
    r.x = post.x; r.y = post.y; r.inside = null; r.task = null;
    const at = out(s, f, 14);
    const u = dummy(g, at);
    const hp = u.hp, arrows = s.arrows ?? 0;
    run(g, 25, { each: () => { u.x = at.x; u.y = at.y; damageBuilding(g, f, 0.01); f.hp = f.maxHp; } });
    const p = Watch.perchOf(g, r);
    expect(p?.fence, '踏み台の上に立っている').toBe(f.id);
    expect(u.hp).toBeLessThan(hp);
    expect(s.arrows ?? 0).toBe(arrows);
    // 上に立つ者に、柵の外の屍者の爪は届かない（柵が人の背ほどあるので。§36）。
    expect(Height.preyResident(g, Height.R_GROUND, r)).toBe(false);
  });

  test('柵越しに届くのは、前の柵の外に取りついた敵だけ（柵の内の敵・離れた敵には届かない）', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const f = openFence(g, s);
    const st = buildStep(g, s, f);
    const p = Watch.perchAt(g, s, Watch.stepFoot(g, st).x, Watch.stepFoot(g, st).y)!;
    expect(p.fence).toBe(f.id);
    expect(Watch.overFence(g, p, out(s, f, 12))).toBe(true);
    expect(Watch.overFence(g, p, out(s, f, -20))).toBe(false); // 柵の内
    expect(Watch.overFence(g, p, out(s, f, 80))).toBe(false); // 遠い
    // 前の柵が破れれば、もう柵越しには戦わない（破れ目のそばの台が、届かない台にならないように）。
    f.broken = true;
    expect(Watch.overFence(g, p, out(s, f, 12))).toBe(false);
  });

  test('柵の前に取りついた敵がいなければ、踏み台の上からは柵の外の敵だけを弓で射る（柵の内の敵は射ない）', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const f = openFence(g, s);
    const st = buildStep(g, s, f);
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o) && o.job !== 'carpenter')!;
    g.watchDuty.set(s.id, { day: g.clock.day, rids: [r.id] });
    const foot = Watch.stepFoot(g, st);
    r.x = foot.x; r.y = foot.y; r.inside = null; r.task = null;
    g.watchPerch.set(r.id, { at: foot, perch: Watch.perchAt(g, s, foot.x, foot.y)!, h: 1, up: true });
    s.arrows = 20;
    const inside = out(s, f, -50);
    const u = dummy(g, inside);
    run(g, 4, { each: () => { u.x = inside.x; u.y = inside.y; } });
    expect(s.arrows).toBe(20);
  });

  test('柵越しに突く間と射る間で、振りかけ・引きかけを持ち越さない', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const f = openFence(g, s);
    const st = buildStep(g, s, f);
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o) && o.job !== 'carpenter')!;
    g.watchDuty.set(s.id, { day: g.clock.day, rids: [r.id] });
    const foot = Watch.stepFoot(g, st);
    r.x = foot.x; r.y = foot.y; r.inside = null; r.task = null;
    g.watchPerch.set(r.id, { at: foot, perch: Watch.perchAt(g, s, foot.x, foot.y)!, h: 1, up: true });
    s.arrows = 20;
    // 柵の前に寄った敵を射ている途中で（引き絞りかけ）、その敵が柵に取りつく。
    const near = out(s, f, 45), at = out(s, f, 12);
    const u = dummy(g, near);
    run(g, 0.4, { each: () => { u.x = near.x; u.y = near.y; } });
    expect(r.attackT, '弓を引いている').toBeGreaterThan(0);
    const a0 = s.arrows;
    u.x = at.x; u.y = at.y;
    run(g, 1 / 30, { each: () => { u.x = at.x; u.y = at.y; } });
    // 引きかけの弓を、突きの溜めとして持ち越さない（はじめから振り直す）。
    expect(r.attackT).toBeLessThan(0.1);
    expect(s.arrows).toBe(a0);
  });

  test('前の柵が破れたら、踏み台の上の者は降りる', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const f = openFence(g, s);
    const st = buildStep(g, s, f);
    jumpToDusk(g);
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o) && o.job !== 'carpenter')!;
    g.watchDuty.set(s.id, { day: g.clock.day, rids: [r.id] });
    const foot = Watch.stepFoot(g, st);
    r.x = foot.x; r.y = foot.y;
    const p = Watch.perchAt(g, s, foot.x, foot.y)!;
    g.watchPerch.set(r.id, { at: foot, perch: p, h: 1, up: true });
    run(g, 0.2);
    damageBuilding(g, f, f.hp + 1);
    run(g, 1);
    expect(Watch.perchOf(g, r)).toBeNull();
  });

  test('前の柵が破れた・塞がれた踏み台は、上がる所に数えない（上がっては降ろされるを繰り返さない）', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const f = openFence(g, s);
    const st = buildStep(g, s, f);
    const foot = Watch.stepFoot(g, st);
    expect(Watch.stepAt(g, s, foot)).toBe(true);
    f.plug = true;
    expect(Watch.stepAt(g, s, foot)).toBe(false);
    expect(Watch.perchAt(g, s, foot.x, foot.y)).toBeNull();
    f.plug = undefined;
    damageBuilding(g, f, f.hp + 1);
    expect(Watch.stepAt(g, s, foot)).toBe(false);
  });
});
