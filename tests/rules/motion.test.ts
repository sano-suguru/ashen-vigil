// 住民の動きの拍子（src/game/motion.ts）：描く姿のフレームと、打つ音・木屑が出る瞬間がそろうこと。持ち替える物。攻撃の姿のフレーム。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Resident, Settlement } from '../../src/game/types';
import * as Motion from '../../src/game/motion';
import { USTATS } from '../../src/game/undead';
import { struckSpan as beatSpan } from '../../src/game/beat';
import { BUILD_DEFS } from '../../src/game/buildings';
import * as Watch from '../../src/game/watch';
import * as Funeral from '../../src/game/funeral';
import { dayLen } from '../../src/game/time';
import { addAdults, fencedOf, jumpToDawn, jumpToDusk, newGame, noRaids, run, standSpot, teleport, toDay } from '../helpers/game';
import { ringR, landR } from '../../src/game/ring';
import { leave as leaveOf, hurtResident } from '../../src/game/residents';
import * as Residents from '../../src/game/residents';

function village(g: Game): Settlement {
  noRaids(g);
  const s = fencedOf(g);
  addAdults(g, s, 4);
  teleport(g, s.x, s.y);
  run(g, 1);
  return s;
}

/** 集落のいちばん近い木（か岩）の前に立たせ、切る（割る）仕事の最中にする。 */
function atWork(g: Game, s: Settlement, r: Resident, kind: 'chop' | 'mine'): number {
  const want = kind === 'chop' ? 'tree' : 'rock';
  let best = -1, bd = 1e9;
  g.world.props.forEach((p, i) => {
    if (p.kind !== want || p.amount <= 0) return;
    const d = Math.hypot(p.x - s.x, p.y - s.y);
    if (d < bd) { bd = d; best = i; }
  });
  const p = g.world.props[best];
  // 同じ木（岩）で働いているほかの住民は集落へ戻す（その音と木屑まで数えないように）。
  for (const o of g.residents) if (o !== r && o.task?.targetId === best) { o.task = null; o.x = s.x; o.y = s.y; }
  r.inside = null;
  r.task = { kind, phase: 1, t: 0, targetId: best, x: p.x, y: p.y + 6 };
  r.x = p.x; r.y = p.y + 7;
  return best;
}

