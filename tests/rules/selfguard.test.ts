// 住民が、主人公がいなくても死霊と鴉から身を守る（設計書 §19・§28・§36）。
// 家の中で死霊に啜られたら起きて聖堂へ逃げ、叫びを聞いた近くの夜番と騎士が駆けつける。灯りの中では死霊の啜る力が弱まる。
// 鴉につつかれたら亡骸から離れ、鴉の群がる亡骸のそばを避ける。死霊に人を奪われた集落は家々の間に篝火を足し、狩人は鴉を射る。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Corpse, Resident } from '../../src/game/types';
import * as UndeadSys from '../../src/game/undead';
import * as Funeral from '../../src/game/funeral';
import * as Residents from '../../src/game/residents';
import * as Village from '../../src/game/village';
import * as Watch from '../../src/game/watch';
import { chapelOf } from '../../src/game/settlement';
import { CROW } from '../../src/game/undead';
import { newGame, run, addAdults, noRaids, toDay, toDusk, standSpot, fencedOf } from '../helpers/game';

/** 主人公の集落の家に、大人を二人入れる（夜）。 */
function sleepers(g: Game): { a: Resident; b: Resident; house: NonNullable<ReturnType<Game['building']>> } {
  const s = g.home;
  const house = g.bOf(s).find((o) => o.type === 'house' && o.progress >= 1)!;
  const [a, b] = addAdults(g, s, 2);
  for (const r of [a, b]) { Residents.leave(g, r); r.task = null; Residents.enter(g, r, house); }
  return { a, b, house };
}

/** 主人公の集落の田畑の内に、弔われていない亡骸を置き、鴉の群れを降ろす。 */
function crowedCorpse(g: Game): Corpse {
  const s = g.home;
  const p = standSpot(g, s.x, s.y, 230, (x, y) => !g.bOf(s).some((b) => Math.hypot(b.x - x, b.y - y) < 60))!;
  const [r] = addAdults(g, s, 1);
  Residents.leave(g, r);
  r.task = null; r.x = p.x; r.y = p.y;
  r.alive = false;
  const c = Funeral.addCorpse(g, r, false);
  UndeadSys.spawnFlock(g, c, 4);
  return c;
}

describe('死霊から身を守る（§19・§36）', () => {
  test('家の中で死霊に啜られたら、同じ屋根の下の人と聖堂へ逃げ、叫びは近くの夜番と騎士にだけ届く', () => {
    const g = newGame();
    noRaids(g);
    toDusk(g);
    g.undead.length = 0;
    const { a, b, house } = sleepers(g);
    Residents.hurtResident(g, a, 1, 'wraith');
    const ch = chapelOf(g, g.home)!;
    for (const r of [a, b]) {
      expect(r.inside).toBeNull();
      expect(r.task?.kind).toBe('flee');
      expect(r.task?.targetId).toBe(ch.id);
    }
    expect(Watch.callOf(g, g.home, house.doorX + 40, house.doorY)).not.toBeNull();
    expect(Watch.callOf(g, g.home, house.doorX + 2000, house.doorY)).toBeNull();
    // 警鐘は鳴らさない（死霊は柵の内の敵に数えない）。
    expect(Watch.alarmOf(g, g.home)).toBeNull();
  });

  test('外に屍者がうろついていれば、家を出ずに叫ぶだけ', () => {
    const g = newGame();
    noRaids(g);
    toDusk(g);
    g.undead.length = 0;
    const { a, house } = sleepers(g);
    UndeadSys.spawn(g, 'zombie', house.doorX + 20, house.doorY + 20, -1);
    Residents.hurtResident(g, a, 1, 'wraith');
    expect(a.inside).toBe(house.id);
    expect(Watch.callOf(g, g.home, house.doorX, house.doorY)).not.toBeNull();
  });

  test('灯りの中では、死霊の啜る力が弱まる', () => {
    expect(UndeadSys.wraithDim(0)).toBe(1);
    expect(UndeadSys.wraithDim(1)).toBeLessThan(0.3);
    expect(UndeadSys.wraithDim(0.5)).toBeLessThan(UndeadSys.wraithDim(0.2));
  });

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

describe('鴉から身を守る（§28）', () => {
  test('鴉につつかれたら、亡骸から離れる向きへ、鴉の輪の外まで逃げる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = crowedCorpse(g);
    const [r] = addAdults(g, g.home, 1);
    Residents.leave(g, r);
    r.x = c.x + 30; r.y = c.y;
    Residents.hurtResident(g, r, 1, 'crow');
    expect(r.task?.kind).toBe('flee');
    expect(Math.hypot(r.task!.x - c.x, r.task!.y - c.y)).toBeGreaterThan(CROW.r);
    expect(r.task!.x).toBeGreaterThan(c.x - 10); // 亡骸を越えて逃げない
  });

  test('鴉の群がる亡骸のそばへ行く仕事は選ばない（運ぶ人は別）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = crowedCorpse(g);
    run(g, 2, { each: () => { for (const u of g.undead) if (u.kind === 'crow') u.cooldown = 99; } });
    for (const r of g.rOf(g.home)) {
      const t = r.task;
      if (!t || r.inside != null || (t.targetId === c.id && (t.kind === 'haul' || t.kind === 'rite'))) continue;
      if (t.kind === 'flee') continue;
      expect(Math.hypot(t.x - c.x, t.y - c.y)).toBeGreaterThan(CROW.r);
    }
  });

  test('その亡骸を運ぶ人は、つつかれても手を止めない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = crowedCorpse(g);
    const [r] = addAdults(g, g.home, 1);
    Residents.leave(g, r);
    r.x = c.x; r.y = c.y;
    r.task = { kind: 'haul', phase: 0, t: 0, x: c.x, y: c.y, targetId: c.id };
    Residents.hurtResident(g, r, 1, 'crow');
    expect(r.task?.kind).toBe('haul');
  });

  test('矢のある集落の狩人は、亡骸に群がる鴉を輪の外から射落とす', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = crowedCorpse(g);
    const [h] = addAdults(g, g.home, 1);
    Residents.leave(g, h);
    h.job = 'hunter';
    h.task = null;
    const p = standSpot(g, c.x, c.y, 130)!;
    h.x = p.x; h.y = p.y;
    g.home.arrows = 40;
    const crows = () => g.undead.filter((u) => u.kind === 'crow' && u.flock === c.id && u.deadT <= 0).length;
    const n0 = crows();
    // 鴉が狩人を襲わないよう、急降下だけ止める（射る確かめに絞る）。
    run(g, 12, { each: () => { for (const u of g.undead) if (u.kind === 'crow') u.cooldown = 99; } });
    expect(g.home.arrows).toBeLessThan(40);
    expect(crows()).toBeLessThan(n0);
    expect(Math.hypot(h.x - c.x, h.y - c.y)).toBeGreaterThan(CROW.r);
  });

  test('夜の見張りの矢は残す（それより少なければ鴉を射ない）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const c = crowedCorpse(g);
    const [h] = addAdults(g, g.home, 1);
    Residents.leave(g, h);
    h.job = 'hunter';
    h.task = null;
    const p = standSpot(g, c.x, c.y, 130)!;
    h.x = p.x; h.y = p.y;
    g.home.arrows = Watch.ARROW_LOW;
    run(g, 6, { each: () => { for (const u of g.undead) if (u.kind === 'crow') u.cooldown = 99; } });
    expect(g.home.arrows).toBe(Watch.ARROW_LOW);
  });
});
