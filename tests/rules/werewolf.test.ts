// 人狼（設計書 §28 の十三体目）：昼は住民、呪われた日から 3 日目の夜から一晩おきに獣になる。
// 呪い（3 割・同時に 2 人まで）、変わる夜と戻る朝、正体が知られる、治す・追い出す、呪われた流れ者の間隔、
// 獣の姿（一人でいる者を狙う・柵を跳ぶ・闇へ退いて癒える・火の傷は癒えない・討たれると人の亡骸になる）を確かめる。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import type { Resident, Undead } from '../../src/game/types';
import * as UndeadSys from '../../src/game/undead';
import { USTATS, BEAST } from '../../src/game/undead';
import * as Werewolf from '../../src/game/werewolf';
import * as Hero from '../../src/game/hero';
import { WOLF } from '../../src/game/werewolf';
import * as Residents from '../../src/game/residents';
import * as Downed from '../../src/game/downed';
import * as Funeral from '../../src/game/funeral';
import { PROWLING, GRID_W, CELL } from '../../src/game/constants';
import { N_WALL } from '../../src/world/world';
import { dayLen } from '../../src/game/time';
import { ringR } from '../../src/game/ring';
import { idle, newGame, run, noRaids, toDay, jumpToDusk, jumpToDawn, addAdults, adultOf, reload, fieldSpot, fencedOf, knightOf, teleport } from '../helpers/game';
import type { NpcKnight, Settlement } from '../../src/game/types';
import { outdoorsOf, whereIs, levelOf, npcAfoot } from '../../src/game/whereabouts';
import { preyNpc, R_GROUND, H_GONE } from '../../src/game/height';
import * as Oath from '../../src/game/oath';

/** 夜にして、夕暮れから人狼が変わる時刻を過ぎるまで進める。 */
function toTurn(g: Game): void {
  if (!g.night) jumpToDusk(g);
  const at = dayLen(g.cal, g.clock.day) + WOLF.after + 0.2;
  if (g.clock.t < at) run(g, at - g.clock.t);
}

/** 自分の集落の大人を一人、今夜変わるように呪う（呪われた日を 3 日前…ではなく、今日が 3 日目になるように）。 */
function cursedTonight(g: Game): Resident {
  noRaids(g);
  toDay(g);
  const r = adultOf(g, g.home, 'watchman') ?? addAdults(g, g.home, 1)[0];
  r.curseDay = g.clock.day - (WOLF.first - 1);
  return r;
}

function beastOf(g: Game, r: Resident): Undead {
  const u = Werewolf.beastOf(g, r);
  if (!u) throw new Error('獣になっていない');
  return u;
}

/** 世界の地面を、(x, y) のまわりだけ平らにする（木・岩・水・柵をどける）。 */
function clearGround(g: Game, x: number, y: number, r = 140): void {
  const w = g.world;
  for (let dy = -r; dy <= r; dy += 4) for (let dx = -r; dx <= r; dx += 4) {
    const k = w.cellOf(x + dx, y + dy);
    w.baseNav[k] = 0; w.nav[k] = 0; w.navOwner[k] = -1; w.propCell[k] = -1;
  }
  w.baseVersion++;
}

describe('人狼：柵を跳ぶ', () => {
  test('柵を跳び越えている人狼は、柵の上で外へ押し戻されず、向こうへ跳び降りる', () => {
    const g = newGame();
    const r = cursedTonight(g);
    toTurn(g);
    const u = beastOf(g, r);
    // 集落から離れた開けた所に、縦一列の柵（持ち主のない壁）を立て、集落の側へ跳ばせる。
    const x = g.home.x + 700, y = g.home.y;
    clearGround(g, x, y);
    const c = g.world.cellOf(x, y);
    for (let dy = -6; dy <= 6; dy++) g.world.nav[c + dy * GRID_W] = N_WALL;
    u.x = x + BEAST.hopLen * 0.5; u.y = y;
    u.hopT = BEAST.hop; u.dashX = -1; u.dashY = 0;
    run(g, BEAST.hop + 0.05);
    expect(u.x).toBeLessThan(x - CELL / 2);
  });
});

describe('人狼：呪い', () => {
  test('獣の姿に裂かれた者は、屍者の感染とは別に、3 割ほどで呪われる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    let n = 0;
    const N = 400;
    for (let i = 0; i < N; i++) {
      const r = g.makeResident(g.home.id, 'm', 30, 'farmer', 'founder', g.home.x, g.home.y);
      Residents.hurtResident(g, r, 1, 'werewolf');
      if (r.curseDay != null) { n++; r.curseDay = undefined; }
      expect(r.infectedDay).toBeUndefined();
      r.alive = false;
      g.residentsChanged();
    }
    expect(n / N).toBeGreaterThan(WOLF.curse - 0.08);
    expect(n / N).toBeLessThan(WOLF.curse + 0.08);
  });

  test('呪いは手帳（一生の記録）に出ない', () => {
    const g = newGame();
    const r = adultOf(g, g.home)!;
    const before = r.record.length;
    expect(Werewolf.curse(g, r)).toBe(true);
    expect(r.record.length).toBe(before);
  });

  test('主人公が呪われた瞬間だけ、傷が疼く演出とできごとの一行が出る。住民には出さない', () => {
    const g = newGame();
    for (const r of g.residents) r.curseDay = undefined;
    const r = adultOf(g, g.home)!;
    const fx0 = g.fx.length, log0 = g.log.length;
    expect(Werewolf.curse(g, r)).toBe(true);
    expect(g.fx.slice(fx0).some((f) => f.kind === 'heat')).toBe(false);
    expect(g.log.length).toBe(log0);
    const hero = g.resident(g.heroRid)!;
    expect(Werewolf.curse(g, hero)).toBe(true);
    expect(g.fx.slice(fx0).some((f) => f.kind === 'heat')).toBe(true);
    expect(g.log.slice(log0).some((e) => e.text.includes('妙に熱を持っている'))).toBe(true);
  });

  test('世界に同時にいる呪われた者は 2 人まで', () => {
    const g = newGame();
    const people = addAdults(g, g.home, 4);
    for (const r of g.residents) r.curseDay = undefined;
    expect(Werewolf.curse(g, people[0])).toBe(true);
    expect(Werewolf.curse(g, people[1])).toBe(true);
    expect(Werewolf.curse(g, people[2])).toBe(false);
    expect(Werewolf.cursedCount(g)).toBe(WOLF.cap);
  });

  test('変わる夜は、呪われた日を 1 日目として 3 日目から一晩おき', () => {
    const g = newGame();
    const r = adultOf(g, g.home)!;
    r.curseDay = 10;
    const nights = [10, 11, 12, 13, 14, 15, 16].filter((d) => Werewolf.turnsOn(r, d));
    expect(nights).toEqual([12, 14, 16]);
  });

  test('呪われた者は、よく食べ、傷の治りが速い', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const [a, b] = addAdults(g, g.home, 2);
    for (const r of [a, b]) { r.satiety = 80; r.hp = 50; r.inside = null; }
    a.curseDay = g.clock.day;
    Residents.needs(g, a, 10);
    Residents.needs(g, b, 10);
    expect(80 - a.satiety).toBeCloseTo((80 - b.satiety) * WOLF.eat, 5);
    expect(a.hp - 50).toBeCloseTo((b.hp - 50) * WOLF.heal, 5);
  });
});

