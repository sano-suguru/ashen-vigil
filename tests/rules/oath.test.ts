// 誓い（設計書 §29）：騎士は聖堂で誓いを立てた戦士。不死ではなく、得る物と手放す物がある。
// 誓う・解く・立て直す・誓える身と人数・誓いを破る・剣と鎧の行方・掲示板と迎え入れ・守りの計算・NPC の騎士の暮らし。
import { chapelOf } from '../../src/game/settlement';
import { setChapelTier, WOOD_CHAPEL } from '../../src/game/buildings';
import { describe, expect, test, vi } from 'vitest';
import { Game } from '../../src/game/game';
import type { Resident, Settlement } from '../../src/game/types';
import * as Hero from '../../src/game/hero';
import * as Work from '../../src/game/work';
import * as Oath from '../../src/game/oath';
import * as Npc from '../../src/game/npc';
import * as Flow from '../../src/game/flow';
import * as Review from '../../src/game/review';
import * as Residents from '../../src/game/residents';
import { ringR } from '../../src/game/ring';
import { RAID_RANGE } from '../../src/game/constants';
import * as Sortie from '../../src/game/sortie';
import * as Watch from '../../src/game/watch';
import { gearName } from '../../src/game/expedition';
import { defenseOf, guardValue, resolveRaid } from '../../src/game/life';
import { SEED, newGame, noRaids, run, toDay, jumpToDusk, jumpToDawn, addAdults, knockDown, fencedOf, campOf, knightOf, teleport, clearFallen } from '../helpers/game';

/** 騎士でない 25 歳の主人公（自分の集落の騎士はいない）。 */
function commoner(): Game {
  const g = new Game(12345, undefined, { birth: 'farmer' });
  noRaids(g);
  toDay(g);
  const r = Hero.heroOf(g)!;
  r.age = 25;
  r.job = 'farmer';
  r.spouseId = null;
  // 生まれのくじで与えられた家族（§33 の 25）は外しておく（幼い子がいると誓えない）。
  r.children = [];
  Hero.refreshBody(g);
  const s = g.settlement(r.sid)!;
  for (const n of Oath.knightsOf(g, s)) Npc.fall(g, n, '確かめのため');
  return g;
}

/** 作業を終わるまで進める（動かずに）。 */
function finish(g: Game): void {
  run(g, (g.body.channel?.total ?? 0) + 0.3);
}

/** 聖堂の前に立つ。 */
function atChapel(g: Game, s = g.home): void {
  const ch = g.bOf(s).find((b) => b.type === 'chapel')!;
  g.body.x = ch.doorX;
  g.body.y = ch.doorY + 10;
}

function swear(g: Game, s = g.home): void {
  atChapel(g, s);
  expect(Work.startSwear(g, s)).toBeNull();
  finish(g);
}

