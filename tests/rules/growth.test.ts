// 世界に時の流れが見える物（§33 の 32）：切り株から生えて育つ木・数字で進める集落の木切り・空き家・季節の木と雪。
import { describe, expect, test, vi } from 'vitest';
import * as Growth from '../../src/game/growth';
import * as Undead from '../../src/game/undead';
import * as Flow from '../../src/game/flow';
import * as Hero from '../../src/game/hero';
import * as Residents from '../../src/game/residents';
import { buildModel, snowCover, treeVariant } from '../../src/art/models';
import { RING_R } from '../../src/game/constants';
import * as Life from '../../src/game/life';
import { newGame, reload, run, toDay, STEP } from '../helpers/game';
import { seasonOf, dayLen, nightLen } from '../../src/game/time';
import type { Game } from '../../src/game/game';
import type { Resident } from '../../src/game/types';

test('採った薬草は物の順に生え直し、後から増えた薬草にも同じ順で抽選する', () => {
  const g = newGame(), w = g.world;
  const other = newGame();
  const herbs = w.props.filter((p) => p.kind === 'herb');
  expect(herbs.length).toBeGreaterThan(2);
  for (const p of herbs) p.amount = 0;
  herbs[1].amount = 1;
  w.herbIndices();
  const last = { ...herbs[0], x: 10, y: 10 };
  w.props.push(last);
  herbs.push(last);

  // もう一方では採らずに夜明けまで進め、物を先頭から見た時の抽選と照合する。
  for (const p of other.world.props) if (p.kind === 'herb') p.amount = 2;
  Residents.onDawn(other);
  const expected = herbs.map((p) => p.amount <= 0 && other.rng.chance(0.12) ? 2 : p.amount);
  Residents.onDawn(g);
  expect(herbs.map((p) => p.amount)).toEqual(expected);
  expect(g.rng.state).toBe(other.rng.state);
});

/** 集落から遠い、育ちきった木を一本。 */
function farTree(g: Game): number {
  return g.world.props.findIndex((p) => p.kind === 'tree' && p.amount > 0 && !p.hidden && g.settlements.every((s) => Math.hypot(p.x - s.x, p.y - s.y) > RING_R + 600));
}

/** 春の夜明けの直前まで（冬は木が育たないので、テストを季節に振り回されないように）。 */
function notWinter(g: Game): void {
  while (seasonOf(g.cal, g.clock.day) === 3 || seasonOf(g.cal, g.clock.day + 1) === 3) g.clock.day++;
}