describe('人狼：変わる夜と戻る朝', () => {
  test('変わる夜、夕暮れから少しして獣になる。人の体はどこにもいない', () => {
    const g = newGame();
    const r = cursedTonight(g);
    jumpToDusk(g);
    expect(r.beast).toBeUndefined();
    toTurn(g);
    const u = beastOf(g, r);
    expect(u.kind).toBe('werewolf');
    expect(u.wolf).toBe(r.id);
    expect(r.inside).toBe(PROWLING);
    expect(r.turnedDay).toBe(g.clock.day);
  });

  test('家の中で変わると、戸を内から破って出る（家に傷と印が残る）', () => {
    const g = newGame();
    const r = cursedTonight(g);
    jumpToDusk(g);
    const home = Residents.shelterOf(g, r)!;
    Residents.enter(g, r, home);
    const hp = home.hp;
    toTurn(g);
    expect(home.clawedDay).toBe(g.clock.day);
    expect(home.hp).toBeLessThan(hp);
    expect(home.occupants).not.toContain(r.id);
  });

  test('変わらない夜には獣にならない', () => {
    const g = newGame();
    const r = cursedTonight(g);
    r.curseDay! += 1; // 今日は 2 日目
    toTurn(g);
    expect(r.beast).toBeUndefined();
  });

  test('夜明けに人へ戻り、獣のいた所に倒れて眠る（泥と血に汚れて）', () => {
    const g = newGame();
    const r = cursedTonight(g);
    toTurn(g);
    const u = beastOf(g, r);
    u.x += 10;
    const at = { x: u.x, y: u.y };
    jumpToDawn(g);
    expect(g.undead.some((o) => o.kind === 'werewolf')).toBe(false);
    expect(r.beast).toBeUndefined();
    expect(r.inside).toBeNull();
    expect(Math.hypot(r.x - at.x, r.y - at.y)).toBeLessThan(12);
    expect(r.slumberT).toBeGreaterThan(0);
    expect(r.muddyDay).toBe(g.clock.day);
  });

  test('眠っている所を主人公に見られると、正体が知られる', () => {
    const g = newGame();
    const r = cursedTonight(g);
    toTurn(g);
    jumpToDawn(g);
    expect(r.exposedDay).toBeUndefined();
    g.body.x = r.x + 20; g.body.y = r.y;
    run(g, 0.2);
    expect(r.exposedDay).toBe(g.clock.day);
  });

  test('眠っている所を見て正体を知るのは、NPC の騎士なら記録の所ではなく体の所', () => {
    const g = newGame();
    noRaids(g);
    const s = fencedOf(g);
    toDay(g);
    const r = g.rOf(s).find((o) => o.age >= 15 && o.job !== 'knight')!;
    const n = knightOf(g, s)!;
    const kr = g.resident(n.rid!)!;
    const at = fieldSpot(g, s, 260);
    r.x = at.x; r.y = at.y; r.task = null; r.inside = null;
    r.curseDay = g.clock.day; r.slumberT = 30;
    for (const o of g.rOf(s)) if (o !== r && o !== kr) { o.x = r.x + 3000; o.y = r.y; }
    g.body.x = r.x + 3000; g.body.y = r.y;
    // 記録はそば、体は遠く：見ていない。
    kr.x = r.x + 10; kr.y = r.y; n.x = r.x + 600; n.y = r.y;
    Werewolf.update(g, 0.01);
    expect(r.exposedDay).toBeUndefined();
    // 体がそば：見た。
    n.x = r.x + 10;
    Werewolf.update(g, 0.01);
    expect(r.exposedDay).toBe(g.clock.day);
  });

  test('祓い手は、近くに寄れば呪われた者を見抜く', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const [ex, r] = addAdults(g, g.home, 2);
    ex.job = 'exorcist';
    r.curseDay = g.clock.day;
    for (const o of [ex, r]) { o.inside = null; o.task = null; }
    ex.x = g.home.x; ex.y = g.home.y + 40;
    run(g, 0.2, { each: () => { r.x = ex.x + 20; r.y = ex.y; } });
    expect(r.exposedDay).toBe(g.clock.day);
  });

  test('主人公が呪われると、変わる夜は自分では操れず、夜明けに野で目を覚ます', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const hero = g.resident(g.heroRid)!;
    hero.curseDay = g.clock.day - (WOLF.first - 1);
    toTurn(g);
    const u = beastOf(g, hero);
    expect(g.body.inside).toBe(PROWLING);
    expect(g.resting).toBe('dawn');
    u.x += 30;
    run(g, 0.1);
    // 画面は獣を映す（主人公の体は獣について行く。1 フレーム分の遅れは許す）。
    expect(Math.hypot(g.body.x - u.x, g.body.y - u.y)).toBeLessThan(4);
    jumpToDawn(g);
    expect(g.body.inside).toBeNull();
    expect(hero.beast).toBeUndefined();
    expect(Werewolf.takeWoke(g)).toBe(true);
  });

  test('戸を破った傷で家が壊れたら、同じ家にいた者は逃げ出す', () => {
    const g = newGame();
    const r = cursedTonight(g);
    jumpToDusk(g);
    const home = Residents.shelterOf(g, r)!;
    const mate = g.makeResident(g.home.id, 'f', 30, 'farmer', 'founder', home.doorX, home.doorY);
    Residents.enter(g, r, home);
    Residents.enter(g, mate, home);
    home.hp = WOLF.door - 1;
    toTurn(g);
    expect(home.broken).toBe(true);
    expect(mate.inside).not.toBe(home.id);
  });

  test('主人公が獣になる時、担いでいた亡骸は下ろす', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const hero = g.resident(g.heroRid)!;
    hero.curseDay = g.clock.day - (WOLF.first - 1);
    const dead = addAdults(g, g.home, 1)[0];
    dead.x = g.body.x + 4; dead.y = g.body.y;
    Residents.die(g, dead, '確かめのため');
    const c = g.corpses.find((o) => o.rid === dead.id)!;
    Funeral.shoulder(g, c);
    expect(g.body.corpse).toBe(c.id);
    toTurn(g);
    expect(beastOf(g, hero)).toBeTruthy();
    expect(g.body.corpse).toBeNull();
    expect(c.carrier).toBeUndefined();
  });

  test('主人公が獣の夜に集落が数字に畳まれても、主人公は人に戻り、次の変わる夜にまた獣になる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const hero = g.resident(g.heroRid)!;
    hero.curseDay = g.clock.day - (WOLF.first - 1);
    toTurn(g);
    beastOf(g, hero);
    Werewolf.fold(g, g.settlement(hero.sid)!);
    expect(hero.beast).toBeUndefined();
    expect(g.body.inside).toBeNull();
    expect(Werewolf.turnsOn(hero, g.clock.day + 2)).toBe(true);
  });

  test('剣を振りかけたまま獣になった主人公は、人に戻った所で振りの続きを始めない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const hero = g.resident(g.heroRid)!;
    const k = g.body;
    k.action = 'attack'; k.actionT = 0.05; k.hitDone = false; k.blocking = true;
    Werewolf.turn(g, hero);
    Werewolf.fold(g, g.settlement(hero.sid)!);
    expect(k.inside).toBeNull();
    expect(k.action).toBe('none');
    expect(k.blocking).toBe(false);
  });

  test('人の姿が別の理由で死んだ獣は消える', () => {
    const g = newGame();
    const r = cursedTonight(g);
    toTurn(g);
    const u = beastOf(g, r);
    Residents.die(g, r, '飢え');
    run(g, 0.1);
    expect(g.undead.includes(u)).toBe(false);
  });

  test('死霊は、獣の姿で外にいる人狼の人の体を狙わない', () => {
    const g = newGame();
    const r = cursedTonight(g);
    toTurn(g);
    beastOf(g, r);
    for (const o of g.residents) if (o !== r) o.alive = false;
    g.residentsChanged();
    const w = g.spawnUndead('wraith', r.x + 30, r.y, -1);
    w.sid = r.sid;
    g.body.x = r.x + 3000;
    run(g, 1);
    expect(w.targetKind === 'resident' && w.targetId === r.id).toBe(false);
  });

  test('獣の姿のまま保存して読み込むと、人へ戻して始める', () => {
    const g = newGame();
    const r = cursedTonight(g);
    toTurn(g);
    beastOf(g, r);
    const g2 = reload(g);
    const r2 = g2.resident(r.id)!;
    expect(g2.undead.some((u) => u.kind === 'werewolf')).toBe(false);
    expect(r2.inside).not.toBe(PROWLING);
    expect(r2.beast).toBeUndefined();
  });
});

