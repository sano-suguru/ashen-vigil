// 祭壇と浄化：主が出る・配下を呼ぶ・祭壇を壊す・番人が消える・特別な場所と歴史の場所の主と報酬・崩れた大橋
// （設計書 §5・§17・§20）。穢れの数そのものは miasma.test.ts。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { findPath, standCell, cellCenter } from '../../src/world/nav';
import { CELL } from '../../src/game/constants';
import type { Site } from '../../src/game/types';
import * as Ex from '../../src/game/expedition';
import * as Miasma from '../../src/game/miasma';
import * as Lore from '../../src/game/lore';
import * as Village from '../../src/game/village';
import { blessed } from '../../src/game/character';
import { SPECIALS } from '../../src/world/specials';
import { newGame, run, teleport, guard, fighter, walk, cleanse, breakAltar, finishCleanse, toDay, guardsOf, nearestRuin, altarApproach, standSpot } from '../helpers/game';
import { seedWith } from '../helpers/worlds';

/** 崩れた大橋のあるシード（どのシードに架かるかは世界の並びで変わるので、探す）。 */
const BRIDGE_SEED = seedWith((w) => !!w.brokenBridge);

describe('祭壇の主', () => {
  /** 昼に祭壇へ歩いて近づき、主を起こす。 */
  function wake(g: Game, site: Site) {
    toDay(g);
    const at = altarApproach(g, site, Ex.LORD_WAKE + 10);
    teleport(g, at.x, at.y);
    g.undead = g.undead.filter((u) => u.leash !== site.id);
    run(g, 3, { step: 1 / 30, input: () => walk(g, at.dx, at.dy, { x: site.altarX, y: site.altarY }), until: () => !!Ex.lordOf(g, site.id) });
    return Ex.lordOf(g, site.id);
  }

  test('祭壇に近づくと主が現れ、体力が半分を切ると配下を呼ぶ', () => {
    const g = newGame();
    const site = g.world.sites.find((s) => s.kind === 'ruin')!;
    const lord = wake(g, site);
    expect(lord).toBeDefined();
    expect(lord!.summoned).toBeFalsy();
    // 半分の少し上から斬りはじめる。
    lord!.hp = Math.ceil(lord!.maxHp * 0.5) + 1;
    const fight = fighter(g, () => (lord!.deadT <= 0 ? lord! : null), 1 / 30);
    run(g, 60, { step: 1 / 30, input: () => { guard(g); return fight(); }, until: () => !!lord!.summoned });
    expect(lord!.summoned).toBe(true);
    expect(g.undead.some((u) => u !== lord && u.leash === site.id && u.deadT <= 0)).toBe(true);
  });

  test('主は倒せて、倒した日は祭壇を壊せる', () => {
    const g = newGame();
    g.body.gear.sword = 1; // 鍛冶場の鉄の剣を持っている
    const site = g.world.sites.find((s) => s.kind === 'ruin')!;
    const lord = wake(g, site)!;
    expect(Ex.canBreakAltar(g, site)).toBe(false);
    lord.hp = Math.ceil(lord.maxHp * 0.2); // 戦いの長さを短くする（主の強さは flows/expedition-to-purify で通しで見る）
    lord.summoned = true;
    const fight = fighter(g, () => (lord.deadT <= 0 ? lord : null), 1 / 30);
    const killed = run(g, 120, { step: 1 / 30, input: () => { guard(g); return fight(); }, until: () => !Ex.lordOf(g, site.id) });
    expect(killed).toBe(true);
    expect(Ex.canBreakAltar(g, site)).toBe(true);
  });
});

