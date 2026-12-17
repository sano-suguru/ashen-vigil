// 集落の段階と名前と記録（設計書 §32 の 2）：性格ごとの段階の名前、段階は表示にせず文で伝える、
// 開いた人の名・近くの滅んだ町の名、頂を決める記録。
import { describe, expect, test } from 'vitest';
import type { Rng } from '../../src/core/rng';
import type { Game } from '../../src/game/game';
import type { Resident, Settlement } from '../../src/game/types';
import * as Village from '../../src/game/village';
import * as Places from '../../src/game/settlement';
import * as Residents from '../../src/game/residents';
import * as Funeral from '../../src/game/funeral';
import * as Travel from '../../src/game/travel';
import * as Miasma from '../../src/game/miasma';
import { localLines } from '../../src/game/character';
import { review } from '../../src/game/review';
import { tallyOf } from '../../src/game/tally';
import { ringSegs } from '../../src/game/ring';
import { KIND_NAMES, KIND_SUFFIX, STAGE_NAMES, PEAK_NAMES, stageName, type SettlementKind } from '../../src/world/names';
import { B_FARM } from '../../src/world/terrain';
import { RING_R } from '../../src/game/constants';
import { sameLand } from '../../src/world/nav';
import { newGame, campOf, fencedOf, addAdults, adultOf, run, teleport, toDay, nearestRuin, jumpToDusk, clearFallen } from '../helpers/game';

const KINDS = Object.keys(KIND_NAMES) as SettlementKind[];

/** 手帳の知らせと年代記（遠くの集落の知らせは年代記に入る）。 */
function told(g: Game): string[] {
  return [...g.log, ...g.chronicle].map((e) => e.text);
}

/** 集落の柵の輪を建て終え、最後の一つが建った時の処理を通す。 */
function closeRing(g: Game, s: Settlement): void {
  const segs = ringSegs(s);
  let last = null;
  for (let i = 0; i < segs; i++) {
    const b = Village.plan(g, s, 'palisade');
    if (!b) break;
    b.progress = 1;
    b.supplied = true;
    last = b;
  }
  for (const b of g.bOf(s)) if (b.type === 'palisade_gate') { b.progress = 1; b.supplied = true; }
  Residents.completed(g, last!, null);
}

describe('段階の名前（§32）', () => {
  test('性格ごとに三つの段階と頂の候補があり、性格の名前と紛れない', () => {
    for (const k of KINDS) {
      expect(STAGE_NAMES[k].length).toBe(3);
      expect(PEAK_NAMES[k].length).toBeGreaterThanOrEqual(2);
      for (let i = 0; i < 4; i++) expect(stageName(k, i)).not.toBe(KIND_NAMES[k]);
    }
    // 性格の名前から「野営地」「砦村」をなくした。
    expect(Object.values(KIND_NAMES).some((n) => /野営地|砦村/.test(n))).toBe(false);
  });

  test('集落の名前の尾に、段階を思わせる言葉（小屋・砦・僧院・野営地）を使わない', () => {
    for (const k of KINDS) for (const t of KIND_SUFFIX[k]) expect(t, `${k}：${t}`).not.toMatch(/小屋|砦|僧院|修道院|野営地|城/);
  });

  test('始まりの集落は段階を記録している（柵の輪の閉じた集落は二の段、小屋だけの集落は一の段）', () => {
    const g = newGame();
    expect(fencedOf(g).stages[0].i).toBe(1);
    expect(campOf(g).stages[0].i).toBe(0);
    for (const s of g.settlements) expect(Village.tier(g, s).name).toBe(stageName(s.kind, Village.tier(g, s).index));
  });

  test('段階が上がると、名札ではなく起きたことの文で知らせ、二度は知らせない', () => {
    const g = newGame();
    const camp = campOf(g);
    const from = stageName(camp.kind, 0), to = stageName(camp.kind, 1);
    closeRing(g, camp);
    expect(Village.tier(g, camp).index).toBe(1);
    expect(camp.stages.map((e) => e.i)).toEqual([0, 1]);
    const msg = told(g).find((t) => t.includes(`${camp.name}に、柵が巡った`));
    expect(msg, '段階が上がった知らせがない').toBeDefined();
    expect(msg).toContain(`${from}だった所が、${to}と呼べるほどになった`);
    // もう一度建て終えても（建て直しなど）、同じ段階は知らせない。
    const n = told(g).filter((t) => t.includes('柵が巡った')).length;
    Residents.completed(g, g.bOf(camp).find((b) => b.type === 'palisade')!, null);
    expect(told(g).filter((t) => t.includes('柵が巡った')).length).toBe(n);
    expect(camp.stages.length).toBe(2);
  });

  test('段階の名前は文の中の言葉として使う：手帳の一文・住民の言葉・一生の振り返り', () => {
    const g = newGame();
    const camp = campOf(g);
    const r = g.rOf(camp).find((o) => o.age >= 15)!;
    // 集落はその人が生まれる前からあり、その人が生きている間に段階が上がった。
    camp.foundedDay = -20;
    camp.stages[0].day = -20;
    r.bornDay = -10;
    closeRing(g, camp);
    const a = stageName(camp.kind, 0), b = stageName(camp.kind, 1);
    expect(Village.stageLine(camp, 1)).toBe(`${a}から始まり、いまは${b}`);
    expect(localLines(g, camp)).toContain(`${a}だった頃を思えば、ここも${b}と呼べるようになった。`);
    expect(review(g, r).death).toContain(`柵もない${a}だった${camp.name}が、${b}になるまで生きた。`);
  });
});

