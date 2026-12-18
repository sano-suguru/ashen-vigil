// 弔い・蘇り・感染（設計書 §19）：墓地・亡骸・埋葬・火葬・灰の碑・起き上がる日・討つと骨・担いで運ぶ・
// 感染と治療・司祭のいない集落・焦げ跡。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import * as Funeral from '../../src/game/funeral';
import * as Records from '../../src/game/records';
import * as Hero from '../../src/game/hero';
import * as Flow from '../../src/game/flow';
import * as Residents from '../../src/game/residents';
import * as Body from '../../src/game/body';
import { damageUndead } from '../../src/game/undead';
import { findTarget } from '../../src/interact';
import { GRAVE_SLOTS } from '../../src/game/buildings';
import { SCORCH_REACH, RAGGED_OUT, G_RUIN, scorchEdge, scorchTouches, REGROW_DAYS } from '../../src/world/world';
import { CHUNK } from '../../src/render/ground';
import { CELL, GRID_W, RING_R } from '../../src/game/constants';
import { newGame, run, teleport, toDay, jumpToDusk, jumpToDawn, addAdults, adultOf, fieldSpot, noRaids, clearFallen } from '../helpers/game';

/** 大人を足した自分の集落で、昼から始める。 */
function village(): Game {
  const g = newGame();
  addAdults(g, g.home, 8);
  teleport(g, g.home.x, g.home.y + 40);
  toDay(g);
  return g;
}

/** 墓地を埋め、木材と石を空に保つ（弔えない・墓地を広げられない）。 */
function noRites(g: Game): () => void {
  for (const b of Funeral.graveplots(g, g.home)) while ((b.graves ??= []).length < GRAVE_SLOTS) b.graves.push(-99);
  return () => { g.home.stock.wood = 0; g.home.stock.stone = 0; };
}

describe('墓地と亡骸', () => {
  test('どの集落も墓地（6 区画）を持っている', () => {
    const g = newGame();
    expect(GRAVE_SLOTS).toBe(6);
    for (const s of g.settlements.filter((o) => !o.holy)) expect(Funeral.graveplots(g, s).length, s.name).toBeGreaterThanOrEqual(1);
  });

  test('死んだ住民は死んだ場所に亡骸として残り、起き上がるのは翌日の夕暮れ', () => {
    const g = village();
    const v = adultOf(g, g.home)!;
    Residents.die(g, v, '屍者に襲われた');
    const c = g.corpses.find((o) => o.rid === v.id);
    expect(c).toBeDefined();
    expect(Math.hypot(c!.x - v.x, c!.y - v.y)).toBeLessThan(30);
    expect(c!.riseDay).toBe(g.clock.day + 1);
  });

  test('司祭が亡骸を墓地に運んで埋葬し、墓碑が読める（名前・仕事・日・死に方）', () => {
    const g = village();
    g.home.stock.wood = 40;
    const v = adultOf(g, g.home)!;
    Residents.die(g, v, '屍者に襲われた');
    const buried = run(g, 240, { until: () => v.rest === 'buried' });
    expect(buried).toBe(true);
    expect(Funeral.graveplots(g, g.home).some((b) => b.graves?.includes(v.id))).toBe(true);
    const ep = Funeral.epitaph(g, v.id);
    expect(ep).toContain(v.name);
    expect(ep).toContain(`${v.deathDay}日目`);
  });

  test('感染で死んだ人は木材 10 で火葬し、灰の碑に名が刻まれ、焼き場に焦げ跡が残る', () => {
    const g = village();
    g.home.stock.wood = 40;
    const v = adultOf(g, g.home)!;
    v.infectedDay = g.clock.day;
    const wood0 = g.home.stock.wood;
    const sc0 = g.world.scorches.length;
    Residents.die(g, v, '感染に蝕まれた', true);
    const burned = run(g, 260, { until: () => v.rest === 'burned' });
    expect(burned).toBe(true);
    expect(g.home.stock.wood).toBeLessThanOrEqual(wood0 - 10 + 1);
    expect(Funeral.ashStele(g, g.home)?.names).toContain(v.id);
    expect(g.world.scorches.length).toBeGreaterThan(sc0);
  });

  test('司祭のいない集落では、大人が火葬だけをする', () => {
    const g = newGame();
    const other = g.settlements.find((s) => s.id !== g.home.id && !s.fallen)!;
    teleport(g, other.x, other.y + 40);
    toDay(g);
    other.stock.wood = 30;
    // 騎士が祭壇に挑んで斃れると、その亡骸の弔いが先になるので、この間は挑ませない。
    for (const n of g.npcs.filter((o) => o.sid === other.id)) { n.assaultDay = g.clock.day + 1000; n.assault = undefined; }
    // 司祭がいないまま、火葬の薪も切らさない（大工が建てるのに薪を使い、乱数しだいで火葬に足りなくなるため）。
    const noPriest = () => {
      for (const p of g.rOf(other).filter((r) => r.job === 'priest')) p.job = 'gatherer';
      other.stock.wood = Math.max(other.stock.wood, 30);
    };
    noPriest();
    const v = adultOf(g, other)!;
    Residents.die(g, v, '屍者に襲われた');
    const done = run(g, 300, { each: noPriest, until: () => v.rest != null });
    expect(done).toBe(true);
    expect(v.rest).toBe('burned');
  });
});

