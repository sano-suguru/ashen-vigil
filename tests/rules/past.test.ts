// これまでの早送りで見せる昔の集落の姿（設計書 §33 の 31・C3b の続き）と、景色の時刻・人影。
// 世界が始まってから建った物は建った日から、一日目からある物は真ん中の古い物から外へ建ったことにして見せる（ユーザーと決めた）。
import { describe, expect, test } from 'vitest';
import * as Past from '../../src/game/past';
import * as Memory from '../../src/game/memorylapse';
import * as Residents from '../../src/game/residents';
import * as Hero from '../../src/game/hero';
import * as Funeral from '../../src/game/funeral';
import * as Keepsakes from '../../src/game/keepsakes';
import { tally } from '../../src/game/tally';
import { isWall } from '../../src/game/buildings';
import { AGE_DAYS, darkness, dayLen, nightLen } from '../../src/game/time';
import { passersby } from '../../src/render/passersby';
import { lightSources, nextLightFrame } from '../../src/game/light';
import { newGame, addAdults } from '../helpers/game';

const YEAR = AGE_DAYS;

describe('昔の集落の姿（これまでの早送り）', () => {
  test('建ち上がった日を覚える（二度目の完成で上書きしない）', () => {
    const g = newGame();
    const b = g.addBuilding(g.home, 'house', g.home.x + 300, g.home.y + 300, 0, false);
    b.progress = 1;
    g.clock.day = 7;
    Residents.completed(g, b, null);
    expect(b.builtDay).toBe(7);
    g.clock.day = 9;
    Residents.completed(g, b, null);
    expect(b.builtDay).toBe(7);
    g.removeBuilding(b);
  });

  test('いまの日は、いまの建物すべて。昔ほど少なく、聖堂はいつもある。柵と石壁はほかのどの建物より後に建った', () => {
    const g = newGame();
    const plan = Past.pastPlan(g);
    const now = g.clock.day;
    const done = g.buildings.filter((b) => b.progress >= 1);
    expect(Past.buildingsAt(g, plan, now).length).toBe(g.buildings.length);
    let prev: Set<number> | null = null;
    for (let y = Past.PAST_YEARS + 2; y >= 0; y -= 2) {
      const ids = new Set(Past.buildingsAt(g, plan, now - y * YEAR).map((b) => b.id));
      if (prev) for (const id of prev) expect(ids.has(id)).toBe(true); // 一度建った物は、後の年にも残る
      prev = ids;
    }
    const long = Past.buildingsAt(g, plan, now - Past.PAST_YEARS * YEAR - YEAR);
    expect(long.filter((b) => b.sid === g.home.id).map((b) => b.type)).toEqual(['chapel']);
    const half = Past.buildingsAt(g, plan, now - (Past.PAST_YEARS / 2) * YEAR);
    expect(half.length).toBeLessThan(done.length);
    // 柵や石壁より後に建った家・櫓・篝火はない。
    const at = (id: number) => plan.get(id)!;
    const home = g.bOf(g.home);
    const firstWall = Math.min(...home.filter((b) => isWall(b.type)).map((b) => at(b.id)));
    const lastOther = Math.max(...home.filter((b) => !isWall(b.type) && b.builtDay == null).map((b) => at(b.id)));
    if (Number.isFinite(firstWall)) expect(firstWall).toBeGreaterThan(lastOther);
  });

  test('世界が始まってから建った物は建った日から。開かれた集落は開かれる前には何もない。建てている途中の物は昔の景色に出ない', () => {
    const g = newGame();
    g.clock.day = 3 * YEAR;
    const b = g.addBuilding(g.home, 'storehouse', g.home.x + 320, g.home.y - 280, 0, true);
    b.builtDay = 2 * YEAR;
    const draft = g.addBuilding(g.home, 'house', g.home.x - 320, g.home.y - 280, 0, false);
    const other = g.settlements.find((s) => s !== g.home)!;
    other.foundedDay = YEAR;
    const plan = Past.pastPlan(g);
    const ids = (day: number) => new Set(Past.buildingsAt(g, plan, day).map((o) => o.id));
    expect(ids(2 * YEAR - 1).has(b.id)).toBe(false);
    expect(ids(2 * YEAR).has(b.id)).toBe(true);
    expect(ids(3 * YEAR - 1).has(draft.id)).toBe(false);
    expect(g.bOf(other).some((o) => ids(YEAR - 1).has(o.id))).toBe(false);
    expect(g.bOf(other).filter((o) => o.progress >= 1).every((o) => ids(YEAR).has(o.id))).toBe(true);
  });

  test('墓地は、その年までに葬られた人の数で描く（元の建物は変えない）', () => {
    const g = newGame();
    g.clock.day = 2 * YEAR;
    const plot = g.addBuilding(g.home, 'graveplot', g.home.x + 260, g.home.y + 260, 0, true);
    const [a, c] = addAdults(g, g.home, 2);
    a.alive = false; a.deathDay = YEAR;
    c.alive = false; c.deathDay = YEAR + 10;
    plot.graves = [a.id, c.id, -1];
    const plan = Past.pastPlan(g);
    const at = (day: number) => Past.buildingsAt(g, plan, day).find((o) => o.id === plot.id)?.graves?.length;
    expect(at(YEAR + 5)).toBe(1);
    expect(at(YEAR + 10)).toBe(2); // 葬った日の分からない騎士の墓は、昔の景色に出さない
    expect(at(g.clock.day)).toBe(3);
    expect(plot.graves.length).toBe(3);
  });

  test('途中から出来上がった姿で置かれる墓地も、置かれた日を覚える（世界の始まりの物は覚えない）', () => {
    const g = newGame();
    const plot = g.bOf(g.home).find((b) => b.type === 'graveplot');
    if (plot) { expect(plot.builtDay).toBeUndefined(); g.removeBuilding(plot); }
    g.clock.day = 40;
    Funeral.ensureGraveplot(g, g.home);
    const again = g.bOf(g.home).find((b) => b.type === 'graveplot');
    expect(again?.builtDay).toBe(40);
    if (again) g.removeBuilding(again);
  });

  test('昔の景色では、壊れも傷みもない姿で描き、灰の碑の名はその年までの人だけ（元の建物は変えない）', () => {
    const g = newGame();
    g.clock.day = 2 * YEAR;
    const house = g.bOf(g.home).find((b) => b.type === 'house')!;
    const st = g.addBuilding(g.home, 'ashstele', g.home.x - 260, g.home.y + 260, 0, true);
    st.builtDay = YEAR;
    const [a, c] = addAdults(g, g.home, 2);
    a.alive = false; a.deathDay = YEAR;
    c.alive = false; c.deathDay = YEAR + 10;
    st.names = [a.id, c.id];
    house.broken = true; house.hp = 1; house.emptyDays = 30;
    const plan = Past.pastPlan(g);
    const past = Past.buildingsAt(g, plan, YEAR + 5);
    const h = past.find((o) => o.id === house.id)!;
    expect([h.broken, h.hp, h.emptyDays]).toEqual([false, house.maxHp, 0]);
    expect(past.find((o) => o.id === st.id)!.names).toEqual([a.id]);
    expect([house.broken, house.hp, st.names.length]).toEqual([true, 1, 2]);
    expect(Past.buildingsAt(g, plan, g.clock.day).find((o) => o.id === house.id)!.broken).toBe(true);
    g.removeBuilding(st);
  });

  test('取り払われた建物は、取り払われる前の年に描く。落ちた後の年の集落は壊れたまま。いまの増築の足場は昔に出さない', () => {
    const g = newGame();
    g.clock.day = 3 * YEAR;
    const wall = g.bOf(g.home).find((b) => b.type === 'farm')!; // 片づけた畑
    const house = g.bOf(g.home).find((b) => b.type === 'house')!;
    g.clock.day = 2 * YEAR;
    g.removeBuilding(wall);
    g.clock.day = 3 * YEAR;
    expect(g.gone.some((b) => b.id === wall.id && b.goneDay === 2 * YEAR)).toBe(true);
    house.upgrade = { to: 2, progress: 0.2, supplied: true };
    const plan = Past.pastPlan(g);
    const ids = (day: number) => new Set(Past.buildingsAt(g, plan, day).map((o) => o.id));
    expect(ids(2 * YEAR - 1).has(wall.id)).toBe(true);
    expect(ids(2 * YEAR).has(wall.id)).toBe(false);
    expect(Past.buildingsAt(g, plan, YEAR).find((o) => o.id === house.id)!.upgrade).toBeUndefined();
    house.upgrade = undefined;
    // 落ちた集落：落ちる前は壊れのない姿、落ちた後は壊れたまま。
    const other = g.settlements.find((s) => s !== g.home)!;
    const ob = g.bOf(other).find((b) => b.type === 'house')!;
    other.fallen = true; other.fallenDay = 2 * YEAR; ob.broken = true;
    const plan2 = Past.pastPlan(g);
    expect(Past.buildingsAt(g, plan2, YEAR).find((o) => o.id === ob.id)!.broken).toBe(false);
    expect(Past.buildingsAt(g, plan2, 2 * YEAR + 1).find((o) => o.id === ob.id)!.broken).toBe(true);
  });

  test('取り払った建物の写しは数に上限があり、古い物から捨てる（保存を膨らませない）', () => {
    const g = newGame();
    g.clock.day = 3 * YEAR;
    const farm = g.bOf(g.home).find((b) => b.type === 'farm')!;
    g.gone = Array.from({ length: 400 }, (_, i) => ({ ...farm, id: 100000 + i, goneDay: 2 * YEAR + i * 0.01 }));
    g.removeBuilding(farm);
    expect(g.gone.length).toBe(400);
    expect(g.gone[g.gone.length - 1].id).toBe(farm.id);
    expect(g.gone.some((b) => b.id === 100000)).toBe(false);
  });

  test('聖堂の灯と祈りの帯、鍛冶場の段、壁の継ぎはぎは、増えた日を覚えて、その年までの分だけ描く', () => {
    const g = newGame();
    const s = g.home;
    s.tally.cleansed = 0; // 灯が上限に届いていない所から
    const lamps0 = Keepsakes.lampCount(s), ribbons0 = Keepsakes.ribbonLevel(s);
    g.clock.day = 2 * YEAR;
    tally(s, 'cleansed');
    Keepsakes.lampLit(g, s);
    s.duskBellDay = g.clock.day - 1;
    // 帯が一段増えるところまで、鐘で越えた夜を進める。
    const before = Keepsakes.ribbonLevel(s);
    while (Keepsakes.ribbonLevel(s) === before && before < 3) { s.duskBellDay = g.clock.day - 1; Keepsakes.bellNight(g, s); }
    s.bellNights--;
    s.ribbonDays?.pop();
    Keepsakes.bellNight(g, s);
    expect(Keepsakes.lampCount(s)).toBe(lamps0 + 1);
    expect(Keepsakes.lampCount(s, 2 * YEAR - 1)).toBe(lamps0);
    expect(Keepsakes.ribbonLevel(s, 2 * YEAR - 1)).toBe(Keepsakes.ribbonLevel(s) - 1);
    expect(Keepsakes.chapelLook(s, 2 * YEAR)).toBe(Keepsakes.chapelLook(s));
    expect(ribbons0).toBeLessThanOrEqual(Keepsakes.ribbonLevel(s));
    // 鍛冶場の段と継ぎはぎ。
    g.clock.day = 3 * YEAR;
    const sm = g.addBuilding(s, 'smithy', s.x + 300, s.y - 300, 0, true);
    sm.builtDay = YEAR; sm.tier = 3; sm.tierDays = [2 * YEAR, 2 * YEAR + 10];
    const wall = g.addBuilding(s, 'palisade', s.x - 300, s.y - 300, 0, true);
    wall.builtDay = YEAR;
    g.clock.day = 2 * YEAR + 5;
    Keepsakes.patched(g, wall);
    g.clock.day = 3 * YEAR;
    const plan = Past.pastPlan(g);
    const at = (day: number, id: number) => Past.buildingsAt(g, plan, day).find((o) => o.id === id)!;
    expect([at(YEAR + 1, sm.id).tier, at(2 * YEAR, sm.id).tier, at(2 * YEAR + 10, sm.id).tier]).toEqual([1, 2, 3]);
    expect([at(2 * YEAR, wall.id).patched, at(2 * YEAR + 5, wall.id).patched]).toEqual([false, true]);
    expect(sm.tier).toBe(3);
    g.removeBuilding(sm); g.removeBuilding(wall);
  });

  test('描く間だけ建物の一覧を差し替え、戻せる', () => {
    const g = newGame();
    const all = g.buildings;
    const few = all.slice(0, 3);
    const old = g.swapBuildings(few);
    expect(g.bOf(g.home).every((b) => few.includes(b))).toBe(true);
    g.swapBuildings(old);
    expect(g.buildings).toBe(all);
    expect(g.bOf(g.home).length).toBe(all.filter((b) => b.sid === g.home.id).length);
  });
});