/** chance はいつも当たり、並べ替えはそのままの乱数（名前の決まりを確かめるため）。 */
const always = { chance: () => true, shuffle: <T>(a: T[]) => a, pick: <T>(a: readonly T[]) => a[0] } as unknown as Rng;
const never = { chance: () => false, shuffle: <T>(a: T[]) => a, pick: <T>(a: readonly T[]) => a[0] } as unknown as Rng;

/** from から歩いて行ける、新しい集落を開ける空いた土地で、歴史の町の跡から離れた所（町の名を借りないように）。 */
function foundingSpot(g: Game, from: Settlement): { x: number; y: number } {
  const gate = from.gates[0] ?? from;
  for (let d = 800; d <= 1600; d += 100)
    for (let a = 0; a < 6.3; a += 0.1) {
      const x = from.x + Math.cos(a) * d, y = from.y + Math.sin(a) * d * 0.7;
      if (Places.roomFor(g, x, y) && sameLand(g.world, gate.x, gate.y, x, y) && !g.world.history.towns.some((t) => Math.hypot(t.x - x, t.y - y) < 400)) return { x, y };
    }
  throw new Error('開ける土地がない');
}

describe('集落の名前の決まり（§32）', () => {
  test('開拓の道中で仲間が倒れると、着いた地にその名を付け、理由を知らせる', () => {
    const g = newGame();
    const [a, b] = addAdults(g, g.home, 2);
    // 歴史の町の跡でない所へ開く（町の跡なら町の名を借りることがある）。
    const spot = foundingSpot(g, g.home);
    for (const r of [a, b]) r.trip = { kind: 'pioneer', from: g.home.id, to: -1, tx: spot.x, ty: spot.y, day: g.clock.day };
    Residents.die(g, a, '屍者に襲われた');
    expect(b.trip?.mourn).toBe(a.name);
    const s = Places.found(g, spot.x, spot.y, [b], g.home);
    expect(s.name.startsWith(a.name)).toBe(true);
    expect(told(g).some((t) => t.includes(`道中で倒れた${a.name}の名を、この地に付けた`))).toBe(true);
  });

  test('すぐそばに滅んだ町があれば、その町の名を借りることがある（「◯◯外れの里」）', () => {
    const g = newGame();
    // 滅んだ町の外（町の跡の輪にかからない）で、いちばん近い町が、まだ名前を借りられていない（「◯◯外れの里」がない）町の所。
    const towns = g.world.history.towns;
    const nearest = (p: { x: number; y: number }) => towns.slice().sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
    const borrowed = (o: (typeof towns)[number]) => g.settlements.some((s) => s.name.startsWith(`${o.name}外れ`));
    const spot = towns.filter((o) => !o.home).flatMap((o) => [0, 1, 2, 3, 4, 5].map((i) => ({ x: o.x + Math.cos(i) * 700, y: o.y + Math.sin(i) * 700 })))
      .find((p) => towns.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > RING_R + 60) && !nearest(p).home && !borrowed(nearest(p)))!;
    expect(spot).toBeDefined();
    const { x, y } = spot;
    const t = nearest(spot);
    const name = Places.makeName(g, always, x, y, 'farm', B_FARM);
    expect(name).toBe(`${t.name}外れ${KIND_SUFFIX.farm.find((x) => x.startsWith('の'))}`);
    // 乱数で外れれば、和語の名前のまま。
    expect(Places.makeName(g, never, x, y, 'farm', B_FARM)).not.toContain('外れ');
  });

  test('開いた人の名を渡せば、その名と性格の尾で名付ける', () => {
    const g = newGame();
    // 町から遠い所（町の名を借りない所）。
    let x = 300, y = 300;
    for (const p of [[300, 300], [5800, 300], [300, 2800], [5800, 2800], [3000, 1500]]) {
      if (g.world.history.towns.every((o) => Math.hypot(o.x - p[0], o.y - p[1]) > Places.NEAR_TOWN)) { [x, y] = p; break; }
    }
    expect(Places.makeName(g, always, x, y, 'hunter', B_FARM, 'ヨハン')).toBe(`ヨハン${KIND_SUFFIX.hunter[0]}`);
  });
});

