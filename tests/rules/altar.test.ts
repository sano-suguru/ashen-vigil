// 祭壇と浄化：主が出る・配下を呼ぶ・主の骸を火に送る・番人が消える・特別な場所と歴史の場所の主と報酬・崩れた大橋
// （設計書 §5・§17・§20）。穢れの数そのものは miasma.test.ts。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { findPath, standCell, cellCenter } from '../../src/world/nav';
import { CELL } from '../../src/game/constants';
import type { Site } from '../../src/game/types';
import * as Ex from '../../src/game/expedition';
import * as Miasma from '../../src/game/miasma';
import * as Undead from '../../src/game/undead';
import * as Light from '../../src/game/light';
import { findTarget } from '../../src/interact';
import * as Lore from '../../src/game/lore';
import * as Village from '../../src/game/village';
import { blessed } from '../../src/game/character';
import { SPECIALS } from '../../src/world/specials';
import { newGame, run, teleport, guard, fighter, walk, cleanse, slayLord, reload, finishCleanse, toDay, guardsOf, nearestRuin, sourceApproach, clearFallen } from '../helpers/game';
import { seedWith } from '../helpers/worlds';

/** 崩れた大橋のあるシード（どのシードに架かるかは世界の並びで変わるので、探す）。 */
const BRIDGE_SEED = seedWith((w) => !!w.brokenBridge);

/** 主のいる場所（主は名のある場所にだけいる。特別な場所の主で見る）。 */
const lordSite = (g: Game): Site => g.world.sites.find((s) => s.kind === 'special' && s.special !== 'bridge' && Ex.hasLord(g, s))!;

