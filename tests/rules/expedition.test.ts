// 遠征と鉄：瓦礫・番人・漁る・落とした物を拾う・蓄えに納める・荒野と古戦場の残骸（設計書 §5・§17・§18）。
import { describe, expect, test } from 'vitest';
import * as Ex from '../../src/game/expedition';
import { PILES_PER_RUIN, IRON_PER_PILE } from '../../src/world/world';
import * as Residents from '../../src/game/residents';
import * as Body from '../../src/game/body';
import * as Downed from '../../src/game/downed';
import type { Site } from '../../src/game/types';
import type { Game } from '../../src/game/game';
import { newGame, run, teleport, toDay, toDawn, guard, fighter, nearestRuin, guardsOf } from '../helpers/game';

/** a から b の手前（斬りかかれる所）まで、まっすぐ歩いて行ける（間に木や岩がない）。 */
function clearLine(g: Game, a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  for (let d = 0; d < l - 20; d += 2) if (!Residents.canStand(g, a.x + ((b.x - a.x) * d) / l, a.y + ((b.y - a.y) * d) / l)) return false;
  return true;
}

/** 廃村の外の、真ん中と根を張った番人（穢れの樹。向こうからは来ない）へまっすぐ歩いて行ける所（試しの操作は回り道を探さないので）。 */
function openApproach(g: Game, s: Site): { x: number; y: number } {
  for (let a = 0; a < 6.3; a += 0.05) {
    const at = { x: s.x + Math.cos(a) * (s.r + 60), y: s.y + Math.sin(a) * (s.r + 60) };
    if (clearLine(g, at, s) && guardsOf(g, s).every((u) => u.kind !== 'tree' || clearLine(g, at, u))) return at;
  }
  throw new Error('廃村へまっすぐ入れる向きがない');
}

describe('瓦礫と番人', () => {
  test('瓦礫は廃村ごとに 6〜15 置かれ、プレイヤーの近くの廃村は多め', () => {
    const g = newGame();
    const ruinPiles = g.world.piles.filter((p) => g.world.sites[p.siteId]?.kind === 'ruin');
    const ruins = g.world.sites.filter((s) => s.kind === 'ruin');
    const n = (id: number) => ruinPiles.filter((p) => p.siteId === id).length;
    for (const s of ruins) {
      expect(n(s.id), s.name).toBeGreaterThanOrEqual(6);
      expect(n(s.id), s.name).toBeLessThanOrEqual(15);
    }
    expect(n(nearestRuin(g).id)).toBeGreaterThanOrEqual(PILES_PER_RUIN);
  });

  test('昼の廃村に近づくと番人がいて、倒せる', () => {
    const g = newGame();
    toDay(g);
    const ruin = g.world.sites.find((s) => s.kind === 'ruin')!;
    const at0 = openApproach(g, ruin);
    teleport(g, at0.x, at0.y);
    run(g, 1);
    expect(guardsOf(g, ruin).length).toBeGreaterThanOrEqual(2);
    // 番人が出てから、樹へもまっすぐ行ける所へ移る。
    const at = openApproach(g, ruin);
    teleport(g, at.x, at.y);
    // 番人を主人公の前に寄せる（廃村の壁の間に番人がいると、試しの操作は回り道を探さないので届かない）。
    guardsOf(g, ruin).forEach((u, i) => { u.x = at.x + Math.cos(i * 2.1) * 36; u.y = at.y + Math.sin(i * 2.1) * 36; });
    // 番人だけを狙う（濃い野では昼もさまよう死者がいる。§53）。
    const nearestGuard = () => {
      const gs = guardsOf(g, ruin).filter((u) => u.deadT <= 0);
      return gs.sort((a, b) => Math.hypot(a.x - g.body.x, a.y - g.body.y) - Math.hypot(b.x - g.body.x, b.y - g.body.y))[0] ?? null;
    };
    const fight = fighter(g, nearestGuard, 1 / 30);
    run(g, 60, { step: 1 / 30, input: () => { guard(g); return fight(); }, until: () => guardsOf(g, ruin).every((u) => u.kind === 'tree') });
    // 樹は根を張って動かない。ほかの番人と戦って動いた後は、樹へまっすぐ行ける所へ移り直す（試しの操作は回り道を探さない）。
    const at2 = openApproach(g, ruin);
    teleport(g, at2.x, at2.y);
    guardsOf(g, ruin).forEach((u, i) => { u.x = at2.x + Math.cos(i * 2.1) * 36; u.y = at2.y + Math.sin(i * 2.1) * 36; });
    const fight2 = fighter(g, nearestGuard, 1 / 30);
    run(g, 60, { step: 1 / 30, input: () => { guard(g); return fight2(); }, until: () => guardsOf(g, ruin).length === 0 });
    expect(guardsOf(g, ruin)).toHaveLength(0);
  });

  test('夜明けに崩れるのは夜の死者だけで、場所の番人は日の光でも崩れない', () => {
    // 夜が明けたことに加え、番人が残ることを見る。
    const g = newGame();
    const ruin = nearestRuin(g);
    run(g, 1200, { until: () => g.night });
    teleport(g, g.home.x, g.home.y + 30);
    const keeper = g.spawnUndead('zombie', ruin.x, ruin.y, ruin.id);
    keeper.leash = ruin.id;
    const wanderer = g.spawnUndead('zombie', ruin.x + 20, ruin.y, ruin.id);
    wanderer.leash = undefined as unknown as number;
    toDawn(g, { each: () => guard(g) });
    expect(g.night).toBe(false);
    expect(g.undead.includes(keeper) && keeper.deadT <= 0 && keeper.burnT <= 0).toBe(true);
    expect(!g.undead.includes(wanderer) || wanderer.burnT > 0 || wanderer.deadT > 0).toBe(true);
  });
});

