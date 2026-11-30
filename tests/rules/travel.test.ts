// 届ける・案内・儀式（設計書 §5・§14）：ほかの集落に手渡しで納める・食料を受け取る・運べる量・聖堂を移す儀式・
// 移り住みを頼む・流れ者に「ついて来い」と言う・連れていける人数。道を歩いて連れていく所は flows/escort.test.ts。
import { describe, expect, test } from 'vitest';
import * as Ex from '../../src/game/expedition';
import * as Travel from '../../src/game/travel';
import { newGame, run, teleport, toDay, fieldSpot } from '../helpers/game';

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