describe('働く拍子', () => {
  test('打つ瞬間（音と木屑が出る所）は、いつも「打つ」フレームに入る所', () => {
    let hits = 0;
    for (let a = 0; a < Motion.BEAT * 6; a += 0.01) {
      if (!Motion.beatHit(a, a + 0.01)) continue;
      hits++;
      expect(Motion.workFrame(a)).toBe(1); // 打つ直前は振り上げ切った姿
      expect(Motion.workFrame(a + 0.01)).toBe(2); // 打った時は打つ姿
    }
    expect(hits).toBe(6);
  });

  test('一振りごとに進む仕事の量は、振り始めてから最後に当たった所までの長さ（手を止めた所で振り直しても、多く数えない）', () => {
    for (const [end, step] of [[0.5, 0.01], [1.3, 0.01], [2.0, 0.01], [7.7, 0.01], [7.7, 1.9], [30, 7]]) { // 大きく時を進めても同じ
      let sum = 0, last = 0;
      for (let a = 0; a < end; a += step) {
        const span = beatSpan(a, a + step);
        if (span) { sum += span; last = a + step; }
      }
      const lastHit = Math.floor(last / Motion.BEAT - 0.55) * Motion.BEAT + 0.55 * Motion.BEAT;
      expect(sum, `${end}`).toBeCloseTo(last ? lastHit : 0, 6);
    }
  });

  test('溜め（振り上げる途中・振り上げ切る）は長く、打つ姿は短い', () => {
    const n = [0, 0, 0, 0];
    for (let a = 0; a < Motion.BEAT; a += 0.001) n[Motion.workFrame(a)]++;
    expect(n[0] + n[1]).toBeGreaterThan(n[2] * 3);
    expect(n[2]).toBeGreaterThan(0);
  });

  test('木を切る住民は、一振りごとに斧の音と木屑を出す（0.8 秒に一振り）', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const r = g.rOf(s).find((o) => o.age >= 18 && o.job !== 'priest')!;
    const treeId = atWork(g, s, r, 'chop');
    const tree = g.world.props[treeId];
    g.sfx.length = 0;
    // 前から舞っている木屑（ほかの住民がこの木を切っていた時の物）は数えない。
    const chips = new Set<object>(), earlier = new Set<object>(g.fx);
    for (let i = 0; i < 30 * 4; i++) {
      // 音と木屑は木の場所で数えるので、ほかの住民には同じ木を切らせない（切りに来ていれば別の仕事を探させる）。
      for (const o of g.rOf(s)) if (o !== r && (o.task?.kind === 'chop' && o.task.targetId === treeId)) o.task = null;
      g.update(1 / 30, null);
      for (const f of g.fx) if (f.kind === 'chips' && f.x === tree.x && f.y === tree.y && !earlier.has(f)) chips.add(f);
      if (r.task?.kind !== 'chop' || r.task.phase !== 1) break;
    }
    const chops = g.sfx.filter((e) => e.name === 'chop' && e.x === tree.x && e.y === tree.y).length;
    expect(chops).toBeGreaterThanOrEqual(4);
    expect(chops).toBeLessThanOrEqual(6);
    expect(chips.size).toBe(chops);
  });

  test('木の前に着いた住民は振り上げてから打ち、切り終えて木材を持つのは斧が当たった刻み', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const r = g.rOf(s).find((o) => o.age >= 18 && o.job !== 'priest' && o.id !== g.heroRid)!;
    const tree = g.world.props[atWork(g, s, r, 'chop')];
    r.task!.phase = 0; // 着いた所から（歩いた拍子のまま打ち始めない）
    r.anim = 1.2; // 歩いてきた拍子は、打つ瞬間の手前
    let first = -1, t = 0, endHit = false;
    for (let i = 0; i < 60 * 9; i++) {
      g.sfx.length = 0;
      g.update(1 / 60, null);
      t += 1 / 60;
      const hit = g.sfx.some((e) => e.name === 'chop' && e.x === tree.x && e.y === tree.y);
      if (hit && first < 0) first = t;
      if (r.task?.kind !== 'chop' || r.task.phase !== 1) { endHit = hit; break; }
    }
    expect(r.carrying?.res).toBe('wood');
    expect(first).toBeGreaterThan(0.3); // 振り上げる姿を見せてから、一振り目が当たる
    expect(endHit).toBe(true);
  });

  test('住民が建てる時は、槌が当たった刻みにだけ建ち進む', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const r = g.rOf(s).find((o) => o.age >= 18 && o.job !== 'priest' && o.id !== g.heroRid)!;
    const b = g.bOf(s).find((o) => o.type === 'house')!;
    b.progress = 0.2;
    s.stock.wood = 999; s.stock.stone = 999;
    r.inside = null;
    r.x = b.doorX; r.y = b.doorY + 4;
    r.task = { kind: 'build', phase: 0, t: 0, targetId: b.id, x: r.x, y: r.y, paid: true };
    let steps = 0, quiet = 0;
    for (let i = 0; i < 60 * 3; i++) {
      for (const o of g.residents) if (o !== r && o.task?.targetId === b.id) o.task = null; // ほかの者の槌と混ざらないように
      const before = b.progress;
      g.sfx.length = 0;
      g.update(1 / 60, null);
      const hammer = g.sfx.some((e) => e.name === 'hammer' && e.x === b.x && e.y === b.y);
      if (b.progress > before) { steps++; expect(hammer).toBe(true); } else if (r.task?.kind === 'build' && r.task.phase === 1) quiet++;
    }
    expect(steps).toBeGreaterThanOrEqual(3);
    expect(quiet).toBeGreaterThan(steps * 10); // 振り上げている間は進まない
  });

  test('建てる手を短く止めては始め直しても、働いた時間より多くは建ち進まない', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const r = g.rOf(s).find((o) => o.age >= 18 && o.job !== 'priest' && o.id !== g.heroRid)!;
    const b = g.bOf(s).find((o) => o.type === 'house')!;
    b.progress = 0.2;
    s.stock.wood = 999; s.stock.stone = 999;
    r.inside = null;
    let worked = 0;
    for (let bout = 0; bout < 10; bout++) {
      r.x = b.doorX; r.y = b.doorY + 4;
      r.task = { kind: 'build', phase: 0, t: 0, targetId: b.id, x: r.x, y: r.y, paid: true };
      for (let i = 0; i < 30; i++) { // 0.5 秒ずつ
        for (const o of g.residents) if (o !== r && o.task?.targetId === b.id) o.task = null;
        g.update(1 / 60, null);
        if (r.task?.kind === 'build' && r.task.phase === 1) worked += 1 / 60;
      }
    }
    const gained = (b.progress - 0.2) * BUILD_DEFS.house.work; // 建ち進んだ分を、働いた秒に直す（技の倍率は 1 前後）
    expect(gained).toBeGreaterThan(0);
    expect(gained).toBeLessThanOrEqual(worked * 1.2);
  });

  test('石を割る住民は、つるはしの音（金槌の音の使い回しではない）', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const r = g.rOf(s).find((o) => o.age >= 18 && o.job !== 'priest')!;
    atWork(g, s, r, 'mine');
    g.sfx.length = 0;
    for (let i = 0; i < 30 * 3; i++) g.update(1 / 30, null);
    expect(g.sfx.some((e) => e.name === 'mine')).toBe(true);
    expect(g.sfx.some((e) => e.name === 'build')).toBe(false);
  });
});

describe('持ち替える物', () => {
  test('木を切る間は斧、石を割る間はつるはし、運んで帰る間は務めの道具に戻す。子どもは持ち替えない', () => {
    const g = newGame();
    const s = village(g);
    const r = g.rOf(s).find((o) => o.age >= 18)!;
    atWork(g, s, r, 'chop');
    expect(Motion.holdOf(g, r)).toBe('axe');
    atWork(g, s, r, 'mine');
    expect(Motion.holdOf(g, r)).toBe('pick');
    r.task!.phase = 2;
    expect(Motion.holdOf(g, r)).toBeUndefined();
    r.task = { kind: 'build', phase: 1, t: 0, targetId: g.bOf(s)[0].id, x: r.x, y: r.y };
    expect(Motion.holdOf(g, r)).toBe('hammer');
    const kid = { ...r, age: 10 };
    expect(Motion.holdOf(g, kid)).toBeUndefined();
  });

  test('見張り台の上では弓、矢が尽きたら石、石も尽きたら何も持たない', () => {
    const g = newGame();
    const s = village(g);
    const tower = g.bOf(s).find((b) => b.type === 'watchtower')!;
    const r = g.rOf(s).find((o) => Watch.canWatch(g, o))!;
    r.task = null;
    const perch = Watch.perchAt(g, s, tower.doorX, tower.doorY) ?? Watch.perchAt(g, s, tower.x, tower.y);
    expect(perch).toBeTruthy();
    g.watchPerch.set(r.id, { at: { x: tower.doorX, y: tower.doorY }, perch: perch!, h: 0.5 });
    s.arrows = 10;
    expect(Motion.holdOf(g, r)).toBeUndefined(); // 登っている途中
    g.watchPerch.get(r.id)!.h = 1;
    expect(Motion.holdOf(g, r)).toBe('bow');
    s.arrows = 0; s.stock.stone = 5;
    expect(Motion.holdOf(g, r)).toBe('stone');
    s.stock.stone = 0;
    expect(Motion.holdOf(g, r)).toBeUndefined();
  });
});