describe('頂を決める記録（§32）', () => {
  function village(): Game {
    const g = newGame();
    addAdults(g, g.home, 6);
    teleport(g, g.home.x, g.home.y + 40);
    toDay(g);
    return g;
  }

  test('埋葬すると、その集落の埋葬の数が増える', () => {
    const g = village();
    clearFallen(g);
    g.home.stock.wood = 40;
    const v = adultOf(g, g.home)!;
    Residents.die(g, v, '屍者に襲われた');
    run(g, 240, { until: () => v.rest === 'buried' });
    expect(v.rest).toBe('buried');
    expect(tallyOf(g.home, 'burials')).toBe(1);
  });

  test('司祭が感染を治すと、治した数が増える', () => {
    const g = village();
    const v = adultOf(g, g.home)!;
    v.infectedDay = g.clock.day;
    g.home.stock.herb = 5;
    const priest = g.rOf(g.home).find((o) => o.job === 'priest') ?? null;
    expect(Funeral.treatInfection(g, g.home, v, priest)).toBe('cured');
    expect(tallyOf(g.home, 'heals')).toBe(1);
  });

  test('流れ者・移り住む人を迎えると数え、開拓の仲間は数えない', () => {
    const g = village();
    const [w, p] = addAdults(g, campOf(g), 2) as [Resident, Resident];
    w.trip = { kind: 'wanderer', from: -1, to: g.home.id, tx: g.home.x, ty: g.home.y, day: g.clock.day };
    Travel.join(g, w, g.home, '迎えられた。');
    p.trip = { kind: 'pioneer', from: -1, to: -1, tx: g.home.x, ty: g.home.y, day: g.clock.day };
    Travel.join(g, p, g.home, '仲間に加わった。');
    expect(tallyOf(g.home, 'joined')).toBe(1);
  });

  test('司祭がいなくなって誰かが司祭になると、司祭の数が増える', () => {
    const g = village();
    for (const r of g.rOf(g.home)) if (r.job === 'priest') { r.job = 'gatherer'; r.look = { ...r.look, job: 'gatherer' }; }
    Residents.assignJobs(g, g.home);
    expect(g.rOf(g.home).some((r) => r.job === 'priest')).toBe(true);
    expect(tallyOf(g.home, 'priests')).toBeGreaterThanOrEqual(1);
  });

  test('祭壇が鎮まると、一番近い集落の清めた祭壇の数が増える', () => {
    const g = newGame();
    const site = nearestRuin(g);
    const near = g.settlements.filter((s) => !s.fallen).sort((a, b) => Math.hypot(a.x - site.x, a.y - site.y) - Math.hypot(b.x - site.x, b.y - site.y))[0];
    Miasma.finishPurify(g, site);
    expect(tallyOf(near, 'cleansed')).toBe(1);
    expect(near.lampDays).toEqual([g.clock.day]); // 灯が増えた日（これまでの早送りで、その日から描く）
  });

  test('記録は保存しても残る', async () => {
    const g = newGame();
    g.home.tally.burials = 3;
    const { reload } = await import('../helpers/game');
    expect(reload(g).home.tally.burials).toBe(3);
  });
});

