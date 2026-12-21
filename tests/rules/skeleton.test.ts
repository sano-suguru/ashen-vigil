// 骸骨兵の盾（設計書 §12・§28）：盾は向いている側から来る一撃を受ける（左右およそ 69°）。
// 誰かを狙っている時はその者の方を、誰も狙わずうろついている時は動きの向き（u.heading、斜めも含む角度）を向いているとみなす。
// スプライトは 16 方向の立体で同じ向きに描くので、斜めに歩く骸骨兵は、斜め前から斬れば受け、斜め後ろから斬れば通る。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import type { Undead } from '../../src/game/types';
import type { BodyInput } from '../../src/game/body';
import * as UndeadSys from '../../src/game/undead';
import * as Residents from '../../src/game/residents';
import * as Npc from '../../src/game/npc';
import { USTATS } from '../../src/game/undead';
import { newGame, run, noRaids, toDay, jumpToDusk } from '../helpers/game';
import { angleDiff } from '../../src/core/math';
import { N_FREE } from '../../src/world/world';

/** 集落の北西の斜め（330 から外へ）で、まわりの開けた所（木や岩のマスに置かない）。 */
function northwestOf(g: Game): { x: number; y: number } {
  for (let d = 330; d < 480; d += 4) {
    const x = g.home.x - d, y = g.home.y - d;
    let open = true;
    for (let dy = -16; dy <= 16 && open; dy += 8) for (let dx = -16; dx <= 16 && open; dx += 8) open = g.world.nav[g.world.cellOf(x + dx, y + dy)] === N_FREE;
    if (open) return { x, y };
  }
  throw new Error('北西に開けた所がない');
}

/** 集落から離れた所に骸骨兵を一体置く（主人公は遠くへ）。 */
function skeletonAt(g: Game): Undead {
  noRaids(g);
  toDay(g);
  g.body.x = g.home.x - 900; g.body.y = g.home.y;
  return g.spawnUndead('skeleton', g.home.x + 900, g.home.y, -1);
}

/**
 * 誰も狙っていない骸骨兵（動きの向き heading）を、主人公が角度 from の側から一度斬る。
 * 斬り終えた時の [体力の減り, 構えの減り] を返す。
 */
function strikeFrom(heading: number, from: number): [number, number] {
  const g = newGame();
  const u = skeletonAt(g);
  const k = g.body;
  const sx = u.x, sy = u.y;
  k.x = sx + Math.cos(from) * 14; k.y = sy + Math.sin(from) * 14; k.facing = from + Math.PI;
  const hold = () => {
    u.burnT = 0; u.x = sx; u.y = sy; u.heading = heading;
    u.targetKind = 'none'; u.targetId = -1; u.cooldown = 9; u.winding = false; u.staggerT = 0;
  };
  const input = (): BodyInput => ({ mx: 0, my: 0, aimX: sx, aimY: sy, attack: k.action !== 'attack', block: false, dodge: false, swap: false });
  run(g, 0.05, { input, each: hold });
  run(g, 1, { each: hold, until: () => k.action !== 'attack' });
  return [USTATS.skeleton.hp - u.hp, USTATS.skeleton.guard - u.guard];
}

