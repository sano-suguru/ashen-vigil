// 保存と読み込み（設計書 §8・§19）：仕組みごとの保存・落ちた跡・直した橋・第4段階の保存（版 3）。
import { describe, expect, test } from 'vitest';
import { Game, type SaveData } from '../../src/game/game';
import * as Ex from '../../src/game/expedition';
import * as Funeral from '../../src/game/funeral';
import * as Miasma from '../../src/game/miasma';
import * as Residents from '../../src/game/residents';
import { findSpot } from '../../src/game/village';
import { newGame, reload, run, teleport, killAll, breakAltar, finishCleanse, adultOf } from '../helpers/game';

describe('保存と読み込み', () => {
  test('浄化した場所・打った武具・漁った瓦礫・鍛冶場の段が残る', () => {
    // S2-31
    const g = newGame();
    const site = g.world.sites.find((s) => s.kind === 'ruin')!;
    g.siteState[site.id].miasma = 60;
    breakAltar(g, site);
    expect(site.purified).toBe(true);
    g.knight.gear.sword = 1;
    const pileI = g.world.piles.findIndex((p) => p.siteId === site.id);
    g.piles[pileI] = 0;
    const spot = findSpot(g, g.home, 'smithy')!;
    const b = g.addBuilding(g.home, 'smithy', spot.x, spot.y, 0, true);
    Residents.completed(g, b, null);
    b.tier = 2;
    const g2 = reload(g);
    expect(g2.world.sites[site.id].purified).toBe(true);
    expect(g2.knight.gear.sword).toBe(1);
    expect(g2.piles[pileI]).toBe(0);
    expect(Ex.smithyTier(g2, g2.home)).toBe(2);
  });

  test('集落・場所・縛られた聖堂・住民・NPC の騎士が残り、落ちた集落の跡は廃村のまま', () => {
    const g = newGame();
    const camp = g.settlements.find((s) => s !== g.home && s.knightId == null)!;
    killAll(g, camp);
    teleport(g, 150, 150);
    run(g, 30);
    const g2 = reload(g);
    // S3-45
    expect(g2.settlements.length).toBe(g.settlements.length);
    expect(g2.world.sites.length).toBe(g.world.sites.length);
    expect(g2.boundSid).toBe(g.boundSid);
    expect(g2.residents.length).toBe(g.residents.length);
    expect(g2.npcs.length).toBe(g.npcs.length);
    // S3-46
    expect(g2.world.sites[camp.ruinSiteId!]?.kind).toBe('ruin');
    expect(g2.settlements[camp.id].fallen).toBe(true);
  });

  test('直した橋は、読み込んでも渡れる', () => {
    // S4-42
    const g = new Game(6); // 崩れた大橋のある種
    const bb = g.world.brokenBridge!;
    const k = g.world.cellOf((bb.x0 + bb.x1) / 2, bb.y);
    g.world.sites[bb.siteId].purified = true;
    g.world.repairBridge();
    expect(reload(g).world.baseNav[k]).toBe(0);
  });

  test('古い記録・目印・特別な武具・集落の性格が残る', () => {
    // S4-47
    const g = newGame();
    const ruin = g.world.sites.find((s) => s.kind === 'ruin')!;
    teleport(g, ruin.x, ruin.y + ruin.r);
    run(g, 1);
    const sp = g.world.sites.find((s) => s.kind === 'special')!;
    teleport(g, sp.x + 900, sp.y);
    run(g, 1);
    Ex.grantRelic(g, 'headsman');
    expect(g.loreSeen.length).toBeGreaterThan(1);
    expect(g.sighted.length).toBeGreaterThan(0);
    const g2 = reload(g);
    expect(g2.loreSeen.length).toBe(g.loreSeen.length);
    expect(g2.sighted.length).toBe(g.sighted.length);
    expect(g2.knight.relics).toEqual(g.knight.relics);
    expect(g2.settlements.every((s, i) => s.kind === g.settlements[i].kind)).toBe(true);
  });

  test('亡骸・感染・穢れ・骨・世界の作り方の版が残る', () => {
    // S5-82
    const g = newGame();
    const vs = adultOf(g, g.home)!;
    Residents.die(g, vs, '屍者に襲われた');
    const live = adultOf(g, g.home)!;
    Funeral.infect(g, live);
    const sp = g.world.sites.find((s) => s.kind === 'knightgrave')!;
    g.siteState[sp.id].miasma = 33;
    Funeral.scorch(g, g.home.x + 300, g.home.y + 300, 20);
    const g2 = reload(g);
    expect(g2.corpses.some((c) => c.rid === vs.id)).toBe(true);
    expect(g2.resident(live.id)?.infectedDay).toBe(live.infectedDay);
    expect(g2.siteState[sp.id].miasma).toBe(33);
    expect(g2.remains.length).toBe(g.remains.length);
    expect(g2.world.scorches.length).toBe(g.world.scorches.length);
    expect(g2.world.genVersion).toBe(g.world.genVersion);
  });
});

