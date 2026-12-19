// 聖都の暮らし（設計書 §56）：区画・住民と役目・区画ごとの LOD・時課の鐘・門前の流れ者・弔い・寄りかかる村の運び込み・人の土地の畑と道。
import { describe, expect, test } from 'vitest';
import { newGame, run, teleport, reload } from '../helpers/game';
import * as Holy from '../../src/game/holy';
import * as Travel from '../../src/game/travel';
import * as Residents from '../../src/game/residents';
import * as Review from '../../src/game/review';
import * as Werewolf from '../../src/game/werewolf';
import * as Undead from '../../src/game/undead';
import * as Flow from '../../src/game/flow';
import * as Life from '../../src/game/life';
import { wardAt } from '../../src/game/holywards';
import { dayLen } from '../../src/game/time';
import { G_TILLED, G_ROAD } from '../../src/world/world';
import { HOLY_WALL, HOLY_LAND } from '../../src/game/constants';
import type { Game } from '../../src/game/game';

const d = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
/** 市の広場（いちばん人の多い区画の一つ）の真ん中へ主人公を置く。 */
const toMarket = (g: Game) => { const mk = g.world.holy.plan.squares[1]; teleport(g, mk.x, mk.y); };
/** 昼の割合 f の時刻へ跳ぶ（その日のうち。過ぎていれば次の日）。 */
function jumpTo(g: Game, f: number): void {
  const dl = dayLen(g.cal, g.clock.day);
  if (g.night || g.clock.t > f * dl) { const day = g.clock.day; run(g, 2000, { until: () => g.clock.day > day }); }
  run(g, Math.max(0, f * dayLen(g.cal, g.clock.day) - g.clock.t));
}

describe('聖都の区画', () => {
  test('通りで切った街区が聖域・市・門前・職人の区画に分かれ、どの町家もどれかの区画に入る', () => {
    for (const seed of [1, 42]) {
      const g = newGame(seed), wd = Holy.wardsOf(g), plan = g.world.holy.plan;
      expect(wd.list.length).toBeGreaterThanOrEqual(5);
      const kinds = new Set(wd.list.map((w) => w.kind));
      for (const k of ['sanctum', 'market', 'gate', 'craft']) expect(kinds).toContain(k);
      for (const q of plan.pieces) if (q.type === 'townhouse') expect(wardAt(wd, q.x, q.y)).toBeGreaterThanOrEqual(0);
      // 隣どうしは互いに隣。
      for (const w of wd.list) for (const a of w.adj) expect(wd.list[a].adj).toContain(w.id);
    }
  });
});

describe('聖都の住民', () => {
  test('60〜100 人が、聖域の役目と町の役目に分かれて住み、町家の灯りは住む人のいる家だけ', () => {
    for (const seed of [1, 42, 12345]) {
      const g = newGame(seed), s = Holy.holyOf(g)!, rs = g.rOf(s);
      expect(rs.length).toBeGreaterThanOrEqual(60);
      expect(rs.length).toBeLessThanOrEqual(100);
      const roles = new Set(rs.map((r) => r.role));
      for (const k of ['archbishop', 'monk', 'templar', 'guard', 'merchant', 'carpenter', 'townsfolk']) expect(roles).toContain(k);
      expect(rs.filter((r) => r.role === 'archbishop')).toHaveLength(1);
      for (const r of rs) expect(g.building(r.homeId)).toBeDefined();
      // 役目の装い（子どもは子どもの姿のまま）。
      for (const r of rs.filter((o) => o.role === 'templar' && o.age >= 15)) expect(r.look.garb).toBe('templar');
      const homes = new Set(rs.map((r) => r.homeId));
      for (const b of g.bOf(s).filter((o) => o.type === 'townhouse' && !o.unlit)) expect(homes.has(b.id)).toBe(true);
    }
  });

  test('保存して読み込み直しても、役目と家は変わらない', () => {
    const g = newGame(42), s = Holy.holyOf(g)!;
    const before = g.rOf(s).map((r) => `${r.id}:${r.role}:${r.homeId}`).sort();
    const g2 = reload(g), s2 = Holy.holyOf(g2)!;
    expect(g2.rOf(s2).map((r) => `${r.id}:${r.role}:${r.homeId}`).sort()).toEqual(before);
  });
});