describe('人狼：呪われた NPC の騎士（§28）', () => {
  /** 主人公のそばの柵の村の騎士を、今夜変わるように呪う。記録の位置は体から遠くへ離しておく（記録は誓った時のまま動かない）。 */
  function cursedKnight(): { g: Game; s: Settlement; n: NpcKnight; kr: Resident } {
    const g = newGame();
    noRaids(g);
    const s = fencedOf(g);
    addAdults(g, s, 4);
    teleport(g, s.x, s.y + 60);
    toDay(g);
    const n = knightOf(g, s)!;
    const kr = g.resident(n.rid!)!;
    kr.curseDay = g.clock.day - (WOLF.first - 1);
    kr.x = n.x + 900; kr.y = n.y;
    return { g, s, n, kr };
  }

  /** 騎士が獣になるフレームまで進める。 */
  function toKnightTurn(g: Game, kr: Resident): Undead {
    jumpToDusk(g);
    expect(run(g, WOLF.after + 5, { until: () => kr.beast != null })).toBe(true);
    return beastOf(g, kr);
  }

  test('変わる夜、騎士は体のいる所で獣になる。その間、体は外にいない（狙われず、見回りにも出ない）', () => {
    const { g, n, kr } = cursedKnight();
    const u = toKnightTurn(g, kr);
    expect(Math.hypot(u.x - n.x, u.y - n.y)).toBeLessThan(20);
    expect(whereIs(g, kr)?.inside).toBe(PROWLING);
    expect(outdoorsOf(g, kr)).toBeNull();
    expect(levelOf(g, kr)).toBe(H_GONE);
    expect(preyNpc(R_GROUND, n)).toBe(false);
    const at = { x: n.x, y: n.y };
    run(g, 3);
    expect(n.x).toBe(at.x);
    expect(n.y).toBe(at.y);
    expect(n.moving).toBe(false);
  });

  test('夜明けに、獣のいた所で騎士の体に戻って眠り込む。眠っている間は動かず、そばで体を見た住民に正体が知られる', () => {
    const { g, s, n, kr } = cursedKnight();
    const u = toKnightTurn(g, kr);
    u.x += 10;
    const at = { x: u.x, y: u.y };
    jumpToDawn(g);
    expect(kr.beast).toBeUndefined();
    expect(Math.hypot(n.x - at.x, n.y - at.y)).toBeLessThan(12);
    expect(kr.slumberT).toBeGreaterThan(0);
    expect(outdoorsOf(g, kr)).toBe(n);
    expect(preyNpc(R_GROUND, n)).toBe(true);
    // 眠っている間は動かない。
    const p = { x: n.x, y: n.y };
    for (const o of g.rOf(s)) if (o !== kr) { if (o.inside != null) Residents.leave(g, o); o.x = n.x + 3000; o.y = n.y; o.task = null; }
    g.body.x = n.x; g.body.y = n.y + 150; // 見えない所に（離れすぎると集落が数字に畳まれる）
    kr.exposedDay = undefined;
    run(g, 1);
    expect(g.detailed.has(s.id)).toBe(true);
    expect(n.x).toBe(p.x);
    expect(n.y).toBe(p.y);
    // 記録の所ではなく、体の所で見つかる。
    kr.x = n.x + 900;
    const o = g.rOf(s).find((x) => x !== kr && x.age >= 15 && x.job !== 'knight' && x.id !== g.heroRid)!;
    o.x = kr.x + 5; o.y = kr.y;
    Werewolf.update(g, 0.01);
    expect(kr.exposedDay).toBeUndefined();
    o.x = n.x + 10; o.y = n.y;
    Werewolf.update(g, 0.01);
    expect(kr.exposedDay).toBe(g.clock.day);
  });

  test('獣が討たれれば、騎士も死ぬ。亡骸は獣の倒れた所に残る', () => {
    const { g, n, kr } = cursedKnight();
    const u = toKnightTurn(g, kr);
    u.x = n.x + 40; u.y = n.y;
    Werewolf.slain(g, u);
    expect(kr.alive).toBe(false);
    expect(n.dead).toBe(true);
    const c = g.corpses.find((o) => o.rid === kr.id)!;
    expect(Math.hypot(c.x - u.x, c.y - u.y)).toBeLessThan(12);
  });

  test('獣の姿で討たれた騎士には、集落を守って倒れた剣は立たない', () => {
    const { g, s, n, kr } = cursedKnight();
    const u = toKnightTurn(g, kr);
    u.x = s.x + 20; u.y = s.y + 20;
    Werewolf.slain(g, u);
    expect(n.dead).toBe(true);
    expect(s.swords.some((w) => w.rid === kr.id)).toBe(false);
  });

  test('体のない騎士の変わる夜は、獣も出ず、夜明けに数字でも決めない（一人ずつ動かしている集落で、見えない獣に人が死なない）', () => {
    const { g, s, n, kr } = cursedKnight();
    g.npcs = g.npcs.filter((o) => o !== n);
    // 騎士の体がないので、見張りが祭壇に挑みに出ることがある（Npc.watchAssault）。獣のほかの死を数えないよう、この間は出さない。
    s.watchAssaultDay = g.clock.day + 99;
    jumpToDusk(g);
    run(g, WOLF.after + 5);
    expect(kr.beast).toBeUndefined();
    const before = g.rOf(s);
    const night = g.clock.day;
    jumpToDawn(g);
    expect(kr.beastDay).toBe(night);
    expect(kr.turnedDay).toBe(night); // 変わる夜を越えたので、もう治らない（ほかの呪われた者と同じ）
    expect(before.every((o) => o.alive)).toBe(true);
    expect(s.wolfDay).toBeUndefined();
  });

  test('獣の姿のまま保存して読み込むと、騎士は体で人へ戻る', () => {
    const { g, kr } = cursedKnight();
    toKnightTurn(g, kr);
    const g2 = reload(g);
    const kr2 = g2.resident(kr.id)!;
    expect(kr2.beast).toBeUndefined();
    const n2 = g2.npcs.find((o) => o.rid === kr.id)!;
    expect(outdoorsOf(g2, kr2)).toBe(n2);
  });

  test('正体が知られて追い出された騎士は、誓いを終えて体が消え、務めのない流れ者になる（同じ人が二人にならない）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const s = fencedOf(g);
    const n = knightOf(g, s)!;
    const kr = g.resident(n.rid!)!;
    kr.curseDay = g.clock.day - 5;
    kr.turnedDay = g.clock.day - 3;
    kr.exposedDay = g.clock.day;
    jumpToDusk(g);
    kr.beastDay = g.clock.day; // 今夜は変わったことにする（遠くの夜の決め方で数がずれないように）
    jumpToDawn(g);
    expect(kr.trip?.kind).toBe('wanderer');
    expect(kr.job).toBe('none');
    expect(g.npcs.some((o) => o.rid === kr.id && !o.gone)).toBe(false);
    expect(Oath.knightsOf(g, s)).not.toContain(n);
  });

  test('追い出された騎士は、主人公だった頃に持っていた聖堂の剣と鎧も聖堂に返す', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const s = fencedOf(g);
    const n = knightOf(g, s)!;
    const kr = g.resident(n.rid!)!;
    kr.oathGear = { sword: 0, armor: 0 };
    kr.kit = { gear: { sword: Oath.CHAPEL_GEAR.sword, armor: Oath.CHAPEL_GEAR.armor, shield: 0 }, relics: [], equip: { sword: null, armor: null, shield: null } };
    kr.curseDay = g.clock.day - 5; kr.turnedDay = g.clock.day - 3; kr.exposedDay = g.clock.day;
    Werewolf.banish(g, kr, false);
    expect(kr.kit.gear.sword).toBe(0);
    expect(kr.kit.gear.armor).toBe(0);
  });

  test('追い出された騎士は、鍛冶場が打った自分の武具（聖堂の物でない）を持って出る。打ちかけの物の鉄は蓄えに戻る', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const s = fencedOf(g);
    const n = knightOf(g, s)!;
    const kr = g.resident(n.rid!)!;
    n.gear = { sword: Oath.CHAPEL_GEAR.sword, armor: 2, shield: 1 };
    s.forge = { npc: n.id, slot: 'sword', level: 2, t: 0, total: 100 };
    const iron = s.stock.iron;
    kr.curseDay = g.clock.day - 5; kr.turnedDay = g.clock.day - 3; kr.exposedDay = g.clock.day;
    Werewolf.banish(g, kr, false);
    expect(kr.kit?.gear.sword).toBe(0);
    expect(kr.kit?.gear.armor).toBe(2);
    expect(kr.kit?.gear.shield).toBe(1);
    expect(s.forge).toBeFalsy();
    expect(s.stock.iron).toBeGreaterThan(iron);
  });

  test('眠り込んでいる所を追い出された者は、目を覚まして旅立つ（そばにいた主人公に、もう一度見つかったことにならない）', () => {
    const { g, n, kr } = cursedKnight();
    kr.slumberT = 20;
    kr.turnedDay = g.clock.day - 1;
    kr.exposedDay = g.clock.day;
    g.body.x = n.x + 20; g.body.y = n.y;
    Werewolf.banish(g, kr, true);
    Werewolf.update(g, 0.01);
    expect(kr.slumberT).toBeUndefined();
    expect(kr.exposedDay).toBeUndefined();
  });

  test('追い出された騎士は、体の傷を負ったまま旅立つ', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const s = fencedOf(g);
    const n = knightOf(g, s)!;
    const kr = g.resident(n.rid!)!;
    n.hp = n.maxHp * 0.2;
    kr.hp = 100;
    kr.curseDay = g.clock.day - 5; kr.turnedDay = g.clock.day - 3; kr.exposedDay = g.clock.day;
    Werewolf.banish(g, kr, false);
    expect(kr.hp).toBeCloseTo(20, 0);
  });

  test('眠り込んでいる騎士は、立って戦える者に数えない', () => {
    const { g, n, kr } = cursedKnight();
    expect(npcAfoot(g, n)).toBe(true);
    kr.slumberT = 20;
    expect(npcAfoot(g, n)).toBe(false);
  });
});