describe('誓いを立てる（§29）', () => {
  test('誓えば騎士になり、聖堂の剣と鎧を授かる。体は見張りと同じで、集落の一人として数え、年を取る', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const s = g.home;
    expect(g.body.gear.sword).toBe(0);
    swear(g);
    expect(r.job).toBe('knight');
    expect(Hero.sworn(g)).toBe(true);
    expect(g.body.gear.sword).toBe(Oath.CHAPEL_GEAR.sword);
    expect(g.body.gear.armor).toBe(Oath.CHAPEL_GEAR.armor);
    expect(gearName(g, 'sword')).toBe('聖堂の剣');
    expect(gearName(g, 'armor')).toBe('聖堂の鎧');
    expect(g.body.maxHp).toBe(70);
    expect(g.rOf(s)).toContain(r);
    const age = r.age;
    Residents.ageUp(g);
    expect(r.age).toBe(age + 1);
    expect(Hero.marked(r, 'sworn')).toBe(1);
  });

  test('「戦う」が伸びやすい（ほかの職業の得意な技と同じ 1.5 倍）', async () => {
    const { aptitude } = await import('../../src/game/skills');
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const before = aptitude(r, 'fight');
    swear(g);
    expect(aptitude(r, 'fight')).toBeCloseTo(before * 1.5, 5);
  });

  test('誓える身：連れ合いがいる・幼い子がいる・修道院の誓いを立てた・感染している・子どもは誓えない。死に別れなら誓える', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const s = g.home;
    atChapel(g);
    const mate = g.makeResident(s.id, r.sex === 'm' ? 'f' : 'm', 25, 'farmer', 'founder', s.x, s.y);
    r.spouseId = mate.id;
    expect(Work.swearBlocker(g, s)).toContain('連れ合い');
    mate.alive = false;
    expect(Work.swearBlocker(g, s)).toBeNull();
    const kid = g.makeResident(s.id, 'm', 5, 'none', 'born', s.x, s.y);
    r.children.push(kid.id);
    expect(Work.swearBlocker(g, s)).toContain('幼い子');
    kid.age = 16;
    expect(Work.swearBlocker(g, s)).toBeNull();
    r.vow = true;
    expect(Work.swearBlocker(g, s)).toContain('修道院');
    r.vow = undefined;
    r.infectedDay = g.clock.day;
    expect(Work.swearBlocker(g, s)).toContain('感染');
    r.infectedDay = undefined;
    r.age = 14;
    expect(Work.swearBlocker(g, s)).toContain('大人');
  });

  test('一つの聖堂に誓えるのは、大人 8 人ごとに一人（少なくとも一人、多くて三人）。空きがなければ誓えない', () => {
    const g = commoner();
    const s = g.home;
    const adults = () => g.rOf(s).filter((o) => o.age >= 15).length;
    while (adults() < 8) g.makeResident(s.id, 'm', 30, 'gatherer', 'founder', s.x, s.y);
    g.residentsChanged();
    expect(Oath.oathCap(g, s)).toBe(Math.max(1, Math.min(3, Math.floor(adults() / 8))));
    // NPC の騎士が上限まで誓っている。
    while (Oath.swornCount(g, s) < Oath.oathCap(g, s)) {
      const w = g.makeResident(s.id, 'm', 30, 'watchman', 'founder', s.x, s.y);
      g.residentsChanged();
      Npc.create(g, s, w);
    }
    atChapel(g);
    expect(Work.swearBlocker(g, s)).toContain('騎士が足りている');
    // 大人が増えれば、空きができる。
    while (adults() < 24) g.makeResident(s.id, 'm', 30, 'gatherer', 'founder', s.x, s.y);
    g.residentsChanged();
    expect(Oath.oathCap(g, s)).toBe(3);
    expect(Work.swearBlocker(g, s)).toBeNull();
    // 多くても三人。
    while (adults() < 60) g.makeResident(s.id, 'm', 30, 'gatherer', 'founder', s.x, s.y);
    g.residentsChanged();
    expect(Oath.oathCap(g, s)).toBe(3);
  });

  test('NPC の騎士がいる聖堂でも、空きがあれば主人公も誓える（騎士が二人になる）', () => {
    const g = commoner();
    const s = g.home;
    addAdults(g, s, 16);
    const w = g.makeResident(s.id, 'm', 30, 'watchman', 'founder', s.x, s.y);
    g.residentsChanged();
    Npc.create(g, s, w);
    expect(Oath.oathCap(g, s)).toBeGreaterThanOrEqual(2);
    swear(g);
    expect(Hero.sworn(g)).toBe(true);
    expect(Oath.swornCount(g, s)).toBe(2);
  });

  test('聖堂が壊れている間は、新しく誓えない', () => {
    const g = commoner();
    const ch = g.chapel!;
    ch.broken = true;
    ch.hp = 0;
    atChapel(g);
    expect(Work.swearBlocker(g, g.home)).toContain('壊れて');
  });
});

describe('誓いの中身：手放す物（§29）', () => {
  test('騎士は結婚しない：申し込めず、申し出も来ない。誓いを解けば、また結ばれる', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const s = g.home;
    const o = g.makeResident(s.id, r.sex === 'm' ? 'f' : 'm', 25, 'farmer', 'founder', s.x, s.y);
    g.residentsChanged();
    expect(Flow.canPropose(g, r, o)).toBe(true);
    swear(g);
    expect(Flow.canPropose(g, r, o)).toBe(false);
    expect(Flow.canPropose(g, o, r)).toBe(false);
    g.life.proposalDay = -1e9;
    for (let d = 0; d < 200; d++) { g.clock.day++; expect(Flow.proposal(g, r)).toBeUndefined(); }
    atChapel(g);
    expect(Work.startUnbind(g)).toBeNull();
    finish(g);
    expect(Flow.canPropose(g, r, o)).toBe(true);
  });

  test('NPC の騎士は、ほかの住民の結婚の相手にならない', () => {
    const g = newGame();
    const s = fencedOf(g);
    const n = knightOf(g, s)!;
    const kr = Npc.residentOf(g, n)!;
    const o = g.makeResident(s.id, kr.sex === 'm' ? 'f' : 'm', kr.age, 'farmer', 'founder', s.x, s.y);
    expect(Flow.canPropose(g, o, kr)).toBe(false);
  });
});

