// 届ける・道中を守る：ほかの集落に手渡しで納める・食料を受け取る・運べる量・
// 流れ者の道中を守る・連れていける人数。道を歩いて連れていく所は flows/escort.test.ts。
import { describe, expect, test } from 'vitest';
import * as Ex from '../../src/game/expedition';
import * as UndeadSys from '../../src/game/undead';
import * as Travel from '../../src/game/travel';
import * as Jobs from '../../src/game/jobs';
import { canReach, inRing } from '../../src/game/settlement';
import * as Village from '../../src/game/village';
import { cellCenter, N_BLOCK } from '../../src/world/nav';
import { CELL, GRID_W, DETAIL_NEAR, WORLD_W, WORLD_H } from '../../src/game/constants';
import { newGame, run, teleport, toDay, jumpToDusk, place, fieldSpot, moat, reload, adultOf, fencedOf, campOf, noRaids, addAdults } from '../helpers/game';
import * as Watch from '../../src/game/watch';
import { dayLen, nightLen } from '../../src/game/time';
import { PathJob } from '../../src/world/nav';
import { STEP } from '../helpers/game';

describe('届ける', () => {
  test('ほかの集落には自動では納めず、聖堂・倉庫で手渡しで納める', () => {
    const g = newGame();
    const vs = fencedOf(g);
    teleport(g, vs.x, vs.y + 40);
    g.body.carrying = { iron: 6 };
    run(g, 1);
    expect(g.body.carrying.iron).toBe(6);
    const iron0 = vs.stock.iron;
    Ex.deliver(g, vs);
    expect(vs.stock.iron).toBe(iron0 + 6);
    expect(Ex.load(g)).toBe(0);
  });

  test('食料は自分の集落の蓄えからだけ受け取れる', () => {
    const g = newGame();
    expect(Ex.takeFood(g, fencedOf(g), 5)).toMatch(/^自分の集落/);
    const hm = g.home;
    hm.stock.food = 20;
    Ex.takeFood(g, hm, 5);
    expect(g.body.carrying.food).toBe(5);
    expect(hm.stock.food).toBe(15);
  });

  test('鉄と食料を重さ 20 までで、上限を超えては受け取れない', () => {
    const g = newGame();
    const hm = g.home;
    hm.stock.food = 20;
    g.body.carrying = { iron: 8 };
    Ex.takeFood(g, hm, 5);
    expect(Ex.load(g)).toBe(20);
    expect(g.body.carrying.food).toBe(4);
    expect(Ex.takeFood(g, hm, 5)).toMatch(/^これ以上/);
  });
});

