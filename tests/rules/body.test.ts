// 主人公の体：倒れる・落とす・歩み・運べる上限・作業（設計書 §5・§14・§17・§19・§29）。
import { describe, expect, test } from 'vitest';
import * as Ex from '../../src/game/expedition';
import * as Funeral from '../../src/game/funeral';
import * as Residents from '../../src/game/residents';
import { BODY, CARRY_WALK, laidCorpse, priestHeal } from '../../src/game/body';
import { dayLen, nightLen } from '../../src/game/time';
import * as Hero from '../../src/game/hero';
import { newGame, run, teleport, toDay, knockDown, nearestRuin, walk, standSpot } from '../helpers/game';
import * as Miasma from '../../src/game/miasma';

describe('倒れる（§29：騎士も不死ではない）', () => {
  test('昼に倒れると、運んでいた物をその場に落とし、騎士でもその一生が終わる', () => {
    const g = newGame();
    toDay(g);
    const r = Hero.heroOf(g)!;
    expect(r.job).toBe('knight');
    const ruin = nearestRuin(g);
    teleport(g, ruin.x - ruin.r - 60, ruin.y);
    g.undead = [];
    g.body.carrying = { iron: Ex.CARRY_MAX };
    const x = g.body.x, y = g.body.y;
    expect(knockDown(g)).toBe(true); // 倒れた
    // 運んでいた鉄を落とした
    expect(Ex.carried(g)).toBe(0);
    expect(g.drops).toHaveLength(1);
    expect(g.drops[0].load.iron).toBe(Ex.CARRY_MAX);
    expect(Math.hypot(g.drops[0].x - x, g.drops[0].y - y)).toBeLessThan(40);
    // 騎士も、その場で死ぬ（振り返りを待つ）。
    expect(r.alive).toBe(false);
    expect(g.lifeOver?.rid).toBe(r.id);
  });

  test('倒れた騎士は、夕方になっても聖堂で目覚めない', () => {
    const g = newGame();
    toDay(g);
    const ruin = nearestRuin(g);
    teleport(g, ruin.x - ruin.r - 60, ruin.y);
    g.undead = [];
    expect(knockDown(g)).toBe(true);
    const day = g.clock.day;
    run(g, dayLen(g.cal, day) + nightLen(g.cal, day) + 5, { keepKnight: false });
    expect(g.body.dead).toBe(true);
    expect(Hero.heroOf(g)!.alive).toBe(false);
  });
});

describe('歩み', () => {
  test('沼では主人公の歩みが遅い', () => {
    const g = newGame();
    const w = g.world;
    let spot: { x: number; y: number } | null = null;
    for (let i = 0; i < 200000 && !spot; i++) {
      const x = 100 + ((i * 7919) % 5900), y = 100 + ((i * 104729) % 2850);
      if (w.groundAt(x, y) === 9 && w.nav[w.cellOf(x, y)] === 0 && w.nav[w.cellOf(x + 40, y)] === 0 && w.groundAt(x + 40, y) === 9) spot = { x, y };
    }
    expect(spot, '沼の地面が見つからない').not.toBeNull();
    teleport(g, spot!.x, spot!.y);
    const x0 = g.body.x;
    run(g, 0.5, { input: () => walk(g, 1, 0) });
    const moved = g.body.x - x0;
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThan(BODY.speed * 0.5 * 0.85);
  });
});

describe('運ぶ・作業', () => {
  test('瓦礫を漁ると鉄を運べ、上限（10）に達したらもう漁れない', () => {
    const g = newGame();
    toDay(g);
    const ruin = nearestRuin(g);
    const piles = g.world.piles.map((p, i) => ({ p, i })).filter((o) => o.p.siteId === ruin.id);
    for (const { p, i } of piles.slice(0, 4)) {
      g.undead = [];
      teleport(g, p.x, p.y + 6);
      g.undead = [];
      expect(Ex.startSalvage(g, i)).toBeNull();
      run(g, Ex.SALVAGE_TIME + 0.5, { each: () => { g.undead = []; } });
    }
    expect(Ex.CARRY_MAX).toBe(10); // 設計書 §5：主人公が運べる鉄は 10 まで
    expect(Ex.carried(g)).toBe(10); // 鉄を運べる（上限まで）
    expect(Ex.startSalvage(g, piles[5].i)).not.toBeNull(); // 上限なら漁れない
  });

  test('沼に薬草が生えていて、摘める', () => {
    const g = newGame();
    toDay(g);
    const i = g.world.props.findIndex((p) => p.kind === 'herb' && p.amount > 0);
    expect(i).toBeGreaterThanOrEqual(0); // 沼に薬草が生えている
    const hp = g.world.props[i];
    teleport(g, hp.x, hp.y + 4);
    g.undead = [];
    expect(Ex.startHerb(g, i)).toBeNull();
    run(g, Ex.HERB_TIME + 0.3, { each: () => { g.undead = []; } });
    expect(g.body.carrying.herb ?? 0).toBe(1);
  });

  test('荷を持ったまま亡骸を担げ、担いだまま漁れる。漁る間だけ足元に下ろし、終われば担ぎ直す', () => {
    const g = newGame();
    toDay(g);
    const ruin = nearestRuin(g);
    const pile = g.world.piles.map((p, i) => ({ p, i })).find((o) => o.p.siteId === ruin.id)!;
    teleport(g, pile.p.x, pile.p.y + 6);
    g.undead = [];
    const v = g.rOf(g.home).find((r) => r.age >= 15 && r.job !== 'priest')!;
    Residents.die(g, v, '屍者に襲われた');
    const c = g.corpses.find((o) => o.rid === v.id)!;
    c.x = g.body.x; c.y = g.body.y; c.sid = -1;
    g.body.carrying = { food: 1 };
    expect(Funeral.shoulder(g, c)).toBeNull(); // 荷があっても担げる
    expect(Ex.startSalvage(g, pile.i)).toBeNull(); // 担いだまま漁れる
    run(g, 0.2, { each: () => { g.undead = []; } });
    expect(laidCorpse(g.body)).not.toBeNull();
    expect(Math.hypot(c.x - g.body.x, c.y - g.body.y)).toBeGreaterThan(4); // 漁る間は足元に下ろしている
    run(g, Ex.SALVAGE_TIME + 0.5, { each: () => { g.undead = []; } });
    expect(Ex.carried(g)).toBeGreaterThan(0);
    expect(g.body.corpse).toBe(c.id); // 終わっても担いだまま
    expect(laidCorpse(g.body)).toBeNull();
    expect(c.x).toBe(g.body.x); // 担ぎ直した
    expect(c.y).toBe(g.body.y);
  });
});