describe('誓いを解く・立て直す（§29）', () => {
  test('誓った聖堂で誓いを解くと、剣と鎧を返し、務めのない人に戻る', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    swear(g);
    expect(Work.startUnbind(g)).toBeNull();
    finish(g);
    expect(r.job).toBe('none');
    expect(Hero.sworn(g)).toBe(false);
    expect(g.body.gear.sword).toBe(0);
    expect(g.body.gear.armor).toBe(0);
    expect(g.body.maxHp).toBe(60);
    expect(Hero.marked(r, 'unbound')).toBe(1);
    expect(g.home.knightGoneDay).toBe(g.clock.day);
  });

  test('鍛冶場で打ち直した良い武具は、誓いを解いても手元に残る', () => {
    const g = commoner();
    swear(g);
    g.body.gear.sword = 2;
    atChapel(g);
    expect(Work.startUnbind(g)).toBeNull();
    finish(g);
    expect(g.body.gear.sword).toBe(2);
    expect(g.body.gear.armor).toBe(0);
  });

  test('誓った聖堂から離れていると解けない', () => {
    const g = commoner();
    swear(g);
    g.body.x += 400;
    expect(Work.unbindBlocker(g)).toContain('誓った聖堂');
  });

  test('ほかの聖堂で誓いを立て直すと、仕える集落と住む集落が移る', () => {
    const g = commoner();
    const r = Hero.heroOf(g)!;
    const from = g.home;
    swear(g);
    const to = campOf(g);
    setChapelTier(chapelOf(g, to)!, WOOD_CHAPEL); // 祈りの場では誓えない（§55）
    for (const n of Oath.knightsOf(g, to)) Npc.fall(g, n, '確かめのため');
    swear(g, to);
    expect(r.sid).toBe(to.id);
    expect(g.homeSid).toBe(to.id);
    expect(Hero.sworn(g)).toBe(true);
    expect(g.body.gear.sword).toBe(Oath.CHAPEL_GEAR.sword);
    expect(from.knightGoneDay).toBe(g.clock.day);
    expect(Oath.swornCount(g, from)).toBe(0);
    expect(Oath.swornCount(g, to)).toBe(1);
  });
});