describe('木は切り株から生えて育つ', () => {
  test('切り株に若木が生え、育つ間は切れず、育ちきるとまた切れる', () => {
    const g = newGame();
    notWinter(g);
    const i = farTree(g);
    const p = g.world.props[i];
    p.kind = 'stump';
    p.amount = 0;
    g.world.clearProp(i);
    // 生えるまで夜明けを重ねる（確率は一日 5%）。
    for (let k = 0; k < 400 && p.kind === 'stump'; k++) Growth.onDawn(g);
    expect(p.kind).toBe('tree');
    expect(p.amount).toBe(0);
    expect(p.grow).toBeGreaterThan(0);
    expect(p.grow).toBeLessThan(0.3);
    expect(Growth.growScale(p.grow)).toBeLessThan(0.5);
    const g0 = p.grow!;
    Growth.onDawn(g);
    expect(p.grow).toBeCloseTo(g0 + 1 / 30, 5);
    for (let k = 0; k < 40 && p.grow! < 1; k++) Growth.onDawn(g);
    expect(p.grow).toBe(1);
    expect(p.amount).toBe(3);
    expect(Growth.growScale(p.grow)).toBe(1);
  });

  test('遠くで止まっている獣（倒れた獲物も）の立つ所には、木が育ちきらない（§31。主人公が近づき、獣がどけば育つ）', () => {
    const g = newGame();
    notWinter(g);
    const w = g.world;
    const far = (x: number, y: number) => Math.max(Math.abs(x - g.body.x), Math.abs(y - g.body.y)) > 2600;
    for (const state of ['idle', 'down'] as const) {
      const i = w.props.findIndex((p) => p.kind === 'tree' && p.amount > 0 && !p.hidden && far(p.x, p.y) && g.settlements.every((s) => Math.hypot(p.x - s.x, p.y - s.y) > RING_R + 600));
      const p = w.props[i];
      p.kind = 'stump';
      p.amount = 0;
      w.clearProp(i);
      p.kind = 'tree';
      p.grow = 0.99;
      g.animals.push({ id: g.id(), kind: 'deer', x: p.x, y: p.y, heading: 0, hp: state === 'down' ? 0 : 40, vx: 0, vy: 0, state, t: 5, anim: 0, homeX: p.x, homeY: p.y });
      Growth.onDawn(g);
      expect(p.grow).toBeLessThan(1);
      // 獣がどけば育ちきる。
      g.animals.pop();
      Growth.onDawn(g);
      expect(p.grow).toBe(1);
    }
  });

  test('育ちきった木は、そのマスだけを塞ぎ（建物を含めた通行も）、屍者の進路を計算し直させる', () => {
    const g = newGame();
    notWinter(g);
    const w = g.world;
    const i = farTree(g);
    const p = w.props[i];
    const k = w.cellOf(p.x, p.y);
    p.kind = 'stump';
    p.amount = 0;
    w.clearProp(i);
    expect(w.nav[k]).toBe(0);
    // 育ちきる直前の若木にする。
    p.kind = 'tree';
    p.grow = 0.99;
    g.flowDirty = false;
    const base = w.baseVersion;
    Growth.onDawn(g);
    expect(p.grow).toBe(1);
    expect(w.baseNav[k]).not.toBe(0);
    expect(w.nav[k]).not.toBe(0);
    expect(g.flowDirty).toBe(true);
    // 地図全体は作り直さない（塞いだマスは、陸の連結成分のラベル付けを直すための記録（landBlocked）に書いてある）。
    expect(w.baseVersion).toBeGreaterThan(base);
    expect(w.landNoted).toBe(w.baseVersion);
  });

  test('冬は育たない', () => {
    const g = newGame();
    while (seasonOf(g.cal, g.clock.day) !== 3) g.clock.day++;
    const p = g.world.props[farTree(g)];
    p.amount = 0;
    p.grow = 0.5;
    Growth.onDawn(g);
    expect(p.grow).toBe(0.5);
  });

  test('物の順に残量と生え直した木の情報を保存し、切り株は生え直した木に含めない', () => {
    const g = newGame();
    const props = g.world.props;
    const first = props.findIndex((p) => p.kind === 'tree');
    const stump = props.findIndex((p, i) => i > first && p.kind === 'tree');
    const last = props.findIndex((p, i) => i > stump && p.kind === 'tree');
    Object.assign(props[last], { amount: 0, grow: 0.5, variant: 2, hidden: true });
    Object.assign(props[stump], { kind: 'stump', amount: 0, grow: 1 });
    Object.assign(props[first], { amount: 0, grow: 0, variant: 1, hidden: false });
    const saved = g.save();
    expect(saved.props).toEqual(props.map((p) => p.amount));
    expect(saved.regrown).toEqual([[first, 0, 1, 0], [last, 0.5, 2, 1]]);
  });

  test('生え直した木は、保存して読み込んでも同じ育ちと姿', () => {
    const g = newGame();
    const i = farTree(g);
    const p = g.world.props[i];
    p.amount = 0;
    p.grow = 0.4;
    p.variant = 2;
    const b = reload(g);
    const q = b.world.props[i];
    expect(q.kind).toBe('tree');
    expect(q.grow).toBe(0.4);
    expect(q.variant).toBe(2);
    expect(q.amount).toBe(0);
  });
  test('生え直して育ちきった木を住民が切ると、読み込んでも切り株のまま', () => {
    const g = newGame();
    const i = farTree(g);
    const p = g.world.props[i];
    p.grow = 1;
    p.variant = 1;
    p.kind = 'stump'; // 住民が切った時と同じ（grow は残る）
    p.amount = 0;
    const b = reload(g);
    expect(b.world.props[i].kind).toBe('stump');
  });

  test('建物の上・生きている集落の柵の輪の内では、切り株から若木が生えない', () => {
    const g = newGame();
    g.world.props.push({ kind: 'stump', variant: 0, x: g.home.x + 20, y: g.home.y + 40, r: 4, amount: 0 });
    const p = g.world.props[g.world.props.length - 1];
    for (let k = 0; k < 200; k++) Growth.onDawn(g);
    expect(p.kind).toBe('stump');
  });
  test('若木の上に建物が建つと、若木は片付けられる（建物を突き抜けて描かれ続けない）', () => {
    const g = newGame();
    const p = g.world.props[farTree(g)];
    p.amount = 0;
    p.grow = 0.5;
    g.addBuilding(g.home, 'farm', p.x, p.y, 0, false);
    Growth.onDawn(g);
    expect(p.hidden).toBe(true);
  });

  test('離れた列に中心がある建物でも幹が重なると若木を片付け、ちょうど接する木は残す', () => {
    const g = newGame();
    const b = g.addBuilding(g.home, 'farm', 1023, 1024, 0, false);
    // 建物の対角線の半分が 200、幹の半径が 4。
    Object.assign(b, { w: 320, d: 240 });
    const tree = (x: number) => ({ kind: 'tree' as const, x, y: b.y, variant: 0, r: 4, amount: 0, grow: 0.5, hidden: false });
    const inside = tree(b.x + 203), outside = tree(b.x + 204);
    g.world.props.push(inside, outside);
    Growth.onDawn(g);
    expect(inside.hidden).toBe(true);
    expect(outside.hidden).toBe(false);
    g.removeBuilding(b);
    const next = tree(inside.x);
    g.world.props.push(next);
    Growth.onDawn(g);
    expect(next.hidden).toBe(false);
  });

  test('広げている柵の輪は囲い足した向きだけ若木を覆い、集落が落ちると覆わない', () => {
    const g = newGame();
    const s = g.home;
    Object.assign(s, { x: 1024, y: 1024, ringLv: 0, ringGrow: 1, ringRadii: [100, 120], ringShapes: [undefined, [200, 120, 120, 120]] });
    const covered = Residents.regrowCover(g);
    expect(covered(s.x + 223, s.y, 4)).toBe(true);
    expect(covered(s.x + 224, s.y, 4)).toBe(false);
    expect(covered(s.x - 223, s.y, 4)).toBe(false);
    s.fallen = true;
    expect(Residents.regrowCover(g)(s.x + 223, s.y, 4)).toBe(false);
  });

  test('建物に覆われて片付けた若木は、保存して読み込んでも片付けたまま（建物が無くなっても生え戻らない）', () => {
    const g = newGame();
    const i = farTree(g);
    const p = g.world.props[i];
    p.amount = 0;
    p.grow = 0.5;
    const b = g.addBuilding(g.home, 'farm', p.x, p.y, 0, false);
    Growth.onDawn(g);
    expect(p.hidden).toBe(true);
    g.removeBuilding(b);
    const h = reload(g);
    expect(h.world.props[i].hidden).toBe(true);
    expect(h.world.props[i].grow).toBe(0.5);
  });

  test('屍者や騎士の立っている所では、若木は育ちきらない（塞がったマスに閉じ込めない）。離れれば育ちきる', () => {
    const g = newGame();
    notWinter(g);
    const p = g.world.props[farTree(g)];
    p.amount = 0;
    p.grow = 0.999;
    const u = Undead.spawn(g, 'zombie', p.x + 1, p.y + 1, -1);
    Growth.onDawn(g);
    expect(p.grow).toBeLessThan(1);
    expect(p.amount).toBe(0);
    // 騎士も。
    u.x += 400;
    const n = g.npcs.find((o) => !o.dead && !o.gone)!;
    n.x = p.x - 1;
    n.y = p.y - 1;
    Growth.onDawn(g);
    expect(p.amount).toBe(0);
    // 去った騎士・倒れた屍者は数えない。
    n.gone = true;
    u.x = p.x;
    u.y = p.y;
    u.deadT = 1;
    Growth.onDawn(g);
    expect(p.grow).toBe(1);
    expect(p.amount).toBe(3);
  });

  test('生きている主人公の立っている所では育ちきらないが、主人公がそこで死んで時を流す間は育ちきる', () => {
    const g = newGame();
    notWinter(g);
    const p = g.world.props[farTree(g)];
    p.amount = 0;
    p.grow = 0.999;
    const hero = Hero.heroOf(g)!;
    g.body.x = hero.x = p.x + 1;
    g.body.y = hero.y = p.y + 1;
    Growth.onDawn(g);
    expect(p.grow).toBeLessThan(1);
    expect(p.amount).toBe(0);
    // 若木の上で死ぬ。体は倒れた所に残る（振り返りと時の流れの間ずっと）が、もう立ってはいない。
    Residents.die(g, hero, 'テストで');
    expect(g.lifeOver?.rid).toBe(hero.id);
    expect(g.body.dead).toBe(true);
    Flow.startBetween(g, 4);
    expect(g.flowing?.between).toBe(true);
    expect(Math.abs(g.body.x - p.x)).toBeLessThan(p.r + 8);
    expect(Math.abs(g.body.y - p.y)).toBeLessThan(p.r + 8);
    Growth.onDawn(g);
    expect(p.grow).toBe(1);
    expect(p.amount).toBe(3);
  });

  test('生え直す木は、切られた木と同じ仲間（広葉樹・針葉樹・枯れ木。焼けた木の跡には枯れ木）', () => {
    const g = newGame();
    notWinter(g);
    const fam = (v: number) => (v <= 2 ? 'broad' : v <= 4 ? 'conifer' : 'dead');
    for (const was of [1, 4, 6, 7]) {
      const p = g.world.props[farTree(g)];
      p.kind = 'stump';
      p.amount = 0;
      p.variant = was;
      for (let k = 0; k < 400 && p.kind === 'stump'; k++) Growth.onDawn(g);
      expect(p.kind).toBe('tree');
      expect(fam(p.variant)).toBe(fam(Math.min(was, 6)));
      p.hidden = true; // 次の木を選ぶため
    }
  });
});