describe('矢を作る姿', () => {
  test('狩人は戸口でしゃがみ、小刀で矢柄を削る。引き切るたびに削る音と削り屑。歩いて向かう間は持ち替えない', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const r = g.rOf(s).find((o) => o.age >= 18 && o.age < 50)!;
    // ほかの狩人は矢を作らない（同じ戸口で削ると、削る音を数え違える）。
    for (const o of g.rOf(s)) if (o.job === 'hunter' && o !== r) o.job = 'farmer';
    r.job = 'hunter'; r.inside = null;
    const b = g.bOf(s).find((o) => o.progress >= 1 && !o.broken)!;
    s.stock.wood = 20; s.arrows = 0;
    r.task = { kind: 'fletch', phase: 0, t: 0, targetId: b.id, x: b.doorX, y: b.doorY };
    expect(Motion.holdOf(g, r)).toBeUndefined();
    r.x = b.doorX; r.y = b.doorY + 2;
    r.task.phase = 1;
    expect(Motion.holdOf(g, r)).toBe('knife');
    g.sfx.length = 0;
    const shavings = new Set<object>();
    for (let i = 0; i < 30 * 5; i++) {
      g.update(1 / 30, null);
      for (const f of g.fx) if (f.kind === 'chips' && f.color === 'shaving' && Math.hypot(f.x - r.x, f.y - r.y) < 6) shavings.add(f); // ほかの集落の狩人の削り屑は数えない
      if (r.task?.kind !== 'fletch') break;
    }
    // 1.2 秒に一削り（r.anim が 1 秒に 2 進む）。
    const cuts = g.sfx.filter((e) => e.name === 'whittle' && e.x === r.x && e.y === r.y).length;
    expect(cuts).toBeGreaterThanOrEqual(3);
    expect(cuts).toBeLessThanOrEqual(5);
    expect(shavings.size).toBe(cuts);
  });
});

describe('薬草を摘む姿', () => {
  test('薬師のほかの者は、鍬・槌・弓を持たずに素手で摘み、引き抜くたびに小さな音と葉くず。薬師は鎌のまま', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    // 集落のそばに薬草を一株置く（沼が遠い世界でも、集落を一人ずつ動かす遠さのうちで摘む）。
    const at = standSpot(g, s.x, s.y, ringR(s) + 80)!;
    const best = g.world.props.push({ kind: 'herb', variant: 0, x: at.x, y: at.y, r: 0, amount: 2 }) - 1;
    const p = g.world.props[best];
    const r = g.rOf(s).find((o) => o.age >= 18 && o.age < 50)!;
    r.inside = null;
    r.x = p.x; r.y = p.y + 7;
    g.body.x = p.x + 40; g.body.y = p.y; // 音は主人公の近くでだけ鳴る
    const pick = () => { r.task = { kind: 'chop', phase: 1, t: 0, targetId: best, x: p.x, y: p.y + 6 }; };
    for (const job of ['farmer', 'carpenter', 'hunter', 'watchman'] as const) {
      r.job = job; pick();
      expect(Motion.holdOf(g, r), job).toBe('pluck');
    }
    r.job = 'herbalist'; pick();
    expect(Motion.holdOf(g, r)).toBeUndefined();
    r.job = 'farmer'; pick();
    g.sfx.length = 0;
    const leaves = new Set<object>();
    for (let i = 0; i < 30 * 3; i++) {
      g.update(1 / 30, null);
      for (const f of g.fx) if (f.kind === 'chips' && f.color === 'leaf') leaves.add(f);
      if (r.task?.kind !== 'chop' || r.task.phase !== 1) break;
    }
    const pulls = g.sfx.filter((e) => e.name === 'pick_up' && e.x === p.x && e.y === p.y).length;
    expect(pulls).toBeGreaterThanOrEqual(3);
    expect(leaves.size).toBe(pulls);
  });
});

