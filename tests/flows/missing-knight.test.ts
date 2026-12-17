// 通しの流れ：行方知れずの騎士の二つの結末（設計書 §19）。
//   道半ばで起き上がった：野営地の屍騎士 → 討つ → 亡骸を担いで集落の墓地へ → 弔うと盾と記録。
//   出どころで息絶えた：出どころを砕く → 鎮まりかけ → 清めて鎮める → 亡骸と日誌。
// 40 の世界でこの二つが出ることは seeds/history-gen5-source-traces.test.ts で確かめる。ここでは、その結末の出るシードで遊びの流れを見る。
import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { World } from '../../src/world/world';
import * as Funeral from '../../src/game/funeral';
import * as Miasma from '../../src/game/miasma';
import * as Records from '../../src/game/records';
import { damageUndead } from '../../src/game/undead';
import { run, teleport, toDay, jumpToDusk, jumpToDawn, slayLord } from '../helpers/game';

/**
 * 行方知れずの騎士の結末が end のシード。世界の作りが変わると入れ替わるので決め打ちにせず、前に見つけたシード（hint）を先に試し、
 * 合わなければシード 1〜40 から探す（出どころの結末は大きなシードまで出ないことがあり、毎回探すと世界を何十回も作ることになる）。
 */
function seedWith(end: 'risen' | 'origin', hint: number): number {
  for (const s of [hint, ...Array.from({ length: 40 }, (_, i) => i + 1).filter((i) => i !== hint)]) if (new World(s).history.knights.find((k) => k.fate === 'missing')?.end === end) return s;
  throw new Error(`結末が ${end} のシードがない`);
}
const RISEN_SEED = seedWith('risen', 3);
const ORIGIN_SEED = seedWith('origin', 34);

test('道半ばで起き上がった騎士：野営地の屍騎士を討ち、亡骸を弔うと結末の記録と盾が手に入る', () => {
  const g = new Game(RISEN_SEED);
  expect(g.world.history.knights.find((k) => k.fate === 'missing')?.end).toBe('risen');
  const cp = g.world.camp!;
  expect(cp).toBeTruthy();
  expect(g.world.props.some((p) => p.kind === 'camp')).toBe(true);
  expect(g.world.lore.some((r) => r.id === 'missing:camp')).toBe(true);
  jumpToDusk(g);
  teleport(g, cp.x, cp.y + 60);
  run(g, 1);
  const dk = g.undead.find((u) => u.kind === 'deadknight');
  expect(dk).toBeDefined();
  damageUndead(g, dk!, 9999, 0, 0);
  const kc = g.corpses.find((c) => c.knight);
  expect(kc).toBeDefined();
  jumpToDawn(g);
  toDay(g);
  teleport(g, kc!.x, kc!.y);
  expect(Funeral.shoulder(g, kc!)).toBeNull();
  const gp = Funeral.graveplots(g, g.home)[0];
  teleport(g, gp.x, gp.y + gp.d / 2 + 14);
  Funeral.lowerCorpse(g, g.home);
  run(g, 240, { until: () => g.missingRest });
  expect(g.missingRest).toBe(true);
  expect(g.loreSeen).toContain('missing:end');
  expect(g.body.relics).toContain('lostshield');
  expect(Records.memoryLines(g, g.home).some((l) => l.includes('眠りにつかれた'))).toBe(true);
});

test('出どころで息絶えた騎士：主は討っても鎮まりかけで、清めて鎮めると祭壇の前に亡骸と日誌が見つかる', () => {
  const g = new Game(ORIGIN_SEED);
  expect(g.world.history.knights.find((k) => k.fate === 'missing')?.end).toBe('origin');
  const o = g.world.sites[g.world.history.originSiteId];
  slayLord(g, o);
  expect(Miasma.calming(g, o)).toBe(true);
  expect(Miasma.miasma(g, o)).toBe(Miasma.ALTAR_AT - 1 - Miasma.RISE_ADD);
  for (let n = 0; n < 20 && !o.purified; n++) Miasma.cleanse(g, o, null);
  expect(g.corpses.some((c) => c.knight && c.riseDay > 1e8)).toBe(true);
  expect(g.loreSeen).toContain('missing:journal');
});

test('集落の騎士が起き上がった屍騎士がいても、野営地の屍騎士は出る（別の者。討っても行方知れずの騎士の亡骸は残らない）', () => {
  const g = new Game(RISEN_SEED);
  const cp = g.world.camp!;
  jumpToDusk(g);
  g.undead.length = 0;
  // 集落の騎士が起き上がった屍騎士（rid がある）が、集落のそばにいる。
  const v = g.residents.find((r) => r.alive && r.age >= 15 && r.sid === g.homeSid && r.id !== g.heroRid)!;
  v.job = 'knight';
  const village = g.spawnUndead('deadknight', g.home.x, g.home.y, -1);
  village.rid = v.id;
  teleport(g, cp.x, cp.y + 60);
  run(g, 1);
  expect(g.undead.some((u) => u.kind === 'deadknight' && u.rid == null && u.deadT <= 0)).toBe(true);
  damageUndead(g, village, 9999, 0, 0);
  expect(g.corpses.some((o) => o.knight)).toBe(false);
});