describe('誓いを破る（§29）', () => {
  /** 夜に誓った集落を遠く離れて過ごし、その夜に集落に被害を出させる。 */
  function awayNight(g: Game, harm: boolean): void {
    const s = g.home;
    jumpToDusk(g);
    g.body.x = s.x + Oath.AWAY_RANGE + 400;
    g.body.y = s.y;
    run(g, 1);
    if (harm) s.lossDay = g.clock.day;
    jumpToDawn(g);
    g.body.x = s.x; g.body.y = s.y + 40;
  }

  test('夜に誓った集落を遠く離れ、その夜に人が死ねば、信頼を失う（8 日のあいだ怖がられる）', () => {
    const g = newGame();
    noRaids(g);
    const r = Hero.heroOf(g)!;
    awayNight(g, true);
    expect(Oath.distrusted(g, r)).toBe(true);
    expect(r.distrustUntil).toBe(g.clock.day + Oath.DISTRUST_DAYS);
    expect((r.stigmaUntil ?? 0)).toBeGreaterThan(g.clock.day);
    expect(Hero.sworn(g)).toBe(true);
  });

  test('信頼を失っている間にまた夜を空ければ、聖堂が誓いを解く（剣と鎧は取り上げられる）', () => {
    const g = newGame();
    noRaids(g);
    const r = Hero.heroOf(g)!;
    awayNight(g, true);
    expect(Hero.sworn(g)).toBe(true);
    awayNight(g, true);
    expect(Hero.sworn(g)).toBe(false);
    expect(r.job).toBe('none');
    expect(g.body.gear.sword).toBe(0);
  });

  test('昼に離れるのは自由。夜に離れても被害がなければ誓いを破ったことにならない。集落にいた夜の被害も同じ', () => {
    const g = newGame();
    noRaids(g);
    g.corpses.length = 0; // 始まりの亡骸が弔われずに起き上がると、夜襲がなくても集落に被害が出る
    const r = Hero.heroOf(g)!;
    awayNight(g, false);
    expect(Oath.distrusted(g, r)).toBe(false);
    // 集落にいて、被害が出た。
    jumpToDusk(g);
    run(g, 1);
    g.home.lossDay = g.clock.day;
    jumpToDawn(g);
    expect(Oath.distrusted(g, r)).toBe(false);
    // 昼に遠くへ出ても、夜までに戻れば誓いを破ったことにならない。
    toDay(g);
    g.body.x += Oath.AWAY_RANGE + 400;
    run(g, 1);
    g.body.x -= Oath.AWAY_RANGE + 400;
    g.home.lossDay = g.clock.day;
    jumpToDawn(g);
    expect(Oath.distrusted(g, r)).toBe(false);
  });

  test('離れている間に、誓った集落が数字の夜襲で人を失う・柵を破られる時も、誓いを破ったことになる（夜明けに決まる被害も、その夜の被害）', () => {
    for (const kill of [true, false]) {
      const g = newGame();
      noRaids(g);
      const r = Hero.heroOf(g)!;
      const s = g.home;
      jumpToDusk(g);
      g.body.x = s.x + Oath.AWAY_RANGE + 400;
      g.body.y = s.y;
      run(g, 1);
      expect(g.detailed.has(s.id), '誓った集落は数字で進む').toBe(false);
      // 柵だけ破れて死者の出ない強さか、死者も出る強さ。死霊はいない群れ。
      const def = defenseOf(g, s);
      s.raid = { budget: def + (kill ? 60 : 5), spawned: 0, size: 'normal', wraithShare: 0 };
      const dead0 = g.rOf(s).length;
      jumpToDawn(g);
      if (kill) {
        expect(g.rOf(s).length, '人を失った').toBeLessThan(dead0);
        expect(s.lossDay, '失ったのはその夜').toBe(g.clock.day - 1);
      } else {
        // 柵が破れたのも、その夜の被害として記録する（人を失わなくても誓いを破る）。
        expect(s.harmDay, '破られたのはその夜').toBe(g.clock.day - 1);
      }
      expect(Oath.distrusted(g, r)).toBe(true);
    }
  });

  test('離れた夜に誓った集落で人が死んでも、夜の敵に殺されたのでなければ（感染・老い・飢え）誓いを破ったことにならない', () => {
    const g = newGame();
    clearFallen(g);
    noRaids(g);
    const r = Hero.heroOf(g)!;
    const s = g.home;
    jumpToDusk(g);
    g.body.x = s.x + Oath.AWAY_RANGE + 400;
    g.body.y = s.y;
    run(g, 1);
    expect(g.life.awayNight, '離れた夜として数えている').toBe(g.clock.day);
    const old = g.rOf(s).find((o) => o.id !== g.heroRid && o.job !== 'knight')!;
    Residents.die(g, old, '老衰');
    expect(s.lossDay).not.toBe(g.clock.day);
    const prey = g.rOf(s).find((o) => o.id !== g.heroRid && o.job !== 'knight')!;
    jumpToDawn(g);
    expect(Oath.distrusted(g, r)).toBe(false);
    // 夜の敵に殺されれば、人を失った夜として記録する。
    jumpToDusk(g);
    run(g, 1);
    Residents.die(g, prey, '屍者に襲われた', false, true);
    expect(s.lossDay).toBe(g.clock.day);
    g.body.x = s.x + Oath.AWAY_RANGE + 400;
    jumpToDawn(g);
    expect(Oath.distrusted(g, r)).toBe(true);
  });

  test('屍者の湧く場所（祭壇・墓所）で夜の敵に殺された人は、その集落の夜の被害に数えない。柵の外へ打って出た所なら数える', () => {
    const g = newGame();
    noRaids(g);
    const s = g.home;
    jumpToDusk(g);
    run(g, 1);
    const far = g.rOf(s).find((o) => o.id !== g.heroRid && o.job !== 'knight' && !g.watchPerch.has(o.id))!;
    Residents.leave(g, far); // 家の中なら出てから
    const site = g.world.sites.filter((st) => Math.hypot(st.x - s.x, st.y - s.y) < 1000).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];
    expect(site, '集落のそばに屍者の湧く場所がある').toBeTruthy();
    far.x = site.x; far.y = site.y; // 祭壇・墓所で倒れた
    s.lossDay = undefined;
    Residents.die(g, far, '屍者に襲われた', false, true);
    expect(s.lossDay).not.toBe(g.clock.day);
    const near = g.rOf(s).find((o) => o.id !== g.heroRid && o.job !== 'knight' && !g.watchPerch.has(o.id))!;
    Residents.leave(g, near);
    near.x = s.x + ringR(s) + 100; near.y = s.y; // 柵のすぐ外（打って出た所）
    Residents.die(g, near, '屍者に襲われた', false, true);
    expect(s.lossDay).toBe(g.clock.day);
  });

  /** 集落 s から夜襲の届く遠さの内の、いちばん近い屍者の湧く場所。 */
  const nearSite = (g: Game, s: Settlement) => g.world.sites.filter((st) => Math.hypot(st.x - s.x, st.y - s.y) < RAID_RANGE)
    .sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y))[0];

  test('主人公は体の倒れた所で測る（住民の記録の位置が集落の中のままでも、祭壇で倒れたなら数えない）', () => {
    const g = newGame();
    noRaids(g);
    const s = g.home;
    jumpToDusk(g);
    run(g, 1);
    const r = Hero.heroOf(g)!;
    const site = nearSite(g, s);
    expect(site, '集落のそばに屍者の湧く場所がある').toBeTruthy();
    expect(Math.hypot(site.x - s.x, site.y - s.y), '打って出られる所より外').toBeGreaterThan(Sortie.fenceR(g, s, site.x, site.y) + Watch.FRONT.see);
    r.x = s.x; r.y = s.y; // 記録の位置は集落の真ん中
    g.body.inside = null; g.body.x = site.x; g.body.y = site.y; // 体は祭壇に
    s.lossDay = undefined;
    Residents.die(g, r, '屍者に襲われた', false, true);
    expect(s.lossDay).toBeUndefined();
  });

  test('浄めた場所のそばで殺されたら、集落の夜の被害に数える（もう屍者の湧く場所ではない）', () => {
    const g = newGame();
    noRaids(g);
    const s = g.home;
    jumpToDusk(g);
    run(g, 1);
    const site = nearSite(g, s);
    expect(site, '集落のそばに屍者の湧く場所がある').toBeTruthy();
    expect(Math.hypot(site.x - s.x, site.y - s.y), '打って出られる所より外').toBeGreaterThan(Sortie.fenceR(g, s, site.x, site.y) + Watch.FRONT.see);
    site.purified = true;
    const v = g.rOf(s).find((o) => o.id !== g.heroRid && o.job !== 'knight' && !g.watchPerch.has(o.id))!;
    Residents.leave(g, v);
    v.x = site.x; v.y = site.y;
    s.lossDay = undefined;
    Residents.die(g, v, '屍者に襲われた', false, true);
    expect(s.lossDay).toBe(g.clock.day);
  });

  test('数字の決まりで死んだ人は、住民の記録の位置によらず、その集落の死として数える（死霊に奪われた数）。ほかの死は倒れた所で測る', () => {
    const g = newGame();
    noRaids(g);
    const s = fencedOf(g);
    teleport(g, s.x + 4000, s.y);
    jumpToDusk(g);
    run(g, 1);
    const site = nearSite(g, s);
    expect(site, '集落のそばに屍者の湧く場所がある').toBeTruthy();
    expect(Math.hypot(site.x - s.x, site.y - s.y), '打って出られる所より外').toBeGreaterThan(Sortie.fenceR(g, s, site.x, site.y) + Watch.FRONT.see);
    expect(g.detailed.has(s.id), '数字で進む').toBe(false);
    const people = g.rOf(s).filter((o) => o.job !== 'knight');
    expect(people.length).toBeGreaterThanOrEqual(2);
    const [a, b] = people;
    for (const v of [a, b]) { v.x = site.x; v.y = site.y; } // 一人ずつ動いていた頃の、古い位置（祭壇のそば）
    // 祭壇のそばで、その場の敵（死霊など）に殺されたのは数えない。
    s.lossDay = undefined;
    const before = s.wraithDead ?? 0;
    Residents.die(g, a, '死霊に命を啜られた', false, true);
    expect(s.lossDay).toBeUndefined();
    expect(s.wraithDead ?? 0).toBe(before);
    // 数字の決まり（夜明けに決まる死霊の分）で死んだのは、その集落の死。
    jumpToDawn(g);
    Residents.die(g, b, '死霊に命を啜られた', false, true, true);
    expect(s.wraithDead).toBe(before + 1);
  });

  test('夜に建物が破られた時も、誓いを破ったことになる', () => {
    const g = newGame();
    noRaids(g);
    const r = Hero.heroOf(g)!;
    const s = g.home;
    jumpToDusk(g);
    g.body.x = s.x + Oath.AWAY_RANGE + 400;
    run(g, 1);
    s.harmDay = g.clock.day;
    jumpToDawn(g);
    expect(Oath.distrusted(g, r)).toBe(true);
  });
});