describe('景色の時刻（これまでの早送りの昼と夜）', () => {
  test('一年に何度か昼と夜が巡り、昼が長く、時刻は一日の中に収まる', () => {
    const g = newGame();
    const r = Hero.heroOf(g)!;
    const m = Memory.start(g, r)!;
    const day = g.clock.day;
    const dl = dayLen(g.cal, day), nl = nightLen(g.cal, day);
    let bright = 0, dark = 0;
    const N = 400;
    for (let i = 0; i < N; i++) {
      m.age = 3 + i / N;
      const t = Memory.clockT(g, m, day);
      expect(t).toBeGreaterThanOrEqual(0);
      expect(t).toBeLessThan(dl + nl);
      const d = darkness(g.cal, { day, t });
      if (d === 0) bright++;
      if (d > 0.7) dark++;
    }
    expect(bright).toBeGreaterThan(N * 0.45);
    expect(dark).toBeGreaterThan(0);
    expect(dark).toBeLessThan(N * 0.3);
  });
});

describe('これまでの早送りの家の灯り', () => {
  test('景色を描いている間は、いまの住民に関わらず、その年に建っていた家すべてに灯す', () => {
    const g = newGame();
    const houses = g.buildings.filter((b) => b.type === 'house' && b.progress >= 1 && !b.broken);
    const near = houses.filter((b) => Math.abs(b.x - g.body.x) < 1300 && Math.abs(b.y - g.body.y) < 1000);
    const count = () => { nextLightFrame(g); return lightSources(g).filter((l) => near.some((b) => l.x === b.doorX && l.y === b.doorY - 8)).length; };
    g.lights.scenery = { day: g.clock.day - 1, x: g.body.x, y: g.body.y };
    try { expect(count()).toBe(near.length); } finally { g.lights.scenery = null; }
    expect(near.length).toBeGreaterThan(0);
  });
});