describe('弔いの祈りの姿', () => {
  test('手を合わせたまま静かにいる間が長く、ゆっくり頭を垂れて上げる（打つ拍子より遅い）', () => {
    const n = [0, 0, 0, 0];
    for (let t = 0; t < Motion.PRAY_CYCLE; t += 0.01) n[Motion.prayFrame(t)]++;
    expect(n[0]).toBeGreaterThan(n[1] + n[2] + n[3]);
    expect(n.every((v) => v > 0)).toBe(true);
    expect([0.5, 2.4, 3.0, 3.8, 4.5].map(Motion.prayFrame)).toEqual([0, 1, 2, 3, 0]);
  });

  test('司祭のいない集落で弔う者は、務めの道具を持たずに手を合わせる。司祭は司祭の祈りの姿のまま', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const [r, o] = g.rOf(s).filter((x) => x.age >= 18);
    r.inside = null;
    const c = Funeral.addCorpse(g, o, false);
    r.task = { kind: 'rite', phase: 0, t: 0, targetId: c.id, x: c.x, y: c.y };
    r.job = 'farmer';
    expect(Motion.holdOf(g, r), '歩いて向かう間').toBeUndefined();
    r.task.phase = 1;
    for (const job of ['farmer', 'gatherer', 'hunter', 'watchman', 'carpenter'] as const) {
      r.job = job;
      expect(Motion.holdOf(g, r), job).toBe('pray');
    }
    r.task.t = 3.0;
    expect(Motion.workFrameOf(r, 'pray')).toBe(2);
    r.job = 'priest';
    expect(Motion.holdOf(g, r)).toBeUndefined();
  });

  test('司祭の弔い・清めは、祈りの一巡りに一度だけ両手を掲げ、残りは手を合わせている（拍子ごとに上げ下げしない）', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const [r, o] = g.rOf(s).filter((x) => x.age >= 18);
    r.inside = null;
    r.job = 'priest';
    const c = Funeral.addCorpse(g, o, false);
    for (const kind of ['rite', 'cleanse'] as const) {
      r.task = { kind, phase: 1, t: 0, targetId: c.id, x: c.x, y: c.y };
      const seen: number[] = [];
      for (let t = 0; t < Motion.PRAY_CYCLE * 2; t += 0.05) {
        r.task.t = t;
        r.anim = t * 2; // 拍子は進んでいても
        const f = Motion.workFrameOf(r, Motion.holdOf(g, r));
        if (seen[seen.length - 1] !== f) seen.push(f);
      }
      expect(seen, kind).toEqual([0, 1, 0, 1]);
    }
  });
});

describe('祈りの音', () => {
  test('司祭の癒しの音は、両手を天へ掲げている時にだけ、祈りの一巡りに一度鳴る', () => {
    const dt = 1 / 60;
    let n = 0;
    for (let t = 0; t < Motion.PRAY_CYCLE * 5; t += dt) {
      if (!Motion.prayChime(t, t + dt, true)) continue;
      n++;
      expect(Motion.priestFrame(t + dt)).toBe(0);
    }
    expect(n).toBe(5);
  });
});

describe('墓地・聖堂で祈る姿', () => {
  test('祈りに行く墓守・祓い手は、着くまでは歩き、着いたら片膝をついて手を合わせる（立ち尽くさない）', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const r = g.rOf(s).find((o) => o.age >= 18 && o.age < 50)!;
    r.inside = null;
    for (const job of ['gravekeeper', 'exorcist'] as const) {
      r.job = job;
      r.x = s.x; r.y = s.y;
      const to = { x: s.x + 24, y: s.y + 4 };
      r.task = { kind: 'pray', phase: 0, t: 0, targetId: -1, x: to.x, y: to.y };
      r.pathFor = '';
      let walked = false, prayed = false;
      for (let i = 0; i < 30 * 8 && r.task?.kind === 'pray'; i++) {
        g.update(1 / 30, null);
        if (r.task?.kind !== 'pray') break;
        if (r.task.t === 0) { walked ||= r.moving; expect(Motion.holdOf(g, r)).toBeUndefined(); }
        else {
          expect(r.state, job).toBe('work');
          expect(Motion.holdOf(g, r), job).toBe('pray');
          prayed = true;
        }
      }
      expect(walked, job).toBe(true);
      expect(prayed, job).toBe(true);
    }
  });
});

describe('刈り入れの姿', () => {
  test('実った畑では鍬を置いて穂を束ねて引き抜き、茎の音と藁くず。実る前は鍬で耕し、土の音と土くれ', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const b = g.bOf(s).find((o) => o.type === 'farm' && o.progress >= 1);
    expect(b).toBeDefined();
    const farm = b!;
    const r = g.rOf(s).find((o) => o.age >= 18 && o.age < 50)!;
    r.job = 'farmer'; r.inside = null;
    const work = (growth: number) => {
      farm.growth = growth;
      r.x = farm.x; r.y = farm.y;
      r.task = { kind: 'farm', phase: 1, t: 0, targetId: farm.id, x: farm.x, y: farm.y };
      const hold = Motion.holdOf(g, r);
      g.sfx.length = 0;
      const bits = new Set<string>();
      for (let i = 0; i < 30 * 3; i++) {
        g.update(1 / 30, null);
        for (const f of g.fx) if (f.kind === 'chips' && f.color) bits.add(f.color);
        if (r.task?.kind !== 'farm' || r.task.phase !== 1) break;
      }
      return { hold, sounds: new Set(g.sfx.filter((e) => e.x === r.x && e.y === r.y).map((e) => e.name)), bits };
    };
    const ripe = work(1);
    expect(ripe.hold).toBe('reap');
    expect(ripe.sounds.has('reap')).toBe(true);
    expect(ripe.sounds.has('hoe')).toBe(false);
    expect(ripe.bits.has('straw')).toBe(true);
    const young = work(0.3);
    expect(young.hold).toBeUndefined();
    expect(young.sounds.has('hoe')).toBe(true);
    expect(young.sounds.has('reap')).toBe(false);
    expect(young.bits.has('soil')).toBe(true);
  });
});

