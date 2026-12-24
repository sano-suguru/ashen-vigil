// 穢れ：最初の濃さ・骨・夜ごとに育つ・砕くと鎮まりかけ・起き上がった死者で増える・祭壇が戻る・
// 骨と清めで減る・浄化・近くの集落で減る・司祭が出向く・NPC の騎士が挑む・黒い広がり。
import { describe, expect, it, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Site } from '../../src/game/types';
import { sitePower } from '../../src/game/expedition';
import * as M from '../../src/game/miasma';
import * as Npc from '../../src/game/npc';
import * as Funeral from '../../src/game/funeral';
import { BLIGHT_REACH, SAFE_OUT } from '../../src/world/world';
import { raidSites } from '../../src/game/undead';
import { hasLord } from '../../src/game/expedition';
import * as Places from '../../src/game/settlement';
import { campOf, newGame, reload, run, teleport, toDay, toDawn, slayLord, fencedOf, knightOf, clearFallen } from '../helpers/game';

/** 生きている集落から 400 より離れた、祭壇のある廃村（自分の集落に近い順）。 */
function lonelyRuin(g: Game): Site {
  return g.world.sites
    .filter((o) => o.kind === 'ruin' && M.sourceUp(g, o) && !g.settlements.some((q) => !q.fallen && Math.hypot(q.x - o.x, q.y - o.y) < 400))
    .sort((a, b) => Math.hypot(a.x - g.home.x, a.y - g.home.y) - Math.hypot(b.x - g.home.x, b.y - g.home.y))[0];
}

/** 祭壇を砕いて「鎮まりかけ」にした場所（穢れ m から −40）。 */
function calmed(g: Game, m = 70): Site {
  const site = lonelyRuin(g);
  g.siteState[site.id].miasma = m;
  slayLord(g, site);
  return site;
}

import { townLabel } from '../../src/world/history';

describe('名もない骨の呼び名（人の名と町の名を見分ける）', () => {
  test('町の跡では場所の名が町を名指すので繰り返さず、よそでは町を種類つきで添える', () => {
    const g = newGame();
    const t = g.world.history.towns.find((o) => !o.home)!;
    const ruin = g.world.sites.find((s) => s.kind === 'ruin' && s.town === t.id)!;
    const other = g.world.sites.find((s) => s.town !== t.id)!;
    expect(ruin.name.startsWith(townLabel(t))).toBe(true); // 地図の跡の名は、文の中の呼び名に「跡」を付けた物
    expect(M.boneName(g, { rid: -1, town: t.id }, ruin)).toBe('名もない骨');
    expect(M.boneName(g, { rid: -1, town: t.id }, other)).toBe(`${townLabel(t)}の名もない骨`);
    expect(M.boneName(g, { rid: -1, town: t.id })).toBe(`${townLabel(t)}の名もない骨`);
  });
});

