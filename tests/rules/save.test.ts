// 保存と読み込み（設計書 §8・§19・§29）：仕組みごとの保存・落ちた跡・直した橋・保存のバージョン（違うバージョンは捨てる）。
import { describe, expect, test } from 'vitest';
import { Game, loadSave, SAVE_VERSION } from '../../src/game/game';
import { SAVE_KEY } from '../../src/game/constants';
import * as Hero from '../../src/game/hero';
import * as Oath from '../../src/game/oath';
import * as Ex from '../../src/game/expedition';
import * as Funeral from '../../src/game/funeral';
import * as Residents from '../../src/game/residents';
import { findSpot } from '../../src/game/village';
import { newGame, reload, run, teleport, killAll, slayLord, adultOf, campOf } from '../helpers/game';
import { seedWith } from '../helpers/worlds';

describe('保存と読み込み', () => {
  test('乱数の状態が 0 になった瞬間に保存しても、続きの乱数が変わらない', () => {
    const g = newGame();
    // mulberry32 が次の一回でちょうど 32 ビットを一周する所から始める。
    g.rng.state = (-0x6d2b79f5) >>> 0;
    g.rng.next();
    expect(g.rng.state).toBe(0);
    const loaded = reload(g);
    expect(loaded.rng.state).toBe(g.rng.state);
    expect(loaded.rng.next()).toBe(g.rng.next());
  });

  test('浄化した場所・打った武具・漁った瓦礫・鍛冶場の段が残る', () => {
    const g = newGame();
    const site = g.world.sites.find((s) => s.kind === 'ruin')!;
    g.siteState[site.id].miasma = 60;
    slayLord(g, site);
    expect(site.purified).toBe(true);
    g.body.gear.sword = 1;
    const pileI = g.world.piles.findIndex((p) => p.siteId === site.id);
    g.piles[pileI] = 0;
    const spot = findSpot(g, g.home, 'smithy')!;
    const b = g.addBuilding(g.home, 'smithy', spot.x, spot.y, 0, true);
    Residents.completed(g, b, null);
    b.tier = 2;
    const g2 = reload(g);
    expect(g2.world.sites[site.id].purified).toBe(true);
    expect(g2.body.gear.sword).toBe(1);
    expect(g2.piles[pileI]).toBe(0);
    expect(Ex.smithyTier(g2, g2.home)).toBe(2);
  });

  test('集落・場所・自分の集落の聖堂・住民・NPC の騎士が残り、落ちた集落の跡は廃村のまま', () => {
    const g = newGame();
    const camp = campOf(g);
    killAll(g, camp);
    teleport(g, 150, 150);
    run(g, 30);
    const g2 = reload(g);
    expect(g2.settlements.length).toBe(g.settlements.length);
    expect(g2.world.sites.length).toBe(g.world.sites.length);
    expect(g2.homeSid).toBe(g.homeSid);
    expect(g2.residents.length).toBe(g.residents.length);
    expect(g2.npcs.length).toBe(g.npcs.length);
    expect(g2.world.sites[camp.ruinSiteId!]?.kind).toBe('ruin');
    expect(g2.settlements[camp.id].fallen).toBe(true);
  });

  test('野営地で屍騎士が起き上がった夜は、読み込み直しても記録が残っている（同じ夜にまた起き上がらない）', () => {
    const g = newGame();
    g.campNight = g.clock.day;
    expect(reload(g).campNight).toBe(g.clock.day);
  });

  test('夜の間に保存して読み込み直しても、夜明けの知らせは夕暮れから数え、遠くの集落を進める刻みも続きから', () => {
    const g = newGame();
    g.killedAtDusk = g.stats.killed - 5;
    g.deathsAtDusk = g.stats.deaths - 1;
    g.abstractT = 4.9;
    const b = reload(g);
    expect(b.stats.killed - b.killedAtDusk).toBe(5);
    expect(b.stats.deaths - b.deathsAtDusk).toBe(1);
    expect(b.abstractT).toBe(4.9);
  });

  test('直した橋は、読み込んでも渡れる', () => {
    const g = new Game(seedWith((w) => !!w.brokenBridge)); // 崩れた大橋のある世界
    const bb = g.world.brokenBridge!;
    const k = g.world.cellOf(bb.x, bb.y);
    g.world.sites[bb.siteId].purified = true;
    g.world.repairBridge();
    expect(reload(g).world.baseNav[k]).toBe(0);
  });

  test('古い記録・目印・特別な武具・集落の性格が残る', () => {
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
    expect(g2.body.relics).toEqual(g.body.relics);
    expect(g2.settlements.every((s, i) => s.kind === g.settlements[i].kind)).toBe(true);
  });

  test('亡骸・感染・穢れ・骨が残る', () => {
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
  });
});

describe('保存のバージョン（§29：開発中は古い保存との互換を持たない）', () => {
  test('保存には、いまのバージョンが書かれる', () => {
    const g = newGame();
    expect(g.save().version).toBe(SAVE_VERSION);
    g.persist();
    const got = loadSave();
    expect(got.discarded).toBe(false);
    expect(got.save?.seed).toBe(g.world.seed);
  });

  test('バージョンが違う保存は読まずに捨て、「新しい世界から始める」ことを知らせる', () => {
    const g = newGame();
    const old = { ...g.save(), version: SAVE_VERSION - 1 };
    localStorage.setItem(SAVE_KEY, JSON.stringify(old));
    const got = loadSave();
    expect(got.save).toBeNull();
    expect(got.discarded).toBe(true);
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();
    // 保存がなければ、捨てた知らせも出さない。
    expect(loadSave()).toEqual({ save: null, discarded: false });
  });
});

describe('主人公の保存（§26・§29）', () => {
  test('騎士でない主人公も、保存して読み込むと同じ人に乗り移ったまま', () => {
    const g = new Game(12345, undefined, { birth: 'hunter' });
    const r = g.resident(g.heroRid)!;
    g.body.hp = 22;
    r.skills = { ...r.skills, hunt: 41 };
    const g2 = reload(g);
    expect(g2.heroRid).toBe(r.id);
    expect(Hero.sworn(g2)).toBe(false);
    expect(g2.body.hp).toBe(22);
    expect(g2.resident(r.id)!.skills!.hunt).toBe(41);
    expect(g2.life.peers).toEqual(g.life.peers);
  });

  test('騎士の誓い（聖堂の剣と鎧・信頼を失った日・誓った人数）が残る', () => {
    const g = newGame();
    const r = Hero.heroOf(g)!;
    r.distrustUntil = g.clock.day + 5;
    const g2 = reload(g);
    const r2 = Hero.heroOf(g2)!;
    expect(Hero.sworn(g2)).toBe(true);
    expect(r2.oathGear).toEqual(r.oathGear);
    expect(r2.distrustUntil).toBe(r.distrustUntil);
    expect(g2.body.gear).toEqual(g.body.gear);
    for (const s of g.settlements) expect(Oath.swornCount(g2, g2.settlements[s.id])).toBe(Oath.swornCount(g, s));
  });
});