describe('道中を守る', () => {
  test('訪れた集落は覚えている', () => {
    const g = newGame();
    const vs = fencedOf(g);
    expect(vs.seen).toBeFalsy();
    teleport(g, vs.x, vs.y + 40);
    run(g, 1);
    expect(vs.seen).toBeTruthy();
  });

  test('主人公の集落に来た流れ者も、住民が迎えるか決める（門の外で主人公を待たない）', () => {
    const g = newGame();
    toDay(g);
    g.home.stock.food = 999;
    const w = Travel.spawnWanderer(g)!;
    const gate = g.home.gates[0];
    w.x = gate.x + Math.cos(gate.angle) * 40; w.y = gate.y + Math.sin(gate.angle) * 40; w.path = [];
    Travel.startTrip(g, w, 'wanderer', g.home, g.home.x, g.home.y);
    teleport(g, g.home.x + 600, g.home.y);
    expect(run(g, 60, { until: () => w.sid === g.home.id })).toBe(true);
  });

  test('守って歩いている人は、行き先でない集落に入っても住みつかない', () => {
    const g = newGame();
    toDay(g);
    const other = fencedOf(g);
    const w = Travel.spawnWanderer(g)!;
    Travel.startTrip(g, w, 'wanderer', other, other.x, other.y);
    teleport(g, g.home.x, g.home.y + 20);
    w.x = g.body.x + 10; w.y = g.body.y; w.path = [];
    Travel.follow(g, w, true);
    run(g, 3);
    expect(w.sid).toBe(-1);
    expect(w.trip?.follow).toBe(true);
  });

  test('住民が追い出した者は、守って連れてきても行き先の住民が迎えない', () => {
    const g = newGame();
    toDay(g);
    g.home.stock.food = 999;
    const w = Travel.spawnWanderer(g)!;
    w.banishedFrom = [g.home.id];
    Travel.startTrip(g, w, 'wanderer', g.home, g.home.x, g.home.y);
    teleport(g, g.home.x, g.home.y + 20);
    w.x = g.body.x + 10; w.y = g.body.y; w.path = [];
    Travel.follow(g, w, true);
    run(g, 3);
    expect(w.sid).toBe(-1);
    expect(w.trip?.follow).toBeFalsy();
    expect(w.trip?.to).not.toBe(g.home.id);
  });

  test('屍者は旅の途中の人も狙う（ほかの集落へ向かう夜襲の死者も。その集落の住民でない人は狙わない）', () => {
    const g = newGame();
    toDay(g);
    teleport(g, 60, 60);
    const w = Travel.spawnWanderer(g)!;
    const raider = UndeadSys.spawn(g, 'zombie', w.x + 30, w.y, -1);
    raider.sid = g.home.id;
    UndeadSys.chooseTarget(g, raider);
    expect([raider.targetKind, raider.targetId]).toEqual(['resident', w.id]);
    const other = fencedOf(g);
    w.sid = other.id;
    raider.targetKind = 'none';
    UndeadSys.chooseTarget(g, raider);
    expect([raider.targetKind, raider.targetId]).not.toEqual(['resident', w.id]);
  });

  test('行き先のない旅・行き先へ歩いて行けない旅は、守れない', () => {
    const g = newGame();
    toDay(g);
    const b = campOf(g);
    const w = Travel.spawnWanderer(g)!;
    Travel.startTrip(g, w, 'wanderer', undefined, w.x, w.y);
    expect(Travel.follow(g, w, true)).toContain('行き先を決めかねている');
    moat(g, b);
    Travel.startTrip(g, w, 'wanderer', b, b.x, b.y);
    expect(Travel.follow(g, w, true)).toContain('歩いて行けない');
    expect(w.trip?.follow).toBeFalsy();
  });

  test('守っている間に行き先が落ちたら、守るのをやめる', () => {
    const g = newGame();
    toDay(g);
    const other = fencedOf(g);
    const w = Travel.spawnWanderer(g)!;
    Travel.startTrip(g, w, 'wanderer', other, other.x, other.y);
    teleport(g, g.home.x + 300, g.home.y);
    w.x = g.body.x + 10; w.y = g.body.y; w.path = [];
    Travel.follow(g, w, true);
    other.fallen = true;
    run(g, 1);
    expect(w.trip?.follow).toBeFalsy();
  });

  test('追い出した集落へ移り住もうとした人は、門の外で追い返され、流れ者として次の集落に任せる', () => {
    const g = newGame();
    toDay(g);
    const r = adultOf(g, g.home)!;
    const vs = fencedOf(g);
    r.banishedFrom = [vs.id];
    Travel.startTrip(g, r, 'migrant', vs, vs.x, vs.y);
    teleport(g, vs.x, vs.y + 20);
    r.x = g.body.x + 10; r.y = g.body.y; r.path = [];
    Travel.follow(g, r, true);
    run(g, 3);
    expect(r.sid).not.toBe(vs.id);
    expect(r.alive).toBe(true);
    expect(r.trip?.kind).toBe('wanderer');
  });

  test('流れ者の道中を守れる（後についてくる）', () => {
    const g = newGame();
    toDay(g);
    const spot = fieldSpot(g, g.home);
    teleport(g, spot.x, spot.y);
    const w = Travel.spawnWanderer(g)!;
    w.x = g.body.x + 20; w.y = g.body.y + 10; w.path = [];
    expect(Travel.follow(g, w, true)).toContain('ついてくる');
  });

  test('連れていけるのは 3 人までで、4 人目には断られる', () => {
    // 定数を見るだけでなく、4 人目が断られることを試す。
    const g = newGame();
    toDay(g);
    const spot = fieldSpot(g, g.home);
    teleport(g, spot.x, spot.y);
    const ws = [0, 1, 2, 3].map(() => { const w = Travel.spawnWanderer(g)!; w.x = g.body.x + 20; w.y = g.body.y + 10; w.path = []; return w; });
    for (const w of ws.slice(0, 3)) expect(Travel.follow(g, w, true)).toContain('ついてくる');
    expect(Travel.FOLLOW_MAX).toBe(3);
    expect(Travel.follow(g, ws[3], true)).toContain('3人まで');
    expect(ws[3].trip?.follow).toBeFalsy();
  });
});