describe('弔われない死者', () => {
  test('弔われなかった騎士は、剣と鎧を着けたまま屍騎士となって起き上がり、討つとほかの者と同じく骨が残る（行方知れずの騎士の亡骸にはならない）', () => {
    const g = village();
    const each = noRites(g);
    const v = adultOf(g, g.home)!;
    v.job = 'knight';
    Residents.die(g, v, '屍者に襲われた');
    Funeral.rise(g, g.corpses.find((c) => c.rid === v.id)!);
    const risen = g.undead.find((u) => u.rid === v.id)!;
    expect(risen.kind).toBe('deadknight');
    expect(Funeral.risenName(g, risen.rid)).toBe(`屍騎士となった${v.name}`);
    damageUndead(g, risen, 9999, 0, 0);
    each();
    expect(v.rest).toBe('slain');
    expect(g.remains.some((r) => r.rid === v.id)).toBe(true);
    expect(g.corpses.some((c) => c.knight)).toBe(false);
  });

  test('起き上がった騎士は、亡骸と共にあった剣と鎧の段で描かれ、強さは段によらず屍騎士のまま', () => {
    const g = village();
    noRites(g);
    const v = adultOf(g, g.home)!;
    v.job = 'knight';
    Residents.die(g, v, '屍者に襲われた');
    const c = g.corpses.find((o) => o.rid === v.id)!;
    c.gear = { sword: 2, armor: 2 };
    Funeral.rise(g, c);
    const risen = g.undead.find((u) => u.rid === v.id)!;
    expect(risen.gear).toEqual({ sword: 2, armor: 2 });
    const plain = g.spawnUndead('deadknight', c.x, c.y, -1);
    expect([risen.maxHp, risen.maxGuard]).toEqual([plain.maxHp, plain.maxGuard]);
    expect(plain.gear).toBeUndefined(); // 行方知れずの騎士の屍騎士は、錆びた姿のまま
  });

  test('墓地が埋まり木材もなければ、弔えずに残る', () => {
    const g = village();
    const each = noRites(g);
    each();
    const v = adultOf(g, g.home)!;
    Residents.die(g, v, '屍者に襲われた');
    expect(Funeral.riteKind(g, g.home, g.corpses.find((c) => c.rid === v.id)!, true)).toBeNull();
  });

  test('弔われなかった亡骸は、翌日の夕暮れにその人の姿と名前のまま起き上がり、討つと骨と「討たれた」の墓碑が残る', () => {
    const g = village();
    const each = noRites(g);
    const v = adultOf(g, g.home)!;
    Residents.die(g, v, '屍者に襲われた');
    jumpToDusk(g, { each });
    expect(g.corpses.some((c) => c.rid === v.id)).toBe(true);
    jumpToDawn(g, { each });
    jumpToDusk(g, { each });
    const risen = g.undead.find((u) => u.rid === v.id);
    expect(risen).toBeDefined();
    expect(v.rest).toBe('risen');
    expect(Funeral.risenName(g, risen!.rid)).toContain(v.name);
    // 伏せた姿でうごめいてから立ち上がる
    expect(risen!.rising).toBe(true);
    run(g, Funeral.RISE_SECONDS + 0.2, { each });
    expect(risen!.rising).toBeUndefined();
    damageUndead(g, risen!, 999, 0, 0);
    expect(v.rest).toBe('slain');
    expect(g.remains.some((r) => r.rid === v.id)).toBe(true);
    expect(Funeral.restText(g, v)).toContain('討たれた');
  });
});