describe('畑で向く向き', () => {
  test('畑仕事の間は、歩いてきた向きによらず、畝に沿って畑の真ん中の側を向く', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const farm = g.bOf(s).find((o) => o.type === 'farm' && o.progress >= 1)!;
    const r = g.rOf(s).find((o) => o.age >= 18 && o.age < 50)!;
    r.job = 'farmer'; r.inside = null;
    const ca = Math.cos(farm.rot), sa = Math.sin(farm.rot);
    for (const [off, came] of [[-8, Math.PI / 2], [8, -Math.PI / 2], [-8, 0], [8, Math.PI]] as [number, number][]) {
      farm.growth = 0.3;
      r.x = farm.x + ca * off; r.y = farm.y + sa * off; r.heading = came;
      r.task = { kind: 'farm', phase: 1, t: 0, targetId: farm.id, x: r.x, y: r.y };
      g.update(1 / 30, null);
      const hx = Math.cos(r.heading), hy = Math.sin(r.heading);
      // 畝の向きにそろい（横へのずれがない）、畑の真ん中の側を向く。
      expect(Math.abs(hx * sa - hy * ca), `${off}`).toBeLessThan(1e-6);
      expect((hx * ca + hy * sa) * Math.sign(-off), `${off}`).toBeGreaterThan(0.99);
    }
  });
});

describe('攻撃の姿', () => {
  const at = (attackT: number, strikeT?: number) => ({ attackT, strikeT } as Resident);
  test('地面：溜め → 打つ → 当てた後に振り抜く → 戻る → 攻撃でない', () => {
    expect(Motion.attackFrame(at(0.1))).toBe(0);
    expect(Motion.attackFrame(at(Motion.MELEE_WIND + 0.05))).toBe(1);
    expect(Motion.attackFrame(at(0, 0.05))).toBe(2);
    expect(Motion.attackFrame(at(0, 0.2))).toBe(3);
    expect(Motion.attackFrame(at(0, 1))).toBe(-1);
    expect(Motion.attackFrame(at(0))).toBe(-1);
  });

  test('弓：つがえる → 引き絞る → 放つ → 下ろす。石：持ち上げる → 投げ下ろす → 振り下ろし切る → 戻る', () => {
    expect([0.05, 0.4].map((a) => Motion.attackFrame(at(a), 'bow'))).toEqual([0, 1]);
    expect([0.1, 0.3, 1].map((s) => Motion.attackFrame(at(0, s), 'bow'))).toEqual([2, 3, -1]);
    expect(Motion.attackFrame(at(0.2), 'stone')).toBe(0);
    expect([0.1, 0.3, 0.5, 1].map((s) => Motion.attackFrame(at(0, s), 'stone'))).toEqual([1, 2, 3, -1]);
  });
});

describe('屍者の振りの姿', () => {
  test('どの種類も、当たる前に振り下ろす姿を見せ、当たるまで溜めの姿を長く保つ', () => {
    for (const kind of Object.keys(USTATS) as (keyof typeof USTATS)[]) {
      const wind = USTATS[kind].wind;
      // 当たる直前の数刻み（1/60 秒）は振り下ろす姿。
      expect(Motion.undeadSwingFrame(wind - 1 / 60, wind), kind).toBe(1);
      expect(Motion.undeadSwingFrame(wind - 3 / 60, wind), kind).toBe(1);
      // 溜めの半ばと、振り下ろす秒より前は、まだ溜めの姿（振り下ろしたまま待たない）。
      expect(Motion.undeadSwingFrame(wind * 0.5, wind), kind).toBe(0);
      expect(Motion.undeadSwingFrame(wind - Motion.UNDEAD_STRIKE - 0.01, wind), kind).toBe(0);
    }
  });
});

describe('狩りの姿', () => {
  test('弓を上げる → 引き絞って狙う → 放つ → 弓を下ろす。初めの一矢は放つ姿から始めない', () => {
    expect([0.1, 0.9, 1.5, 2.1].map((t) => Motion.huntFrame({ t, n: 0 }))).toEqual([0, 0, 1, 1]);
    expect([0.1, 0.4, 0.9, 1.5].map((t) => Motion.huntFrame({ t, n: 1 }))).toEqual([2, 3, 0, 1]);
  });

  test('狩人は獲物の前で姿を変えながら射る。放つたびに弦の音と矢が出て、放った後は弓を下ろすまでその場に立つ', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const r = g.rOf(s).find((o) => o.age >= 18 && o.age < 50)!;
    r.job = 'hunter'; r.inside = null;
    // 獣は集落の輪の内にいないので、狩りは輪の外の野で見る。
    const p = standSpot(g, s.x, s.y, landR(s) + 120, (x, y) => Residents.canStand(g, x + 40, y))!;
    r.x = p.x; r.y = p.y;
    const an = { id: g.id(), kind: 'deer' as const, x: r.x + 40, y: r.y, heading: 0, hp: 999, vx: 0, vy: 0, state: 'idle' as const, t: 99, anim: 0, homeX: r.x + 40, homeY: r.y };
    g.animals.push(an);
    r.task = { kind: 'hunt', phase: 1, t: 0, n: 0, targetId: an.id, x: an.x, y: an.y };
    g.sfx.length = 0;
    const frames = new Set<number>();
    const arrows = new Set<object>();
    let shots = 0, stood = true;
    const at: { x: number; y: number }[] = []; // 射た所（射た後に人に押されて少しずれても、音と矢はその所から出る）
    for (let i = 0; i < 30 * 6; i++) {
      const n0 = r.task?.n ?? 0;
      g.update(1 / 30, null);
      if (r.task?.kind !== 'hunt') break;
      if (r.state === 'work') frames.add(Motion.workFrameOf(r));
      for (const f of g.fx) if (f.kind === 'arrow') arrows.add(f);
      if ((r.task.n ?? 0) > n0) {
        shots++;
        at.push({ x: r.x, y: r.y });
        // 射た直後：獲物は逃げ出しても、狩人は放った姿のまま
        g.update(1 / 30, null);
        if (r.state !== 'work' || Motion.workFrameOf(r) !== 2) stood = false;
        // 次の矢を見るため、獲物を元の所へ戻して立たせる
        an.x = r.x + 40; an.y = r.y; an.state = 'idle'; an.t = 99; an.hp = 999;
      }
    }
    expect(shots).toBeGreaterThanOrEqual(2);
    expect([...frames].sort()).toEqual([0, 1, 2, 3]);
    const shotAt = (x: unknown, y: unknown) => at.some((p) => p.x === x && p.y === y);
    expect(g.sfx.filter((e) => e.name === 'bow' && shotAt(e.x, e.y)).length).toBe(shots);
    expect([...arrows].filter((f) => shotAt((f as { x: number }).x, (f as { y: number }).y)).length).toBe(shots);
    expect(stood).toBe(true);
  });
});

