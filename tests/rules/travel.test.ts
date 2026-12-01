// 届ける・案内・儀式（設計書 §5・§14）：ほかの集落に手渡しで納める・食料を受け取る・運べる量・聖堂を移す儀式・
// 移り住みを頼む・流れ者に「ついて来い」と言う・連れていける人数。道を歩いて連れていく所は flows/escort.test.ts。
import { describe, expect, test } from 'vitest';
import * as Ex from '../../src/game/expedition';
import * as Travel from '../../src/game/travel';
import * as Jobs from '../../src/game/jobs';
import { canReach } from '../../src/game/settlement';
import { newGame, run, teleport, toDay, fieldSpot, moat, reload, adultOf } from '../helpers/game';

const fencedOf = (g: ReturnType<typeof newGame>) => g.settlements.find((s) => s.knightId != null)!;
const campOf = (g: ReturnType<typeof newGame>) => g.settlements.find((s) => s !== g.home && s.knightId == null)!;

describe('届ける', () => {
  test('縛られていない集落には自動では納めず、聖堂・倉庫で手渡しで納める', () => {
    const g = newGame();
    const vs = fencedOf(g);
    teleport(g, vs.x, vs.y + 40);
    g.knight.carrying = { iron: 6 };
    run(g, 1);
    expect(g.knight.carrying.iron).toBe(6); // S3-21
    const iron0 = vs.stock.iron;
    Ex.deliver(g, vs);
    // S3-22
    expect(vs.stock.iron).toBe(iron0 + 6);
    expect(Ex.load(g)).toBe(0);
  });

  test('食料は縛られている集落の蓄えからだけ受け取れる', () => {
    const g = newGame();
    expect(Ex.takeFood(g, fencedOf(g), 5)).toMatch(/^縛られている/); // S3-23
    const hm = g.home;
    hm.stock.food = 20;
    Ex.takeFood(g, hm, 5);
    // S3-24
    expect(g.knight.carrying.food).toBe(5);
    expect(hm.stock.food).toBe(15);
  });

  test('鉄と食料を合わせて 10 までで、上限を超えては受け取れない', () => {
    const g = newGame();
    const hm = g.home;
    hm.stock.food = 20;
    g.knight.carrying = { iron: 7 };
    Ex.takeFood(g, hm, 5);
    // S3-25
    expect(Ex.load(g)).toBe(10);
    expect(g.knight.carrying.food).toBe(3);
    expect(Ex.takeFood(g, hm, 5)).toMatch(/^これ以上/); // S3-26
  });
});

describe('聖堂を移す儀式', () => {
  test('騎士のいる聖堂では儀式ができず、騎士のいない聖堂では昼にでき、縛られる聖堂が移る', () => {
    const g = newGame();
    const vs = fencedOf(g), cs = campOf(g);
    expect(Ex.riteBlocker(g, vs)).not.toBeNull(); // S3-27
    toDay(g);
    teleport(g, cs.x, cs.y + 40);
    expect(Ex.riteBlocker(g, cs)).toBeNull(); // S3-28
    Ex.startRite(g, cs);
    run(g, Ex.RITE_TIME + 0.5);
    expect(g.boundSid).toBe(cs.id); // S3-29
  });
});

describe('案内', () => {
  test('訪れた集落は覚えている', () => {
    // S3-32
    const g = newGame();
    const vs = fencedOf(g);
    expect(vs.seen).toBeFalsy();
    teleport(g, vs.x, vs.y + 40);
    run(g, 1);
    expect(vs.seen).toBeTruthy();
  });

  test('縛られている集落の住民に、移り住みを頼める（騎士の後についてくる）', () => {
    // S3-33
    const g = newGame();
    const vs = fencedOf(g);
    const asked = g.rOf(g.home).find((r) => r.age >= 15)!;
    const msg = Travel.askToMove(g, asked, vs);
    expect(asked.trip?.follow, msg).toBe(true);
    expect(asked.sid).toBe(-1);
    expect(asked.trip?.to).toBe(vs.id);
  });

  test('流れ者に「ついて来い」と言える', () => {
    // S3-35
    const g = newGame();
    toDay(g);
    const spot = fieldSpot(g, g.home);
    teleport(g, spot.x, spot.y);
    const w = Travel.spawnWanderer(g)!;
    w.x = g.knight.x + 20; w.y = g.knight.y + 10; w.path = [];
    expect(Travel.follow(g, w, true)).toContain('ついてくる');
  });

  test('連れていけるのは 3 人までで、4 人目には断られる', () => {
    // S3-37（書き換え：定数を見るだけでなく、4 人目が断られることを試す）
    const g = newGame();
    toDay(g);
    const spot = fieldSpot(g, g.home);
    teleport(g, spot.x, spot.y);
    const ws = [0, 1, 2, 3].map(() => { const w = Travel.spawnWanderer(g)!; w.x = g.knight.x + 20; w.y = g.knight.y + 10; w.path = []; return w; });
    for (const w of ws.slice(0, 3)) expect(Travel.follow(g, w, true)).toContain('ついてくる');
    expect(Travel.FOLLOW_MAX).toBe(3);
    expect(Travel.follow(g, ws[3], true)).toContain('3人まで');
    expect(ws[3].trip?.follow).toBeFalsy();
    expect(Travel.askToMove(g, g.rOf(g.home).find((r) => r.age >= 15)!, fencedOf(g))).toContain('3人まで');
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

  test('追い返された流れ者は、歩いて行けない集落を次の行き先に選ばない', () => {
    const g = newGame();
    const b = campOf(g);
    moat(g, b);
    const w = Travel.spawnWanderer(g)!;
    w.x = g.home.x + 300; w.y = g.home.y;
    for (let i = 0; i < 20; i++) {
      w.trip!.waitAt = g.home.id;
      Travel.refuseWanderer(g, w);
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
    expect(r.path.length).toBeGreaterThan(0);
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