describe('数字で進める集落も、採った木材の分だけ木を切る', () => {
  test('一本 15 の木材で、集落にいちばん近い育ちきった木を切り株にする（一日 2 本まで）', () => {
    const g = newGame();
    const s = g.settlements.find((o) => !o.fallen && !g.detailed.has(o.id))!;
    const near = (): number[] => g.world.props
      .map((p, i) => ({ p, i, d: Math.hypot(p.x - s.x, p.y - s.y) }))
      .filter((o) => o.p.kind === 'tree' && o.p.amount > 0 && !o.p.hidden && o.d < RING_R + 320)
      .sort((a, b) => a.d - b.d).map((o) => o.i);
    const before = near();
    expect(before.length).toBeGreaterThan(3);
    s.woodCut = Growth.WOOD_PER_TREE * 5;
    Growth.onDawn(g);
    expect(g.world.props[before[0]].kind).toBe('stump');
    expect(g.world.props[before[1]].kind).toBe('stump');
    expect(g.world.props[before[2]].kind).toBe('tree');
    // 切れる分を溜めすぎない。
    expect(s.woodCut).toBeLessThanOrEqual(Growth.WOOD_PER_TREE);
  });

  test('同じ遠さなら見つけた順によらず番号の若い木から切り、範囲の端の木は残す', () => {
    const g = newGame(), w = g.world;
    const s = g.settlements.find((o) => !o.fallen && !g.detailed.has(o.id))!;
    for (const t of g.settlements) t.woodCut = 0;
    s.x = 4096; s.y = 3072;
    for (const p of w.props) if (p.kind === 'tree') p.hidden = true;
    const first = w.props.length;
    // 下の区画の木を先に登録する。区画を上から調べると、番号の大きい木が先に見つかる。
    for (const [dx, dy] of [[0, 256], [256, 0], [0, -256], [0, RING_R + 320]]) {
      w.props.push({ kind: 'tree', x: s.x + dx, y: s.y + dy, r: 5, variant: 0, amount: 3 });
    }
    const cut = vi.spyOn(w, 'clearProp');
    s.woodCut = Growth.WOOD_PER_TREE * 2;
    Growth.onDawn(g);
    expect(cut.mock.calls).toEqual([[first], [first + 1]]);
    s.woodCut = Growth.WOOD_PER_TREE * 2;
    Growth.onDawn(g);
    expect(cut.mock.calls).toEqual([[first], [first + 1], [first + 2]]);
    expect(w.props[first + 3].kind).toBe('tree');
    cut.mockRestore();
  });

  test('近くの切り株が育つ、木が増える、集落の中心が移ると、次に切る木が変わる', () => {
    const g = newGame(), w = g.world;
    const s = g.settlements.find((o) => !o.fallen && !g.detailed.has(o.id))!;
    for (const t of g.settlements) t.woodCut = 0;
    s.x = 4096; s.y = 3072;
    for (const p of w.props) if (p.kind === 'tree') p.hidden = true;
    const add = (dx: number) => {
      const i = w.props.push({ kind: 'tree', x: s.x + dx, y: s.y, r: 5, variant: 0, amount: 3 });
      return w.props[i - 1];
    };
    const cut = () => {
      s.woodCut = Growth.WOOD_PER_TREE;
      Growth.onDawn(g);
    };
    const near = add(400), far = add(-450), last = add(500);
    near.kind = 'stump';
    near.amount = 0;
    cut();
    expect(far.kind).toBe('stump');
    near.kind = 'tree';
    near.amount = 3;
    near.grow = 1;
    cut();
    expect(near.kind).toBe('stump');
    const added = add(-380);
    cut();
    expect(added.kind).toBe('stump');
    expect(last.kind).toBe('tree');
    far.kind = 'tree';
    far.amount = 3;
    far.grow = 1;
    s.x += 100;
    cut();
    expect(last.kind).toBe('stump');
    expect(far.kind).toBe('tree');
  });

  test('住民が切っている最中の木を数字で進める集落が切り株にしたら、住民は切るのをやめる（切り株から木材を得ない）', () => {
    const g = newGame();
    toDay(g);
    const a = g.settlements.find((o) => !o.fallen && !g.detailed.has(o.id))!;
    const i = g.world.props
      .map((p, k) => ({ p, k, d: Math.hypot(p.x - a.x, p.y - a.y) }))
      .filter((o) => o.p.kind === 'tree' && o.p.amount > 0 && !o.p.hidden && o.d < RING_R + 320)
      .sort((x, y) => x.d - y.d)[0].k;
    const p = g.world.props[i];
    // 一人ずつ動かしている集落の住民が、その木を切っている。
    const r = g.rOf(g.home).find((o) => o.age >= 18 && o.id !== g.heroRid && o.job !== 'priest')!;
    r.inside = null;
    r.carrying = null;
    r.task = { kind: 'chop', phase: 1, t: 0, targetId: i, x: p.x, y: p.y + 6 };
    r.x = p.x; r.y = p.y + 7;
    run(g, 1);
    expect(r.task?.kind).toBe('chop');
    // 夜明けに、数字の集落がその木を切り株にする。
    a.woodCut = Growth.WOOD_PER_TREE;
    Growth.onDawn(g);
    expect(p.kind).toBe('stump');
    run(g, 1);
    expect(r.task?.kind === 'chop' && r.task.targetId === i).toBe(false);
    expect((r.carrying as Resident['carrying'])?.res).not.toBe('wood');
    run(g, 8);
    expect(p.amount).toBe(0);
  });

  test('木を切る・育てるのは、夜が明けた 1 フレームではなく次のフレーム（夜明けのフレームを軽くする）。読み込んでも続きのフレームで切る', () => {
    const g = newGame();
    const s = g.settlements.find((o) => !o.fallen && !g.detailed.has(o.id))!;
    const d = g.clock.day;
    g.clock.t = dayLen(g.cal, d) + nightLen(g.cal, d) - STEP / 2;
    s.woodCut = Growth.WOOD_PER_TREE * 5;
    g.update(STEP, null);
    expect(g.clock.day).toBe(d + 1);
    expect(s.woodCut).toBe(Growth.WOOD_PER_TREE * 5);
    const g2 = reload(g);
    for (const x of [g, g2]) {
      x.update(STEP, null);
      expect(x.settlement(s.id)!.woodCut).toBeLessThanOrEqual(Growth.WOOD_PER_TREE);
    }
  });

  test('フレームを挟まずに夜明けが続いても（夜を飛ばす時）、前の夜明けの木切りを済ませてから次の夜明けに進む', () => {
    const g = newGame();
    const s = g.settlements.find((o) => !o.fallen && !g.detailed.has(o.id))!;
    toDay(g);
    g.passNight();
    expect(g.dawnStage).toBeGreaterThan(0);
    s.woodCut = Growth.WOOD_PER_TREE * 5;
    g.passNight();
    expect(s.woodCut).toBeLessThanOrEqual(Growth.WOOD_PER_TREE);
  });

  test('主人公の近くで一人ずつ動かしている集落では切らない（住民が実際に切る）', () => {
    const g = newGame();
    const s = g.home;
    expect(g.detailed.has(s.id)).toBe(true);
    const trees = g.world.props.filter((p) => p.kind === 'tree' && p.amount > 0).length;
    s.woodCut = Growth.WOOD_PER_TREE * 5;
    Growth.onDawn(g);
    expect(g.world.props.filter((p) => p.kind === 'tree' && p.amount > 0).length).toBe(trees);
  });

  test('数字で進める時の採集が、切る分として溜まる', () => {
    const g = newGame();
    const s = g.settlements.find((o) => !o.fallen && !g.detailed.has(o.id) && g.rOf(o).some((r) => r.age >= 15))!;
    const r = g.rOf(s).find((o) => o.age >= 15)!;
    r.job = 'gatherer';
    s.stock.stone = 9999; // 石は足りている：木を採る
    s.woodCut = 0;
    g.clock.t = 1; // 昼
    Life.abstractTick(g, s, 10);
    expect(s.woodCut).toBeGreaterThan(0);
  });
});