describe('主人公が亡骸を担ぐ', () => {
  test('何も運んでいない時に担げ、主人公と一緒に動き、集落の墓地で下ろすと弔いの場に置かれる', () => {
    const g = village();
    const v = adultOf(g, g.home)!;
    Residents.die(g, v, '旅の夜に屍者に襲われた');
    const c = g.corpses.find((o) => o.rid === v.id)!;
    const spot = fieldSpot(g, g.home, 600);
    c.x = spot.x; c.y = spot.y; c.sid = -1;
    teleport(g, c.x, c.y);
    expect(Funeral.shoulder(g, c)).toBeNull();
    expect(g.body.corpse).toBe(c.id);
    const gp = Funeral.graveplots(g, g.home)[0];
    teleport(g, gp.x, gp.y + gp.d / 2 + 14);
    expect(Math.hypot(c.x - g.body.x, c.y - g.body.y)).toBeLessThan(2);
    Funeral.lowerCorpse(g, g.home);
    expect(c.sid).toBe(g.home.id);
    expect(c.staged).toBeTruthy();
    expect(g.body.corpse).toBeNull();
  });

  test('担いでいる時の F：野で何もなければ下ろし、拾える物があればそちらが先。弔いの場のそばでは弔いを頼む', () => {
    const g = village();
    const v = adultOf(g, g.home)!;
    Residents.die(g, v, '旅の夜に屍者に襲われた');
    const c = g.corpses.find((o) => o.rid === v.id)!;
    const spot = fieldSpot(g, g.home, 600);
    c.x = spot.x; c.y = spot.y; c.sid = -1;
    teleport(g, c.x, c.y);
    g.undead = [];
    // 野で何もない所にする（そばの木・岩は伐り尽くしたことに）。
    for (const p of g.world.props) if ((p.kind === 'tree' || p.kind === 'rock') && Math.hypot(p.x - c.x, p.y - c.y) < 60) p.amount = 0;
    expect(Funeral.shoulder(g, c)).toBeNull();
    expect(findTarget(g)?.kind).toBe('lower');
    g.drops.push({ id: 9999, x: g.body.x + 3, y: g.body.y, load: { food: 1 } });
    expect(findTarget(g)?.kind).toBe('drop');
    g.drops.pop();
    const gp = Funeral.graveplots(g, g.home)[0];
    teleport(g, gp.x, gp.y + gp.d / 2 + 14);
    const t = findTarget(g);
    expect(t?.kind).toBe('lower');
    expect(t?.kind === 'lower' && t.s?.id).toBe(g.home.id);
  });

  test('主人公が運んだ亡骸を司祭が弔い、住民の言葉に残る', () => {
    const g = village();
    g.home.stock.wood = 40;
    const v = adultOf(g, g.home)!;
    Residents.die(g, v, '旅の夜に屍者に襲われた');
    const c = g.corpses.find((o) => o.rid === v.id)!;
    const spot = fieldSpot(g, g.home, 600);
    c.x = spot.x; c.y = spot.y; c.sid = -1;
    teleport(g, c.x, c.y);
    Funeral.shoulder(g, c);
    const gp = Funeral.graveplots(g, g.home)[0];
    teleport(g, gp.x, gp.y + gp.d / 2 + 14);
    Funeral.lowerCorpse(g, g.home);
    run(g, 400, { until: () => v.rest != null });
    expect(v.rest === 'buried' || v.rest === 'burned').toBe(true);
    expect(g.deeds.some((d) => d.kind === 'buried' && d.rid === v.id)).toBe(true);
    expect(Records.memoryLines(g, g.home).some((l) => l.includes(v.name) && l.includes('騎士様'))).toBe(true);
  });
});