describe('区画ごとの LOD', () => {
  test('主人公のいる区画と隣だけ住民が動き、ほかの区画の住民は家の中にいる', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!, wd = Holy.wardsOf(g);
    jumpTo(g, 0.3);
    toMarket(g);
    run(g, 30);
    expect(g.detailed.has(s.id)).toBe(true);
    const here = wardAt(wd, g.body.x, g.body.y);
    expect(g.holyLive.has(here)).toBe(true);
    for (const w of g.holyLive) if (w !== here) expect(wd.list[here].adj).toContain(w);
    const live = g.rOf(s).filter((r) => Holy.live(g, r));
    expect(live.length).toBeGreaterThan(0);
    expect(live.length).toBeLessThanOrEqual(Holy.HOLY_CAP);
    // 動く区画の住民は昼に外へ出ている。止めた区画の住民は家の中。
    expect(live.filter((r) => r.inside == null).length).toBeGreaterThan(live.length / 3);
    for (const r of g.rOf(s).filter((o) => !Holy.live(g, o))) expect(r.inside).not.toBeNull();
    // 主人公が離れると、聖都は数字で進み、皆が家に入る。
    teleport(g, g.home.x, g.home.y);
    expect(g.detailed.has(s.id)).toBe(false);
    expect(g.holyLive.size).toBe(0);
    for (const r of g.rOf(s)) expect(r.inside).not.toBeNull();
  });

  test('一人ずつ動かす住民の数に、聖都の止めた区画の住民は数えない（近くの村も一人ずつ動く）', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    const v = g.settlements.find((o) => Holy.leans(g, o))!;
    teleport(g, (v.x + s.x) / 2, (v.y + s.y) / 2);
    expect(g.detailed.has(s.id)).toBe(true);
    expect(g.detailed.has(v.id)).toBe(true);
  });
});

describe('聖都の一日', () => {
  test('時課の鐘が鳴ると、修道士は小礼拝堂から大聖堂へ入る', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    const cat = g.bOf(s).find((b) => b.type === 'cathedral')!;
    jumpTo(g, Holy.BELLS[1] - 0.06);
    teleport(g, cat.doorX, cat.doorY + 60);
    run(g, (0.06 + Holy.OFFICE * 0.8) * dayLen(g.cal, g.clock.day));
    const monks = g.rOf(s).filter((r) => r.role === 'monk');
    expect(monks.filter((r) => r.inside === cat.id).length).toBeGreaterThanOrEqual(monks.length - 1);
  });

  test('昼の祝福に、大司教が大聖堂から出て、騎士が二人付き従う', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    const cat = g.bOf(s).find((b) => b.type === 'cathedral')!;
    const ab = g.rOf(s).find((r) => r.role === 'archbishop')!;
    jumpTo(g, 0.49);
    teleport(g, cat.doorX, cat.doorY + 60);
    let out = false, escorted = 0;
    run(g, 0.1 * dayLen(g.cal, g.clock.day), { each: () => {
      if (ab.inside == null) out = true;
      escorted = Math.max(escorted, g.rOf(s).filter((r) => r.role === 'templar' && r.task?.kind === 'guard' && r.task.targetId === ab.id).length);
    } });
    expect(out).toBe(true);
    expect(escorted).toBe(2);
  });

  test('大工の手間が積もると、焼けた町家が一段ずつ建て直され、最後は住める空き家になる', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    // 焼け殻の町家を一軒用意する（焼けた家のない世界もある）。
    const shell = g.bOf(s).find((o) => o.type === 'townhouse' && o.unlit)!;
    shell.variant = (shell.variant % 8) + 16;
    s.mend = undefined;
    const b = Holy.mendTarget(g, s)!;
    expect(b).toBeDefined();
    const v0 = b.variant;
    Holy.addMend(g, s, Holy.MEND_WORK);
    expect(b.variant).toBe(v0 - 8);
    while (b.variant >= 8) Holy.addMend(g, s, Holy.MEND_WORK);
    expect(Holy.hasRoom(g, s)).toBe(true);
  });
});