describe('川を渡れない旅（橋も浅瀬もない川向こうの集落）', () => {
  /** 家の集落の大人を、行き先 to へ移り住む旅に出す。 */
  const migrant = (g: ReturnType<typeof newGame>, to: ReturnType<typeof campOf>) => {
    const r = adultOf(g, g.home)!;
    Travel.startTrip(g, r, 'migrant', to, to.x, to.y);
    return r;
  };

  test('堀で囲んだ集落へは歩いて行けず、川が凍れば行ける', () => {
    const g = newGame();
    const b = campOf(g);
    expect(canReach(g, g.home.x, g.home.y, b)).toBe(true);
    moat(g, b);
    expect(canReach(g, g.home.x, g.home.y, b)).toBe(false);
    g.world.setRiverMode('frozen');
    expect(canReach(g, g.home.x, g.home.y, b)).toBe(true);
  });

  test('行商人は、歩いて行けない集落へは荷を運ばない', () => {
    const g = newGame();
    const b = campOf(g);
    for (const s of g.settlements) s.stock.food = 999;
    b.stock.food = 0;
    expect(Jobs.tradePlan(g, g.home)?.to).toBe(b);
    moat(g, b);
    expect(Jobs.tradePlan(g, g.home)?.to).not.toBe(b);
  });

  test('生まれた流れ者は、どれも行き先の集落へ歩いて行ける所にいる', () => {
    const g = newGame();
    moat(g, campOf(g));
    let n = 0;
    for (let i = 0; i < 40; i++) {
      const w = Travel.spawnWanderer(g);
      if (!w) continue;
      n++;
      expect(canReach(g, w.x, w.y, g.settlement(w.trip!.to)!)).toBe(true);
    }
    expect(n).toBeGreaterThan(10);
  });

  test('迎えられなかった流れ者は、歩いて行けない集落を次の行き先に選ばない', () => {
    const g = newGame();
    const b = campOf(g);
    moat(g, b);
    // 行き先が乱数で堀の中の集落になると生まれないので、生まれるまで引き直す。
    let w = Travel.spawnWanderer(g);
    for (let i = 0; i < 20 && !w; i++) w = Travel.spawnWanderer(g);
    if (!w) throw new Error('流れ者が生まれない');
    w.x = g.home.x + 300; w.y = g.home.y;
    for (let i = 0; i < 20; i++) {
      Travel.moveOn(g, w, g.home);
      expect(w.alive).toBe(true);
      expect(w.trip!.to).not.toBe(b.id);
    }
  });

  test('旅の途中で行き先へ渡れなくなった人は、水をすり抜けずに岸で待ち、川が凍ればまた歩き出す', () => {
    const g = newGame();
    toDay(g);
    const b = campOf(g);
    const r = migrant(g, b);
    run(g, 1);
    expect(r.trip!.stuck).toBeUndefined();
    const inner = moat(g, b);
    run(g, 30);
    expect(r.trip!.stuck).toBe(g.clock.day);
    expect(r.trip!.to).toBe(b.id);
    // 堀の外側にとどまる（以前は道が空になると、行き先へまっすぐ水の上を歩いた）。
    expect(Math.hypot(r.x - b.x, r.y - b.y)).toBeGreaterThan(inner);
    expect(r.record.some((n) => n.text.includes('川を渡れずに足止め'))).toBe(true);
    // 夜明けに川の様子が変わる時と同じく、通り道を作り直させる。
    g.world.setRiverMode('frozen');
    g.navDirty = true;
    run(g, 0.2);
    expect(r.trip!.stuck).toBeUndefined();
    // 道は何フレームかに分けて引く。
    expect(run(g, 5, { until: () => r.pathFor === 'trip' && r.path.length > 0 })).toBe(true);
  });

  test('旅の途中で道の上に建った家はすり抜けず、回り道をする', () => {
    const g = newGame();
    toDay(g);
    const b = campOf(g);
    const r = migrant(g, b);
    run(g, 1);
    // 道の先（集落の外の野）に家を建てる。
    const w = g.world;
    const at = r.path.findIndex((k, i) => i > 30 && !inRing(g.home, cellCenter(k).x, cellCenter(k).y, 60));
    expect(at).toBeGreaterThan(0);
    const c = cellCenter(r.path[at]);
    for (let gy = Math.floor((c.y - 60) / CELL); gy <= Math.floor((c.y + 60) / CELL); gy++)
      for (let gx = Math.floor((c.x - 60) / CELL); gx <= Math.floor((c.x + 60) / CELL); gx++) w.baseNav[gx + gy * GRID_W] = 0;
    const h = g.addBuilding(g.home, 'house', c.x, c.y, 0, true);
    Village.rebuildNav(g);
    expect(r.path.some((k) => w.navOwner[k] === h.id), '引いてあった道は家を通る').toBe(true);
    let inside = 0;
    run(g, 40, { each: () => { if (w.navOwner[w.cellOf(r.x, r.y)] === h.id) inside++; } });
    expect(inside, '家の中を歩かない').toBe(0);
    expect(Math.hypot(r.x - c.x, r.y - c.y), '家の先へ進んでいる').toBeGreaterThan(40);
  });

  test(`${Travel.WAIT_DAYS} 日待っても渡れなければ、行ける別の集落へ行き先を変える`, () => {
    const g = newGame();
    toDay(g);
    const b = campOf(g);
    moat(g, b);
    const r = migrant(g, b);
    run(g, 0.2);
    expect(r.trip!.stuck).toBe(g.clock.day);
    r.trip!.stuck = g.clock.day - Travel.WAIT_DAYS;
    run(g, 0.2);
    expect(r.alive).toBe(true);
    expect(r.trip!.stuck).toBeUndefined();
    expect(r.trip!.to).not.toBe(b.id);
    expect(canReach(g, r.x, r.y, g.settlement(r.trip!.to)!)).toBe(true);
  });

  test('荷を届けに行く途中で足止めされた行商人は、待ちくたびれたら荷を持って家へ戻る', () => {
    const g = newGame();
    toDay(g);
    const b = campOf(g);
    moat(g, b);
    const r = adultOf(g, g.home)!;
    Travel.startTrip(g, r, 'peddler', b, b.x, b.y);
    r.carrying = { res: 'food', amt: 10 };
    run(g, 0.2);
    r.trip!.stuck = g.clock.day - Travel.WAIT_DAYS;
    run(g, 0.2);
    expect(r.trip!.kind).toBe('peddler');
    expect(r.trip!.back).toBe(true);
    expect(r.trip!.to).toBe(g.home.id);
    expect(r.carrying).toEqual({ res: 'food', amt: 10 });
  });

  test('読み込んだ保存でも、渡れない行き先へ向かう旅人は岸で待つ', () => {
    const g = newGame();
    toDay(g);
    const b = campOf(g);
    const r = migrant(g, b);
    moat(g, b);
    const g2 = reload(g);
    const inner = moat(g2, g2.settlement(b.id)!);
    const r2 = g2.resident(r.id)!;
    run(g2, 30);
    expect(r2.trip!.stuck).toBe(g2.clock.day);
    // 岸までは歩くが、堀は越えない。
    expect(Math.hypot(r2.x - b.x, r2.y - b.y)).toBeGreaterThan(inner);
  });
});