describe('人狼：獣の姿で出ている人を継ぐ（§28）', () => {
  /** 獣の姿で出ている人に乗り移ったら、人へ戻して引き継ぐ：獣は消え、獣のいた所で人として目を覚ます。 */
  function expectWokeAsPerson(g: Game, r: Resident, at: { x: number; y: number }): void {
    expect(r.beast).toBeUndefined();
    expect(g.undead.some((o) => o.kind === 'werewolf' && o.deadT <= 0)).toBe(false);
    expect(g.body.inside).toBeNull();
    expect(Math.hypot(g.body.x - at.x, g.body.y - at.y)).toBeLessThan(12);
    // 獣へ引きずられず、その夜はもう変わらない。
    const p = { x: g.body.x, y: g.body.y };
    run(g, 1, { input: () => idle(g) });
    expect(Math.hypot(g.body.x - p.x, g.body.y - p.y)).toBeLessThan(2);
    expect(r.beast).toBeUndefined();
    expect(g.npcs.some((o) => o.rid === r.id && !o.gone)).toBe(false);
  }

  test('獣の姿で出ている騎士に乗り移ると、人へ戻して引き継ぐ（獣のいた所で目を覚ます）', () => {
    const g = newGame();
    noRaids(g);
    const s = fencedOf(g);
    addAdults(g, s, 4);
    teleport(g, s.x, s.y + 60);
    toDay(g);
    const n = knightOf(g, s)!;
    const kr = g.resident(n.rid!)!;
    kr.curseDay = g.clock.day - (WOLF.first - 1);
    jumpToDusk(g);
    expect(run(g, WOLF.after + 5, { until: () => kr.beast != null })).toBe(true);
    const u = beastOf(g, kr);
    u.x += 60;
    const at = Residents.standPoint(g, u.x, u.y);
    Hero.possess(g, kr);
    expectWokeAsPerson(g, kr, at);
  });

  test('獣の姿で出ている住民に乗り移っても、人へ戻して引き継ぐ', () => {
    const g = newGame();
    const r = cursedTonight(g);
    toTurn(g);
    const u = beastOf(g, r);
    const at = Residents.standPoint(g, u.x, u.y);
    Hero.possess(g, r);
    expectWokeAsPerson(g, r, at);
  });

  test('夜明けに眠り込んでいる人を継ぐと、目を覚まして始まる（自分の寝姿を見て、正体が知られたことにならない）', () => {
    const g = newGame();
    const r = cursedTonight(g);
    toTurn(g);
    jumpToDawn(g);
    expect(r.slumberT).toBeGreaterThan(0);
    Hero.possess(g, r);
    run(g, 0.5);
    expect(r.slumberT).toBeUndefined();
    expect(r.exposedDay).toBeUndefined();
  });

  test('傷を負った NPC の騎士を継ぐと、体の傷のまま始まる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const s = fencedOf(g);
    const n = knightOf(g, s)!;
    const kr = g.resident(n.rid!)!;
    n.hp = n.maxHp * 0.2;
    kr.hp = 100;
    Hero.possess(g, kr);
    expect(g.body.hp / g.body.maxHp).toBeCloseTo(0.2, 1);
  });

});