describe('漁る・拾う・納める', () => {
  test('漁った瓦礫の鉄が減る（運べる分だけ取る）', () => {
    const g = newGame();
    toDay(g);
    const ruin = nearestRuin(g);
    const piles = g.world.piles.map((p, i) => ({ p, i })).filter((o) => o.p.siteId === ruin.id && g.piles[o.i] === IRON_PER_PILE);
    const salvage = (i: number) => {
      const p = g.world.piles[i];
      g.undead = [];
      teleport(g, p.x, p.y + 6);
      g.undead = [];
      expect(Ex.startSalvage(g, i)).toBeNull();
      run(g, Ex.SALVAGE_TIME + 0.5, { each: () => { g.undead = []; } });
    };
    salvage(piles[0].i);
    expect(g.piles[piles[0].i]).toBe(0);
    expect(Ex.carried(g)).toBe(IRON_PER_PILE);
    g.body.carrying = { iron: Ex.CARRY_MAX - 1 };
    salvage(piles[1].i);
    expect(g.piles[piles[1].i]).toBe(IRON_PER_PILE - 1);
    expect(Ex.carried(g)).toBe(Ex.CARRY_MAX);
  });

  test('落とした鉄は、その場で拾える', () => {
    const g = newGame();
    g.body.carrying = { iron: Ex.CARRY_MAX };
    Ex.dropCarried(g);
    expect(g.drops).toHaveLength(1);
    const msg = Ex.pickDrop(g, g.drops[0].id);
    expect(Ex.carried(g), msg).toBe(Ex.CARRY_MAX);
    expect(g.drops).toHaveLength(0);
  });

  test('倒れて落とした荷は、何種類あっても一つの袋にまとまり、持てる分だけ拾える', () => {
    const g = newGame();
    g.body.carrying = { iron: 4, wood: 6 };
    Ex.dropCarried(g);
    expect(g.drops).toHaveLength(1);
    const d = g.drops[0];
    expect(d.load).toEqual({ iron: 4, wood: 6 });
    expect(Ex.dropText(d)).toEqual({ what: '荷', amount: '鉄 4・木材 6' });
    // 袋に空きが少ないと、持てる分だけ拾い、残りはその場に残る。
    g.body.carrying = { food: Ex.carryMax(g) - 5 };
    Ex.pickDrop(g, d.id);
    expect(Ex.load(g)).toBe(Ex.carryMax(g));
    expect(g.body.carrying.iron).toBe(4);
    expect(g.body.carrying.wood).toBe(1);
    expect(g.drops[0].load).toEqual({ wood: 5 });
    expect(Ex.dropText(g.drops[0])).toEqual({ what: '木材', amount: '5' });
  });

  test('礼の物の混じった袋を一部だけ拾うと、礼でない分から先に取り、礼の分はくれた集落を記録したまま持つ', () => {
    const g = newGame();
    g.body.carrying = { iron: 6 };
    g.body.gifts = [{ sid: 77, res: 'iron', n: 2 }];
    Ex.dropCarried(g);
    const d = g.drops[0];
    g.body.carrying = { food: Ex.carryMax(g) - 5 };
    expect(Ex.pickDrop(g, d.id)).toContain('鉄 5を拾った');
    expect(g.body.carrying.iron).toBe(5);
    expect(g.body.gifts).toEqual([{ sid: 77, res: 'iron', n: 1 }]);
    expect(g.drops[0].load).toEqual({ iron: 1 });
    expect(g.drops[0].gifts).toEqual([{ sid: 77, res: 'iron', n: 1 }]);
  });

  test('自分の集落の柵の内側に入ると、運んできた鉄を蓄えに納める', () => {
    const g = newGame();
    g.body.carrying = { iron: Ex.CARRY_MAX };
    const before = g.home.stock.iron;
    teleport(g, g.home.x, g.home.y + 30);
    run(g, 0.5);
    expect(g.home.stock.iron).toBe(before + Ex.CARRY_MAX);
    expect(Ex.carried(g)).toBe(0);
  });

  test('自分の集落に入ると薬草を納める', () => {
    const g = newGame();
    g.body.carrying = { herb: 1 };
    const before = g.home.stock.herb;
    teleport(g, g.home.x, g.home.y + 30);
    run(g, 0.3);
    expect(g.home.stock.herb).toBe(before + 1);
    expect(g.body.carrying.herb ?? 0).toBe(0);
  });
});