describe('はじめの穢れ', () => {
  test('最初の濃さは歴史から（出どころ 100・特別な場所 70・騎士の墓 60・墓所 50・町の跡 60〜80）', () => {
    const g = newGame();
    const init = (k: string) => g.world.sites.filter((o) => o.kind === k && !o.purified).map((o) => M.initialMiasma(g, o));
    expect(init('origin').every((v) => v === 100)).toBe(true);
    expect(init('special').every((v) => v >= 70)).toBe(true);
    expect(init('knightgrave').every((v) => v >= 60)).toBe(true);
    expect(init('graveyard').every((v) => v >= 50)).toBe(true);
    expect(init('ruin').every((v) => v >= 60 && v <= 80)).toBe(true);
    expect(g.world.sites.every((o) => o.purified || M.miasma(g, o) >= M.initialMiasma(g, o))).toBe(true);
  });

  test('場所の強さは遠さでなく穢れから決まる：濃く落ちた所ほど強く、骨を弔って薄めれば弱まり、時が経っても差が残る', () => {
    const g = newGame();
    const at = (v: number) => g.world.sites.find((o) => M.sourceUp(g, o) && M.initialMiasma(g, o) === v)!;
    const grave = at(50), plague = at(80);
    expect(sitePower(g, grave)).toBeCloseTo(0.8);
    expect(sitePower(g, plague)).toBeGreaterThan(sitePower(g, grave));
    const x = plague.x, before = sitePower(g, plague);
    plague.x = g.world.vx; // 集落のそばでも変わらない
    expect(sitePower(g, plague)).toBe(before);
    plague.x = x;
    M.add(g, plague, -M.BONE_SUB);
    expect(sitePower(g, plague)).toBeLessThan(before);
    for (const s of [grave, plague]) M.add(g, s, 100);
    expect(sitePower(g, plague)).toBeGreaterThan(sitePower(g, grave));
    expect(sitePower(g, grave)).toBeGreaterThan(0.8);
  });

  test('再び穢れた場所の主は、始まりの主より弱くならない', () => {
    const g = newGame();
    const s = g.world.sites.find((o) => M.sourceUp(g, o) && M.initialMiasma(g, o) === 80)!;
    const first = sitePower(g, s);
    M.add(g, s, -30);
    expect(sitePower(g, s)).toBeLessThan(first);
    M.raiseAltar(g, s);
    expect(sitePower(g, s)).toBeCloseTo(first);
    M.add(g, s, 100); // 穢れが満ちきった後でも、骨を一つ弔えばそこから弱まる
    const full = sitePower(g, s);
    M.add(g, s, -M.BONE_SUB);
    expect(sitePower(g, s)).toBeLessThan(full);
  });

  test('遊んでいる間に落ちた集落の跡は、同じ落ち方の始まりの町の跡と、同じ濃さから始まる', () => {
    const g = newGame(), s = campOf(g);
    Places.fall(g, s);
    const site = g.world.sites[s.ruinSiteId!];
    expect(M.miasma(g, site)).toBe(M.initialMiasma(g, site));
  });

  test('皆が逃げ延びて落ちた集落は、最後の死が昔の老衰でも、群れに落とされた跡になる', () => {
    const g = newGame(), s = campOf(g);
    const [old, ...rest] = g.rOf(s);
    old.alive = false; old.deathDay = g.clock.day - 30; old.deathCause = '老衰';
    for (const r of rest) { r.record.push({ day: g.clock.day, text: `${s.name}が落ちる最後の夜に逃げ延びた。` }); r.sid = -1; }
    g.residentsChanged();
    Places.fall(g, s);
    expect(g.world.sites[s.ruinSiteId!].source?.cause).toBe('horde');
  });

  test('遊んでいる間に落ちた集落の跡も、落ち方で主の強さが変わる', () => {
    const g = newGame();
    const s = g.world.sites.find((o) => o.kind === 'ruin' && o.source && M.initialMiasma(g, o) < 80)!;
    s.town = undefined;
    s.source!.cause = 'famine';
    const famine = sitePower(g, s);
    s.source!.cause = 'horde';
    expect(sitePower(g, s)).toBeGreaterThan(famine);
  });

  test('はじめはどの場所にも祭壇がある', () => {
    const g = newGame();
    expect(g.world.sites.every((o) => o.purified || M.sourceUp(g, o))).toBe(true);
  });

  test('落ちた町の跡・墓所・古戦場に、名もない骨がある', () => {
    const g = newGame();
    expect(g.remains.filter((r) => r.rid === -1).length).toBeGreaterThanOrEqual(30);
    for (const o of g.world.sites.filter((s) => s.kind === 'ruin')) expect(M.bonesOf(g, o).length, o.name).toBeGreaterThanOrEqual(4);
  });

  test('飢えの町の跡で力尽きた骸は、同じ所と向きで弔える骨になり、弔うと穢れが下がる', () => {
    const g = newGame();
    const items = g.world.sceneItems.map((it, i) => ({ it, i })).filter(({ it }) => it.thing === 'starved' && !g.world.sites[it.site].purified);
    expect(items.length).toBeGreaterThan(0); // このシードには飢えの町がある
    const starved = g.remains.filter((r) => r.starved);
    expect(starved.map((r) => r.starved!.scene)).toEqual(items.map(({ i }) => i));
    for (const r of starved) {
      const it = g.world.sceneItems[r.starved!.scene];
      expect([r.x, r.y, r.starved!.rot, r.site]).toEqual([it.x, it.y, it.rot, it.site]);
    }
    // セーブしても残り、弔うと消えてその場所の穢れが下がる。
    const g2 = reload(g);
    const r = g2.remains.find((o) => o.starved)!;
    expect(M.boneName(g2, r)).toBe('飢えて力尽きた者の骸');
    const site = g2.world.sites[r.site!], before = M.miasma(g2, site);
    M.buryBoneHere(g2, r, null);
    expect(g2.remains.includes(r)).toBe(false);
    expect(M.miasma(g2, site)).toBeLessThan(before);
  });
});