describe('町の円の外の穢れの元（川べりの渡し場）', () => {
  /** 穢れの元を、場所の円の外の立てる所へ移す（渡し場が町の円の外の川べりに建った姿）。 */
  function moveAltarOut(g: Game, site: Site, k = 2.2) {
    const p = standSpot(g, site.x, site.y, site.r * k, (x, y) => standSpot(g, x, y, 40) != null)!;
    site.altarX = p.x; site.altarY = p.y;
    return p;
  }

  test('穢れの元で呼ばれた配下は、町へ戻らず、穢れの元のそばの主人公に向かう', () => {
    const g = newGame();
    const site = nearestRuin(g);
    const p = moveAltarOut(g, site);
    toDay(g);
    g.undead = g.undead.filter((u) => u.leash !== site.id);
    const at = standSpot(g, p.x, p.y, 40)!;
    teleport(g, at.x, at.y);
    const u = g.spawnUndead('zombie', p.x, p.y, site.id);
    u.leash = site.id;
    const town0 = Math.hypot(u.x - site.x, u.y - site.y);
    run(g, 4, { step: 1 / 30, input: () => { guard(g); return null; } });
    expect(Math.hypot(u.x - site.x, u.y - site.y), '町へ戻っていない').toBeGreaterThan(town0 - 60);
    expect(Math.hypot(u.x - g.body.x, u.y - g.body.y), '主人公へ向かう').toBeLessThan(Math.hypot(p.x - at.x, p.y - at.y) + 40);
  });

  test('主人公が去ると、町の番人は町に、穢れの元の配下は穢れの元のそばに残る（間の森に集まらない）', () => {
    const g = newGame();
    const site = nearestRuin(g);
    // 渡し場の町は中心から TOWN_NEAR_RIVER の内に川がある所から選ぶので、穢れの元は町の円の 2.5 倍ほどまで離れうる。
    const p = moveAltarOut(g, site, 2.5);
    toDay(g);
    g.undead = g.undead.filter((u) => u.leash !== site.id);
    // 町の番人は、穢れの元と反対の側に。
    const a = Math.atan2(site.y - p.y, site.x - p.x);
    const t = standSpot(g, site.x + Math.cos(a) * site.r * 0.7, site.y + Math.sin(a) * site.r * 0.7, 10)!;
    const inTown = g.spawnUndead('zombie', t.x, t.y, site.id); inTown.leash = site.id;
    const atAltar = g.spawnUndead('zombie', p.x, p.y, site.id); atAltar.leash = site.id;
    teleport(g, g.home.x, g.home.y);
    run(g, 30, { step: 1 / 20, input: () => { guard(g); return null; } });
    expect(Math.hypot(inTown.x - t.x, inTown.y - t.y), '町の番人は町に残る').toBeLessThan(10);
    expect(Math.hypot(atAltar.x - p.x, atAltar.y - p.y), '配下は穢れの元のそばに残る').toBeLessThan(10);
  });

  test('町を通らずに川べりの穢れの元へ近づいても、番人が穢れの元のまわりに出て、町の言い伝えが開く', () => {
    const g = newGame();
    const site = nearestRuin(g);
    const p = moveAltarOut(g, site);
    toDay(g);
    g.undead = g.undead.filter((u) => u.leash !== site.id);
    const at = standSpot(g, p.x, p.y, 60, (x, y) => Math.hypot(x - site.x, y - site.y) > site.r + 110)!;
    teleport(g, at.x, at.y);
    g.siteState[site.id].guardDay = -1;
    run(g, 1, { step: 1 / 30, input: () => { guard(g); return null; } });
    expect(g.siteState[site.id].guardDay).toBe(g.clock.day);
    const guards = g.undead.filter((u) => u.leash === site.id && u.kind !== 'altarlord' && u.kind !== 'tree' && u.deadT <= 0);
    expect(guards.length).toBeGreaterThan(0);
    for (const u of guards) expect(Math.hypot(u.x - p.x, u.y - p.y), '穢れの元のまわりに出る').toBeLessThan(150);
    expect(g.loreSeen.includes(`town:${site.town}`), '町の言い伝えが開く').toBe(true);
  });

  test('町の跡でない場所（特別な場所）の祭壇が場所の円の縁の外にあっても、持ち場は場所の円だけ', () => {
    const g = newGame();
    const site = g.world.sites.find((s) => !s.source && s.kind === 'special')!;
    const s2 = { ...site, altarX: site.x + site.r * 1.5, altarY: site.y };
    expect(Ex.leashHomes(s2)).toHaveLength(1);
  });
});