describe('感染', () => {
  test('屍者に傷を負わされると約 4 割で感染する', () => {
    // 乱数の道具ではなく、住民が屍者に傷を負わされる道筋で数える。
    const g = village();
    const people = g.rOf(g.home).filter((r) => r.age >= 15);
    let hits = 0, infected = 0;
    for (let i = 0; i < 400; i++) {
      const r = people[i % people.length];
      // 死んだ者・倒れ伏した者は噛まれても感染しない（倒れ伏した者は打たれると死ぬ）。
      if (!r.alive || r.down) continue;
      r.infectedDay = undefined;
      r.hp = 100;
      Residents.hurtResident(g, r, 1, 'zombie');
      // 見張り台の上・家の中・跳び退いた間など、一撃の届かなかった者は数えない。
      if (r.hp === 100) continue;
      hits++;
      if (r.infectedDay != null) infected++;
    }
    expect(hits).toBeGreaterThan(200);
    expect(Math.abs(infected / hits - 0.4)).toBeLessThan(0.08);
  });

  test('鎧を着た主人公は噛まれても感染しにくい（板金鎧で半分の約 2 割）。盾で受けた一撃では感染しない', () => {
    const rate = (armor: number, block: boolean) => {
      const g = newGame();
      toDay(g);
      const k = g.body, r = Hero.heroOf(g)!;
      k.gear.armor = armor; k.equip.armor = null;
      let infected = 0;
      for (let i = 0; i < 400; i++) {
        r.infectedDay = undefined;
        k.hp = k.maxHp; k.invulnT = 0; k.stamina = k.maxStamina; k.action = 'none'; k.dead = false;
        k.blocking = block; k.facing = 0;
        Body.hurtBody(g, 1, k.x + 5, k.y, 1, 'zombie');
        if (r.infectedDay != null) infected++;
      }
      return infected / 400;
    };
    expect(Math.abs(rate(0, false) - 0.4)).toBeLessThan(0.08);
    expect(Math.abs(rate(2, false) - 0.2)).toBeLessThan(0.07);
    expect(rate(0, true)).toBe(0);
    expect(Funeral.infectChance(1)).toBeCloseTo(0.4);
    expect(Funeral.infectChance(0.8)).toBeLessThan(0.4);
    expect(Funeral.infectChance(0.65)).toBeCloseTo(0.2);
    expect(Funeral.infectChance(0.3)).toBeCloseTo(0.2); // 半分より下がらない
  });

  test('感染すると残り日数が出て、薬草がなければ治療しても一日延びるだけ（一度の感染につき一度）、薬草があれば司祭が治す', () => {
    const g = village();
    const sick = adultOf(g, g.home)!;
    g.home.stock.herb = 0;
    Funeral.infect(g, sick);
    expect(Funeral.infectionLeft(g, sick)).toBe(3);
    expect(Funeral.treatInfection(g, g.home, sick, null)).toBe('delayed');
    expect(Funeral.infectionLeft(g, sick)).toBe(4);
    expect(Funeral.treatInfection(g, g.home, sick, null)).toBe('none');
    g.home.stock.herb = 2;
    expect(Funeral.treatInfection(g, g.home, sick, null)).toBe('cured');
    expect(sick.infectedDay == null).toBe(true);
    expect(g.home.stock.herb).toBe(1);
  });

  test('治らなければ、三日目の夕暮れに死に、その夜のうちに起き上がる', () => {
    const g = village();
    noRaids(g);
    const doomed = adultOf(g, g.home)!;
    g.home.stock.herb = 0;
    Funeral.infect(g, doomed);
    doomed.treatedDay = g.clock.day; // 祈りで延ばす一度は使い切った
    const noPriest = () => { for (const p of g.rOf(g.home).filter((r) => r.job === 'priest')) p.job = 'farmer'; };
    noPriest();
    const day0 = g.clock.day;
    jumpToDusk(g, { each: noPriest }); jumpToDawn(g, { each: noPriest }); jumpToDusk(g, { each: noPriest }); jumpToDawn(g, { each: noPriest }); jumpToDusk(g, { each: noPriest });
    expect(doomed.alive).toBe(false);
    expect(g.clock.day).toBe(day0 + 2);
    expect(doomed.rest).toBe('risen');
    expect(g.undead.some((u) => u.rid === doomed.id)).toBe(true);
  });
});

