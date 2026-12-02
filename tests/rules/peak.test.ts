// 頂（設計書 §32 の 3）：性格ごとの候補から記録の重みで一度だけ決まり、役割に尽くして亡くなった人の名を冠する。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Settlement } from '../../src/game/types';
import * as Peak from '../../src/game/peak';
import * as Village from '../../src/game/village';
import * as Residents from '../../src/game/residents';
import * as Keepsakes from '../../src/game/keepsakes';
import { tally, work } from '../../src/game/tally';
import { PEAK_NAMES, KIND_NAMES, type SettlementKind } from '../../src/world/names';
import { newGame, fencedOf, addAdults, jumpToDusk } from '../helpers/game';

/** 性格を変えた集落（候補を決めるため）。 */
function withKind(g: Game, kind: SettlementKind): Settlement {
  const s = fencedOf(g);
  s.kind = kind;
  return s;
}

/** 何度も引き直して、頂の役割ごとの回数を数える。 */
function draws(g: Game, s: Settlement, n = 300): Record<string, number> {
  const out: Record<string, number> = {};
  for (let i = 0; i < n; i++) {
    s.peak = undefined;
    const p = Peak.choosePeak(g, s);
    out[p.role] = (out[p.role] ?? 0) + 1;
  }
  return out;
}

describe('頂の選び方（§32）', () => {
  test('どの性格の頂の候補にも役割がある', () => {
    for (const k of Object.keys(KIND_NAMES) as SettlementKind[]) for (const n of PEAK_NAMES[k]) expect(Peak.PEAK_ROLE[n], n).toBeDefined();
  });

  test('記録の重い役割が出やすいが、必ずではない', () => {
    const g = newGame();
    const s = withKind(g, 'stonefort');
    s.raidsSurvived = 40;
    const d = draws(g, s);
    expect(d.fort).toBeGreaterThan(220);
    expect((d.inn ?? 0) + (d.grave ?? 0)).toBeGreaterThan(0);
  });

  test('記録がなければ、候補はおおよそ同じくらい出る（一つ目に偏らない）', () => {
    const g = newGame();
    const s = withKind(g, 'abbey');
    s.raidsSurvived = 0;
    s.tally = {};
    const d = draws(g, s);
    for (const r of ['abbey', 'healing', 'grave']) expect(d[r] ?? 0, r).toBeGreaterThan(50);
  });

  test('一度決まった頂は変わらない', () => {
    const g = newGame();
    const s = withKind(g, 'farm');
    const p = Peak.choosePeak(g, s);
    s.raidsSurvived = 999;
    tally(s, 'burials', 999);
    expect(Peak.choosePeak(g, s)).toBe(p);
    expect(Village.tier(g, s).index < 3 || Village.tier(g, s).name === p.name).toBe(true);
    expect(Peak.stageNameOf(s, 3)).toBe(p.name);
  });

  test('頂に届いた知らせには、頂の名前と理由の一行が入る', () => {
    const g = newGame();
    const s = withKind(g, 'stonefort');
    s.raidsSurvived = 7;
    s.peak = { role: 'fort', base: '城塞', name: '城塞', why: '7度の夜襲を越えて、石を積み上げた', day: 1 };
    const t = Village.stageRiseText(s, 2, 3);
    expect(t.head).toBe(`${s.name}は、城塞と呼ばれるようになった`);
    expect(t.body).toContain('石の砦だった所は、いまでは城塞と呼ばれる。7度の夜襲を越えて、石を積み上げた。');
  });
});