describe('人狼：治す・追い出す', () => {
  test('初めて変わる前に知られれば、司祭が薬草一つで治す', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const r = adultOf(g, g.home, 'watchman')!;
    r.curseDay = g.clock.day;
    r.exposedDay = g.clock.day;
    g.home.stock.herb = 3;
    expect(g.rOf(g.home).some((o) => o.job === 'priest')).toBe(true);
    jumpToDusk(g);
    jumpToDawn(g);
    expect(r.curseDay).toBeUndefined();
    expect(g.home.stock.herb).toBeLessThan(3);
  });

  test('治ったら、正体が知られた印も消える（また呪われても、知られていない所から始まる）', () => {
    const g = newGame();
    const s0 = g.home;
    const r = adultOf(g, s0)!;
    r.curseDay = g.clock.day;
    r.exposedDay = g.clock.day;
    s0.stock.herb = 5;
    expect(Werewolf.cure(g, s0, r, null)).toBe(true);
    expect(r.exposedDay).toBeUndefined();
  });

  test('追い出した集落は、その者を門で追い返し、行き先にも選ばせない', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const s0 = g.settlements.find((o) => o.id !== g.homeSid && !o.fallen)!;
    const r = adultOf(g, s0)!;
    Werewolf.banish(g, r, false);
    expect(r.banishedFrom).toContain(s0.id);
    // 追い出した集落の柵の内へ、その集落を行き先として着かせる。
    r.trip!.to = s0.id; r.trip!.tx = s0.x; r.trip!.ty = s0.y;
    r.x = s0.x; r.y = s0.y + 20; r.path = [];
    run(g, 0.2);
    expect(r.sid).toBe(-1);
    expect(r.trip?.to).not.toBe(s0.id);
  });

  test('一度でも変わったら、もう治らない', () => {
    const g = newGame();
    const s = g.home;
    const r = adultOf(g, s)!;
    r.curseDay = 1;
    r.turnedDay = 3;
    s.stock.herb = 5;
    expect(Werewolf.cure(g, s, r, null)).toBe(false);
    expect(r.curseDay).toBe(1);
  });

  test('主人公の決めない集落では、正体が知られた者を住民が追い出す。追い出された者は流れ者になる', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const s = g.settlements.find((o) => o.id !== g.homeSid && !o.fallen)!;
    const r = adultOf(g, s)!;
    r.curseDay = g.clock.day - 5;
    r.turnedDay = g.clock.day - 3;
    r.exposedDay = g.clock.day;
    jumpToDusk(g);
    jumpToDawn(g);
    expect(r.sid).toBe(-1);
    expect(r.trip?.kind).toBe('wanderer');
    expect(r.banishedDay).toBe(g.clock.day);
    expect(r.curseDay).not.toBeUndefined(); // 呪いを持ったまま、ほかの集落へ
    // 正体を知っているのは追い出した集落だけ：移り住んだ先では、翌朝すぐには追い出されない。
    expect(r.exposedDay).toBeUndefined();
    const to = g.settlements.find((o) => !o.fallen && o.id !== s.id && o.id !== g.homeSid)!;
    r.trip = null; r.sid = to.id;
    g.residentsChanged();
    jumpToDusk(g);
    r.beastDay = g.clock.day; // 今夜は変わったことにして、遠くの夜の決め方で数がずれないように
    jumpToDawn(g);
    expect(r.sid).toBe(to.id);
  });

  test('主人公が裁きを委ねられている間、まわりの住民が口々に追い出せと迫る。できごとには知られてから最初の夜明けに一度だけ（§41）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const hero = g.resident(g.heroRid)!;
    hero.skills = { ...hero.skills, talk: 100 };
    const r = adultOf(g, g.home, 'watchman')!;
    r.curseDay = g.clock.day - 3;
    r.turnedDay = g.clock.day - 1;
    // 昼のうちに正体が知られた（夜明けの処理は、次の日の朝に来る）。
    r.exposedDay = g.clock.day - 1;
    g.home.stock.herb = 0;
    const others = g.rOf(g.home).filter((o) => o !== r && o.id !== g.heroRid);
    // 昼のつぶやき：何度か引けば、迫る言葉が出る。
    const lines = new Set<string>();
    for (let i = 0; i < 40; i++) { g.clock.t = 30 + i * 20; for (const o of others) { const l = Werewolf.lineFor(g, o); if (l) lines.add(l); } }
    expect([...lines].some((l) => l.includes(r.name))).toBe(true);
    // 知られてから最初の夜明け：できごとに一度。次の朝は出さない。
    const count = () => g.log.filter((e) => e.text.includes(`${r.name}を追い出せと`)).length;
    Werewolf.onDawn(g);
    expect(count()).toBe(1);
    g.clock.day += 1;
    Werewolf.onDawn(g);
    expect(count()).toBe(1);
  });

  test('主人公が「人狼と疑い、追い出す」と言い渡せば、呪われていなくても追い出される（濡れ衣）', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const r = adultOf(g, g.home)!;
    r.curseDay = undefined;
    Werewolf.banish(g, r, true);
    expect(r.sid).toBe(-1);
    expect(r.record.some((n) => n.text.includes('身に覚えはなかった'))).toBe(true);
  });
});