describe('祭壇の主', () => {
  /** 昼に祭壇へ歩いて近づき、主を起こす。 */
  function wake(g: Game, site: Site) {
    toDay(g);
    const at = sourceApproach(g, site, Ex.LORD_WAKE + 10);
    teleport(g, at.x, at.y);
    g.undead = g.undead.filter((u) => u.leash !== site.id);
    run(g, 3, { step: 1 / 30, input: () => walk(g, at.dx, at.dy, { x: site.sourceX, y: site.sourceY }), until: () => !!Ex.lordOf(g, site.id) });
    return Ex.lordOf(g, site.id);
  }

  test('祭壇に近づくと主が現れ、体力が半分を切ると配下を呼ぶ', () => {
    const g = newGame();
    const site = lordSite(g);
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

  test('主人公でも斬り合いの騎士でもない手で主が討たれても、主人公の手柄にしない', () => {
    const g = newGame();
    const site = lordSite(g);
    const lord = wake(g, site)!;
    Undead.damageUndead(g, lord, lord.hp + 100, 0, 0);
    expect(g.siteState[site.id].remains).toBeTruthy();
    const deed = g.deeds.find((d) => d.kind === 'altar' && d.site === site.id)!;
    expect(deed.hero).toBeUndefined();
  });

  test('主を倒すと、その地はすぐ鎮まりかけになり、主の骸が残る', () => {
    const g = newGame();
    g.body.gear.sword = 1; // 鍛冶場の鉄の剣を持っている
    const site = lordSite(g);
    const lord = wake(g, site)!;
    expect(Ex.canLightPyre(g, site)).toBe(false);
    lord.hp = Math.ceil(lord.maxHp * 0.2); // 戦いの長さを短くする（主の強さは flows/expedition-to-purify で通しで見る）
    lord.summoned = true;
    const fight = fighter(g, () => (lord.deadT <= 0 ? lord : null), 1 / 30);
    const killed = run(g, 120, { step: 1 / 30, input: () => { guard(g); return fight(); }, until: () => !Ex.lordOf(g, site.id) });
    expect(killed).toBe(true);
    expect(Miasma.sourceUp(g, site)).toBe(false);
    expect(g.siteState[site.id].calming).toBe(true);
    expect(Ex.canLightPyre(g, site)).toBe(true);
  });
});

describe('主の骸を火に送る', () => {
  const fell = (g: ReturnType<typeof newGame>, site: (typeof g.world.sites)[number]) => {
    const f = g.world.sourceFront(site);
    Miasma.lordFell(g, site, { x: f.x, y: f.y, rot: 0 }, null);
  };

  test('骸を火に送り終えると、穢れが薄ければ浄化され、湧く場所が一つ減り、焼け跡が残る', () => {
    const g = newGame();
    toDay(g);
    const site = g.world.sites.find((s) => s.kind === 'ruin')!;
    g.siteState[site.id].miasma = 60; // 討って送ると 20 で 25 を切る濃さ
    g.siteState[site.id].guardDay = g.clock.day; // 番人は片付けた後
    const spawnable = g.world.sites.filter((s) => !s.purified).length;
    fell(g, site);
    const rm = g.siteState[site.id].remains!;
    expect(g.siteState[site.id].miasma).toBe(Miasma.ALTAR_AT - 1 - Miasma.RISE_ADD);
    expect(site.purified).toBeFalsy();
    teleport(g, rm.x, rm.y + 12);
    g.undead = g.undead.filter((u) => u.leash !== site.id);
    Ex.startPyre(g, site);
    run(g, Ex.PYRE_LIGHT_TIME + 1, { each: () => guard(g) }); // 積み終えた後の一振りで火が付く
    expect(rm.pyre).toBeGreaterThan(0);
    expect(site.purified).toBeFalsy();
    run(g, Miasma.PYRE_TIME / 2, { each: () => guard(g) });
    const mid = g.siteState[site.id].miasma;
    expect(mid).toBeLessThan(49);
    expect(mid).toBeGreaterThan(20);
    run(g, Miasma.PYRE_TIME / 2 + 0.5, { each: () => guard(g) });
    expect(g.siteState[site.id].miasma).toBeCloseTo(20);
    expect(g.siteState[site.id].remains ?? null).toBeNull();
    expect(g.siteState[site.id].scorch).toHaveLength(1);
    expect(site.purified).toBe(true);
    expect(g.world.sites.filter((s) => !s.purified).length).toBe(spawnable - 1);
  });

  test('骸と送る火の脇の岩は、石を割る的にならない（骸を火に送る表示や火に重ならない）', () => {
    const g = newGame();
    const site = g.world.sites.find((s) => s.kind === 'ruin')!;
    fell(g, site);
    g.undead = g.undead.filter((u) => u.leash !== site.id);
    const rm = g.siteState[site.id].remains!;
    // 祭壇から離れた空き地へ移す（祭壇の前では、祭壇を調べる方が先に選ばれる）。
    rm.x = g.home.x + 260; rm.y = g.home.y + 40;
    g.world.props.push({ kind: 'rock', variant: 0, x: rm.x + 26, y: rm.y + 10, r: 4, amount: 3 });
    const rock = g.world.props.length - 1;
    teleport(g, rm.x + 16, rm.y + 10);
    expect(findTarget(g)?.kind).toBe('lordbody');
    Miasma.lightPyre(g, site);
    expect(findTarget(g)?.kind).not.toBe('gather');
    Miasma.sendRemains(g, site, null);
    const t = findTarget(g);
    expect(t?.kind === 'gather' && t.i === rock).toBe(true);
  });

  test('焼け跡は燃え尽きた日とその次の日だけ燻り、その間は赤い灯りになる', () => {
    const g = newGame();
    const site = g.world.sites.find((s) => s.kind === 'ruin')!;
    slayLord(g, site);
    Miasma.sendRemains(g, site, null);
    const a = g.siteState[site.id].scorch![0];
    const ember = () => (Light.nextLightFrame(g), Light.lightSources(g).some((l) => l.x === a.x && l.y === a.y && l.power === 0 && l.fire));
    expect(Miasma.smolder(g, a)).toBe(1);
    teleport(g, a.x, a.y + 30);
    expect(ember()).toBe(true);
    g.clock.day += 1;
    expect(Miasma.smolder(g, a)).toBeGreaterThan(0);
    expect(Miasma.smolder(g, a)).toBeLessThan(1);
    g.clock.day += 1;
    expect(Miasma.smolder(g, a)).toBe(0);
    expect(ember()).toBe(false);
  });

  test('討って送った後の穢れは、祭壇を砕いていた頃と同じだけ下がる', () => {
    for (const [from, to] of [[80, 40], [60, 20], [45, 5], [30, 0]]) {
      const g = newGame();
      const site = g.world.sites.find((s) => s.kind === 'ruin')!;
      g.siteState[site.id].miasma = from;
      fell(g, site);
      Miasma.sendRemains(g, site, null);
      expect(g.siteState[site.id].miasma).toBeCloseTo(to);
    }
  });

  test('討った直後は、骸を送らずに立ち去っても、近くで一人起き上がっただけでは祭壇が戻らない', () => {
    for (const from of [60, 70, 80, 100]) {
      const g = newGame();
      const site = g.world.sites.find((s) => s.kind === 'ruin')!;
      g.siteState[site.id].miasma = from;
      fell(g, site);
      Miasma.onRise(g, site.x, site.y);
      expect(Miasma.sourceUp(g, site)).toBe(false);
      expect(g.siteState[site.id].remains).toBeTruthy();
    }
  });

  test('骸が残る間は、穢れが薄くても浄化されない', () => {
    const g = newGame();
    const site = g.world.sites.find((s) => s.kind === 'ruin')!;
    g.siteState[site.id].miasma = 30;
    fell(g, site);
    Miasma.add(g, site, -20);
    expect(site.purified).toBeFalsy();
    Miasma.sendRemains(g, site, null);
    expect(site.purified).toBe(true);
  });

  test('燃えている途中で保存して読み込んでも、火は続きから燃え尽きる', () => {
    const g = newGame();
    toDay(g);
    const site = g.world.sites.find((s) => s.kind === 'ruin')!;
    g.siteState[site.id].miasma = 80;
    fell(g, site);
    Miasma.lightPyre(g, site);
    Miasma.updatePyres(g, Miasma.PYRE_TIME / 2);
    const mid = g.siteState[site.id].miasma;
    const g2 = reload(g);
    const s2 = g2.world.sites.find((s) => s.id === site.id)!;
    expect(g2.siteState[site.id].remains?.pyre).toBeCloseTo(Miasma.PYRE_TIME / 2);
    expect(g2.siteState[site.id].miasma).toBe(mid);
    Miasma.updatePyres(g2, Miasma.PYRE_TIME);
    expect(g2.siteState[s2.id].remains ?? null).toBeNull();
    expect(g2.siteState[s2.id].miasma).toBeCloseTo(40);
  });

  test('送らずに置いた骸は、その地がまた穢れて主が立つと、その主になって消える', () => {
    const g = newGame();
    const site = g.world.sites.find((s) => s.kind === 'ruin')!;
    g.siteState[site.id].miasma = 80;
    fell(g, site);
    expect(g.siteState[site.id].remains).toBeTruthy();
    Miasma.add(g, site, 30);
    expect(Miasma.sourceUp(g, site)).toBe(true);
    expect(g.siteState[site.id].remains ?? null).toBeNull();
  });

  test('時が流れると、燃えている火は燃え尽きる', () => {
    const g = newGame();
    const site = g.world.sites.find((s) => s.kind === 'ruin')!;
    g.siteState[site.id].miasma = 80;
    fell(g, site);
    Miasma.lightPyre(g, site);
    Miasma.settlePyres(g);
    expect(g.siteState[site.id].remains ?? null).toBeNull();
    expect(g.siteState[site.id].miasma).toBeCloseTo(40);
  });

  test('主を討つと、その場所の番人は崩れて消える', () => {
    const g = newGame();
    toDay(g);
    const site = g.world.sites.find((s) => s.kind === 'ruin')!;
    teleport(g, site.x - site.r - 60, site.y);
    run(g, 1);
    expect(guardsOf(g, site).length).toBeGreaterThan(0);
    fell(g, site);
    run(g, 3);
    expect(guardsOf(g, site)).toHaveLength(0);
    expect(g.undead.every((u) => u.leash !== site.id || u.deadT > 0 || u.burnT > 0)).toBe(true);
  });
});

describe('主のいない場所（§51）', () => {
  test('主は出ない。番人を退けてから穢れの元の前に木を積んで火を付けると、鎮まりかけ、燃え尽きると穢れが下がる', () => {
    const g = newGame();
    toDay(g);
    const site = g.world.sites.find((s) => s.kind === 'ruin' && Miasma.sourceUp(g, s) && !Ex.hasLord(g, s))!;
    const f = g.world.sourceFront(site);
    teleport(g, f.x, f.y + 12);
    run(g, 1);
    expect(Ex.lordOf(g, site.id)).toBeUndefined();
    expect(Ex.siteGuards(g, site).length).toBeGreaterThan(0);
    expect(Ex.kindleBlocker(g, site)).toBe('番人がまだいる');
    Ex.startKindle(g, site);
    expect(Miasma.sourceUp(g, site)).toBe(true); // 番人がいる間は積めない
    for (const u of Ex.siteGuards(g, site)) u.deadT = 0.01;
    teleport(g, f.x, f.y + 80);
    g.undead = g.undead.filter((u) => u.leash !== site.id);
    expect(Ex.kindleBlocker(g, site)).toMatch(/の前まで寄る$/); // 離れた所からは積めない
    teleport(g, f.x, f.y + 12);
    g.undead = g.undead.filter((u) => u.leash !== site.id);
    expect(Ex.kindleBlocker(g, site)).toBeNull();
    const before = Miasma.miasma(g, site);
    teleport(g, f.x, f.y + 12);
    Ex.startKindle(g, site);
    expect(Miasma.calming(g, site)).toBe(true);
    expect(g.siteState[site.id].remains?.bare).toBe(true);
    expect(g.body.channel?.kind).toBe('pyre');
    run(g, Ex.PYRE_LIGHT_TIME + Miasma.PYRE_TIME + 1, { each: () => { g.undead = g.undead.filter((u) => u.leash !== site.id); } });
    expect(g.siteState[site.id].remains ?? null).toBeNull();
    expect(before - Miasma.miasma(g, site)).toBeGreaterThanOrEqual(Math.min(Miasma.BREAK_SUB, before - (Miasma.ALTAR_AT - 1 - Miasma.RISE_ADD)));
    expect(g.deeds.some((d) => d.kind === 'pyre' && d.site === site.id)).toBe(true);
  });
});

describe('浄化した後', () => {
  test('住民が浄化した場所へ回収に行き、その場所の資材が減り、畑が作られる', () => {
    const g = newGame();
    clearFallen(g);
    const site = nearestRuin(g);
    // 畑を置く余地を作る（場所のまわりの木と岩を、切り株も残さずに除く。廃墟はそのまま）。この場所は湖のそばで、木を除かないと畑の入る所がない。
    for (const p of g.world.props) if ((p.kind === 'tree' || p.kind === 'rock') && Math.hypot(p.x - site.x, p.y - site.y) < site.r * 1.6) { p.hidden = true; p.r = 0; }
    g.world.rebuildBaseNav();
    Village.rebuildNav(g);
    g.siteState[site.id].miasma = 60;
    slayLord(g, site);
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
    slayLord(g, sp);
    finishCleanse(g, sp);
    const relics0 = g.body.relics.length;
    expect(relics0).toBeGreaterThan(0);
    Miasma.raiseAltar(g, sp);
    slayLord(g, sp);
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