describe('骸骨兵の盾', () => {
  const diag = Math.PI / 4; // 右下へ斜めに歩く

  test('斜めに歩く骸骨兵を、斜め前（動きの向きから 0.9 ほど横）から斬ると、盾で受ける', () => {
    // 4 方向に丸めた向き（右か下）では、どちらでも 1.2 の外になる角度。
    for (const side of [-1, 1]) {
      const [hp, guard] = strikeFrom(diag, diag + side * 0.9);
      expect(guard).toBeGreaterThan(0);
      expect(hp).toBe(0);
    }
  });

  test('斜め後ろから斬ると、盾に当たらず体に通る', () => {
    for (const off of [Math.PI, Math.PI - 0.6, Math.PI + 0.6]) {
      const [hp, guard] = strikeFrom(diag, diag + off);
      expect(hp).toBeGreaterThan(0);
      expect(guard).toBe(0);
    }
  });

  test('真横（動きの向きから 90°）は、盾の外', () => {
    const [hp, guard] = strikeFrom(diag, diag + Math.PI / 2);
    expect(hp).toBeGreaterThan(0);
    expect(guard).toBe(0);
  });

  test('動きの向きは、実際に動いた向きと同じ角度になる（4 方向に丸めない）', () => {
    const g = newGame();
    noRaids(g);
    jumpToDusk(g);
    // 集落の斜め（北西）に骸骨兵を置き、夜の集落へ歩かせる。
    const at = northwestOf(g);
    const u = UndeadSys.spawn(g, 'skeleton', at.x, at.y, -1);
    u.sid = g.home.id;
    // 流れは隣のマスの真ん中へ順に向かうので、細かく見ると動きはジグザグになり、向きはその平均を向く（undead.ts の FLOW_FACE_EASE）。
    // 動いた向きは、ジグザグを均す長さ（0.5 秒）の歩みで見る。
    let checked = 0, diagonal = 0;
    for (let i = 0; i < 48 && checked < 12; i++) {
      const x0 = u.x, y0 = u.y;
      run(g, 0.5);
      // 狙う者を見つけたら、向きは狙う者の方になる（ここで見るのは、流れに沿って歩く間の向き）。
      if (u.deadT > 0 || u.targetKind !== 'none') break;
      const dx = u.x - x0, dy = u.y - y0;
      if (Math.hypot(dx, dy) < 5) continue;
      // 木や岩に沿って滑った歩みは、向き（進もうとした向き）と動いた向きがずれるので数えない。
      if (g.world.props.some((p) => p.r > 0 && !p.hidden && Math.hypot(p.x - u.x, p.y - u.y) < p.r + 12)) continue;
      const moved = Math.atan2(dy, dx);
      expect(Math.abs(Math.atan2(Math.sin(u.heading - moved), Math.cos(u.heading - moved)))).toBeLessThan(0.35);
      // 4 方向のちょうど真ん中あたり（斜め）を向いていた回数。
      if (Math.abs(((u.heading % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2) - Math.PI / 4) < 0.3) diagonal++;
      checked++;
    }
    expect(checked).toBeGreaterThan(10);
    expect(diagonal).toBeGreaterThan(0);
  });
});

describe('見張りが崩す盾', () => {
  test('見張り・夜番の槍で盾が崩れた骸骨兵も、主人公が崩した時と同じく構えが崩れ、よろめきの後に構えの続きから打たない', () => {
    const g = newGame();
    const u = skeletonAt(g);
    u.guard = 1; u.winding = true; u.attackT = 0.3;
    u.targetKind = 'none'; u.heading = Math.PI; // 打った者（西）の方を向いている
    Residents.strikeFoe(g, u, 14, 0, 'pierce');
    expect(u.guard).toBe(0);
    expect(u.staggerT).toBeGreaterThan(0);
    expect(u.winding).toBe(false);
  });
});

describe('住民・騎士の一撃と盾（主人公の剣と同じ決まり）', () => {
  /** 誰も狙わず東を向いた、kind の盾持ちを置く。 */
  function guarded(g: Game, kind: 'skeleton' | 'deadknight'): Undead {
    const u = skeletonAt(g);
    if (kind !== 'skeleton') { u.kind = kind; u.hp = USTATS[kind].hp; u.maxGuard = u.guard = USTATS[kind].guard; }
    u.targetKind = 'none'; u.heading = 0; u.staggerT = 0;
    return u;
  }

  for (const kind of ['skeleton', 'deadknight'] as const) {
    test(`見張りの槍は、${kind} の向いている側からなら盾に受けられて構えが削れ、後ろからなら体力に通る`, () => {
      const g = newGame();
      const u = guarded(g, kind);
      const hp = u.hp, guard = u.guard;
      // 正面（東）から突く：打った者から敵への向きは西向き。
      Residents.strikeFoe(g, u, 14, Math.PI, 'pierce');
      expect(u.hp).toBe(hp);
      expect(u.guard).toBe(guard - 14);
      // 後ろ（西）から突く。
      Residents.strikeFoe(g, u, 14, 0, 'pierce');
      expect(u.hp).toBeLessThan(hp);
      expect(u.guard).toBe(guard - 14);
    });

    test(`騎士の剣も、${kind} の向いている側からなら盾に受けられ、後ろからなら体力に通る`, () => {
      const g = newGame();
      const u = guarded(g, kind);
      const n = Npc.create(g, g.home);
      const hp = u.hp, guard = u.guard;
      n.x = u.x + 20; n.y = u.y; // 正面
      Npc.swing(g, n, u);
      expect(u.hp).toBe(hp);
      expect(u.guard).toBeLessThan(guard);
      const g2 = u.guard;
      n.x = u.x - 20; // 後ろ
      Npc.swing(g, n, u);
      expect(u.hp).toBeLessThan(hp);
      expect(u.guard).toBe(g2);
    });
  }

  test('間合いの中で次の一撃を待つ盾持ちは、狙う者の方へ向き直る。後ろから打つ見張りの槍は体力に通り、狙われている側から打てば盾に受けられる', () => {
    const g = newGame();
    const u = guarded(g, 'deadknight');
    const r = g.residents.find((o) => o.alive)!;
    const hold = () => {
      r.inside = null; r.x = u.x + 15; r.y = u.y; r.task = null; // 東の住民を狙い、間合いの中で待つ
      u.targetKind = 'resident'; u.targetId = r.id; u.cooldown = 9; u.winding = false;
    };
    hold();
    u.heading = Math.PI / 2; // 動きの向きは南
    run(g, 1, { each: hold }); // 向き直る速さは種類ごと（USTATS.turn）。90° は 1 秒で回り切る
    expect(Math.abs(u.heading)).toBeLessThan(0.2); // 東へ向き直った
    const hp = u.hp, guard = u.guard;
    Residents.strikeFoe(g, u, 14, 0, 'pierce'); // 西（後ろ）から
    expect(u.hp).toBeLessThan(hp);
    expect(u.guard).toBe(guard);
    Residents.strikeFoe(g, u, 14, Math.PI, 'pierce'); // 東（狙われている側）から
    expect(u.guard).toBe(guard - 14);
  });

  test('構えを持つ主も盾で受ける。構えのない主は受けない', () => {
    const g = newGame();
    const u = guarded(g, 'skeleton');
    u.kind = 'sourcelord';
    u.boss = 'x' as unknown as Undead['boss'];
    u.maxGuard = u.guard = 80;
    expect(UndeadSys.guardsFrom(u, 0)).toBe(true);
    expect(UndeadSys.guardsFrom(u, Math.PI)).toBe(false);
    u.maxGuard = 0;
    expect(UndeadSys.guardsFrom(u, 0)).toBe(false);
  });
});

describe('向き直る速さ（§28）', () => {
  /** 骸骨兵（kind を替えられる）の位置を止め、主人公を角度 from の側、間 d に置いて狙わせ続ける。 */
  function facing(kind: 'skeleton' | 'deadknight' | 'zombie', from: number, d: number, cooldown: number) {
    const g = newGame();
    const u = skeletonAt(g);
    if (kind !== 'skeleton') { u.kind = kind; u.hp = USTATS[kind].hp; u.maxGuard = u.guard = USTATS[kind].guard; }
    const sx = u.x, sy = u.y, k = g.body;
    u.heading = 0; u.staggerT = 0;
    const hold = (pin = true) => {
      u.burnT = 0;
      if (pin) { u.x = sx; u.y = sy; }
      k.x = sx + Math.cos(from) * d; k.y = sy + Math.sin(from) * d;
      u.targetKind = 'body'; u.targetId = 0;
      if (cooldown > 0) { u.cooldown = cooldown; u.winding = false; }
    };
    hold();
    return { g, u, hold, sx, sy };
  }

  test('盾を持つ者ほど遅く向き直り、守りの長はどれよりも遅い。身軽な者はすぐ向く', () => {
    expect(USTATS.skeleton.turn).toBeLessThan(USTATS.zombie.turn);
    expect(USTATS.deadknight.turn).toBeLessThan(USTATS.skeleton.turn);
    for (const kind of ['skeleton', 'deadknight', 'armor', 'sourcelord'] as const) expect(UndeadSys.WARDEN.turn).toBeLessThan(USTATS[kind].turn);
    for (const kind of ['wraith', 'dog', 'werewolf', 'crow'] as const) expect(USTATS[kind].turn).toBe(Infinity);
  });

  test('背後に回られた骸骨兵は、向き直るまでの間は後ろからの一撃を盾で受けず、向き直れば受ける', () => {
    const { g, u, hold } = facing('skeleton', Math.PI, 15, 9); // 東を向いた骸骨兵の真後ろ（西）、間合いの中
    run(g, 0.3, { each: hold });
    expect(UndeadSys.guardsFrom(u, Math.PI)).toBe(false); // 0.3 秒ではまだ横を向いている
    expect(Math.abs(angleDiff(u.heading, Math.PI))).toBeGreaterThan(1.2);
    run(g, 0.7, { each: hold });
    expect(UndeadSys.guardsFrom(u, Math.PI)).toBe(true); // 1 秒で振り向いた
  });

  test('屍騎士は骸骨兵より長く背を斬らせる', () => {
    const left = (kind: 'skeleton' | 'deadknight') => {
      const { g, u, hold } = facing(kind, Math.PI, 15, 9);
      let t = 0;
      while (!UndeadSys.guardsFrom(u, Math.PI) && t < 3) { run(g, 0.05, { each: hold }); t += 0.05; }
      return t;
    };
    expect(left('deadknight')).toBeGreaterThan(left('skeleton') + 0.15);
  });

  test('背を向けた獲物には、向き直ってから振りかぶる（背を向けたまま振り始めない）', () => {
    const { g, u, hold } = facing('skeleton', Math.PI, 15, 0);
    let windAt = -1;
    for (let t = 0; t < 2 && windAt < 0; t += 0.05) {
      run(g, 0.05, { each: hold });
      if (u.winding) windAt = t;
    }
    expect(windAt).toBeGreaterThan(0.4); // 180° から WIND_FACE の内まで向き直ってから振る
    expect(Math.abs(angleDiff(u.heading, Math.PI))).toBeLessThanOrEqual(UndeadSys.WIND_FACE + 1e-6);
  });

  test('真後ろの獲物を追う時は、その場で向き直ってから歩き出す（後ろ歩きで寄らない）', () => {
    const { g, u, hold, sx } = facing('skeleton', Math.PI, 60, 9);
    run(g, 0.2, { each: () => hold(false) });
    expect(sx - u.x).toBeLessThan(1); // まだほとんど寄っていない
    run(g, 1, { each: () => hold(false) });
    expect(sx - u.x).toBeGreaterThan(5); // 向き直った後は寄る
    expect(Math.abs(angleDiff(u.heading, Math.PI))).toBeLessThan(0.3);
  });

  test('その場で向き直る間だけ、向き直っている最中とみなす（描く側が足を踏み替える姿を選ぶ）', () => {
    const { g, u, hold } = facing('skeleton', Math.PI, 15, 9);
    run(g, 0.2, { each: hold });
    expect(UndeadSys.turningInPlace(g, u)).toBe(true);
    run(g, 1.2, { each: hold });
    expect(UndeadSys.turningInPlace(g, u)).toBe(false); // 向き直り終えた
    u.kind = 'wraith'; u.heading = 0;
    expect(UndeadSys.turningInPlace(g, u)).toBe(false); // すぐ向く者は踏み替えない
  });

  /**
   * 主人公が骸骨兵と 10 秒戦い、背に通った一撃を数える（構えは毎フレーム戻し、回り込みだけを見る）。
   * rel があれば、振りかぶりを見るたびに、骸骨兵から見て相対角 rel の向きへ跳ぶ。どちらでも、剣の届く所まで寄って斬り続ける。
   */
  function backCuts(rel: number | null): number {
    const g = newGame();
    const u = skeletonAt(g);
    const k = g.body;
    u.hp = u.maxHp = 9999; k.x = u.x + 18; k.y = u.y;
    u.heading = 0; u.targetKind = 'body'; u.targetId = 0; u.cooldown = 0.5;
    let cuts = 0, hp = u.hp, wasWind = false, dodge = false;
    const each = () => {
      u.burnT = 0; u.targetKind = 'body';
      if (u.guard >= u.maxGuard && u.hp < hp) cuts++;
      u.guard = u.maxGuard; u.staggerT = 0; hp = u.hp;
      k.hp = k.maxHp; k.stamina = k.maxStamina;
      if (u.winding && !wasWind && rel != null) dodge = true;
      if (k.action === 'dodge') dodge = false;
      wasWind = u.winding;
    };
    const input = (): BodyInput => {
      const d = Math.hypot(k.x - u.x, k.y - u.y), r = Math.atan2(k.y - u.y, k.x - u.x);
      const base = { aimX: u.x, aimY: u.y, block: false, swap: false, dodge: false, attack: false, mx: 0, my: 0 };
      if (dodge) return { ...base, mx: Math.cos(r + rel!), my: Math.sin(r + rel!), dodge: true };
      if (d > 30) return { ...base, mx: (u.x - k.x) / d, my: (u.y - k.y) / d };
      return { ...base, attack: k.action === 'none' && !u.winding };
    };
    run(g, 10, { input, each, step: 1 / 60, keepKnight: false });
    return cuts;
  }

  test('振りかぶりを見て斜め後ろへ跳び、寄って斬ると、向き直られる前に背へ通る。正面で斬り続けるより多く通る', () => {
    const front = backCuts(null), behind = backCuts(2.6);
    expect(behind).toBeGreaterThanOrEqual(2);
    expect(behind).toBeGreaterThan(front);
  });
});