describe('人の出入りと弔い', () => {
  test('聖都へ向かった流れ者は門前に身を寄せ、日を過ごすと空いた町家に住んで町の人になる', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    const v = g.settlements.find((o) => Holy.leans(g, o))!;
    const r = g.rOf(v).find((o) => o.age > 16)!;
    Travel.startTrip(g, r, 'wanderer', s, s.x, s.y);
    run(g, 400, { until: () => !r.trip });
    expect(r.sid).toBe(s.id);
    expect(r.role).toBe('newcomer');
    expect(r.homeId).toBeNull();
    // 空いた家を用意して、日を送る。
    while (!Holy.hasRoom(g, s)) Holy.addMend(g, s, Holy.MEND_WORK);
    for (let i = 0; i < 5 && r.role === 'newcomer'; i++) { const day = g.clock.day; run(g, 2000, { until: () => g.clock.day > day }); }
    expect(r.role).toBe('townsfolk');
    expect(g.building(r.homeId)?.type).toBe('townhouse');
    expect(g.building(r.homeId)?.unlit).toBe(false);
  });

  test('聖都の住民は亡骸を残さず、聖域の墓所に葬られる', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    const r = g.rOf(s).find((o) => o.role === 'townsfolk' && o.age > 20)!;
    const corpses = g.corpses.length;
    Residents.die(g, r, '病');
    expect(g.corpses.length).toBe(corpses);
    expect(r.rest).toBe('buried');
    expect(r.restSid).toBe(s.id);
  });

  test('聖都から開拓者も移り住む人も出ない', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    // 開拓と移り住みが起きやすい形にする（人が多く、蓄えが十分）。
    s.stock.food = 9999;
    s.nextPioneerDay = s.nextMigrantDay = 0;
    g.nextFoundDay = 0;
    for (let i = 0; i < 30; i++) Life.onDawn(g);
    expect(g.residents.some((r) => r.trip && r.trip.from === s.id)).toBe(false);
  });
});

describe('寄りかかる村と人の土地', () => {
  test('寄りかかる村の農夫が、余った実りを担いで聖都の市へ運び、聖都の倉に入る', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    const v = g.settlements.find((o) => Holy.leans(g, o))!;
    v.stock.food = 40;
    jumpTo(g, 0.1);
    teleport(g, (v.x + s.x) / 2, (v.y + s.y) / 2);
    const f = g.rOf(v).find((r) => r.job === 'farmer')!;
    f.task = null;
    // 町の人が市で食べてしまうので、倉に入った時を見張る。
    let food = s.stock.food, got = false;
    run(g, 200, { each: () => { if (s.stock.food > food) got = true; food = s.stock.food; }, until: () => got });
    expect(got).toBe(true);
    expect(v.stock.food).toBeLessThan(40);
    expect(v.marketDay).toBe(g.clock.day);
  });

  test('聖都のまわりに耕された畑があり、壁の内にはない。門へ向かう街道は踏み固められた道のまま門まで続く', () => {
    for (const seed of [1, 42]) {
      const g = newGame(seed), w = g.world, h = w.holy, wd = Holy.wardsOf(g);
      let tilled = 0, inside = 0;
      for (let y = h.y - HOLY_WALL - HOLY_LAND; y < h.y + HOLY_WALL + HOLY_LAND; y += 8)
        for (let x = h.x - HOLY_WALL - HOLY_LAND; x < h.x + HOLY_WALL + HOLY_LAND; x += 8) {
          if (w.groundAt(x, y) !== G_TILLED) continue;
          tilled++;
          if (wardAt(wd, x, y) >= 0) inside++;
        }
      expect(tilled).toBeGreaterThan(400);
      expect(inside).toBe(0);
      // 古い街道は、人の土地の中では途切れない道。
      for (const road of w.oldRoads) {
        const end = [road[0], road[road.length - 1]].find((e) => h.plan.gates.some((gt) => d(e, gt) < 80));
        if (!end) continue;
        const k = road.indexOf(end), step = k === 0 ? 1 : -1;
        let p = end, gaps = 0, total = 0;
        for (let i = k + step; i >= 0 && i < road.length; i += step) {
          const q = road[i];
          if (d(q, h) > HOLY_WALL + HOLY_LAND * 0.6) break;
          const n = Math.ceil(d(p, q) / 6);
          for (let j = 1; j <= n; j++) { total++; if (w.groundAt(p.x + (q.x - p.x) * j / n, p.y + (q.y - p.y) * j / n) !== G_ROAD) gaps++; }
          p = q;
        }
        if (total) expect(gaps / total).toBeLessThan(0.1);
      }
    }
  });
});