describe('祭壇を壊す', () => {
  test('主を倒した日に祭壇を壊し終えると、穢れが薄ければすぐ浄化され、湧く場所が一つ減る', () => {
    const g = newGame();
    toDay(g);
    const site = g.world.sites.find((s) => s.kind === 'ruin')!;
    g.siteState[site.id].miasma = 60; // 砕いて −40 で 25 を切る濃さ
    g.siteState[site.id].lordDownDay = g.clock.day;
    g.siteState[site.id].guardDay = g.clock.day; // 番人は片付けた後
    const spawnable = g.world.sites.filter((s) => !s.purified).length;
    teleport(g, site.altarX, site.altarY + 20);
    g.undead = g.undead.filter((u) => u.leash !== site.id);
    expect(Ex.canBreakAltar(g, site)).toBe(true);
    Ex.startBreakAltar(g, site);
    run(g, Ex.ALTAR_TIME + 0.5, { each: () => guard(g) });
    expect(site.purified).toBe(true);
    expect(g.world.sites.filter((s) => !s.purified).length).toBe(spawnable - 1);
  });

  test('祭壇を砕くと、その場所の番人は崩れて消える', () => {
    const g = newGame();
    toDay(g);
    const site = g.world.sites.find((s) => s.kind === 'ruin')!;
    teleport(g, site.x - site.r - 60, site.y);
    run(g, 1);
    expect(guardsOf(g, site).length).toBeGreaterThan(0);
    g.siteState[site.id].lordDownDay = g.clock.day;
    Ex.purify(g, site);
    run(g, 3);
    expect(guardsOf(g, site)).toHaveLength(0);
    expect(g.undead.every((u) => u.leash !== site.id || u.deadT > 0 || u.burnT > 0)).toBe(true);
  });
});

describe('浄化した後', () => {
  test('住民が浄化した場所へ回収に行き、その場所の資材が減り、畑が作られる', () => {
    const g = newGame();
    const site = nearestRuin(g);
    // 畑を置く余地を作る（場所のまわりの木と岩を、切り株も残さずに除く。廃墟はそのまま）。この場所は湖のそばで、木を除かないと畑の入る所がない。
    for (const p of g.world.props) if ((p.kind === 'tree' || p.kind === 'rock') && Math.hypot(p.x - site.x, p.y - site.y) < site.r * 1.6) { p.hidden = true; p.r = 0; }
    g.world.rebuildBaseNav();
    Village.rebuildNav(g);
    g.siteState[site.id].miasma = 60;
    breakAltar(g, site);
    expect(site.purified).toBe(true);
    teleport(g, g.home.x, g.home.y + 30);
    g.home.stock.wood += 60;
    const before = { ...g.siteState[site.id] };
    const day0 = g.clock.day;
    let salvaging = false;
    // 集落は柵の輪を先に建てるので、浄化した場所の畑に手が回るまで数日待つ。
    while (g.clock.day < day0 + 6) {
      run(g, 5, { each: () => guard(g) });
      if (g.residents.some((r) => r.alive && r.task?.kind === 'salvage')) salvaging = true;
    }
    const after = g.siteState[site.id];
    expect(salvaging).toBe(true);
    expect(after.wood + after.stone).toBeLessThan(before.wood + before.stone);
    expect(g.buildings.some((b) => Ex.isOutsideFarm(g, b))).toBe(true);
  });
});