describe('剣の弧（騎士・主人公）', () => {
  // 剣の跡は、振りかぶった剣先から打つ姿の剣先までを通る（前は体の前を水平に薙ぐ決まった形と、地面の扇だった）。
  const near = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const tip = (h: number[], d: number[], len: number) => { const l = Math.hypot(d[0], d[1], d[2]); return h.map((v, i) => v + (d[i] / l) * len); };

  test('騎士の弧は、振りかぶった剣先で始まり、打つ姿の剣先で終わる', async () => {
    const { knTrail, rigOf } = await import('../../src/art/stack/knight');
    const tr = knTrail('attack', 1)!;
    const a = rigOf('shield', 'attack', 0), b = rigOf('shield', 'attack', 1);
    expect(near(tr[0].p, tip(a.handR, a.sword, 12.6))).toBeLessThan(0.01);
    expect(near(tr[tr.length - 1].p, tip(b.handR, b.sword, 12.6))).toBeLessThan(0.01);
    // 剣先は手からいつも同じ長さ（刃を回して振る）。弧は頭の上から前へ下りる。
    expect(tr[0].p[2]).toBeGreaterThan(tr[tr.length - 1].p[2] + 10);
    expect(knTrail('attack', 0)).toBeNull();
    expect(knTrail('attack', 2)).toBeNull();
  });

  test('主人公の剣の弧は、打つ姿の剣先（9.6 の長さ）で終わる', async () => {
    const { heroTrail } = await import('../../src/art/stack/hero');
    const { rigHero } = await import('../../src/art/stack/resgear');
    const l = { sex: 'm', age: 'adult', job: 'gatherer', hair: 0, skin: 0, cloth: 0 } as never;
    const b = rigHero(l, 'shield', 'attack', 1, 'sword');
    const tr = heroTrail(l, 'shield', 'sword', 'attack', 1)!;
    expect(near(tr[tr.length - 1].p, tip(b.handR, b.tool, 9.6))).toBeLessThan(0.01);
  });
  test('主人公が剣を振っても、地面の扇は出さない（当てた時の閃きだけ）', () => {
    const g = newGame();
    noRaids(g);
    const k = g.body;
    const u = g.spawnUndead('zombie', k.x + 20 * Math.cos(k.facing), k.y + 20 * Math.sin(k.facing), -1);
    u.hp = 1e5;
    const kinds = new Set<string>();
    k.action = 'attack'; k.actionT = 0; k.hitDone = false;
    for (let i = 0; i < 30; i++) { g.update(1 / 30, null); for (const f of g.fx) kinds.add(f.kind); }
    // 一撃で出るのは、当たりの閃き・血・地面の血の跡だけ（主人公の足元に描く物はない）。
    expect([...kinds].sort()).toEqual(['blood', 'impact', 'stain']);
    expect(g.fx.every((f) => f.x !== k.x || f.y !== k.y)).toBe(true);
  });
});

describe('騎士が木を伐る・石を割る姿', () => {
  test('住民と同じ 4 フレーム：溜めで右の肩の後ろへ引き（斧は胴をひねる）、打つ姿は体の前。両手とも柄を握る', async () => {
    const { rigWork, knWorkTrail } = await import('../../src/art/stack/knight');
    for (const hold of ['axe', 'pick'] as const) {
      const up = rigWork(hold, 1), hit = rigWork(hold, 2);
      expect(hit.handR[1]).toBeGreaterThan(3); // 打つ時は体の前
      expect(up.handR[1]).toBeLessThan(hit.handR[1] - 3); // 溜めは後ろへ引く
      if (hold === 'axe') { expect(up.twist!).toBeGreaterThan(0.5); expect(hit.handR[2]).toBeLessThan(20); } // 腰の高さを横へ
      else expect(up.handR[2]).toBeGreaterThan(24); // 頭の上から
      for (let f = 0; f < 4; f++) {
        const r = rigWork(hold, f), d = [r.handL[0] - r.handR[0], r.handL[1] - r.handR[1], r.handL[2] - r.handR[2]];
        const len = Math.hypot(d[0], d[1], d[2]), t = r.tool!, along = -(d[0] * t[0] + d[1] * t[1] + d[2] * t[2]) / Math.hypot(t[0], t[1], t[2]);
        expect(along).toBeCloseTo(len, 3); // 左手は柄の上（右手から柄の尻の側）
      }
      expect(knWorkTrail(hold, 2)).not.toBeNull();
      expect(knWorkTrail(hold, 1)).toBeNull();
    }
    // 槌は片手で振り上げて打ち下ろす。
    const up = rigWork('hammer', 1), hit = rigWork('hammer', 2);
    expect(up.handR[2]).toBeGreaterThan(hit.handR[2] + 6);
    expect(hit.handR[1]).toBeGreaterThan(3);
  });
});

