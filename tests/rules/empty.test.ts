// 誰もいない世界（設計書 §30）：世界は終わらない。流れ者が地図の外から来て廃村に身を寄せ、そろえば住み直す。
// 主人公が死んで続けられる人がいなければ、遠くから流れ着いた誰かとして続ける。
import { describe, expect, test, vi } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Resident, Settlement } from '../../src/game/types';
import * as Travel from '../../src/game/travel';
import * as Review from '../../src/game/review';
import * as Hero from '../../src/game/hero';
import * as Flow from '../../src/game/flow';
import * as Miasma from '../../src/game/miasma';
import * as Records from '../../src/game/records';
import * as Residents from '../../src/game/residents';
import { RING_R, WORLD_W, WORLD_H } from '../../src/game/constants';
import { newGame, reload, run, jumpToDawn, jumpToDusk, emptyWorld, place, knockDown } from '../helpers/game';

/** 廃村に、待っている流れ者を n 人置く（旅を飛ばして、着いた所から）。 */
function campAt(g: Game, s: Settlement, n: number): Resident[] {
  const out: Resident[] = [];
  for (let i = 0; i < n; i++) {
    const r = Travel.spawnToRuin(g)!;
    const t = r.trip!;
    t.ruin = s.id;
    t.tx = s.x;
    t.ty = s.y;
    t.camp = true;
    r.x = s.x + i * 12;
    r.y = s.y + 20;
    r.age = 30;
    r.path = [];
    out.push(r);
  }
  return out;
}

/** 廃村の跡の場所。 */
const siteOf = (g: Game, s: Settlement) => g.world.sites[s.ruinSiteId!];

/** 夜明けに流れ者が来ないようにする（ほかの確かめに混ざらないように）。 */
const noDrifters = (g: Game) => { g.world.mods.wandererMul = 0; };

describe('世界は終わらない（§30）', () => {
  test('誰も生きていなくても、日は進み、保存と読み込みもできる', () => {
    const g = newGame();
    emptyWorld(g);
    noDrifters(g);
    expect(g.residents.some((r) => r.alive)).toBe(false);
    const day = g.emptySince!;
    expect(day).toBe(g.clock.day);
    jumpToDawn(g);
    jumpToDawn(g);
    expect(g.clock.day).toBe(day + 2);
    const h = reload(g);
    expect(h.emptySince).toBe(day);
  });

  test('廃村の流れ者は、保存して読み込んでも廃村に向かったまま・待ったまま', () => {
    const g = newGame();
    emptyWorld(g);
    const s = Travel.ruinsOf(g)[0];
    const [r] = campAt(g, s, 1);
    const h = reload(g);
    const o = h.resident(r.id)!;
    expect(o.trip?.ruin).toBe(s.id);
    expect(o.trip?.camp).toBe(true);
  });
});