describe('空き家', () => {
  test('住む人がいなくなった家は、夜明けごとに空き家の日を数え、傷んで見える', () => {
    const g = newGame();
    const h = g.bOf(g.home).find((b) => b.type === 'house' && b.progress >= 1)!;
    for (const r of g.residents) if (r.homeId === h.id) r.homeId = null;
    Growth.onDawn(g);
    expect(h.emptyDays).toBe(1);
    expect(Growth.emptyWear(h.emptyDays)).toBe(0);
    for (let k = 0; k < 14; k++) Growth.onDawn(g);
    expect(h.emptyDays).toBe(15);
    expect(Growth.emptyWear(h.emptyDays)).toBeCloseTo(0.6, 5);
    // また人が住めば、数え直す。
    const r = g.rOf(g.home).find((o) => o.alive)!;
    r.homeId = h.id;
    Growth.onDawn(g);
    expect(h.emptyDays).toBeUndefined();
  });
});

describe('季節の木と雪（見た目）', () => {
  const count = (m: ReturnType<typeof buildModel>): number => m.vox.reduce((n, v) => n + (v ? 1 : 0), 0);
  test('広葉樹は季節ごとに姿が違い、冬は葉を落とす。針葉樹・枯れ木は季節で変わらない', () => {
    expect(treeVariant(0, 1)).not.toBe(treeVariant(0, 2));
    expect(treeVariant(3, 0)).toBe(3);
    expect(treeVariant(5, 3)).toBe(5);
    expect(treeVariant(7, 2)).toBe(7);
    const summer = count(buildModel('tree', treeVariant(1, 1)));
    const winter = count(buildModel('tree', treeVariant(1, 3)));
    expect(winter).toBeLessThan(summer * 0.5);
  });

  test('雪は上を向いた面に積もり、ところどころ地が覗く（一様に塗らない。§15）', () => {
    const m = buildModel('house', 0);
    const before = Uint32Array.from(m.vox);
    snowCover(m, 7);
    let tops = 0, snowed = 0;
    for (let y = 0; y < m.d; y++)
      for (let x = 0; x < m.w; x++)
        for (let z = m.h - 1; z >= 0; z--) {
          const i = m.idx(x, y, z);
          if (!before[i]) continue;
          tops++;
          if (before[i] !== m.vox[i]) snowed++;
          break;
        }
    expect(snowed / tops).toBeGreaterThan(0.6);
    expect(snowed / tops).toBeLessThan(0.98);
  });

  test('燃えている炭には雪が積もらない', () => {
    const m = buildModel('brazier', 0);
    const before = Uint32Array.from(m.vox);
    snowCover(m, 3);
    const hot = new Set([0x6e2e1a, 0x9a4a22]);
    let kept = 0, lost = 0;
    for (let i = 0; i < before.length; i++) if (hot.has(before[i] & 0xffffff)) { if (m.vox[i] === before[i]) kept++; else lost++; }
    expect(lost).toBe(0);
    expect(kept).toBeGreaterThan(0);
  });
});