describe('騎士の死（§29：死ねば一生が終わる）', () => {
  /** 騎士の主人公に、家族（兄弟）とよその人を用意する。 */
  function withKin(g: Game): { r: Resident; sib: Resident; other: Resident } {
    const r = Hero.heroOf(g)!;
    const s = g.home;
    const mom = g.makeResident(s.id, 'f', 50, 'farmer', 'founder', s.x, s.y);
    r.parents = [null, mom.id];
    const sib = g.makeResident(s.id, 'm', 20, 'farmer', 'founder', s.x, s.y);
    sib.parents = [null, mom.id];
    mom.children = [r.id, sib.id];
    const other = g.makeResident(s.id, 'f', 22, 'farmer', 'founder', s.x, s.y);
    g.residentsChanged();
    return { r, sib, other };
  }

  test('騎士が倒れれば一生が終わり、振り返りの後に別の誰かとして続ける。聖堂の剣と鎧は亡骸と共に葬られ、家族として続けても受け継がない', () => {
    const g = newGame();
    noRaids(g);
    const { r, sib } = withKin(g);
    knockDown(g);
    expect(r.alive).toBe(false);
    expect(g.lifeOver?.rid).toBe(r.id);
    expect(Review.successors(g, r).some((o) => o.rid === sib.id)).toBe(true);
    const text = Review.continueAs(g, r, sib);
    expect(text).not.toContain('聖堂の剣と鎧');
    expect(Hero.heroOf(g)).toBe(sib);
    expect(g.body.gear.sword).toBe(0);
    expect(g.body.gear.armor).toBe(0);
    expect(Hero.sworn(g)).toBe(false);
  });

  test('打ち直した剣は故人のもとに残り、家族には自動で渡らない', () => {
    const g = newGame();
    noRaids(g);
    const { r, sib } = withKin(g);
    g.body.gear.sword = Oath.CHAPEL_GEAR.sword + 1; // 聖堂の剣より良い剣に打ち直した
    knockDown(g);
    Review.continueAs(g, r, sib);
    expect(g.body.gear.sword).toBe(0);
    expect(r.outfit?.worn.sword?.tier).toBe(Oath.CHAPEL_GEAR.sword + 1);
    expect(g.body.gear.armor).toBe(0);
  });

  test('騎士の亡骸は、倒れた時に着けていた剣と鎧のまま残る（別の人として続けた後も）', () => {
    const g = newGame();
    noRaids(g);
    const { r, other } = withKin(g);
    g.body.gear.sword = Oath.CHAPEL_GEAR.sword + 1;
    knockDown(g);
    Review.continueAs(g, r, other);
    const c = g.corpses.find((o) => o.rid === r.id)!;
    expect(c.gear).toEqual({ sword: Oath.CHAPEL_GEAR.sword + 1, armor: Oath.CHAPEL_GEAR.armor });
  });

  test('家族の NPC の騎士として続けても、打ち直した剣は亡骸に、予備の遺物は荷に残る', () => {
    const g = newGame();
    noRaids(g);
    const { r, sib } = withKin(g);
    sib.job = 'knight';
    Npc.create(g, g.home, sib);
    g.body.gear.sword = Oath.CHAPEL_GEAR.sword + 1;
    g.body.relics.push('headsman');
    knockDown(g);
    Review.continueAs(g, r, sib);
    expect(Hero.heroOf(g)).toBe(sib);
    expect(g.body.gear.sword).toBe(Oath.CHAPEL_GEAR.sword);
    expect(g.body.relics).not.toContain('headsman');
    expect(g.drops.some(d => d.items?.some(i => i.type === 'headsman'))).toBe(true);
    expect(r.outfit?.worn.sword?.tier).toBe(Oath.CHAPEL_GEAR.sword + 1);
  });

  test('受け継いだ打ち直しの鎧は、NPC の騎士の体に乗り移った後に誓いを解いても返さない', () => {
    const g = newGame();
    noRaids(g);
    const { sib } = withKin(g);
    sib.job = 'knight';
    Npc.create(g, g.home, sib);
    sib.kit = { gear: { sword: 0, armor: Oath.CHAPEL_GEAR.armor, shield: 0 }, relics: [], equip: { sword: null, armor: null, shield: null } };
    Hero.possess(g, sib);
    Oath.release(g, sib, g.home);
    expect(g.body.gear.armor).toBe(Oath.CHAPEL_GEAR.armor);
  });

  test('家族でない人として続ければ、剣と鎧は受け継がない', () => {
    const g = newGame();
    noRaids(g);
    const { r, other } = withKin(g);
    knockDown(g);
    Review.continueAs(g, r, other);
    expect(g.body.gear.sword).toBe(0);
  });

  test('振り返りに「誓いを立て、騎士として生きた」が残る', () => {
    const g = newGame();
    noRaids(g);
    const r = Hero.heroOf(g)!;
    knockDown(g);
    expect(Review.review(g, r).titles.some((t) => t.text.includes('誓いを立て'))).toBe(true);
  });

  test('NPC の騎士にも乗り移れる。体と武具を引き継ぎ、NPC の体はなくなる', () => {
    const g = newGame();
    noRaids(g);
    const s = fencedOf(g);
    const n = knightOf(g, s)!;
    const kr = Npc.residentOf(g, n)!;
    n.gear.armor = 2;
    const r = Hero.heroOf(g)!;
    knockDown(g);
    Review.continueAs(g, r, kr);
    expect(Hero.heroOf(g)).toBe(kr);
    expect(Hero.sworn(g)).toBe(true);
    expect(g.body.gear.armor).toBe(2);
    expect(g.npcs.includes(n)).toBe(false);
    expect(Oath.swornCount(g, s)).toBe(1);
  });
});