describe('亡骸を担ぐ重み（§19）', () => {
  /** 野で亡骸を一体担いだ主人公。 */
  function carrying() {
    const g = newGame();
    toDay(g);
    const ruin = nearestRuin(g);
    // 東へ歩けるだけ開けた所（歩く速さを測るので、木や岩に止められない所）。
    const at = standSpot(g, ruin.x, ruin.y, ruin.r + 80, (x, y) => [1, 2, 3, 4, 5, 6].every((i) => Residents.canStand(g, x + i * 10, y)))!;
    teleport(g, at.x, at.y);
    g.undead = [];
    const v = g.rOf(g.home).find((r) => r.age >= 15 && r.job !== 'priest')!;
    Residents.die(g, v, '屍者に襲われた');
    const c = g.corpses.find((o) => o.rid === v.id)!;
    c.x = g.body.x; c.y = g.body.y; c.sid = -1;
    expect(Funeral.shoulder(g, c)).toBeNull();
    return { g, c };
  }
  const idle = (g: ReturnType<typeof newGame>) => walk(g, 0, 0);

  test('担いでいる間は歩みが遅い', () => {
    const step = (g: ReturnType<typeof newGame>) => {
      const x0 = g.body.x;
      run(g, 0.5, { input: () => walk(g, 1, 0), each: () => { g.undead = []; } });
      return g.body.x - x0;
    };
    const free = carrying().g;
    Funeral.lowerCorpse(free);
    const plain = step(free);
    const loaded = step(carrying().g);
    expect(plain).toBeGreaterThan(0);
    expect(loaded / plain).toBeCloseTo(CARRY_WALK, 1);
  });

  test('担いでいる間は跳んでかわせない', () => {
    const { g } = carrying();
    g.update(1 / 60, { ...idle(g), dodge: true });
    expect(g.body.action).not.toBe('dodge');
    expect(g.body.corpse).not.toBeNull();
  });

  test('斬ると、その場に下ろす（斬る振りはそのまま出る）', () => {
    const { g, c } = carrying();
    g.update(1 / 60, { ...idle(g), attack: true });
    expect(g.body.corpse ?? null).toBeNull();
    expect(c.carrier).toBeUndefined();
    expect(g.body.action).toBe('attack');
  });

  test('家に籠もると下ろす（担いだまま時を越さない）', () => {
    const { g, c } = carrying();
    const house = g.bOf(g.home).find((b) => b.type === 'house')!;
    Hero.shelter(g, house.id);
    expect(g.body.corpse ?? null).toBeNull();
    expect(c.carrier).toBeUndefined();
  });

  test('主の骸に木を積み始めると下ろす', () => {
    const { g } = carrying();
    const s = g.world.sites[0], f = g.world.sourceFront(s);
    Miasma.lordFell(g, s, { x: f.x, y: f.y, rot: 0 }, null);
    Ex.startPyre(g, s);
    expect(g.body.corpse ?? null).toBeNull();
  });

  test('盾を構えると下ろす。松明の手で構えても下ろさない', () => {
    const { g } = carrying();
    g.body.offhand = 'torch';
    g.update(1 / 60, { ...idle(g), block: true });
    expect(g.body.corpse).not.toBeNull();
    g.body.offhand = 'shield';
    g.update(1 / 60, { ...idle(g), block: true });
    expect(g.body.corpse ?? null).toBeNull();
  });
});

describe('傷を癒す', () => {
  test('薬草があると司祭の治療がよく効く', () => {
    const g = newGame();
    g.home.stock.herb = 1;
    g.body.maxHp = 200;
    g.body.hp = 10;
    g.body.healedDay = 0;
    const msg = priestHeal(g, g.home);
    expect(g.body.hp).toBeGreaterThan(70);
    expect(msg).toContain('薬草');
  });

  test('薬草がない時の治療は、薬草がある時ほど効かない', () => {
    const g = newGame();
    g.home.stock.herb = 0;
    g.body.maxHp = 200;
    g.body.hp = 10;
    g.body.healedDay = 0;
    const msg = priestHeal(g, g.home);
    expect(g.body.hp).toBeLessThanOrEqual(70);
    expect(msg).not.toContain('薬草');
  });
});