describe('頂に名を冠する人（§32）', () => {
  test('役割の記録の三分の一以上を担って亡くなった人の名を冠する', () => {
    const g = newGame();
    const s = withKind(g, 'abbey');
    const [p] = addAdults(g, s, 1);
    tally(s, 'heals', 12);
    work(p, 'heals', 5);
    // 生きている間は名を冠さない。
    expect(Peak.honoree(g, s, 'healing')).toBeUndefined();
    Residents.die(g, p, '老衰');
    expect(Peak.honoree(g, s, 'healing')).toBe(p);
    s.peak = undefined;
    // 施療の重みを大きくし（その人の働きも同じだけ）、施療院が選ばれるまで引き直す。
    tally(s, 'heals', 200);
    work(p, 'heals', 100);
    let pk = Peak.choosePeak(g, s);
    for (let i = 0; i < 50 && pk.role !== 'healing'; i++) { s.peak = undefined; pk = Peak.choosePeak(g, s); }
    expect(pk.role).toBe('healing');
    expect(pk.name).toBe(`${p.name}の施療院`);
  });

  test('三分の一に届かない・数が少なすぎる時は、名を冠さない', () => {
    const g = newGame();
    const s = withKind(g, 'abbey');
    const [a, b] = addAdults(g, s, 2);
    tally(s, 'heals', 30);
    work(a, 'heals', 9);
    Residents.die(g, a, '老衰');
    expect(Peak.honoree(g, s, 'healing')).toBeUndefined();
    // 一人で全部を担っても、数が少なすぎれば付けない（別の世界で）。
    const g2 = newGame();
    const s2 = withKind(g2, 'abbey');
    const [c] = addAdults(g2, s2, 1);
    tally(s2, 'heals', 2);
    work(c, 'heals', 2);
    Residents.die(g2, c, '老衰');
    expect(Peak.honoree(g2, s2, 'healing')).toBeUndefined();
    void b;
  });

  test('砦は、夜に集落を守って倒れた騎士・見張り（古い順の一人目）の名を冠する', () => {
    const g = newGame();
    const s = fencedOf(g);
    const w = g.rOf(s).find((r) => r.job === 'watchman')!;
    jumpToDusk(g);
    w.x = s.gates[0].x; w.y = s.gates[0].y;
    Residents.die(g, w, '屍者に襲われた');
    expect(s.watchFell?.map((o) => o.name)).toEqual([w.name]);
    expect(s.swords).toEqual([]);
    expect(Peak.honoree(g, s, 'fort')).toBe(w);
  });

  test('司祭が弔う・治すと、その人の働きに数える', () => {
    const g = newGame();
    const s = fencedOf(g);
    const priest = g.rOf(s).find((r) => r.job === 'priest')!;
    tally(s, 'burials', 1, priest);
    expect(priest.work?.burials).toBe(1);
    void Keepsakes;
  });
});

/** 頂を手で決める（効き目を確かめるため）。 */
function setPeak(s: Settlement, role: Peak.PeakRole): void {
  s.peak = { role, base: role, name: role, why: '', day: 1 };
}

/** 二つの遠くの集落を、確かめのために近くへ寄せる（主人公の集落は使わない）。 */
function pair(g: Game): [Settlement, Settlement] {
  const a = fencedOf(g), b = g.settlements.find((o) => o !== a && o.id !== g.homeSid)!;
  g.detailed.delete(a.id); g.detailed.delete(b.id);
  b.x = a.x + 900; b.y = a.y;
  return [a, b];
}