describe('槍の突き（§38）', () => {
  const near = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const tip = (h: number[], d: number[], len: number) => { const l = Math.hypot(d[0], d[1], d[2]); return h.map((v, i) => v + (d[i] / l) * len); };
  const watch = { sex: 'm', age: 'adult', job: 'watchman', hair: 0, skin: 0, cloth: 0 } as const;

  test('見張りの突き：溜めで大きく引き、突く姿では腕を伸ばし切る。突き切った姿を少し残す', async () => {
    const { thrustRig } = await import('../../src/art/stack/resgear');
    const at = (f: number, aim = 0) => { const r = { handR: [0, 0, 0], handL: [0, 0, 0], tool: [0, 0, 1], crouch: 0, bob: 0, lean: 0, stride: [0, 0], lift: [0, 0] } as never as Parameters<typeof thrustRig>[0]; thrustRig(r, f, 0.9, aim); return r; };
    const pull = at(0), hit = at(1), hold = at(2);
    expect(hit.handR[1] - pull.handR[1]).toBeGreaterThan(8); // 前へ大きく踏み出す
    expect(hold.handR[1]).toBeGreaterThan(pull.handR[1] + 6); // 突き切った姿のまま
    expect(hit.handR[1]).toBeGreaterThan(hold.handR[1]);
    // 穂先は前へ向いたまま（立てない）。
    expect(hit.tool[1]).toBeGreaterThan(0.85);
  });

  test('低い敵へは斜め下、宙の鴉へは斜め上へ突く（当たりの決まりは変えない）', async () => {
    const { thrustRig } = await import('../../src/art/stack/resgear');
    const at = (aim: number) => { const r = { handR: [0, 0, 0], handL: [0, 0, 0], tool: [0, 0, 1], crouch: 0, bob: 0, lean: 0, stride: [0, 0], lift: [0, 0] } as never as Parameters<typeof thrustRig>[0]; thrustRig(r, 1, 0.9, aim); return r; };
    expect(at(-1).tool[2]).toBeLessThan(-0.3);
    expect(at(1).tool[2]).toBeGreaterThan(0.3);
    expect(Math.abs(at(0).tool[2])).toBeLessThan(0.1);
  });

  test('狙う高さは、前にいるいちばん近い敵で決まる（犬・甲虫・地を這う虫は低い。舞う鴉は高い）', () => {
    const g = newGame();
    noRaids(g);
    g.undead.length = 0;
    const x = g.body.x, y = g.body.y;
    expect(Motion.aimAt(g, x, y, 0, 40)).toBeUndefined();
    const dog = g.spawnUndead('dog', x + 20, y, -1);
    expect(Motion.aimAt(g, x, y, 0, 40)).toBe(-1);
    expect(Motion.aimAt(g, x, y, Math.PI, 40)).toBeUndefined(); // 背の方の敵は見ない
    dog.x = x + 35;
    const z = g.spawnUndead('zombie', x + 15, y, -1);
    expect(Motion.aimAt(g, x, y, 0, 40)).toBeUndefined();
    z.x = x + 60;
    const crow = g.spawnUndead('crow', x + 10, y, -1);
    crow.fly = 8;
    expect(Motion.aimAt(g, x, y, 0, 40)).toBe(1);
  });

  test('槍を持った主人公も、剣のように振り下ろさず突く（跡は穂先の先へ伸びる筋）', async () => {
    const { heroTrail } = await import('../../src/art/stack/hero');
    const { rigHero } = await import('../../src/art/stack/resgear');
    const b = rigHero(watch as never, 'shield', 'attack', 1, 'spear');
    expect(b.thrust).toBe(true);
    const tr = heroTrail(watch as never, 'shield', 'spear', 'attack', 1)!;
    const end = tr[tr.length - 1].p;
    expect(near(end, tip(b.handR, b.tool, 12.6))).toBeGreaterThan(4); // 穂先より先まで
    expect(end[1]).toBeGreaterThan(b.handR[1] + 12.6);
  });
});

describe('仕事から帰る姿', () => {
  test('夕暮れに木を伐っていた住民は、家へ帰る者も夜番の持ち場へ行く者も、斧を振る姿のまま歩かない', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const rs = g.rOf(s).filter((o) => o.alive && o.age >= 15 && o.job !== 'watchman' && o.job !== 'knight');
    // 夕暮れの直前へ飛ばし、皆を木を伐る最中にして、帰り道・持ち場への道を見る。
    g.clock.t = Math.max(g.clock.t, dayLen(g.cal, g.clock.day) - 0.2);
    for (const r of rs) { atWork(g, s, r, 'chop'); r.state = 'work'; r.moving = false; }
    let walked = 0, bad = 0;
    run(g, 20, {
      each: () => {
        for (const r of rs) if (r.inside == null && r.moving) { walked++; if (r.state === 'work') bad++; }
      },
    });
    expect(walked).toBeGreaterThan(0);
    expect(bad).toBe(0);
  });
});