describe('誰もいない世界の流れ者（§30）', () => {
  test('生き残りの集落がなければ、夜明けに地図の外から流れ者が来て、廃村へ向かう', () => {
    const g = newGame();
    emptyWorld(g);
    g.world.mods.wandererMul = 100;
    jumpToDawn(g);
    const w = g.residents.filter((r) => r.alive && r.trip?.ruin != null);
    expect(w.length).toBe(1);
    const r = w[0];
    const s = g.settlement(r.trip!.ruin)!;
    expect(s.fallen).toBe(true);
    // 廃村より地図の端に近い所から来る。
    const edge = (x: number, y: number) => Math.min(x, y, WORLD_W - x, WORLD_H - y);
    expect(edge(r.x, r.y)).toBeLessThan(edge(s.x, s.y));
    // 着いたら、そこで待つ。
    run(g, 200, { until: () => !!r.trip?.camp || !r.alive });
    expect(r.trip?.camp).toBe(true);
    expect(Math.hypot(r.x - s.x, r.y - s.y)).toBeLessThan(RING_R);
  });

  test('来るのは 3 割の見込み（世界の性格を掛ける）で、廃村の流れ者は 4 人まで', () => {
    const g = newGame();
    emptyWorld(g);
    const spy = vi.spyOn(g.rng, 'chance');
    g.world.mods.wandererMul = 1;
    jumpToDawn(g);
    expect(spy.mock.calls.some(([p]) => p === Travel.EMPTY_WANDERER_CHANCE)).toBe(true);
    spy.mockRestore();
    g.world.mods.wandererMul = 100;
    // 最初の夜明けで来た流れ者は帰しておき、住み直さないよう、廃村をばらばらにして 4 人置く。
    for (const r of g.residents) if (r.alive && r.trip?.ruin != null) Residents.die(g, r, '確かめのため');
    const ruins = Travel.ruinsOf(g);
    for (let i = 0; i < Travel.RUIN_WANDERERS_MAX; i++) campAt(g, ruins[i % ruins.length], 1).forEach((r) => { r.age = 10; });
    for (let d = 0; d < 3; d++) jumpToDawn(g);
    expect(g.residents.filter((r) => r.alive && r.trip?.ruin != null).length).toBeLessThanOrEqual(Travel.RUIN_WANDERERS_MAX);
  });

  test('誰かがいる廃村へ向かう。誰もいなければ、穢れの一番薄い廃村へ', () => {
    const g = newGame();
    emptyWorld(g);
    const ruins = Travel.ruinsOf(g);
    expect(ruins.length).toBeGreaterThan(1);
    const [a, b] = ruins;
    for (const s of ruins) g.siteState[s.ruinSiteId!].miasma = 60;
    g.siteState[b.ruinSiteId!].miasma = 30;
    expect(Travel.pickRuin(g, a.x, a.y)?.id).toBe(b.id);
    campAt(g, a, 1);
    expect(Travel.pickRuin(g, b.x, b.y)?.id).toBe(a.id);
  });

  test('廃村で待つ流れ者は、夜ごとに 1 割（祭壇が立っていれば 2 割）の見込みで死ぬ', () => {
    const g = newGame();
    emptyWorld(g);
    noDrifters(g);
    const [s] = Travel.ruinsOf(g);
    const site = siteOf(g, s);
    const [r] = campAt(g, s, 1);
    const seen: number[] = [];
    const spy = vi.spyOn(g.rng, 'chance').mockImplementation((p: number) => { seen.push(p); return p === Travel.CAMP_DEATH_ALTAR || p === Travel.CAMP_DEATH; });
    const altar = Miasma.altarUp(g, site);
    jumpToDusk(g);
    spy.mockRestore();
    expect(seen).toContain(altar ? Travel.CAMP_DEATH_ALTAR : Travel.CAMP_DEATH);
    expect(r.alive).toBe(false);
    expect(r.deathCause).toContain('夜を越せなかった');
  });
});

describe('廃村に住み直す（§30）', () => {
  test('同じ廃村に 15 歳以上が 3 人そろった夜明けに、浄化していなくても住み直す', () => {
    const g = newGame();
    emptyWorld(g);
    noDrifters(g);
    const [s] = Travel.ruinsOf(g);
    const site = siteOf(g, s);
    g.siteState[site.id].miasma = 80;
    const group = campAt(g, s, 3);
    jumpToDawn(g);
    const n = g.settlements.find((o) => !o.fallen);
    expect(n).toBeDefined();
    expect(n!.name).toBe(s.name);
    expect(Math.hypot(n!.x - s.x, n!.y - s.y)).toBeLessThan(1);
    for (const r of group) { expect(r.sid).toBe(n!.id); expect(r.trip).toBeNull(); }
    // 祭壇は残ったまま。蓄えは開拓より少ない。
    expect(site.purified).toBeFalsy();
    expect(Miasma.altarUp(g, site)).toBe(true);
    expect(n!.stock.food).toBe(18);
    expect(n!.stock.wood).toBe(20);
    expect(g.emptySince).toBeNull();
    expect(g.chronicle.some((e) => e.text.includes('ぶりの灯'))).toBe(true);
  });

  test('2 人だけ・子どもを入れて 3 人では住み直さない', () => {
    const g = newGame();
    emptyWorld(g);
    noDrifters(g);
    const [s] = Travel.ruinsOf(g);
    const group = campAt(g, s, 3);
    group[2].age = 12;
    vi.spyOn(g.rng, 'chance').mockReturnValue(false);
    jumpToDawn(g);
    expect(g.settlements.every((o) => o.fallen)).toBe(true);
  });

  test('家のない主人公が廃村の中にいれば、3 人のうちに数え、住み直した集落が自分の集落になる', () => {
    const g = newGame();
    emptyWorld(g, true);
    noDrifters(g);
    const hero = Hero.heroOf(g)!;
    expect(hero.alive).toBe(true);
    expect(Hero.housed(g)).toBe(false);
    const [s] = Travel.ruinsOf(g);
    campAt(g, s, 2);
    place(g, s.x, s.y + 30);
    jumpToDawn(g);
    const n = g.settlements.find((o) => !o.fallen)!;
    expect(n).toBeDefined();
    expect(hero.sid).toBe(n.id);
    expect(g.homeSid).toBe(n.id);
    expect(Hero.housed(g)).toBe(true);
    expect(g.banner?.text).toContain('住み直した');
  });

  test('主人公が廃村の外にいれば、2 人のままで住み直さない', () => {
    const g = newGame();
    emptyWorld(g, true);
    noDrifters(g);
    const [s] = Travel.ruinsOf(g);
    campAt(g, s, 2);
    place(g, s.x + RING_R * 3, s.y);
    jumpToDawn(g);
    expect(g.settlements.every((o) => o.fallen)).toBe(true);
  });

  test('生き残りの集落ができたら、ほかの廃村で待っていた流れ者はそちらへ向かう', () => {
    const g = newGame();
    emptyWorld(g);
    noDrifters(g);
    const ruins = Travel.ruinsOf(g);
    const [a, b] = ruins;
    campAt(g, a, 3);
    const [lone] = campAt(g, b, 1);
    jumpToDawn(g);
    const n = g.settlements.find((o) => !o.fallen)!;
    expect(n).toBeDefined();
    jumpToDawn(g);
    expect(lone.alive).toBe(true);
    expect(lone.trip?.ruin).toBeUndefined();
    expect(lone.trip?.to).toBe(n.id);
  });

  test('前の世界の人は、生き残りの集落がなければ廃村へ向かう流れ者として来る', () => {
    const g = newGame();
    const src = newGame(777);
    const rec = Records.makeRecord(src, src.residents.find((r) => r.alive && r.age >= 20)!);
    emptyWorld(g);
    noDrifters(g);
    const r = Travel.spawnLegacy(g, rec)!;
    expect(r).toBeTruthy();
    expect(r.trip?.ruin).toBeDefined();
    expect(r.legacy).toBeDefined();
  });
});