describe('焦げ跡', () => {
  test('焦げ跡が残り、日がたつと草が戻る（雨の日は早い）', () => {
    const g = newGame();
    const sc0 = g.world.scorches.length;
    const x = g.home.x + 300, y = g.home.y + 300;
    Funeral.scorch(g, x, y, 20);
    expect(g.world.scorches.length).toBe(sc0 + 1);
    for (let i = 0; i < 9; i++) { g.weather = 'rain'; g.clock.day = 3; Funeral.onDawn(g); }
    expect(g.world.scorches.some((s) => s.x === x)).toBe(false);
  });

  test('焼き直す範囲は、揺れた縁のいちばん外（半径の SCORCH_REACH 倍）まで届く（残る時も、日がたつ時も）', () => {
    const g = newGame();
    const x = g.home.x + 300, y = g.home.y + 300, r = 198;
    const covers = () => g.world.groundDirty.some((d) => d.x0 <= x - r * SCORCH_REACH && d.x1 >= x + r * SCORCH_REACH && d.y0 <= y - r * SCORCH_REACH && d.y1 >= y + r * SCORCH_REACH);
    g.world.groundDirty.length = 0;
    Funeral.scorch(g, x, y, r, true);
    expect(covers()).toBe(true);
    g.world.groundDirty.length = 0;
    Funeral.onDawn(g);
    expect(covers()).toBe(true);
  });

  test('地面のチャンクを焼く時、隣のチャンクにはみ出した揺れた縁まで拾う（チャンクの境で直線に切れない）', () => {
    const g = newGame();
    // チャンクの境（x = 256k）が、中心から半径の 1.08 倍の所に来るように置く。
    // 縁の揺れは場所で決まるので、縁がその境の側へふくらむ高さを探す。
    const r = 100, k = 14, x = CHUNK * k - r * 1.08;
    let found = false;
    for (let j = 0; j < 40 && !found; j++) {
      const y = g.home.y + j * 53, sc = { x, y, r };
      // 隣のチャンクの中にも、焦げる点がある（拾わなければ、ここが境で直線に切れていた）。
      let inside = 0;
      for (let py = y - r; py <= y + r; py += 2) {
        const px = CHUNK * k + 1;
        if (Math.hypot(px - x, py - y) < scorchEdge(px, py, sc, g.world.seed)) inside++;
      }
      if (!inside) continue;
      found = true;
      const cy = Math.floor(y / CHUNK);
      expect(scorchTouches(sc, CHUNK * k, CHUNK * cy, CHUNK * (k + 1), CHUNK * (cy + 1))).toBe(true);
    }
    expect(found).toBe(true);
  });

  test('古い焦げ跡を捨てる時も、その跡を焼き直す', () => {
    const g = newGame();
    const w = g.world;
    w.scorches.length = 0;
    for (let i = 0; i < 120; i++) w.scorches.push({ x: 100 + i * 40, y: 300, r: 20, age: 0 });
    w.groundDirty.length = 0;
    Funeral.scorch(g, g.home.x + 300, g.home.y + 300, 20);
    expect(w.scorches.length).toBe(120);
    expect(w.groundDirty.some((d) => d.x0 <= 100 - 20 * SCORCH_REACH && d.x1 >= 100 + 20 * SCORCH_REACH)).toBe(true);
  });

  test('落ちた集落の跡に草が戻る時、縁をぼかした荒れ地の揺れた縁まで元の地面に戻る', () => {
    const g = newGame();
    const w = g.world, x = g.home.x + 1400, y = g.home.y, r = RING_R * 0.6;
    const before = new Uint8Array(w.ground);
    w.burnSettlement(x, y);
    const painted: number[] = [];
    for (let k = 0; k < w.ground.length; k++) if (w.ground[k] === G_RUIN && before[k] !== G_RUIN) painted.push(k);
    expect(painted.length).toBeGreaterThan(0);
    // 半径＋8 の円より外にも塗られている（前はここが荒れ地の輪のまま残った）。
    expect(painted.some((k) => Math.hypot((k % GRID_W) * CELL + CELL / 2 - x, Math.floor(k / GRID_W) * CELL + CELL / 2 - y) > r + 8 + CELL)).toBe(true);
    w.scorches.push({ x, y, r, age: REGROW_DAYS - 0.5, regrow: true });
    g.weather = 'clear'; g.clock.day = 3;
    Funeral.onDawn(g);
    expect(r * RAGGED_OUT).toBeGreaterThan(r + 8);
    for (const k of painted) expect(w.ground[k]).not.toBe(G_RUIN);
  });
});