describe('増える・減る', () => {
  test('祭壇は夜ごとに穢れを育てる（+1）', () => {
    const g = newGame();
    const site = lonelyRuin(g);
    const m0 = M.miasma(g, site);
    M.onDawn(g);
    expect(M.miasma(g, site)).toBe(Math.min(100, m0 + 1));
  });

  test('祭壇を砕くと −40 で境目より下へ下がり、穢れが残れば「鎮まりかけ」で、死者は湧かない', () => {
    const g = newGame();
    const site = calmed(g, 70);
    expect(M.calming(g, site)).toBe(true);
    expect(M.miasma(g, site)).toBe(30);
    expect(raidSites(g, g.home)).not.toContain(site);
    expect(g.undead.some((u) => u.leash === site.id && u.deadT <= 0 && u.burnT <= 0)).toBe(false);
  });

  test('弔われずに起き上がった死者で、近くの場所の穢れが 8 増え、遠く（1200 より先）では増えない', () => {
    const g = newGame();
    const site = calmed(g, 70);
    M.onRise(g, site.x + 50, site.y);
    expect(M.miasma(g, site)).toBe(38);
    M.onRise(g, site.x + 1400, site.y);
    expect(M.miasma(g, site)).toBe(38);
  });

  test('祭壇のない場所が 50 に達すると、祭壇と主がまた戻り、跡地の畑は荒れる', () => {
    const g = newGame();
    const site = calmed(g, 70);
    const farm = g.addBuilding(g.home, 'farm', site.x + 30, site.y + 20, 0, true);
    while (M.calming(g, site)) M.onRise(g, site.x + 50, site.y);
    expect(M.sourceUp(g, site)).toBe(true);
    expect(g.siteState[site.id].defiled ?? 0).toBe(1);
    expect(g.siteState[site.id].lordDownDay).toBe(0);
    expect(farm.broken).toBe(true);
    expect(farm.growth).toBe(0);
  });

  test('骨を一つ弔うと −5、清めを重ねて 25 を切ると「浄化された」になり、資材が拾える', () => {
    const g = newGame();
    const site = calmed(g, 75);
    const m = M.miasma(g, site);
    const bone = M.bonesOf(g, site)[0];
    expect(bone).toBeDefined();
    M.buryBoneHere(g, bone, null);
    expect(M.miasma(g, site)).toBe(m - 5);
    for (let n = 0; n < 20 && M.calming(g, site); n++) M.cleanse(g, site, null);
    expect(site.purified).toBe(true);
    expect(M.calming(g, site)).toBe(false);
    expect(M.miasma(g, site)).toBeLessThan(M.CLEAN_BELOW);
    expect(g.siteState[site.id].wood).toBeGreaterThan(0);
  });

  test('近くに生きている集落があれば、祭壇のない場所の穢れは一日 1 引く', () => {
    const g = newGame();
    const near = g.world.sites.find((o) => g.settlements.some((q) => !q.fallen && Math.hypot(q.x - o.x, q.y - o.y) < M.NEAR_R && Math.hypot(q.x - o.x, q.y - o.y) > 400))!;
    expect(near).toBeDefined();
    g.siteState[near.id].calming = true;
    g.siteState[near.id].miasma = 10;
    M.onDawn(g);
    expect(M.miasma(g, near)).toBe(9);
  });
});