describe('土地の残骸（§17）', () => {
  test('灰の荒野に錆びた残骸があり、鉄 2 を拾える', () => {
    const g = newGame();
    toDay(g);
    const i = g.world.piles.findIndex((p) => p.kind === 'scrap');
    expect(i).toBeGreaterThanOrEqual(0);
    const p = g.world.piles[i];
    teleport(g, p.x, p.y + 6);
    g.undead = [];
    expect(Ex.startSalvage(g, i)).toBeNull();
    run(g, Ex.SALVAGE_TIME + 0.3, { each: () => { g.undead = []; } });
    expect(Ex.carried(g)).toBe(2);
    expect(g.piles[i]).toBe(0);
  });

  test('瓦礫を掘る間は、山の方を向き、住民と同じつるはしの拍子で一振りごとに石を割る音と石片（金槌の音は鳴らさない）', () => {
    const g = newGame();
    toDay(g);
    const i = g.world.piles.findIndex((p) => p.kind === 'scrap');
    const p = g.world.piles[i];
    teleport(g, p.x + 6, p.y);
    g.undead = [];
    expect(Ex.startSalvage(g, i)).toBeNull();
    expect(Math.cos(g.body.facing)).toBeLessThan(-0.99); // 西の山の方を向く
    g.sfx.length = 0;
    const chips = new Set<object>();
    run(g, Ex.SALVAGE_TIME + 0.3, { each: () => { g.undead = []; for (const f of g.fx) if (f.kind === 'chips' && f.x === p.x && f.y === p.y) chips.add(f); } });
    const hits = g.sfx.filter((e) => e.name === 'mine' && e.x === p.x && e.y === p.y).length;
    expect(hits).toBeGreaterThanOrEqual(3);
    expect(chips.size).toBe(hits);
    expect(g.sfx.some((e) => e.name === 'build')).toBe(false);
  });

  test('掘っている間に山が尽きたら（住民などが先に掘り尽くした）、手を止める', () => {
    const g = newGame();
    toDay(g);
    const i = g.world.piles.findIndex((p) => p.kind === 'scrap');
    const p = g.world.piles[i];
    teleport(g, p.x + 6, p.y);
    g.undead = [];
    expect(Ex.startSalvage(g, i)).toBeNull();
    run(g, 0.5, { each: () => { g.undead = []; } });
    g.piles[i] = 0;
    run(g, 0.5, { each: () => { g.undead = []; } });
    expect(g.body.channel).toBeNull();
  });

  test('古戦場に武具の残骸がある', () => {
    const g = newGame();
    expect(g.world.piles.some((p) => p.kind === 'arms')).toBe(true);
  });
});

describe('主に打ち倒された時の死因', () => {
  test('倒した主のいる場所の名前と、その主の名前で書かれる', () => {
    const g = newGame();
    const source = g.world.sites.find((s) => s.source && !s.special)!;
    const special = g.world.sites.find((s) => s.special)!;
    expect(Ex.lordDeathText(g, Ex.lordSiteNear(g, source.x, source.y))).toBe(`${source.name}の穢れの主に打ち倒された`);
    expect(Ex.lordName(g, special)).not.toBe('祭壇の主');
    expect(Ex.lordDeathText(g, Ex.lordSiteNear(g, special.x, special.y))).toBe(`${special.name}の${Ex.lordName(g, special)}に打ち倒された`);
  });

  test('主人公が主に倒されて、とどめを刺されると、その文が一生の終わりとして残る', () => {
    const g = newGame();
    const source = g.world.sites.find((s) => s.source && !s.special)!;
    teleport(g, source.x + 40, source.y);
    Body.hurtBody(g, 99999, source.x, source.y, 1, 'sourcelord', true, false);
    expect(g.body.down).toBeTruthy();
    Body.hurtBody(g, 99999, source.x, source.y, 1, 'sourcelord', true, false);
    expect(g.lifeOver?.cause).toBe(`${source.name}の穢れの主に打ち倒された`);
  });

  test('主に倒された住民は、村まで引きずられてから血を流し尽くしても、倒された場所の名前で記録される', () => {
    const g = newGame();
    const source = g.world.sites.find((s) => s.source && !s.special)!;
    const r = g.rOf(g.home).find((x) => x.alive && x.age >= 15 && x.id !== g.heroRid)!;
    r.x = source.x + 40; r.y = source.y;
    Downed.fall(g, r, 'sourcelord');
    r.x = g.home.x; r.y = g.home.y;
    expect(Downed.causeOf(g, 'sourcelord', true, r.down, r.x, r.y)).toBe(`${source.name}の穢れの主に打ち倒された。倒れたまま、血を流し尽くした`);
  });
});
