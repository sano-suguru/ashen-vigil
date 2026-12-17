// 落ちた町から始める（設計書 §55「落ちた町から始める時」）：跡の置き場・昨夜倒れた人の亡骸・片付け・保存。
import { describe, expect, test } from 'vitest';
import * as Ex from '../../src/game/expedition';
import { remnantsOf, FALL_NIGHT_CAUSE } from '../../src/game/fallen';
import { BUILD_DEFS, isRemnant } from '../../src/game/buildings';
import { findTarget, promptText } from '../../src/interact';
import { ringR } from '../../src/game/ring';
import { FIELD_R } from '../../src/game/constants';
import type { Building } from '../../src/game/types';
import type { Game } from '../../src/game/game';
import * as Life from '../../src/game/life';
import * as Village from '../../src/game/village';
import { pastPlan, buildingsAt } from '../../src/game/past';
import { newGame, reload, run, teleport, toDay, workOff, overlappingBuildings } from '../helpers/game';

/** 跡の戸口に主人公を立たせる。 */
function standAt(g: Game, b: Building): void {
  teleport(g, b.doorX, b.doorY);
  g.body.carrying = {};
}

describe('落ちた町の跡', () => {
  test('始まりの集落の柵の輪の外、田畑の内にだけ、焼けた家・壁の残り・荷車・家畜が置かれ、ほかの建物に重ならない', () => {
    const g = newGame(), s0 = g.settlements[0];
    const rs = remnantsOf(g, s0);
    expect(rs.filter((b) => b.type === 'burnthouse').length).toBeGreaterThanOrEqual(3);
    expect(rs.some((b) => b.type === 'wallstub')).toBe(true);
    for (const b of rs) {
      const d = Math.hypot(b.x - s0.x, b.y - s0.y);
      expect(d).toBeGreaterThan(ringR(s0));
      expect(d).toBeLessThan(FIELD_R);
    }
    for (const s of g.settlements.slice(1)) expect(remnantsOf(g, s)).toEqual([]);
    expect(overlappingBuildings(g)).toEqual([]);
  });

  test('昨夜倒れた町の人が、名と記録を持つ亡骸として 2〜4 体あり、弔わなければその日の夕暮れに起き上がる', () => {
    const g = newGame(), s0 = g.settlements[0];
    const dead = g.residents.filter((r) => !r.alive && r.deathCause === FALL_NIGHT_CAUSE);
    expect(dead.length).toBeGreaterThanOrEqual(2);
    expect(dead.length).toBeLessThanOrEqual(4);
    for (const r of dead) {
      expect(r.sid).toBe(s0.id);
      expect(r.name).not.toBe('');
      expect(r.record.some((n) => n.text.includes(FALL_NIGHT_CAUSE))).toBe(true);
      const c = g.corpses.find((o) => o.rid === r.id)!;
      expect(c.riseDay).toBe(g.clock.day);
      expect(c.sid).toBe(s0.id);
    }
  });

  test('主人公が焼けた家を片付けると、木から先に持てるだけ拾い、取り切ると家が消えて道が開く（昔の景色には残らない）', () => {
    const g = newGame(), s0 = g.settlements[0];
    const b = remnantsOf(g, s0).find((o) => o.type === 'burnthouse')!;
    g.corpses = []; // 戸口に倒れた人がいれば、調べるのが先になる
    standAt(g, b);
    const t = findTarget(g);
    expect(t?.kind).toBe('building');
    expect(promptText(t!, g).text).toContain(`${BUILD_DEFS.burnthouse.name}を片付ける`);
    const total = (b.left!.wood ?? 0) + (b.left!.stone ?? 0);
    let got = 0;
    for (let i = 0; i < 10 && g.building(b.id); i++) {
      g.body.carrying = {};
      expect(Ex.startClear(g, b)).toBeNull();
      workOff(g);
      const c = g.body.carrying;
      if (i === 0) expect(c.wood).toBeGreaterThan(0);
      got += (c.wood ?? 0) + (c.stone ?? 0);
    }
    expect(g.building(b.id)).toBeUndefined();
    expect(got).toBe(total);
    expect(g.gone.some((o) => o.id === b.id)).toBe(false);
    expect(g.navDirty).toBe(true);
  });

  test('手がふさがっていると木と石の出る跡は片付けられないが、何も出ない死んだ家畜は片付けられる', () => {
    const g = newGame(), s0 = g.settlements[0];
    const house = remnantsOf(g, s0).find((o) => o.type === 'burnthouse')!;
    standAt(g, house);
    g.body.carrying = { food: Ex.carryMax(g) };
    expect(Ex.startClear(g, house)).not.toBeNull();
    expect(g.body.channel).toBeNull();
    const beast = g.addBuilding(s0, 'deadstock', house.doorX, house.doorY + 30, 0, true);
    beast.left = {};
    expect(Ex.startClear(g, beast)).toBeNull();
    workOff(g);
    expect(g.building(beast.id)).toBeUndefined();
    expect(g.body.carrying).toEqual({ food: Ex.carryMax(g) });
  });

  test('住民は手の空いた時に跡を片付け、焼け残りを蔵に運ぶ', () => {
    const g = newGame(), s0 = g.settlements[0];
    teleport(g, s0.x, s0.y + 40);
    toDay(g);
    const before = remnantsOf(g, s0).reduce((n, b) => n + (b.left?.wood ?? 0) + (b.left?.stone ?? 0) + 1, 0);
    run(g, 600, { until: () => remnantsOf(g, s0).reduce((n, b) => n + (b.left?.wood ?? 0) + (b.left?.stone ?? 0) + 1, 0) < before });
    const after = remnantsOf(g, s0).reduce((n, b) => n + (b.left?.wood ?? 0) + (b.left?.stone ?? 0) + 1, 0);
    expect(after).toBeLessThan(before);
  });

  test('読み込み直しても、跡と残りの木と石、散らばった家財が残る', () => {
    const g = newGame(), s0 = g.settlements[0];
    const b = remnantsOf(g, s0).find((o) => o.type === 'burnthouse')!;
    b.left!.wood = 2;
    const caches = g.world.caches.length;
    const h = reload(g);
    expect(h.buildings.filter((o) => isRemnant(o.type)).length).toBe(remnantsOf(g, s0).length);
    expect(h.building(b.id)?.left).toEqual(b.left);
    expect(h.world.caches.length).toBe(caches);
    expect(h.cacheOpen.length).toBe(caches);
  });

  test('跡は体の形どおりに道を塞ぎ（真ん中の一マスだけでなく）、これまでの早送りの昔の年には描かれない', () => {
    const g = newGame(), s0 = g.settlements[0];
    Village.rebuildNav(g);
    const house = remnantsOf(g, s0).find((o) => o.type === 'burnthouse')!;
    expect(g.world.navOwner.filter((id) => id === house.id).length).toBeGreaterThan(4);
    const plan = pastPlan(g);
    expect(buildingsAt(g, plan, g.clock.day - 100).some((b) => isRemnant(b.type))).toBe(false);
  });

  test('どの世界でも昨夜倒れた人は 2〜4 人で名は重ならず、死に方は夜の襲撃として語られる', () => {
    for (const seed of [12345, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) {
      const g = newGame(seed);
      const dead = g.residents.filter((r) => !r.alive && r.deathCause === FALL_NIGHT_CAUSE);
      expect(new Set(dead.map((r) => r.name)).size).toBe(dead.length);
      expect(dead.length, `シード ${seed}`).toBeGreaterThanOrEqual(2);
      expect(dead.length, `シード ${seed}`).toBeLessThanOrEqual(4);
    }
    // 生まれの昔語り（birth.ts の pastCause）が夜の襲撃と読む言葉
    expect(/夜襲|襲撃|襲われ|斬|啜|裂|貫/.test(FALL_NIGHT_CAUSE)).toBe(true);
  });

  test('数字で進める間も、手の空いた者が跡を片付け、焼け残りが蓄えに入る', () => {
    const g = newGame(), s0 = g.settlements[0];
    teleport(g, s0.x + 5000, s0.y);
    toDay(g);
    const n = remnantsOf(g, s0).length;
    const before = s0.stock.wood + s0.stock.stone;
    for (let i = 0; i < 200 && remnantsOf(g, s0).length === n; i++) Life.abstractTick(g, s0, 10);
    expect(remnantsOf(g, s0).length).toBe(n - 1);
    expect(s0.stock.wood + s0.stock.stone).toBeGreaterThan(before);
  });

  test('数字で進める間、跡が残るうちは採集に出る者が採集の代わりに片付ける（二重に稼がない）', () => {
    const g = newGame(), s0 = g.settlements[0];
    teleport(g, s0.x + 5000, s0.y);
    toDay(g);
    const hands = g.rOf(s0).filter((r) => r.age >= 15 && r.id !== g.heroRid);
    for (const r of hands) r.job = 'gatherer';
    s0.clearWork = 0;
    const { wood, stone } = s0.stock;
    Life.abstractTick(g, s0, 5);
    expect(s0.clearWork).toBeGreaterThan(0);
    expect(s0.stock.wood + s0.stock.stone).toBe(wood + stone);
  });
});

