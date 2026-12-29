import { expect, test } from 'vitest';
import { volleyLoad } from '../../tools/lib/load';

test.each(['home', 'field'] as const)('弓と冠で敵100体を相手に反射・分裂と召喚が重なり、破片は分裂しない（%s）', where => {
  const r = volleyLoad(where);
  expect(r.volleys).toBeGreaterThan(0);
  expect(r.arrows).toBeGreaterThan(0);
  expect(r.splinters).toBeGreaterThan(0);
  expect(r.rebounds).toBeGreaterThan(0);
  expect(r.summons).toBeGreaterThan(0);
  expect(r.together).toBeGreaterThan(0);
  // 戦闘が続いても矢は一度しか割れず、同じ矢が三度目に壁を跳ね返ることもない。
  expect(r.splinters % 2).toBe(0);
  expect(r.splinters).toBeLessThanOrEqual(r.arrows * 2);
  expect(r.rebounds).toBeLessThanOrEqual(r.arrows * 2);
  // 守り人の影は5体、骸の冠は9体。倒れて冠を継いだ者も数える。
  expect(r.companions).toBeGreaterThan(1);
  expect(r.companions).toBeLessThanOrEqual(14);
  expect(r.peak).toBeLessThan(100);
});