describe('中心の建物に積もる物（§32）', () => {
  test('夜に自分の集落のそばで倒れた騎士は、聖堂の前に剣が立ち、刻まれた言葉が読める', async () => {
    const Keepsakes = await import('../../src/game/keepsakes');
    const g = newGame();
    const s = fencedOf(g);
    const k = g.rOf(s).find((r) => r.job === 'knight')!;
    expect(k, '騎士がいない').toBeDefined();
    jumpToDusk(g);
    expect(g.night).toBe(true);
    // NPC の騎士は体（NpcKnight）の倒れた所で見る。住民の記録の位置は古いまま（遠く）にしておく。
    const body = g.npcs.find((n) => n.rid === k.id)!;
    body.x = s.gates[0].x; body.y = s.gates[0].y;
    k.x = s.x + 2000; k.y = s.y;
    Residents.die(g, k, '屍者に襲われた');
    expect(s.swords.map((w) => w.name)).toEqual([k.name]);
    expect(s.swords[0].where).toBe('門');
    expect(Keepsakes.swordText(s.swords[0])).toBe(`${k.name}の剣　${g.clock.day}日目の夜、門で倒れた`);
    expect(Keepsakes.swordSpots(g, s).length).toBe(1);
  });

  test('昼に倒れた騎士と、騎士でない人には、剣は立たない', async () => {
    const g = newGame();
    const s = fencedOf(g);
    const k = g.rOf(s).find((r) => r.job === 'knight')!;
    expect(g.night).toBe(false);
    Residents.die(g, k, '老衰');
    const [a] = addAdults(g, s, 1);
    jumpToDusk(g);
    a.x = s.x; a.y = s.y;
    Residents.die(g, a, '屍者に襲われた');
    expect(s.swords).toEqual([]);
  });

  test('聖堂の前に立てる剣は三本まで（手帳の記録には皆が残る）', async () => {
    const Keepsakes = await import('../../src/game/keepsakes');
    const g = newGame();
    const s = fencedOf(g);
    s.swords = ['ア', 'イ', 'ウ', 'エ'].map((name, i) => ({ rid: -1, name, day: i + 1, where: '門' }));
    expect(Keepsakes.swordSpots(g, s).map((p) => p.sw.name)).toEqual(['ア', 'イ', 'ウ']);
  });

  test('鐘を鳴らした夜を越えると数え、1・3・6 夜で祈りの帯が一段ずつ増える', async () => {
    const Keepsakes = await import('../../src/game/keepsakes');
    const g = newGame();
    const s = fencedOf(g);
    s.duskBellDay = g.clock.day - 1;
    Keepsakes.bellNight(g, s);
    expect(s.bellNights).toBe(1);
    expect(Keepsakes.ribbonLevel(s)).toBe(1);
    s.duskBellDay = g.clock.day - 5;
    Keepsakes.bellNight(g, s);
    expect(s.bellNights).toBe(1);
    for (const [n, lv] of [[2, 1], [3, 2], [5, 2], [6, 3], [20, 3]]) { s.bellNights = n; expect(Keepsakes.ribbonLevel(s), `${n}夜`).toBe(lv); }
  });

  test('鎮まった祭壇の数だけ聖堂に灯を掛け（4 つまで）、帯と灯を聖堂の姿の番号にする', async () => {
    const Keepsakes = await import('../../src/game/keepsakes');
    const g = newGame();
    const s = fencedOf(g);
    s.tally.cleansed = 2; s.bellNights = 3;
    expect(Keepsakes.lampCount(s)).toBe(2);
    expect(Keepsakes.chapelLook(s)).toBe(2 * 4 + 2);
    s.tally.cleansed = 9;
    expect(Keepsakes.lampCount(s)).toBe(4);
  });

  test('破られた柵・石壁を直すと継ぎはぎが残る（門や家には残らない）', async () => {
    const Keepsakes = await import('../../src/game/keepsakes');
    const g = newGame();
    const s = fencedOf(g);
    const wall = g.bOf(s).find((b) => b.type === 'palisade')!;
    const house = g.bOf(s).find((b) => b.type === 'house')!;
    Keepsakes.patched(g, wall);
    Keepsakes.patched(g, house);
    expect(wall.patched).toBe(true);
    expect(wall.patchedDay).toBe(g.clock.day); // これまでの早送りで、その日より前は継ぎはぎなしで描く
    expect(house.patched).toBeUndefined();
  });

  test('灰の碑は刻まれた名が増えるほど段が上がる（1・4・9・16・25・36 人）', async () => {
    const Keepsakes = await import('../../src/game/keepsakes');
    expect([0, 1, 3, 4, 8, 9, 15, 16, 24, 25, 35, 36, 80].map(Keepsakes.steleLevel)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
  });
});

describe('積もる物の手直し（レビューの指摘）', () => {
  test('数字で決まる夜襲（夜明けに決まる）で倒れた騎士にも、門で倒れた剣が立つ。二度は立たない', async () => {
    const Keepsakes = await import('../../src/game/keepsakes');
    const g = newGame();
    const s = fencedOf(g);
    const k = g.rOf(s).find((r) => r.job === 'knight')!;
    expect(g.night).toBe(false);
    Keepsakes.knightFell(g, k, '門');
    Residents.die(g, k, '夜襲で真っ先に立ち、斃れた');
    expect(s.swords.map((w) => [w.name, w.where])).toEqual([[k.name, '門']]);
  });

  test('同じ祭壇が穢れて鎮まり直しても、灯は一つのまま', () => {
    const g = newGame();
    const site = nearestRuin(g);
    const near = g.settlements.filter((o) => !o.fallen).sort((a, b) => Math.hypot(a.x - site.x, a.y - site.y) - Math.hypot(b.x - site.x, b.y - site.y))[0];
    Miasma.finishPurify(g, site);
    site.purified = false;
    Miasma.finishPurify(g, site);
    expect(tallyOf(near, 'cleansed')).toBe(1);
  });

  test('朝や昼に鳴らした鐘は、鐘で越えた夜に数えない（夕暮れの鐘だけ）', async () => {
    const Keepsakes = await import('../../src/game/keepsakes');
    const g = newGame();
    const s = fencedOf(g);
    // 昼に鳴らした：夕暮れの鐘としては記録しない。
    expect(Keepsakes.duskBell(g)).toBe(false);
    Keepsakes.rang(g, s);
    expect(s.duskBellDay).toBeUndefined();
    Keepsakes.bellNight(g, s);
    expect(s.bellNights).toBe(0);
    // 夕暮れに鳴らした：記録して、夜を越えれば数える。
    jumpToDusk(g);
    Keepsakes.rang(g, s);
    expect(s.duskBellDay).toBe(g.clock.day);
    Keepsakes.bellNight(g, s);
    expect(s.bellNights).toBe(1);
  });

  test('聖堂の灯の夜の灯りは、スプライトの灯と同じく聖堂の上にある', async () => {
    const { lightSources, nextLightFrame } = await import('../../src/game/light');
    const g = newGame();
    const s = g.home;
    s.tally.cleansed = 4;
    const ch = g.bOf(s).find((b) => b.type === 'chapel')!;
    teleport(g, ch.x, ch.y + 80);
    nextLightFrame(g);
    const lamps = lightSources(g).filter((l) => l.r === 44 && Math.abs(l.x - ch.x) < 200 && Math.abs(l.y - ch.y) < 200);
    expect(lamps.length).toBe(4);
    for (const l of lamps) {
      expect(Math.abs(l.x - ch.x)).toBeLessThanOrEqual(ch.w / 2);
      expect(Math.abs(l.y - ch.y)).toBeLessThanOrEqual(ch.d / 2);
    }
  });

  test('始まりから二の段の集落は、育ったとは噂しない', () => {
    const g = newGame();
    const f = fencedOf(g);
    expect(localLines(g, g.home).some((t) => t.includes(`${f.name}は、もう`))).toBe(false);
  });
});