describe('前の行動の姿を引きずらない', () => {
  /** 歩いている間に描かれた姿（攻撃・働く姿で歩いたら、その数を返す）。 */
  const watchWalk = (g: Game, rs: Resident[], sec: number, also?: () => void) => {
    let walked = 0, bad = 0;
    // 1 フレーム進めた後の姿を見る（until は進めた後に呼ばれる）。
    run(g, sec, {
      each: also,
      until: () => {
        for (const r of rs) {
          if (r.inside != null || !r.alive || !r.moving) continue;
          walked++;
          const p = Motion.groundPose(g, r).pose;
          if (p === 'attack' || p === 'work') bad++;
        }
        return false;
      },
    });
    return { walked, bad };
  };

  test('槍を引きかけたまま夜が明けた夜番は、構えた姿のまま家へ歩かない', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    const duty = Watch.dutyOf(g, s).map((id) => g.resident(id)!).filter((r) => r && r.alive);
    expect(duty.length).toBeGreaterThan(0);
    // 敵と打ち合う最中に夜が明けた所（構えの途中・溜め）にする。
    jumpToDawn(g);
    for (const r of duty) { if (r.inside != null) leaveOf(g, r); r.state = 'fight'; r.attackT = 0.2; r.moving = false; }
    const { walked, bad } = watchWalk(g, duty, 15);
    expect(walked).toBeGreaterThan(0);
    expect(bad).toBe(0);
  });

  test('深手で聖堂へ退く見張りは、槍を構えた姿のまま歩かない', () => {
    const g = newGame();
    const s = village(g);
    jumpToDusk(g);
    run(g, 1);
    const w = g.rOf(s).find((r) => r.job === 'watchman' && r.age >= 15 && r.alive)!;
    expect(w).toBeDefined();
    if (w.inside != null) w.inside = null;
    g.watchPerch.delete(w.id);
    w.x = s.x + 20; w.y = s.y + 20;
    w.state = 'fight'; w.attackT = 0.2; w.hp = 25;
    const { walked, bad } = watchWalk(g, [w], 6, () => { w.hp = Math.min(w.hp, 25); });
    expect(walked).toBeGreaterThan(0);
    expect(bad).toBe(0);
  });

  test('鴉へ弓を引きかけたまま日が暮れた狩人は、引いた姿のまま家へ歩かない', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    // 夜番に当たらない狩人（夜番は持ち場で敵がいなければ構えを解く）。
    const duty = Watch.dutyOf(g, s);
    const r = g.rOf(s).find((o) => o.age >= 18 && o.age < 50 && o.job !== 'watchman' && !duty.includes(o.id))!;
    r.job = 'hunter'; r.inside = null;
    r.x = s.x + 30; r.y = s.y + 30;
    g.clock.t = Math.max(g.clock.t, dayLen(g.cal, g.clock.day) - 0.2);
    r.state = 'fight'; r.attackT = 0.3; r.moving = false;
    g.crowShot.set(r.id, g.clock.day * 1e4 + g.clock.t + 0.5);
    const { walked, bad } = watchWalk(g, [r], 15);
    expect(walked).toBeGreaterThan(0);
    expect(bad).toBe(0);
  });

  test('集落が数字に畳まれて止まった住民は、働く姿・構えた姿のまま立っていない', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const [a, b] = g.rOf(s).filter((o) => o.age >= 18 && o.job !== 'knight' && o.id !== g.heroRid);
    atWork(g, s, a, 'chop'); a.state = 'work'; a.moving = false;
    b.inside = null; b.state = 'fight'; b.attackT = 0.2; b.moving = false;
    teleport(g, s.x + 5000, s.y);
    expect(g.detailed.has(s.id)).toBe(false);
    expect(Motion.groundPose(g, a).pose).toBe('idle');
    expect(Motion.groundPose(g, b).pose).toBe('idle');
  });

  test('打たれた直後に集落が数字に畳まれても、のけぞった姿のまま立っていない', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const r = g.rOf(s).find((o) => o.age >= 18 && o.job !== 'knight' && o.id !== g.heroRid)!;
    r.inside = null;
    hurtResident(g, r, 1, 'zombie');
    expect(Motion.groundPose(g, r).pose).toBe('hurt');
    teleport(g, s.x + 5000, s.y);
    expect(g.detailed.has(s.id)).toBe(false);
    expect(Motion.groundPose(g, r).pose).toBe('idle');
  });
});

describe('打たれた住民はのけぞる', () => {
  test('働いている住民は、打たれた直後にのけぞり、間もなく元の姿へ戻る', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const r = g.rOf(s).find((o) => o.age >= 18 && o.job !== 'knight' && o.id !== g.heroRid)!;
    atWork(g, s, r, 'chop'); r.state = 'work';
    expect(Motion.groundPose(g, r).pose).toBe('work');
    hurtResident(g, r, 1, 'zombie');
    expect(Motion.groundPose(g, r).pose).toBe('hurt');
    r.hurtT = Math.max(0, r.hurtT - 0.29);
    expect(Motion.groundPose(g, r).pose).toBe('work');
  });

  test('振っている最中に打たれた住民は、振りを止めた姿にしない', () => {
    const g = newGame();
    const s = village(g);
    toDay(g);
    const r = g.rOf(s).find((o) => o.age >= 18 && o.job !== 'knight' && o.id !== g.heroRid)!;
    r.inside = null; r.state = 'fight'; r.attackT = 0.2;
    expect(Motion.groundPose(g, r).pose).toBe('attack');
    hurtResident(g, r, 1, 'zombie');
    expect(Motion.groundPose(g, r).pose).toBe('attack');
  });
});