describe('旅に出る', () => {
  test('見張り台の上の住民が旅に出れば、登り口に下りてから出る（台の上に描かれ続けない）', () => {
    const g = newGame();
    noRaids(g);
    const s = fencedOf(g);
    addAdults(g, s, 4);
    teleport(g, s.x, s.y);
    run(g, 1);
    const tower = g.bOf(s).find((b) => b.type === 'watchtower')!;
    expect(tower, '柵の村に見張り台がある').toBeTruthy();
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o) && o.id !== g.heroRid)!;
    const rp = Watch.perchAt(g, s, tower.doorX, tower.doorY)!;
    g.watchPerch.set(r.id, { at: { x: rp.foot.x, y: rp.foot.y }, perch: rp, h: 1, up: true });
    Watch.climb(g, s, r, rp.foot, 0.01);
    const to = g.settlements.find((o) => o !== s && !o.fallen)!;
    Travel.startTrip(g, r, 'migrant', to, to.x, to.y);
    expect(g.watchPerch.has(r.id)).toBe(false);
    expect(Watch.poseOf(g, r)).toBeNull();
    expect(Math.hypot(r.x - rp.foot.x, r.y - rp.foot.y)).toBeLessThan(0.01);
  });

  /** 自分の集落の大人を二人、ほかの集落への旅に出す。 */
  const twoTravellers = (g: ReturnType<typeof newGame>) => {
    const to = g.settlements.find((o) => o !== g.home && !o.fallen && canReach(g, g.home.x, g.home.y, o))!;
    const rs = g.rOf(g.home).filter((o) => o.id !== g.heroRid && o.age >= 15).slice(0, 2);
    expect(rs.length).toBe(2);
    for (const r of rs) Travel.startTrip(g, r, 'migrant', to, to.x, to.y);
    return rs;
  };

  test('旅の道はその場では引かず、旅人のフレームで一人ずつ（何フレームかかけて）引く。引き終えるまではその場で待つ', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const [a, b] = twoTravellers(g);
    expect(a.pathFor).toBe('trip?');
    expect(b.pathFor).toBe('trip?');
    const bx = b.x, by = b.y;
    // 先の人の道を引き終えるまで、後の人は道を探してもらえず、動かない（先の人が引き終えたフレームに量が余れば、後の人も引き始める）。
    let waited = true;
    expect(run(g, 5, { step: STEP, each: () => { if (b.pathFor !== 'trip?' || b.x !== bx || b.y !== by) waited = false; }, until: () => a.pathFor === 'trip' })).toBe(true);
    expect(waited).toBe(true);
    expect(a.path.length).toBeGreaterThan(0);
    expect(run(g, 5, { step: STEP, until: () => b.pathFor === 'trip' })).toBe(true);
    expect(b.path.length).toBeGreaterThan(0);
  });

  test('夜が明けた 1 フレームでは道を引かず、次のフレームから引く', () => {
    const g = newGame();
    noRaids(g);
    const d = g.clock.day;
    g.clock.t = dayLen(g.cal, d) + nightLen(g.cal, d) - STEP / 2;
    const [a] = twoTravellers(g);
    g.update(STEP, null);
    expect(g.clock.day).toBe(d + 1);
    expect(a.pathFor).toBe('trip?');
    g.update(STEP, null);
    expect(a.pathFor).toBe('trip');
  });

  test('道を待っている旅人は、保存して読み込んでも、続きのフレームで道を引く', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const [a] = twoTravellers(g);
    const g2 = reload(g);
    const a2 = g2.resident(a.id)!;
    expect(a2.pathFor).toBe('trip?');
    g2.update(STEP, null);
    expect(a2.pathFor).toBe('trip');
    expect(a2.path.length).toBeGreaterThan(0);
  });

  test('聖堂へ逃げかけて別の道（聖堂への道）を持ったままの旅人は、旅の道を引き直す（聖堂への道の続きで、まっすぐ歩かない）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const [a] = twoTravellers(g);
    expect(run(g, 5, { step: STEP, until: () => a.pathFor === 'trip' })).toBe(true);
    // 聖堂へ逃げかけた時の、住民の歩みの道（行き先と地面のバージョンのキー）。
    a.pathFor = `${Math.round(a.x)},${Math.round(a.y - 50)},${g.world.navVersion}`;
    a.path = [];
    g.update(STEP, null);
    expect(['trip?', 'trip']).toContain(a.pathFor);
    expect(run(g, 5, { step: STEP, until: () => a.pathFor === 'trip' && a.path.length > 0 })).toBe(true);
  });

  test('夜に聖堂へ逃げ始めた旅人は、主人公の近さの境目の外へ出ても逃げ続ける（境目で逃げると旅を行き来して、道を引き直し続けない）', () => {
    const g0 = newGame();
    noRaids(g0);
    toDay(g0);
    const [a0] = twoTravellers(g0);
    expect(run(g0, 5, { step: STEP, until: () => a0.pathFor === 'trip' })).toBe(true);
    jumpToDusk(g0);
    run(g0, 2, { step: STEP, until: () => a0.state === 'flee' });
    expect(a0.state).toBe('flee');
    // 逃げている途中は、保存して読み込んでも逃げ続ける。
    const g = reload(g0), a = g.resident(a0.id)!;
    // 主人公を、旅人からちょうど近さの境目の外に置き続ける（世界の真ん中の向きに）。
    const toward = Math.atan2(WORLD_H / 2 - a.y, WORLD_W / 2 - a.x);
    let replanned = false;
    run(g, 3, {
      step: STEP,
      each: () => {
        place(g, a.x + Math.cos(toward) * (DETAIL_NEAR + 50), a.y + Math.sin(toward) * (DETAIL_NEAR + 50));
        if (a.pathFor === 'trip?' || a.pathFor === 'trip') replanned = true;
      },
    });
    expect(replanned).toBe(false);
    expect(['flee', 'inside']).toContain(a.state);
  });

  test('夜に逃げ込む聖堂の戸口へ道のない旅人は、離れた所から聖堂の中へ飛んで入らない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const [a] = twoTravellers(g);
    // 集落から離れた所まで歩かせる（聖堂のそばでは、すぐ逃げ込んでしまう）。
    expect(run(g, 60, { step: STEP, until: () => Math.hypot(a.x - g.home.x, a.y - g.home.y) > 500 })).toBe(true);
    jumpToDusk(g);
    run(g, 2, { step: STEP, until: () => a.state === 'flee' });
    expect(a.state).toBe('flee');
    // 旅人のまわりを塞ぐ（囲いの中は空いているが、外へは出られない）。
    const w = g.world, c = w.cellOf(a.x, a.y);
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === 2) w.nav[c + dy * GRID_W + dx] = N_BLOCK;
    w.navVersion++;
    const x0 = a.x, y0 = a.y;
    run(g, 10, { step: STEP });
    expect(a.trip!.shelter).toBeUndefined();
    expect(Math.hypot(a.x - x0, a.y - y0)).toBeLessThan(3 * CELL);
  });

  test('道を引きかけの旅人が聖堂に入る（道を待つ所まで来ない）と、引きかけの道を放し、ほかの旅人が引ける', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const [a, b] = twoTravellers(g);
    // 引きかけの道を作る（少しだけ探した経路探索）。
    const job = new PathJob(g.world, a.x, a.y, a.trip!.tx, a.trip!.ty, -1, 400000);
    job.step(1);
    expect(job.done).toBe(false);
    g.tripPlan = { rid: a.id, tx: a.trip!.tx, ty: a.trip!.ty, job };
    a.trip!.shelter = g.home.id;
    g.update(STEP, null);
    expect(g.tripPlan?.rid).not.toBe(a.id);
    expect(run(g, 5, { step: STEP, until: () => b.pathFor === 'trip' })).toBe(true);
  });
});


test('旅人は出発順によらず住民の順に動く。途中で一人が到着しても次の一人を飛ばさない', () => {
  const g = newGame();
  toDay(g);
  const [a, b] = addAdults(g, g.home, 2);
  const s = fencedOf(g);
  for (const r of [b, a]) Travel.startTrip(g, r, 'migrant', s, s.x, s.y, { follow: true });
  expect(g.traveling.filter(r => r === a || r === b)).toEqual([a, b]);
  const h = reload(g);
  const first = h.resident(a.id)!, second = h.resident(b.id)!;
  expect(h.traveling).toContain(first);
  h.body.x = s.x; h.body.y = s.y;
  first.x = s.x; first.y = s.y;
  second.sayT = 2;
  Travel.update(h, STEP);
  expect(h.traveling).not.toContain(first);
  expect(h.rOf(h.settlement(s.id)!)).toContain(first);
  expect(second.sayT).toBeCloseTo(2 - STEP);
});