describe('誰が浄化するか', () => {
  test('集落の司祭が、近くの祭壇のない場所へ出向いて骨を弔い清める。祭壇のある場所には行かない', () => {
    const g = newGame();
    const home = g.home;
    const site = g.world.sites
      .filter((o) => M.sourceUp(g, o) && !hasLord(g, o) && Math.hypot(o.x - home.x, o.y - home.y) < M.REACH_R)
      .sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y))[0];
    expect(site, '自分の集落の近くに場所がない').toBeDefined();
    slayLord(g, site);
    g.siteState[site.id].miasma = 45;
    for (let i = 0; i < 3; i++) g.remains.push({ id: g.id(), rid: -1, x: site.x + i * 10, y: site.y + 10, site: site.id });
    teleport(g, home.x, home.y + 40);
    toDawn(g);
    toDay(g);
    const target = M.cleanseTarget(g, home);
    expect(target).toBe(site);
    const bones0 = M.bonesOf(g, site).length, m0 = M.miasma(g, site);
    // 住民は腹が減ると仕事を置いて食べに戻るので、満腹にしておく（着いた時刻しだいで清める前に戻ると、出向くことを確かめられない）。
    const went = run(g, 300, { each: () => { for (const r of g.rOf(home)) r.satiety = 100; }, until: () => g.deeds.some((d) => d.kind === 'cleanse' && d.day === g.clock.day) });
    expect(went).toBe(true);
    expect(M.miasma(g, site)).toBeLessThan(m0);
    expect(M.bonesOf(g, site).length).toBeLessThanOrEqual(bones0);
    expect(g.deeds.some((d) => (d.kind === 'cleanse' || d.kind === 'bones') && d.site != null && M.sourceUp(g, g.world.sites[d.site]))).toBe(false);
  });

  test('主の骸が残った場所へ清めに出向いた司祭は、骸を火に送る', () => {
    const g = newGame();
    clearFallen(g);
    const home = g.home;
    const site = g.world.sites
      .filter((o) => M.sourceUp(g, o) && !hasLord(g, o) && Math.hypot(o.x - home.x, o.y - home.y) < M.REACH_R)
      .sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y))[0];
    const f = g.world.sourceFront(site);
    M.lordFell(g, site, { x: f.x, y: f.y, rot: 0 }, null);
    // 骸は、場所の向こう側（集落から遠い側）に倒れていても、司祭は骸のそばまで行って火を付ける。
    const rm = g.siteState[site.id].remains!;
    const away = Math.atan2(site.y - home.y, site.x - home.x);
    rm.x = site.x + Math.cos(away) * site.r * 0.5; rm.y = site.y + Math.sin(away) * site.r * 0.5;
    teleport(g, home.x, home.y + 40);
    let gap = Infinity;
    const lit = run(g, 3000, {
      each: () => { for (const r of g.rOf(home)) r.satiety = 100; },
      until: () => {
        if (rm.pyre == null) return false;
        const p = g.resident(rm.byRid!)!;
        gap = Math.hypot(p.x - rm.x, p.y - rm.y);
        return true;
      },
    });
    expect(lit).toBe(true);
    expect(gap).toBeLessThan(40);
    const sent = run(g, 360, { each: () => { for (const r of g.rOf(home)) r.satiety = 100; }, until: () => g.deeds.some((d) => d.kind === 'pyre' && d.site === site.id) });
    expect(sent).toBe(true);
    expect(g.siteState[site.id].remains ?? null).toBeNull();
    expect(g.deeds.find((d) => d.kind === 'pyre')!.by).toMatch(/^司祭/);
  });

  test('数字で決まった騎士の勝ちは、主のいない場所では番人を退けて穢れの元を火に送ったことを、できごとに一行で出す', () => {
    const g = newGame();
    const home = g.home;
    const near = g.world.sites
      .filter((o) => M.sourceUp(g, o) && !hasLord(g, o) && Math.hypot(o.x - home.x, o.y - home.y) < M.REACH_R)
      .sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y))[0];
    expect(near).toBeDefined();
    // 集落が近くて詳しく動いている時（できごとの欄に出る時）で見る。
    for (const o of g.settlements) g.detailed.add(o.id);
    g.log.length = 0;
    M.lordFellAndSent(g, near, 'アラン');
    const lines = g.log.filter((e) => e.text.includes('アラン'));
    expect(lines.map((e) => e.text)).toEqual([`騎士アランが、${near.name}の番人を退け、${M.sourceName(near)}を火に送った。`]);
    expect(g.deeds.find((d) => d.kind === 'pyre')!.by).toBe('騎士アラン');
  });

  test('数字で進む集落の司祭も、清めに行った場所に主の骸があれば火に送る', () => {
    const g = newGame();
    const home = g.home;
    const near = g.world.sites
      .filter((o) => M.sourceUp(g, o) && !hasLord(g, o) && Math.hypot(o.x - home.x, o.y - home.y) < M.REACH_R)
      .sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y))[0];
    const f = g.world.sourceFront(near);
    M.lordFell(g, near, { x: f.x, y: f.y, rot: 0 }, null);
    toDay(g);
    g.clock.t = Math.max(g.clock.t, 61);
    home.cleanseDay = undefined;
    M.abstractCleanse(g, home);
    expect(g.siteState[near.id].remains ?? null).toBeNull();
    expect(g.siteState[near.id].scorch).toHaveLength(1);
  });

  test('数字で進む集落の司祭は、主人公の目の前の骸を数字で消さない', () => {
    const g = newGame();
    const home = g.home;
    const near = g.world.sites
      .filter((o) => M.sourceUp(g, o) && !hasLord(g, o) && Math.hypot(o.x - home.x, o.y - home.y) < M.REACH_R)
      .sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y))[0];
    const f = g.world.sourceFront(near);
    M.lordFell(g, near, { x: f.x, y: f.y, rot: 0 }, null);
    toDay(g);
    g.clock.t = Math.max(g.clock.t, 61);
    g.body.x = f.x; g.body.y = f.y + 30;
    home.cleanseDay = undefined;
    M.abstractCleanse(g, home);
    expect(g.siteState[near.id].remains).toBeTruthy();
    // 時が流れる間は、目の前の骸でも送る（流れる間ずっと浄化されないままにしない）。
    g.flowing = {} as NonNullable<typeof g.flowing>;
    home.cleanseDay = undefined;
    M.abstractCleanse(g, home);
    g.flowing = null;
    expect(g.siteState[near.id].remains ?? null).toBeNull();
  });

  test('数字で進む集落の司祭が骸を送って浄化に届けば、その場所を清めた行いは残さない', () => {
    const g = newGame();
    const home = g.home;
    const near = g.world.sites
      .filter((o) => M.sourceUp(g, o) && !hasLord(g, o) && Math.hypot(o.x - home.x, o.y - home.y) < M.REACH_R)
      .sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y))[0];
    const f = g.world.sourceFront(near);
    M.lordFell(g, near, { x: f.x, y: f.y, rot: 0 }, null);
    M.add(g, near, -100);
    toDay(g);
    g.clock.t = Math.max(g.clock.t, 61);
    home.cleanseDay = undefined;
    M.abstractCleanse(g, home);
    expect(near.purified).toBe(true);
    expect(g.deeds.some((d) => d.kind === 'cleanse' && d.site === near.id)).toBe(false);
  });

  test('穢れが 0 まで引いても、主の骸が残る場所には司祭が出向く（骸を送らなければ浄化されない）', () => {
    const g = newGame();
    const home = g.home;
    const near = g.world.sites
      .filter((o) => M.sourceUp(g, o) && !hasLord(g, o) && Math.hypot(o.x - home.x, o.y - home.y) < M.REACH_R)
      .sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y))[0];
    const f = g.world.sourceFront(near);
    M.lordFell(g, near, { x: f.x, y: f.y, rot: 0 }, null);
    M.add(g, near, -100);
    expect(M.miasma(g, near)).toBe(0);
    expect(near.purified).toBeFalsy();
    expect(M.cleanseTarget(g, home)).toBe(near);
  });

  it('清めに出向いた司祭が、腹が減って食べに戻っても、食べた後にもう一度出向いて清める', () => {
    const g = newGame();
    const home = g.home;
    const site = g.world.sites
      .filter((o) => M.sourceUp(g, o) && !hasLord(g, o) && Math.hypot(o.x - home.x, o.y - home.y) < M.REACH_R)
      .sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y))[0];
    slayLord(g, site);
    g.siteState[site.id].miasma = 45;
    teleport(g, home.x, home.y + 40);
    toDawn(g);
    toDay(g);
    // 出向いた司祭を、道の途中で一度だけ腹ぺこにする。
    let hungry = false;
    const went = run(g, 300, {
      each: () => {
        const pr = g.rOf(home).find((r) => r.task?.kind === 'cleanse');
        if (!hungry && pr) { pr.satiety = 40; hungry = true; }
      },
      until: () => g.deeds.some((d) => d.kind === 'cleanse' && d.day === g.clock.day),
    });
    expect(hungry).toBe(true);
    expect(went).toBe(true);
  });

  test('NPC の騎士は、近くの弱い祭壇に挑んで砕き（負けることもある）、自分より強い主には挑まない', () => {
    // 負けて斃れた時は、テストのために同じ騎士をもう一度立たせる（斃れることのテストは oath.test.ts）。
    const g = newGame();
    const other = fencedOf(g);
    const npc = knightOf(g, other)!;
    // 世界の並びによらず、いちばん弱い主の祭壇を集落の届く所へ寄せる。
    const weakest = g.world.sites.filter((o) => M.sourceUp(g, o)).sort((a, b) => M.lordPower(g, a) - M.lordPower(g, b))[0];
    weakest.x = other.x + 600; weakest.y = other.y;
    const weak = g.world.sites.filter((o) => M.sourceUp(g, o) && Math.hypot(o.x - other.x, o.y - other.y) < M.REACH_R).sort((a, b) => M.lordPower(g, a) - M.lordPower(g, b))[0];
    expect(weak).toBeDefined();
    npc.gear = { sword: 2, armor: 2, shield: 1 };
    teleport(g, 150, 150);
    let broke = false;
    for (let tries = 0; !broke && tries < 30; tries++) {
      npc.assaultDay = -99; npc.hp = npc.maxHp;
      if (npc.gone) { const r = Npc.residentOf(g, npc)!; r.alive = true; r.job = 'knight'; npc.gone = npc.dead = false; g.residentsChanged(); }
      Npc.abstractAssault(g);
      broke = g.deeds.some((d) => d.kind === 'altar' && d.by === npc.name);
    }
    expect(broke).toBe(true);
    expect(M.assaultTarget(g, other, 0.5)).toBeUndefined();
  });
});