describe('頂の恵みと代償（§32）', () => {
  test('穀倉：冬に減りにくく、飢えた近くの集落へ食料を運ぶ。病は広がりやすい', async () => {
    const { winterHunger } = await import('../../src/game/character');
    const g = newGame();
    const [s, o] = pair(g);
    setPeak(s, 'granary');
    expect(winterHunger(s)).toBeLessThan(winterHunger(o) + 1e-9);
    expect(Peak.sickSpread(s)).toBeGreaterThan(1);
    s.stock.food = 500; o.stock.food = 0;
    Peak.onDawn(g, () => {}, () => {});
    expect(o.stock.food).toBe(Peak.PEAK_FX.granaryShare);
  });

  test('宿場：流れ者がよく目指し、主人公の集落が宿場なら遠くの様子が届く。感染した者も紛れ込む', async () => {
    const Travel = await import('../../src/game/travel');
    const { innNews } = await import('../../src/game/settlement');
    const g = newGame();
    setPeak(g.home, 'inn');
    expect(Peak.wanderWeight(g.home)).toBe(Peak.PEAK_FX.innWander);
    innNews(g);
    expect(g.settlements.filter((o) => o !== g.home).every((o) => o.seen?.heard)).toBe(true);
    let sick = 0;
    for (let i = 0; i < 200; i++) {
      const [w] = addAdults(g, fencedOf(g), 1);
      w.trip = { kind: 'wanderer', from: -1, to: g.home.id, tx: g.home.x, ty: g.home.y, day: g.clock.day };
      Travel.join(g, w, g.home, '迎えられた。');
      if (w.infectedDay != null || w.curseDay != null) sick++;
    }
    expect(sick).toBeGreaterThan(5);
    expect(sick).toBeLessThan(60);
  });

  test('墓守：墓地が広く、亡骸が一晩遅れて起き上がる。近くの弔えない亡骸を引き受ける', async () => {
    const Funeral = await import('../../src/game/funeral');
    const g = newGame();
    const [s, o] = pair(g);
    setPeak(s, 'grave');
    expect(Peak.graveSlots(s)).toBe(9);
    const [a] = addAdults(g, s, 1);
    const c = Funeral.addCorpse(g, a, false);
    expect(c.riseDay).toBe(g.clock.day + 2);
    // 弔えない集落（司祭も木材もない）の亡骸。
    for (const r of g.rOf(o)) if (r.job === 'priest') r.job = 'gatherer';
    o.stock.wood = 0;
    const [b] = addAdults(g, o, 1);
    const oc = Funeral.addCorpse(g, b, false);
    Peak.onDawn(g, () => {}, () => {});
    expect(oc.sid).toBe(s.id);
  });

  test('灰：感染した亡骸も一晩は起き上がらず、匿われた感染者から移りにくい。火葬に木を多く使い、実りが落ちる', async () => {
    const Funeral = await import('../../src/game/funeral');
    const { workMul } = await import('../../src/game/character');
    const g = newGame();
    const s = fencedOf(g);
    const before = workMul(g, s, 'farm');
    setPeak(s, 'ash');
    const [a] = addAdults(g, s, 1);
    expect(Funeral.addCorpse(g, a, true).riseDay).toBe(g.clock.day + 1);
    expect(Peak.sickSpread(s)).toBeLessThan(1);
    expect(Peak.burnWood(s)).toBe(15);
    expect(workMul(g, s, 'farm')).toBeCloseTo(before * Peak.PEAK_FX.ashFarm);
  });

  test('施療：薬草が長持ちし、近くの集落の病人が運ばれてくる', async () => {
    const Jobs = await import('../../src/game/jobs');
    const Travel = await import('../../src/game/travel');
    const g = newGame();
    const [s, o] = pair(g);
    const cost = Jobs.herbCost(g, s);
    setPeak(s, 'healing');
    expect(Jobs.herbCost(g, s)).toBeCloseTo(cost * Peak.PEAK_FX.healHerb);
    const [p] = addAdults(g, o, 1);
    p.infectedDay = g.clock.day;
    o.stock.herb = 0;
    Peak.onDawn(g, (r, to, how) => Travel.join(g, r, to, how), () => {});
    expect(p.sid).toBe(s.id);
  });

  test('砦：静かな夜が増え、大きな群れも増える。壁が硬く、見張りを多く取る', async () => {
    const Undead = await import('../../src/game/undead');
    const g = newGame();
    const s = fencedOf(g);
    const count = () => { const n: Record<string, number> = {}; for (let i = 0; i < 600; i++) { const r = Undead.rollRaid(g, s); n[r.size] = (n[r.size] ?? 0) + 1; } return n; };
    g.clock.day = 30;
    const plain = count();
    setPeak(s, 'fort');
    const fort = count();
    expect(fort.quiet ?? 0).toBeGreaterThan((plain.quiet ?? 0) * 1.4);
    expect(fort.large ?? 0).toBeGreaterThan(plain.large ?? 0);
    const wall = g.bOf(s).find((b) => b.type === 'palisade')!;
    const hp = wall.maxHp;
    Peak.applyPeak(g, s);
    Peak.applyPeak(g, s);
    expect(wall.maxHp).toBe(Math.round(hp * Peak.PEAK_FX.fortWall));
  });

  test('鍛冶：少ない鉄で早く打ち、鍛冶場のない集落の騎士が頼みに来る', async () => {
    const { forgeMul } = await import('../../src/game/character');
    const Npc = await import('../../src/game/npc');
    const g = newGame();
    const [s, o] = pair(g);
    s.kind = 'farm';
    const m0 = forgeMul(s);
    setPeak(s, 'forge');
    expect(forgeMul(s).iron).toBeCloseTo(m0.iron * Peak.PEAK_FX.forgeIron);
    // 鍛冶の町に鍛冶場と鍛冶屋と鉄を。騎士は、鍛冶場のない o の騎士にする。
    g.addBuilding(s, 'smithy', s.x + 140, s.y + 140, 0, true);
    const [smith] = addAdults(g, s, 1);
    smith.job = 'blacksmith';
    s.stock.iron = 100;
    const n = g.npcs.find((k) => k.sid === s.id)!;
    n.sid = o.id;
    n.gear = { ...n.gear, sword: 0, armor: 0, shield: 0 };
    Npc.armKnights(g);
    expect(s.forge?.npc).toBe(n.id);
  });

  test('大修道院：司祭が多く育ち、遠くまで清めに出向く。死霊が多く来て、実りが落ちる', async () => {
    const Undead = await import('../../src/game/undead');
    const { workMul } = await import('../../src/game/character');
    const g = newGame();
    const s = fencedOf(g);
    g.clock.day = 30;
    const wr = () => { let n = 0; for (let i = 0; i < 800; i++) if (Undead.spawnPlan(g, s) === 'wraith') n++; return n; };
    const plain = wr();
    const farm = workMul(g, s, 'farm');
    setPeak(s, 'abbey');
    expect(wr()).toBeGreaterThan(plain * 1.3);
    expect(workMul(g, s, 'farm')).toBeCloseTo(farm * Peak.PEAK_FX.abbeyFarm);
    addAdults(g, s, 6);
    for (const r of g.rOf(s)) if (r.job !== 'priest' && r.job !== 'knight' && r.age >= 15) r.job = 'none';
    Residents.assignJobs(g, s);
    expect(g.rOf(s).filter((r) => r.job === 'priest').length).toBeGreaterThanOrEqual(Peak.PEAK_FX.abbeyPriests);
  });
});
