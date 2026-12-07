// 遠征と鉄：瓦礫・番人・漁る・落とした物を拾う・蓄えに納める・荒野と古戦場の残骸（設計書 §5・§17・§18）。
import { describe, expect, test } from 'vitest';
import * as Ex from '../../src/game/expedition';
import { PILES_PER_RUIN, IRON_PER_PILE } from '../../src/world/world';
import { newGame, run, teleport, toDay, toDawn, guard, fighter, nearestRuin, guardsOf } from '../helpers/game';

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
    teleport(g, ruin.x - ruin.r - 60, ruin.y);
    run(g, 1);
    expect(guardsOf(g, ruin).length).toBeGreaterThanOrEqual(2);
    const fight = fighter(g, undefined, 1 / 30);
    run(g, 60, { step: 1 / 30, input: () => { guard(g); return fight(); }, until: () => guardsOf(g, ruin).length === 0 });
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