describe('人狼：呪われた流れ者の間隔', () => {
  test('6 日目より前と、呪われた者のいない日が 8 日続くまでは来ない', () => {
    const g = newGame();
    for (const r of g.residents) r.curseDay = undefined;
    g.wolfFree = 1;
    g.clock.day = 5;
    expect(Werewolf.wandererChance(g)).toBe(0);
    g.clock.day = 8;
    expect(Werewolf.wandererChance(g)).toBe(0);
  });

  test('呪われた者のいない日が続くほど来やすくなり、上限で止まる', () => {
    const g = newGame();
    for (const r of g.residents) r.curseDay = undefined;
    g.wolfFree = 1;
    g.clock.day = 1 + WOLF.quiet;
    const a = Werewolf.wandererChance(g);
    g.clock.day = 1 + WOLF.quiet + 2;
    const b = Werewolf.wandererChance(g);
    g.clock.day = 200;
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(Werewolf.wandererChance(g)).toBe(WOLF.rampMax);
  });

  test('呪われた流れ者は、昨日噛まれたことになる（明日の夜に初めて変わる）。来たら間隔を数え直す', () => {
    const g = newGame();
    for (const r of g.residents) r.curseDay = undefined;
    g.wolfFree = 1;
    g.clock.day = 200;
    g.rng.chance = () => true;
    const w = g.makeResident(-1, 'm', 30, 'farmer', 'wanderer', g.home.x, g.home.y);
    Werewolf.maybeCursedWanderer(g, w);
    expect(w.curseDay).toBe(199);
    expect(Werewolf.turnsOn(w, 201)).toBe(true);
    expect(g.wolfFree).toBe(200);
    expect(Werewolf.wandererChance(g)).toBe(0);
  });

  test('上限（2 人）に届いていれば、呪われた流れ者は来ない', () => {
    const g = newGame();
    const [a, b] = addAdults(g, g.home, 2);
    for (const r of g.residents) r.curseDay = undefined;
    a.curseDay = 1; b.curseDay = 1;
    g.wolfFree = 1;
    g.clock.day = 200;
    expect(Werewolf.wandererChance(g)).toBe(0);
  });
});