describe('守りの計算：騎士も見張りと同じ「守り手の一人」（§29）', () => {
  test('守り手一人の値は「2 ＋ 戦う÷30 ＋ 武具の段×0.5」。騎士も見張りも同じ式で、騎士だけの上乗せはない', () => {
    const g = newGame();
    const s = fencedOf(g);
    const n = knightOf(g, s)!;
    const kr = Npc.residentOf(g, n)!;
    kr.skills = { ...kr.skills, fight: 30 };
    n.gear = { sword: 1, armor: 1, shield: 0 };
    expect(guardValue(kr, n.gear)).toBeCloseTo(2 + 1 + 1, 5);
    const w = g.makeResident(s.id, 'm', 30, 'watchman', 'founder', s.x, s.y);
    w.skills = { ...w.skills, fight: 30 };
    expect(guardValue(w)).toBeCloseTo(3, 5);
    // 騎士が死ぬと、その分だけ守りが下がる（今までの「騎士がいれば +9」はない）。
    g.residentsChanged();
    const before = defenseOf(g, s);
    Npc.fall(g, n, '確かめのため');
    expect(before - defenseOf(g, s)).toBeCloseTo(guardValue(kr, { sword: 1, armor: 1, shield: 0 }) + 0.4, 5);
  });

  test('主人公は、自分の集落の夜襲の届く範囲にいる時だけ、その集落の数字の守りに数える（一人ずつ動かしている間は自分の体で戦う）', () => {
    const g = newGame();
    const s = g.home;
    const hr = g.resident(g.heroRid)!;
    expect(hr.age).toBeGreaterThanOrEqual(15);
    g.body.inside = null;
    teleport(g, s.x, s.y + 60);
    expect(g.detailed.has(s.id)).toBe(true);
    const fighting = defenseOf(g, s);
    // 近くにいて、集落を数字で進める時（時が流れる間など）だけ、主人公の分が入る。
    g.detailed.clear();
    const near = defenseOf(g, s);
    teleport(g, 150, 150);
    expect(Math.hypot(s.x - 150, s.y - 150)).toBeGreaterThan(1000);
    g.detailed.clear();
    const far = defenseOf(g, s);
    expect(near - far).toBeCloseTo(guardValue(hr, g.body.gear), 5);
    expect(fighting).toBeCloseTo(far, 5);
  });

  test('数字の夜襲で死者が出る時は、騎士から倒れる（群れと主に真っ先に立たされる）', () => {
    const g = newGame();
    const s = fencedOf(g);
    const n = knightOf(g, s)!;
    const kr = Npc.residentOf(g, n)!;
    resolveRaid(g, s, defenseOf(g, s) + 10, 'normal', 0); // 群れに死霊はいない（死霊の分は柵を叩かない）
    expect(kr.alive).toBe(false);
    expect(kr.deathCause).toContain('真っ先に');
    expect(n.gone).toBe(true);
  });
});