describe('遠くから流れ着いた誰か（§30）', () => {
  test('続けられる人がいなければ、一覧はそれだけ。選ぶと、朝に廃村の手前に立つ大人の流れ者として始まる', () => {
    const g = newGame();
    const dead = Hero.heroOf(g)!;
    emptyWorld(g);
    noDrifters(g);
    jumpToDusk(g);
    expect(dead.alive).toBe(false);
    const succ = Review.successors(g, dead);
    expect(succ.map((c) => c.kind)).toEqual(['drifter']);
    const day = g.clock.day;
    const o = Review.continueAsDrifter(g, dead);
    expect(Hero.heroOf(g)).toBe(o);
    expect(g.lifeOver).toBeNull();
    expect(g.body.dead).toBe(false);
    // 夕暮れの後だったので、次の朝まで時が過ぎた。
    expect(g.clock.day).toBe(day + 1);
    expect(g.night).toBe(false);
    expect(o.age).toBeGreaterThanOrEqual(18);
    expect(o.age).toBeLessThanOrEqual(40);
    expect(o.sid).toBe(-1);
    expect(o.trip).toBeFalsy();
    expect(Hero.housed(g)).toBe(false);
    // 廃村の近く（地図の端の側）に立っている。
    const near = Travel.ruinsOf(g).some((s) => Math.hypot(s.x - g.body.x, s.y - g.body.y) < 600);
    expect(near).toBe(true);
    expect(g.body.carrying.food).toBe(Review.DRIFTER_FOOD);
    // 他人なので、形見は受け継がない。家がないので、時は流せない。
    expect(g.body.relics).toEqual([]);
    expect(Flow.blocker(g)).toBe('帰る家がない。');
    expect(g.life.lives).toContain(o.id);
    expect(o.record.some((n) => n.text.includes('流れ着いた'))).toBe(true);
  });

  test('生き残りの集落があれば、流れ着いた誰かは一覧に出ない', () => {
    const g = newGame();
    const dead = Hero.heroOf(g)!;
    knockDown(g);
    expect(dead.alive).toBe(false);
    const cands = Review.successors(g, dead);
    expect(cands.some((c) => c.kind === 'newborn')).toBe(true);
    expect(cands.some((c) => c.kind === 'drifter')).toBe(false);
  });

  test('家のない主人公が生き残りの集落の柵の中に入ると、その集落の住民になる', () => {
    const g = newGame();
    const hero = Hero.heroOf(g)!;
    const other = g.settlements.find((s) => !s.fallen && s.id !== hero.sid)!;
    hero.sid = -1;
    hero.homeId = null;
    g.residentsChanged();
    place(g, other.x, other.y + 20);
    run(g, 1);
    expect(hero.sid).toBe(other.id);
    expect(g.homeSid).toBe(other.id);
    expect(Hero.housed(g)).toBe(true);
  });
});