describe('人狼：獣の姿', () => {
  /** 夜の野に獣を一体置く（人の姿の住民も、ほかの集落の者として用意する）。 */
  function beastInField(g: Game): { u: Undead; r: Resident; x: number; y: number } {
    noRaids(g);
    toTurn(g);
    const { x, y } = fieldSpot(g, g.home, 900);
    clearGround(g, x, y);
    const r = adultOf(g, g.home)!;
    r.curseDay = 1;
    const u = Werewolf.turn(g, r);
    u.x = x; u.y = y;
    u.sid = -1;
    return { u, r, x, y };
  }

  test('屍者より速く硬い。襲撃の枠は使わない', () => {
    expect(USTATS.werewolf.speed).toBeGreaterThan(USTATS.zombie.speed);
    expect(USTATS.werewolf.hp).toBeGreaterThan(USTATS.zombie.hp * 2);
    expect(USTATS.werewolf.cost).toBe(0);
  });

  test('一人でいる者を狙う（人の集まっている所より）', () => {
    const g = newGame();
    const { u, x, y } = beastInField(g);
    const people = addAdults(g, g.home, 4);
    for (const p of people) { p.inside = null; p.task = null; }
    // 三人が固まって近く、一人が少し遠くに離れている。
    people[0].x = x + 60; people[0].y = y;
    people[1].x = x + 62; people[1].y = y + 6;
    people[2].x = x + 58; people[2].y = y - 6;
    people[3].x = x - 90; people[3].y = y;
    g.body.x = x + 1500;
    run(g, 0.05, { each: () => { for (const p of people) p.task = null; } });
    expect(u.targetKind).toBe('resident');
    expect(u.targetId).toBe(people[3].id);
  });

  test('間合いに入ると身を沈める予兆の後に飛びかかって裂き、下がる', () => {
    const g = newGame();
    const { u, x, y } = beastInField(g);
    g.body.x = x + 34; g.body.y = y; g.body.offhand = 'torch';
    const hp = g.body.hp;
    run(g, 0.1, { keepKnight: false });
    expect(u.crouchT).toBeGreaterThan(0);
    expect(g.body.hp).toBe(hp);
    run(g, BEAST.crouch + BEAST.leap + 0.1, { keepKnight: false, each: () => { g.body.invulnT = 0; } });
    expect(g.body.hp).toBeLessThan(hp);
    expect(u.backT).toBeGreaterThan(0);
  });

  test('体力が半分を切ると、闇へ退いて癒え、戻ってくる', () => {
    const g = newGame();
    const { u, x, y } = beastInField(g);
    g.body.x = x + 1500; g.body.y = y;
    u.hp = u.maxHp * 0.4;
    run(g, 0.1);
    expect(u.retreat).toBe(true);
    run(g, 40, { until: () => !u.retreat });
    expect(u.retreat).toBe(false);
    expect(u.hp).toBeGreaterThanOrEqual(u.maxHp * BEAST.healed - 1);
  });

  test('松明を持った主人公の一撃で負った傷は、退いても癒えない', () => {
    const g = newGame();
    const { u, x, y } = beastInField(g);
    g.body.x = x + 1500; g.body.y = y;
    UndeadSys.strikeByHero(g, true, true);
    UndeadSys.damageUndead(g, u, 50, 0, 0);
    UndeadSys.strikeByHero(g, false);
    expect(u.scar).toBe(50);
    UndeadSys.damageUndead(g, u, 30, 0, 0); // 火でない傷
    expect(u.scar).toBe(50);
    run(g, 40, { until: () => !u.retreat && u.hp > u.maxHp - 50 - 1 });
    expect(u.hp).toBeLessThanOrEqual(u.maxHp - 50);
  });

  test('木の柵は跳び越える（身を沈めてから）', () => {
    const g = newGame();
    noRaids(g);
    const s = g.settlements.find((o) => !o.fallen && g.bOf(o).some((b) => b.type === 'palisade' && b.progress >= 1 && !b.broken));
    expect(s).toBeTruthy();
    toTurn(g);
    const wall = g.bOf(s!).find((b) => b.type === 'palisade' && b.progress >= 1 && !b.broken)!;
    const a = Math.atan2(wall.y - s!.y, wall.x - s!.x);
    const r = adultOf(g, s!)!;
    r.curseDay = 1;
    const u = Werewolf.turn(g, r);
    u.x = wall.x + Math.cos(a) * 26; u.y = wall.y + Math.sin(a) * 26; // 柵のすぐ外
    u.sid = s!.id;
    u.prowlX = s!.x; u.prowlY = s!.y;
    g.body.x = s!.x + 2000;
    let hopped = false;
    run(g, 6, { each: () => { if ((u.hopT ?? 0) > 0) hopped = true; for (const o of g.residents) if (o.id !== r.id && o.alive && o.inside == null) o.x += 4000; } });
    expect(hopped).toBe(true);
    expect(Math.hypot(u.x - s!.x, u.y - s!.y)).toBeLessThan(ringR(s!));
  });

  test('討たれると人の姿に戻り、その人の亡骸が残る（誰だったかが知られる）', () => {
    const g = newGame();
    const { u, r } = beastInField(g);
    UndeadSys.damageUndead(g, u, 999, 0, 0);
    expect(r.alive).toBe(false);
    expect(r.beast).toBeUndefined();
    expect(r.exposedDay).toBe(g.clock.day);
    const c = g.corpses.find((o) => o.rid === r.id);
    expect(c).toBeTruthy();
    expect(Math.hypot(c!.x - u.x, c!.y - u.y)).toBeLessThan(12);
    run(g, 3);
    expect(g.undead.includes(u)).toBe(false);
  });

  test('夜明けの光で焼け崩れない（人へ戻る）', () => {
    const g = newGame();
    const { r } = beastInField(g);
    jumpToDawn(g);
    expect(r.alive).toBe(true);
    expect(r.slumberT).toBeGreaterThan(0);
  });
});