describe('黒い広がり', () => {
  test('黒い広がりの半径は「場所の半径＋200×穢れ÷100」で、その内側は穢れた地面になる', () => {
    const g = newGame();
    Funeral.updateBlight(g);
    // 生きている集落の柵の内には穢れが入らないので、広がりが集落に届かない場所で見る。
    const s = g.world.sites.find((o) => M.sourceUp(g, o) && g.world.blightSafe.every((z) =>
      Math.hypot(o.x - z.x, o.y - z.y) > z.r + SAFE_OUT + (o.r + 200 * M.miasma(g, o) / 100) * BLIGHT_REACH))!;
    const r = s.r + 200 * M.miasma(g, s) / 100;
    expect(Math.abs((g.siteState[s.id].blight ?? 0) - r)).toBeLessThanOrEqual(1);
    expect(g.world.blightAt(s.x + s.r + 200 * M.miasma(g, s) / 100 * 0.5, s.y)).toBe(true);
    expect(g.world.blightAt(s.x + r * BLIGHT_REACH + 1, s.y)).toBe(false);
  });

  test('黒い広がりの縁は円ではなく千切れている：向きで大きく揺れ、縁の外に飛び地、縁の内に抜けた所がある', () => {
    const g = newGame();
    Funeral.updateBlight(g);
    g.world.blightSafe = [];
    // 世界のすべての穢れで確かめる。
    let out = 0;
    const all = g.world.blights.slice(), largest = all.slice().sort((p, q) => q.r - p.r)[0];
    for (const b of all) {
      g.world.blights = [b];
      // 半径の 4 割より内はどこも穢れ、BLIGHT_REACH 倍より外はどこも穢れない。
      const edges: number[] = [];
      let islands = 0, holes = 0;
      for (let i = 0; i < 360; i++) {
        const a = (i / 360) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
        const at = (d: number) => g.world.blightAt(b.x + c * d, b.y + sn * d);
        expect(at(b.r * 0.4)).toBe(true);
        expect(at(b.r * BLIGHT_REACH + 1)).toBe(false);
        // 中から外へ歩き、最初に穢れの外に出た所が縁。そこより外で穢れに戻れば飛び地、そこより内で外に出ていれば抜けた所。
        let first = -1, back = false;
        for (let d = b.r * 0.4; d <= b.r * BLIGHT_REACH; d += 2) {
          const v = at(d);
          if (first < 0 && !v) first = d;
          else if (first >= 0 && v) back = true;
        }
        edges.push(first);
        if (back) { if (first < b.r) holes++; else islands++; }
      }
      edges.sort((p, q) => p - q);
      // 縁の半径は、向きによって半径の 4 分の 1 以上の幅で揺れる（ほぼきれいな円にしない）。揺れは場所ごとの模様なので、小さい穢れでは幅が狭いこともある。
      expect((edges[edges.length - 1] - edges[0]) / b.r).toBeGreaterThan(0.25);
      expect(edges[edges.length - 1]).toBeGreaterThan(b.r * 1.05);
      // どの穢れにも飛び地か抜けた所がある。いちばん大きい穢れでは多い（小さい穢れは縁が短く、数が少ない）。
      expect(islands + holes).toBeGreaterThan(0);
      if (b === largest) expect(islands + holes).toBeGreaterThan(10);
      out += edges[edges.length - 1] / b.r;
    }
    // どれも半径より外へ張り出し、ならすと半径の 1.1 倍より外まで（張り出し方はノイズの乱数で、一つだけ見ると 1.1 倍に届かない穢れもある）。
    expect(out / all.length).toBeGreaterThan(1.1);
  });
  test('生きている集落の柵の内側（輪 +40）には穢れが入らず、その外の境はきれいな円の弧ではなく揺れている', () => {
    const g = newGame();
    Funeral.updateBlight(g);
    const z = g.world.blightSafe[0];
    // 集落を大きな穢れで覆い、境だけを見る。
    g.world.blights = [{ x: z.x, y: z.y, r: z.r * 4, site: g.world.sites[0].id }];
    const edges: number[] = [];
    for (let i = 0; i < 360; i++) {
      const a = (i / 360) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
      const at = (d: number) => g.world.blightAt(z.x + c * d, z.y + sn * d);
      for (let d = 0; d < z.r; d += 8) expect(at(d)).toBe(false);
      expect(at(z.r + SAFE_OUT + 1)).toBe(true);
      let d = z.r;
      while (!at(d)) d++;
      edges.push(d);
    }
    edges.sort((p, q) => p - q);
    expect(edges[edges.length - 1] - edges[0]).toBeGreaterThan(SAFE_OUT * 0.4);
  });
});