describe('レビューで見つかった食い違い', () => {
  test('眠っている人狼の住民は、聖都でも動かない', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    jumpTo(g, 0.3);
    toMarket(g);
    run(g, 20);
    const r = g.rOf(s).find((o) => Holy.live(g, o) && o.inside == null && o.age >= 15)!;
    r.slumberT = 30;
    const x = r.x, y = r.y;
    run(g, 5);
    expect(Math.hypot(r.x - x, r.y - y)).toBeLessThan(1);
    expect(r.state).toBe('sleep');
  });

  test('止めた区画に身を寄せた流れ者は、外に立ったまま止まらない', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    jumpTo(g, 0.3);
    teleport(g, g.home.x, g.home.y);
    const v = g.settlements.find((o) => Holy.leans(g, o))!;
    const r = g.rOf(v).find((o) => o.age > 16)!;
    Travel.join(g, r, s, 'test');
    expect(r.role).toBe('newcomer');
    expect(Holy.live(g, r)).toBe(false);
    expect(r.inside).not.toBeNull();
  });

  test('市の日に、運び手でない農夫が担いだ物は市へ送らない', () => {
    const g = newGame(12345);
    const v = g.settlements.find((o) => Holy.leans(g, o))!;
    v.stock.food = 40;
    const people = g.rOf(v).filter((o) => o.age >= 15);
    const x = people[0], y = people[1];
    expect(Holy.marketTask(g, x, v)).toBe(true);
    y.carrying = { res: 'food', amt: 5 };
    y.task = null;
    expect(Holy.marketTask(g, y, v)).toBe(false);
  });

  test('迎える余地は、門前で待つ人と道中の移り住む人を引いて数える', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    while (!Holy.hasRoom(g, s)) Holy.addMend(g, s, Holy.MEND_WORK);
    const taken = new Set(g.rOf(s).map((o) => o.homeId));
    const free = g.bOf(s).filter((b) => b.type === 'townhouse' && b.variant < 8 && !taken.has(b.id)).length;
    expect(free).toBeGreaterThan(0);
    const ppl = g.residents.filter((o) => o.alive && o.sid >= 0 && o.sid !== s.id && o.age > 15 && o.id !== g.heroRid && o.job !== 'knight').slice(0, free);
    expect(ppl.length).toBe(free);
    // 一人は道中、ほかは門前で待つ。
    Travel.startTrip(g, ppl[0], 'migrant', s, s.x, s.y);
    for (const o of ppl.slice(1)) Travel.join(g, o, s, 'test');
    expect(Holy.hasRoom(g, s)).toBe(false);
  });

  test('聖都に住む身内は、継ぐ人に選ばれない（主人公はまだ聖都に住まない）', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    const hero = g.residents.find((o) => o.id === g.heroRid)!;
    const kid = g.rOf(s).find((o) => o.age >= 16)!;
    hero.children.push(kid.id);
    kid.parents = [hero.id, null];
    expect(Review.successors(g, hero).some((c) => c.rid === kid.id)).toBe(false);
  });


  test('聖都を出てほかの集落に住んだ人は、聖都の役目を持ち越さず、その集落で動く', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    const r = g.rOf(s).find((o) => o.role === 'monk')!;
    Travel.startTrip(g, r, 'wanderer', g.home, g.home.x, g.home.y);
    Travel.join(g, r, g.home, 'test');
    expect(r.role).toBeUndefined();
    expect(r.look.garb).toBeUndefined();
    teleport(g, g.home.x, g.home.y);
    let worked = false; // 仕事は取っては置き直すことがあるので、終わりの一瞬でなく、その間に一度でも取ったかを見る
    run(g, 20, { each: () => { if (r.task) worked = true; } });
    expect(worked).toBe(true);
  });

  test('門前の流れ者は、家の区画（本門の内）の門で暮らす', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    const v = g.settlements.find((o) => Holy.leans(g, o))!;
    const r = g.rOf(v).find((o) => o.age > 16)!;
    Travel.join(g, r, s, 'test');
    const wd = Holy.wardsOf(g);
    // 夜に身を寄せる門の下も、昼に施しを待つ所も、その人の区画にある。
    const gate = g.building(r.inside ?? -1) ?? g.bOf(s).find((b) => b.type === 'citygate')!;
    const mainGate = g.world.holy.plan.gates[0];
    expect(Math.hypot(gate.x - mainGate.x, gate.y - mainGate.y)).toBeLessThan(40);
    const a = Math.atan2(mainGate.y - s.y, mainGate.x - s.x);
    expect(Holy.wardOf(g, r)).toBe(wardAt(wd, mainGate.x - Math.cos(a) * 60, mainGate.y - Math.sin(a) * 60));
  });

  test('住まいを得た流れ者の家族も、止めた区画なら家に入る', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    while (!Holy.hasRoom(g, s)) Holy.addMend(g, s, Holy.MEND_WORK);
    const v = g.settlements.find((o) => Holy.leans(g, o))!;
    const [a, b] = g.rOf(v).filter((o) => o.age > 16);
    a.spouseId = b.id; b.spouseId = a.id;
    Travel.join(g, a, s, 'test');
    Travel.join(g, b, s, 'test');
    // 門前に立たせておく（主人公がそばにいた形）。
    Residents.leave(g, a); Residents.leave(g, b);
    a.newDay = b.newDay = g.clock.day - 10;
    teleport(g, g.home.x, g.home.y);
    const day = g.clock.day;
    run(g, 2000, { until: () => g.clock.day > day });
    expect(a.role).toBe('townsfolk');
    expect(b.role).toBe('townsfolk');
    for (const o of [a, b]) expect(o.inside).not.toBeNull();
  });

  test('止めた区画の人狼の呪いを受けた住民は、獣にならない（夜明けに数字で決める）', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    toMarket(g);
    const r = g.rOf(s).find((o) => !Holy.live(g, o) && o.age >= 15)!;
    expect(g.detailed.has(s.id)).toBe(true);
    Werewolf.curse(g, r);
    r.curseDay = g.clock.day - 30;
    run(g, 2000, { until: () => g.night });
    run(g, 60);
    expect(r.beast).toBeUndefined();
  });

  test('市へ運んでいる農夫の村が数字に畳まれたら、農夫は荷を村へ戻して家に入る', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    const v = g.settlements.find((o) => Holy.leans(g, o))!;
    v.stock.food = 40;
    jumpTo(g, 0.1);
    teleport(g, (v.x + s.x) / 2, (v.y + s.y) / 2);
    const f = g.rOf(v).find((r) => r.task?.kind === 'market') ?? g.rOf(v).find((r) => r.job === 'farmer')!;
    if (f.task?.kind !== 'market') { f.task = null; v.marketDay = undefined; Holy.marketTask(g, f, v); }
    const food = v.stock.food;
    // 聖都の向こう側へ離れる（村は畳まれ、聖都は動いたまま）。
    const far = { x: s.x + (s.x - v.x) * 0.9, y: s.y + (s.y - v.y) * 0.9 };
    teleport(g, far.x, far.y);
    expect(g.detailed.has(v.id)).toBe(false);
    expect(f.carrying).toBeNull();
    expect(v.stock.food).toBe(food + 4);
    expect(f.inside).not.toBeNull();
  });

  test('市への道を諦めた農夫は、その日のうちに一度だけ向かい直す', () => {
    const g = newGame(12345);
    const v = g.settlements.find((o) => Holy.leans(g, o))!;
    v.stock.food = 40;
    const f = g.rOf(v).find((r) => r.job === 'farmer')!;
    expect(Holy.marketTask(g, f, v)).toBe(true);
    f.task = null; // 道を諦めた
    expect(Holy.marketTask(g, f, v)).toBe(true);
    f.task = null;
    expect(Holy.marketTask(g, f, v)).toBe(false);
  });

  test('欠けた役目は、夜明けに町の人から埋まる（大司教は司祭から、司祭は修道士から）', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    const count = (k: string) => g.rOf(s).filter((r) => r.role === k).length;
    const before = { monk: count('monk'), priest: count('priest'), carpenter: count('carpenter') };
    for (const r of g.rOf(s).filter((o) => o.role === 'monk' || o.role === 'archbishop' || o.role === 'carpenter')) Residents.die(g, r, '老衰');
    const day = g.clock.day;
    run(g, 2000, { until: () => g.clock.day > day });
    expect(count('archbishop')).toBe(1);
    // 修道士には連れ合いも幼い子もいない者だけが就くので、その日に就ける者の数まで埋まる。
    expect(count('monk')).toBeGreaterThan(0);
    expect(count('monk')).toBeLessThanOrEqual(before.monk);
    expect(count('priest')).toBe(before.priest);
    expect(count('carpenter')).toBe(before.carpenter);
    const monk = g.rOf(s).find((r) => r.role === 'monk')!;
    expect(g.building(monk.homeId)?.type).toBe('oratory');
    expect(monk.look.garb).toBe('monk');
  });

  test('門前で待つ流れ者が多すぎる時、聖都はそれ以上迎えない', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    const others = g.residents.filter((o) => o.alive && o.sid >= 0 && o.sid !== s.id && o.age > 15 && o.id !== g.heroRid && o.job !== 'knight');
    for (const o of others.slice(0, Holy.NEWCOMER_CAP)) Travel.join(g, o, s, 'test');
    const r = others[Holy.NEWCOMER_CAP];
    Travel.startTrip(g, r, 'wanderer', s, s.x, s.y);
    run(g, 600, { until: () => !r.trip || r.trip.to !== s.id });
    expect(r.sid === s.id && !r.trip).toBe(false);
  });

  test('大工は、破れ目に近い焼けた町家から建て直す', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!, br = g.world.holy.plan.breach;
    const houses = g.bOf(s).filter((o) => o.type === 'townhouse' && o.unlit).sort((a, b) => Math.hypot(a.x - br.x, a.y - br.y) - Math.hypot(b.x - br.x, b.y - br.y));
    const near = houses[0], far = houses[houses.length - 1];
    for (const b of g.bOf(s)) if (b.type === 'townhouse' && b.variant >= 8) b.variant %= 8;
    near.variant = (near.variant % 8) + 16;
    far.variant = (far.variant % 8) + 16;
    s.mend = undefined;
    expect(Holy.mendTarget(g, s)).toBe(near);
  });

  test('聖都の住民は、そばに敵が来れば家に逃げ込む', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    jumpTo(g, 0.3);
    toMarket(g);
    run(g, 20);
    const r = g.rOf(s).find((o) => Holy.live(g, o) && o.inside == null && o.age >= 15)!;
    Undead.spawn(g, 'zombie', r.x + 30, r.y, -1);
    run(g, 20, { until: () => r.inside != null });
    expect(r.inside).not.toBeNull();
  });

  test('聖都の町の人も、夜明けに夫婦になる', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    const single = g.rOf(s).filter((o) => o.role === 'townsfolk' && o.spouseId == null && o.age >= 17 && o.age <= 36);
    const m = single.find((o) => o.sex === 'm'), f = single.find((o) => o.sex === 'f');
    expect(m && f).toBeTruthy();
    for (const o of g.rOf(s)) if (o !== m && o !== f && o.spouseId == null) o.vow = true; // ほかの独り身は数えない
    f!.age = m!.age;
    // 夜明けごとに乱数で決まるので、聖都の夜明けを何度も回す。
    for (let d = 0; d < 400 && m!.spouseId == null; d++) Holy.onDawn(g);
    expect(m!.spouseId).toBe(f!.id);
  });

  test('門前がいっぱいなら、移り住む人も迎えない', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    const others = g.residents.filter((o) => o.alive && o.sid >= 0 && o.sid !== s.id && o.age > 15 && o.id !== g.heroRid && o.job !== 'knight');
    for (const o of others.slice(0, Holy.NEWCOMER_CAP)) Travel.join(g, o, s, 'test');
    const r = others[Holy.NEWCOMER_CAP];
    Travel.startTrip(g, r, 'migrant', s, s.x, s.y);
    run(g, 600, { until: () => !r.trip || r.trip.to !== s.id });
    expect(r.sid === s.id && !r.trip).toBe(false);
  });

  test('修道士・司祭・大司教・聖騎士は誓いを立てた独り身で、夫婦にならない', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    const vowed = g.rOf(s).filter((o) => ['archbishop', 'priest', 'monk', 'templar'].includes(o.role!));
    expect(vowed.length).toBeGreaterThan(0);
    for (const o of vowed) { expect(o.vow).toBe(true); expect(o.spouseId).toBeNull(); }
    for (let d = 0; d < 400; d++) Holy.onDawn(g);
    for (const o of g.rOf(s).filter((x) => ['archbishop', 'priest', 'monk', 'templar'].includes(x.role!))) expect(o.spouseId).toBeNull();
    // 衛兵は誓いを立てない。
    for (const o of g.rOf(s).filter((x) => x.role === 'guard')) expect(o.vow).toBeFalsy();
  });

  test('欠けた修道士には、連れ合いのいる町の人は就かない', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    for (const r of g.rOf(s).filter((o) => o.role === 'monk')) Residents.die(g, r, '老衰');
    Holy.onDawn(g);
    const monks = g.rOf(s).filter((o) => o.role === 'monk');
    expect(monks.length).toBeGreaterThan(0);
    for (const m of monks) expect(m.spouseId == null || !g.resident(m.spouseId)?.alive).toBe(true);
  });

  test('聖都を出た聖騎士は、誓いを解いて村で暮らす', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    const r = g.rOf(s).find((o) => o.role === 'templar')!;
    Travel.startTrip(g, r, 'wanderer', g.home, g.home.x, g.home.y);
    Travel.join(g, r, g.home, 'test');
    expect(r.vow).toBeUndefined();
  });

  test('聖都で夫婦になった二人は、一つの町家に住む', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    const single = g.rOf(s).filter((o) => o.role === 'townsfolk' && o.spouseId == null && o.age >= 17 && o.age <= 36);
    const m = single.find((o) => o.sex === 'm')!, f = single.find((o) => o.sex === 'f' && o.homeId !== m.homeId)!;
    for (const o of g.rOf(s)) if (o !== m && o !== f && o.spouseId == null) o.vow = true;
    f.age = m.age;
    for (let d = 0; d < 400 && m.spouseId == null; d++) Holy.onDawn(g);
    expect(m.spouseId).toBe(f.id);
    expect(m.homeId).toBe(f.homeId);
  });

  test('時が流れる間に自分の集落が落ちても、主人公は聖都に身を寄せない（まだ迎えない。§13）', () => {
    const g = newGame(12345), s = Holy.holyOf(g)!;
    const hero = g.residents.find((o) => o.id === g.heroRid)!;
    for (const o of g.rOf(g.home)) if (o.id !== hero.id) Residents.die(g, o, '病');
    for (const o of g.settlements) if (!o.holy && o !== g.home) o.fallen = true;
    Flow.run(g, 1);
    expect(hero.sid).not.toBe(s.id);
  });
});