describe('人狼：遠くの集落と噂', () => {
  test('遠くの集落の変わる夜は、夜明けに数字で決まる（人が死ぬことがある）。噂がほかの集落に届く', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const far = g.settlements.filter((s) => !s.fallen && !g.detailed.has(s.id));
    expect(far.length).toBeGreaterThan(0);
    let died = 0;
    for (let i = 0; i < 12; i++) {
      for (const s of far) {
        const r = g.rOf(s).find((o) => o.age >= 15);
        if (!r) continue;
        for (const o of g.residents) if (o !== r) o.curseDay = undefined;
        r.curseDay = g.clock.day - (WOLF.first - 1);
        r.beastDay = undefined;
        r.exposedDay = 1; // 追い出しで数がずれないように
      }
      const before = g.residents.filter((o) => !o.alive).length;
      jumpToDusk(g);
      jumpToDawn(g);
      died += g.residents.filter((o) => !o.alive).length - before;
      if (far.some((s) => s.wolfDay != null)) break;
    }
    expect(died).toBeGreaterThan(0);
    const s = far.find((o) => o.wolfDay != null)!;
    expect(s).toBeTruthy();
  });

  test('獣に人を奪われた集落は、奪われた人が多いほど獣を討ちやすく、獣の出ない夜が続けば構えが解ける', () => {
    const g = newGame();
    const s = g.settlements.find((o) => !o.fallen && !o.holy)!;
    s.wolfLost = undefined; s.wolfLostDay = undefined;
    const base = Werewolf.farSlayChance(s, 10);
    expect(base).toBe(WOLF.farSlay);
    s.wolfLost = 1; s.wolfLostDay = 9;
    const once = Werewolf.farSlayChance(s, 11);
    s.wolfLost = 2; s.wolfLostDay = 11;
    const twice = Werewolf.farSlayChance(s, 13);
    expect(once).toBeGreaterThan(base);
    expect(twice).toBeGreaterThan(once);
    s.wolfLost = 99;
    expect(Werewolf.farSlayChance(s, 13), '上限がある').toBe(WOLF.farSlayMax);
    // 獣の出ない夜が続いた後は、構えが解ける（確率を尋ねるだけでは覚えを変えない）。
    expect(Werewolf.farSlayChance(s, 11 + WOLF.alertNights + 1)).toBe(base);
    expect(s.wolfLost).toBe(99);
    // 構えが解けた後に奪われたら、一人目から数え直す。
    Werewolf.noteWolfLoss(s, 11 + WOLF.alertNights + 1);
    expect(s.wolfLost).toBe(1);
  });

  test('主人公のそばで獣に人を奪われても、その集落の構えに数える（主人公が離れた後の数字の夜に効く）', () => {
    const g = newGame();
    const s = g.home;
    s.wolfLost = undefined; s.wolfLostDay = undefined;
    const r = g.rOf(s).find((o) => o.age >= 15 && o.id !== g.heroRid)!;
    // 獣に倒されて、倒れ伏したまま血を流し尽くした（死因は「獣に裂かれた。倒れたまま…」）。
    Residents.die(g, r, Downed.causeOf(g, 'werewolf', true, r.down, r.x, r.y), false, true);
    expect(s.wolfLost).toBe(1);
    expect(Werewolf.farSlayChance(s, g.clock.day + 1)).toBeGreaterThan(WOLF.farSlay);
  });

  test('遠くの集落で獣に人を奪われると、その集落の構えに数える', () => {
    const g = newGame();
    noRaids(g);
    toDay(g);
    const far = g.settlements.filter((s) => !s.fallen && !s.holy && !g.detailed.has(s.id));
    for (let i = 0; i < 20 && !far.some((s) => (s.wolfLost ?? 0) > 0); i++) {
      for (const s of far) {
        const r = g.rOf(s).find((o) => o.age >= 15 && o.job !== 'knight');
        if (!r) continue;
        for (const o of g.residents) if (o !== r) o.curseDay = undefined;
        r.curseDay = g.clock.day - (WOLF.first - 1);
        r.beastDay = undefined;
        r.exposedDay = 1;
      }
      jumpToDusk(g);
      jumpToDawn(g);
    }
    const s = far.find((o) => (o.wolfLost ?? 0) > 0)!;
    expect(s, '奪われた集落がある').toBeTruthy();
    expect(s.wolfLostDay).toBe(s.wolfDay);
    expect(g.residents.some((r) => !r.alive && r.sid === s.id && r.deathCause === '夜、獣に裂かれた')).toBe(true);
  });
});