describe('早送りの景色の人影', () => {
  test('人が多いほど多く、夜は少ない。家がなければ出ない', () => {
    const g = newGame();
    const s = g.home;
    const bs = g.bOf(s);
    const count = (people: number, dk: number) => {
      let n = 0;
      for (let t = 0; t < 60; t += 0.5) n += passersby(s, bs, people, t, dk, 1).length;
      return n;
    };
    // 人の数は家の数でも抑える（一つの家に三人ほど）ので、少ない人数で比べる。
    expect(count(3, 0)).toBeGreaterThan(count(1, 0));
    expect(count(12, 0.9)).toBeLessThan(count(12, 0));
    expect(passersby(s, bs.filter((b) => b.type !== 'house'), 12, 3, 0, 1)).toEqual([]);
    // 遠くに建物が一つ増えても、ほとんどの人影は同じ所を歩き続ける（一斉に飛ばない）。
    const extra = { ...bs.find((b) => b.type === 'house')!, id: 99999, x: s.x + 2000, doorX: s.x + 2000 };
    let all = 0, same = 0;
    for (let t = 0; t < 30; t += 0.5) {
      const a = passersby(s, bs, 12, t, 0, 1), b = passersby(s, [...bs, extra], 12, t, 0, 1);
      all += a.length;
      same += a.filter((p) => b.some((q) => q.look === p.look && Math.abs(q.x - p.x) < 0.01 && Math.abs(q.y - p.y) < 0.01)).length;
    }
    expect(all).toBeGreaterThan(0);
    expect(same).toBeGreaterThanOrEqual(all * 0.6);
  });
});