describe('弔いの音楽（§35）', () => {
  test('主人公とつながりのある人（家族）の弔いにだけ哀歌を鳴らす。ふつうの住民には鳴らさない', () => {
    const g = newGame();
    noRaids(g);
    const r = Hero.heroOf(g)!;
    r.age = 40;
    const s = g.settlement(r.sid)!;
    const sp = g.makeResident(s.id, r.sex === 'm' ? 'f' : 'm', 38, 'gatherer', 'founder', r.x, r.y);
    Flow.marry(g, r, sp);
    const stranger = g.makeResident(s.id, 'm', 30, 'hunter', 'founder', r.x, r.y);
    g.residentsChanged();
    const bury = (o: typeof r) => {
      o.alive = false;
      const c = Funeral.addCorpse(g, o, false);
      Funeral.ensureGraveplot(g, s);
      g.detailed.add(s.id);
      g.music.length = 0;
      expect(Funeral.finishRite(g, s, c, null)).toBe(true);
    };
    bury(stranger);
    expect(g.music).toEqual([]);
    bury(sp);
    expect(g.music).toEqual(['lament']);
  });
});

describe('数字で進める集落の弔い', () => {
  test('主人公はその場にいないので弔い手に数えない。時が流れる間は自分の集落で暮らしているので数える', () => {
    const g = newGame();
    clearFallen(g);
    noRaids(g);
    toDay(g);
    const s = g.home, hero = Hero.heroOf(g)!;
    hero.job = 'priest';
    for (const r of g.rOf(s)) if (r !== hero && r.job === 'priest') r.job = 'gatherer';
    const dead = g.makeResident(s.id, 'm', 30, 'hunter', 'founder', s.x, s.y);
    dead.alive = false;
    const c = Funeral.addCorpse(g, dead, false);
    c.riseDay = g.clock.day + 5;
    expect(Funeral.corpsesOf(g, s)[0]).toBe(c);
    // 司祭がいなければ、ほかの大人が半分の速さで弔う。
    Funeral.abstractRites(g, s, 2);
    expect(c.work).toBeCloseTo(1);
    g.flowing = {} as NonNullable<Game['flowing']>;
    try {
      Funeral.abstractRites(g, s, 2);
      expect(c.work).toBeCloseTo(3);
    } finally {
      g.flowing = null;
    }
  });
});