describe('NPC の騎士の暮らし（§29：消えた特別扱い）', () => {
  test('NPC の騎士も年を取る', () => {
    const g = newGame();
    const kr = Npc.residentOf(g, knightOf(g, fencedOf(g))!)!;
    const age = kr.age;
    Residents.ageUp(g);
    expect(kr.age).toBe(age + 1);
  });

  test('NPC の騎士も腹が減り、蓄えから食べる。蓄えがなければ飢えて死ぬ', () => {
    const g = newGame();
    noRaids(g);
    const s = fencedOf(g);
    const n = knightOf(g, s)!;
    const kr = Npc.residentOf(g, n)!;
    toDay(g);
    kr.satiety = 44;
    kr.lastAte = -1;
    s.stock.food = 50;
    run(g, 10);
    expect(kr.lastAte).toBe(g.clock.day);
    expect(kr.satiety).toBeGreaterThan(44);
    s.stock.food = 0;
    kr.satiety = 0;
    kr.hp = 1;
    Residents.needs(g, kr, 60);
    expect(kr.alive).toBe(false);
    expect(kr.deathCause).toBe('飢え');
    expect(n.gone).toBe(true);
  });

  test('NPC の騎士も、屍者に噛まれると感染することがある', () => {
    const g = newGame();
    const n = knightOf(g, fencedOf(g))!;
    const kr = Npc.residentOf(g, n)!;
    n.maxHp = n.hp = 1e9;
    for (let i = 0; i < 60 && kr.infectedDay == null; i++) Npc.hurtNpc(g, n, 1, 'zombie');
    expect(kr.infectedDay).not.toBeUndefined();
  });

  test('甲虫に噛まれても、NPC の騎士は感染しない（住民・主人公と同じ）', () => {
    const g = newGame();
    noRaids(g);
    const n = knightOf(g, fencedOf(g))!;
    const kr = Npc.residentOf(g, n)!;
    teleport(g, n.x + 200, n.y);
    n.maxHp = n.hp = 1e9;
    const u = g.spawnUndead('beetle', n.x + 3, n.y, -1);
    u.hp = 1e9;
    let bites = 0;
    run(g, 20, { each: () => { if (n.hp < 1e9) { bites++; n.hp = 1e9; } u.x = n.x + 3; u.y = n.y; } });
    expect(bites, '甲虫が騎士を噛んだ').toBeGreaterThan(5);
    expect(kr.infectedDay).toBeUndefined();
  });

  test('祭壇の主に負けた騎士は、半ばは斃れ、残りは深手で戻る（もう聖堂では目覚めない）', () => {
    // 地形は敗北の乱数に関わらない。同じ村のコピーで、乱数のシードだけを変える。
    let died = 0, back = 0;
    for (let seed = SEED; seed < SEED + 12; seed++) {
      const g = newGame();
      const s = fencedOf(g), n = knightOf(g, s)!;
      g.rng.state = seed;
      Npc.lostAssault(g, n, s, g.world.sites[0]);
      if (n.gone) died++;
      else {
        back++;
        expect(n.hp).toBe(Math.round(n.maxHp * 0.2));
        expect(n.dead).toBe(false);
      }
    }
    expect(died).toBeGreaterThan(0);
    expect(back).toBeGreaterThan(0);
  });

  test.each([
    [0.5 - 1 / 2 ** 32, true],
    [0.5, false],
  ] as const)('祭壇の主に負けた騎士が斃れるのは、乱数が半分未満の時だけ（%f）', (draw, dies) => {
    const g = newGame();
    const s = fencedOf(g), n = knightOf(g, s)!;
    const r = Npc.residentOf(g, n)!;
    // Rng.chance はそのまま通し、最初の一振りだけ境目の直前と境目にする。
    const next = vi.spyOn(g.rng, 'next').mockReturnValueOnce(draw);
    try {
      Npc.lostAssault(g, n, s, g.world.sites[0]);
      expect(!!n.gone).toBe(dies);
      expect(n.dead).toBe(dies);
      expect(r.alive).toBe(!dies);
      if (!dies) expect(n.hp).toBe(Math.round(n.maxHp * 0.2));
    } finally {
      next.mockRestore();
    }
  });
});