describe('第4段階の保存（版 3）から読み込む', () => {
  /** 今の保存から、第5段階で足した物を取り除いて、版 3 の保存を作る。 */
  function oldSave(g: Game): SaveData {
    const old = JSON.parse(JSON.stringify(g.save())) as SaveData & Record<string, unknown>;
    old.version = 3;
    for (const k of ['genVersion', 'corpses', 'remains', 'deeds', 'extraLore', 'missingRest', 'scorches', 'riverMode', 'incoming', 'fallSeen', 'bonesPlaced']) delete old[k];
    for (const st of old.siteState) { delete st.miasma; delete st.calming; }
    for (const b of old.buildings) if (b.type === 'graveplot' || b.type === 'ashstele') b.type = 'well';
    old.buildings = old.buildings.filter((b) => b.type !== 'well' || b.maxHp >= 9000);
    return old;
  }

  test('第4段階の作り方で世界を作り直し、どの集落にも墓地ができる', () => {
    // S5-83
    const g = newGame();
    Residents.die(g, adultOf(g, g.home)!, '屍者に襲われた');
    const from = new Game(g.world.seed, oldSave(g));
    expect(from.world.genVersion).toBe(4);
    expect(from.settlements.filter((s) => !s.fallen).every((s) => Funeral.graveplots(from, s).length > 0)).toBe(true);
    expect(from.corpses).toHaveLength(0);
  });

  test('浄化済みの場所は穢れ 0、それ以外は歴史どおりの濃さになり、骨が置かれる', () => {
    // S5-84
    const g = newGame();
    const sp = g.world.sites.find((s) => s.kind === 'knightgrave')!;
    breakAltar(g, sp);
    finishCleanse(g, sp);
    expect(sp.purified).toBe(true);
    const from = new Game(g.world.seed, oldSave(g));
    expect(from.world.sites.some((o) => o.purified)).toBe(true);
    expect(from.world.sites.every((o) => (o.purified ? Miasma.miasma(from, o) === 0 : Miasma.miasma(from, o) >= 50))).toBe(true);
    expect(from.remains.some((r) => r.rid === -1)).toBe(true);
  });
});

describe('第5段階の保存（版 4）から読み込む（§26 H）', () => {
  /** 今の保存から、第6段階で足した物（主人公の住民・一生の記録）を取り除いて、版 4 の保存を作る。 */
  function v4Save(g: Game): SaveData {
    const old = JSON.parse(JSON.stringify(g.save())) as SaveData & Record<string, unknown>;
    old.version = 4;
    const rid = old.knight.rid;
    old.residents = old.residents.filter((r) => r.id !== rid);
    delete old.knight.rid;
    delete old.knight.sworn;
    delete old.life;
    delete old.lifeOver;
    return old;
  }

  test('騎士は「生まれつき縛られた者」として、その世界の一生を続ける', () => {
    const g = newGame();
    run(g, 20);
    const from = new Game(g.world.seed, v4Save(g));
    const hero = from.resident(from.heroRid)!;
    expect(hero).toBeDefined();
    expect(hero.sworn).toBe(true);
    expect(hero.birth).toBe('bound');
    expect(hero.age).toBe(30);
    expect(hero.sid).toBe(from.boundSid);
    expect(from.knight.sworn).toBe(true);
    expect(from.life.lives).toEqual([hero.id]);
    // 集落の人数には数えない。
    expect(from.rOf(from.home).includes(hero)).toBe(false);
    run(from, 10);
    expect(from.fallen).toBe(false);
  });

  test('騎士でない主人公も、保存して読み込むと同じ人に乗り移ったまま', () => {
    const g = new Game(12345, undefined, { birth: 'hunter' });
    const r = g.resident(g.heroRid)!;
    g.knight.hp = 22;
    r.skills = { ...r.skills, hunt: 41 };
    const g2 = reload(g);
    expect(g2.heroRid).toBe(r.id);
    expect(g2.knight.sworn).toBe(false);
    expect(g2.knight.hp).toBe(22);
    expect(g2.resident(r.id)!.skills!.hunt).toBe(41);
    expect(g2.life.peers).toEqual(g.life.peers);
  });
});