describe('特別な場所と歴史の場所（§17）', () => {
  test('特別な場所には固有の主が出て、浄化すると言い伝えの続きと報酬が残る', () => {
    const g = newGame();
    const target = g.world.sites.find((s) => s.kind === 'special')!;
    const r = cleanse(g, target);
    expect(r.boss).toBeTruthy();
    expect(r.name).toBe(g.world.loreOf(target)?.boss);
    expect(target.purified).toBe(true);
    expect(g.loreSeen).toContain(`after:${target.id}`);
    const rw = SPECIALS[target.special as keyof typeof SPECIALS].reward;
    if (rw.kind === 'gear') expect(g.body.relics).toContain(rw.relic);
  });

  test('武具の報酬のある特別な場所を浄化すると、その武具を受け取る', () => {
    // 武具の報酬の場所を選ぶ。世界になければ、特別な場所の一つを武具の報酬の場所にする。
    const g = newGame();
    const gear = (Object.keys(SPECIALS) as (keyof typeof SPECIALS)[]).find((id) => SPECIALS[id].reward.kind === 'gear')!;
    const target = g.world.sites.find((s) => s.kind === 'special' && SPECIALS[s.special as keyof typeof SPECIALS].reward.kind === 'gear')
      ?? Object.assign(g.world.sites.find((s) => s.kind === 'special' && s.special !== 'bridge')!, { special: gear });
    expect(target, '特別な場所がない').toBeDefined();
    cleanse(g, target!);
    const rw = SPECIALS[target!.special as keyof typeof SPECIALS].reward;
    expect(rw.kind === 'gear' && g.body.relics.includes(rw.relic)).toBe(true);
  });

  test('恵みは近くの集落に届き、遠くには届かない', () => {
    // 灯りの礼拝堂を、自分の集落の近くで浄化したことにする。
    const g = newGame();
    const other = g.world.sites.find((s) => s.kind === 'graveyard' && !s.purified)!;
    other.special = 'lamp';
    other.purified = true;
    other.x = g.home.x + 600; other.y = g.home.y;
    expect(blessed(g, g.home, 'lamp')).toBe(true);
    other.x = g.home.x + 4000;
    expect(blessed(g, g.home, 'lamp')).toBe(false);
  });

  test('騎士の墓にはその騎士の成れの果てがいて、浄化するとその騎士の剣を受け継ぐ', () => {
    const g = newGame();
    const grave = g.world.sites.find((s) => s.kind === 'knightgrave')!;
    const r = cleanse(g, grave);
    const gk = g.world.history.knights.find((k) => k.fate === 'grave')!;
    expect(r.name).toContain(gk.name);
    expect(g.body.relics).toContain('knightsword');
    expect(Ex.gearName(g, 'sword')).toContain(gk.name);
  });

  test('疫病の出どころを浄化すると、世界の襲撃が弱まる', () => {
    const g = newGame();
    const origin = g.world.sites.find((s) => s.kind === 'origin')!;
    expect(Lore.originCleansed(g)).toBe(false);
    cleanse(g, origin);
    expect(origin.purified).toBe(true);
    expect(Lore.originCleansed(g)).toBe(true);
  });

  test('崩れた大橋は、浄化すると渡れる', () => {
    const g = new Game(BRIDGE_SEED);
    const bb = g.world.brokenBridge!;
    expect(bb).toBeTruthy();
    const k = g.world.cellOf(bb.x, bb.y);
    expect(g.world.baseNav[k]).not.toBe(0);
    g.world.sites[bb.siteId].purified = true;
    g.world.repairBridge();
    expect(g.world.baseNav[k]).toBe(0);
  });

  test('直した大橋は端から端まで歩いて渡れ、また崩れると渡れない（落ちた石と旗竿は渡る道にかからない）', () => {
    const g = new Game(BRIDGE_SEED), w = g.world, bb = w.brokenBridge!;
    const ax = Math.cos(bb.ang), ay = Math.sin(bb.ang), reach = bb.half + 24;
    // 両の端の少し先の、立てるマスから歩く（端の先に木や岩があれば、そのすぐ脇から）。
    const end = (t: number) => cellCenter(standCell(w, bb.x + ax * t, bb.y + ay * t));
    const crossing = () => {
      const a = end(-reach), b = end(reach);
      const path = findPath(w, a.x, a.y, b.x, b.y, -1, 4000);
      // 橋の上を通る短い道だけを数える（遠くの橋や浅瀬を回る道は、渡れたことにしない）。
      return path !== null && path.length * CELL < reach * 2 + 80;
    };
    w.sites[bb.siteId].purified = true;
    w.repairBridge();
    Village.rebuildNav(g);
    expect(crossing()).toBe(true);
    w.breakBridge();
    Village.rebuildNav(g);
    expect(crossing()).toBe(false);
  });
});

describe('報酬', () => {
  test('再び穢れた場所を浄化し直しても、報酬は二度もらえない', () => {
    const g = newGame();
    const sp = g.world.sites.find((s) => s.kind === 'knightgrave')!;
    breakAltar(g, sp);
    finishCleanse(g, sp);
    const relics0 = g.body.relics.length;
    expect(relics0).toBeGreaterThan(0);
    Miasma.raiseAltar(g, sp);
    breakAltar(g, sp);
    finishCleanse(g, sp);
    expect(sp.purified).toBe(true);
    expect(g.body.relics.length).toBe(relics0);
  });

  test('プレイヤーのいない所で浄化されると、報酬は祭壇の跡に残り、訪ねれば一度だけ受け取れる', () => {
    const g = newGame();
    const sp = g.world.sites.find((s) => s.kind === 'knightgrave')!;
    teleport(g, 150, 150);
    g.siteState[sp.id].miasma = 20;
    g.siteState[sp.id].calming = true;
    Miasma.add(g, sp, -1);
    expect(sp.purified).toBe(true);
    expect(g.siteState[sp.id].rewardLeft).toBeTruthy();
    expect(g.body.relics).not.toContain('knightsword');
    expect(Miasma.claimReward(g, sp)).toBeTruthy();
    expect(g.body.relics).toContain('knightsword');
    expect(Miasma.claimReward(g, sp)).toBeNull();
  });
});
