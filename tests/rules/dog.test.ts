// 屍犬（設計書 §28）：一匹は弱く速い。三〜四匹の群れで回り込み、身を沈める予兆の後に飛びかかる。
// 火を怖がり（灯りに入らず、松明を持つ主人公に近づかない）、群れの半分が倒れると残りは逃げる。
import { describe, expect, test } from 'vitest';
import type { Game } from '../../src/game/game';
import * as UndeadSys from '../../src/game/undead';
import { USTATS, PACK } from '../../src/game/undead';
import { B_BATTLE, B_FARM } from '../../src/world/terrain';
import { newGame, run, noRaids, jumpToDusk } from '../helpers/game';

/** 夜の、集落から離れたひらけた所に主人公を立たせ、少し離れた所に群れを出す。 */
function packNearBody(g: Game, n: number, offhand: 'shield' | 'torch' = 'shield'): ReturnType<typeof UndeadSys.spawnPack> {
  noRaids(g);
  jumpToDusk(g);
  expect(g.night).toBe(true);
  // 集落から離れた所の地面を自分で平らにする（木・岩・水をどける）。
  const x = g.home.x + 900, y = g.home.y, w = g.world;
  for (let dy = -120; dy <= 120; dy += 4) for (let dx = -120; dx <= 120; dx += 4) {
    const k = w.cellOf(x + dx, y + dy);
    w.baseNav[k] = 0; w.nav[k] = 0; w.navOwner[k] = -1; w.propCell[k] = -1;
  }
  w.baseVersion++;
  g.body.x = x; g.body.y = y; g.body.offhand = offhand;
  const pack = UndeadSys.spawnPack(g, g.home, { x: x + 80, y, r: 20 }, n);
  for (const u of pack) { u.targetKind = 'body'; u.x = x + 80; u.y = y + (u.slot ?? 0) * 3; }
  return pack;
}

/** 群れが的を見失わないように、毎フレーム的を主人公に保つ（ほかの者を狙わせない）。 */
const holdTarget = (g: Game) => () => { for (const u of g.undead) { u.burnT = 0; if (u.kind === 'dog' && u.flee == null) u.targetKind = 'body'; } };

describe('屍犬', () => {
  test('一匹は屍者より弱く、ずっと速い', () => {
    expect(USTATS.dog.hp).toBeLessThan(USTATS.zombie.hp);
    expect(USTATS.dog.speed).toBeGreaterThan(USTATS.zombie.speed * 1.5);
  });

  test('群れは同じ番号で出て、受け持ちの向き（正面・左・右・背後）が分かれる', () => {
    const g = newGame();
    const pack = packNearBody(g, 4);
    expect(new Set(pack.map((u) => u.pack)).size).toBe(1);
    expect(new Set(pack.map((u) => u.slot)).size).toBe(4);
  });

  test('群れは主人公のまわりへ回り込む（正面からだけ来ない）', () => {
    const g = newGame();
    const pack = packNearBody(g, 4);
    const kx = g.body.x, ky = g.body.y;
    run(g, 3, { each: () => { holdTarget(g)(); g.body.x = kx; g.body.y = ky; } });
    const angles = pack.map((u) => Math.atan2(u.y - ky, u.x - kx));
    // 群れが来た向き（右）の反対側（左）にも回った犬がいる
    expect(angles.some((a) => Math.abs(a) > 1.6)).toBe(true);
  });

  test('間合いに入ると身を沈める予兆の後に飛びかかって噛みつく', () => {
    const g = newGame();
    const [u] = packNearBody(g, 1);
    u.x = g.body.x + 30; u.y = g.body.y; u.flankT = PACK.flankMax + 1;
    const hp = g.body.hp;
    run(g, 0.1, { keepKnight: false, each: holdTarget(g) });
    expect(u.crouchT).toBeGreaterThan(0);
    expect(g.body.hp).toBe(hp);
    run(g, PACK.crouch + PACK.leap + 0.1, { keepKnight: false, each: () => { holdTarget(g)(); g.body.invulnT = 0; } });
    expect(g.body.hp).toBeLessThan(hp);
  });

  test('松明を持った主人公には近づかず、間をあけてうかがう', () => {
    const g = newGame();
    const pack = packNearBody(g, 3, 'torch');
    const kx = g.body.x, ky = g.body.y;
    let closest = Infinity;
    run(g, 3, { each: () => { holdTarget(g)(); g.body.x = kx; g.body.y = ky; for (const u of pack) closest = Math.min(closest, Math.hypot(u.x - kx, u.y - ky)); } });
    expect(closest).toBeGreaterThan(PACK.torchKeep - 20);
    expect(pack.every((u) => (u.leapT ?? 0) === 0)).toBe(true);
  });

  test('群れの半分が倒れると、残りは逃げ出して闇へ去る', () => {
    const g = newGame();
    const pack = packNearBody(g, 4);
    UndeadSys.damageUndead(g, pack[0], 999, 0, 0);
    UndeadSys.damageUndead(g, pack[1], 999, 0, 0);
    run(g, 0.2, { each: () => { for (const u of g.undead) u.burnT = 0; } });
    expect(pack[2].flee).toBeDefined();
    expect(pack[3].flee).toBeDefined();
    run(g, PACK.fleeTime + 0.5, { each: () => { for (const u of g.undead) u.burnT = 0; } });
    expect(pack[2].deadT).toBeGreaterThan(0);
  });

  test('噛みつく構えの途中で群れが崩れた犬は、構えた姿のまま逃げない（構えを解いて逃げる）', () => {
    const g = newGame();
    const pack = packNearBody(g, 4);
    pack[2].winding = true; pack[2].attackT = 0.1;
    UndeadSys.damageUndead(g, pack[0], 999, 0, 0);
    UndeadSys.damageUndead(g, pack[1], 999, 0, 0);
    let moved = 0;
    run(g, 1, { each: () => { for (const u of g.undead) u.burnT = 0; }, until: () => { if (pack[2].moving) { moved++; expect(pack[2].winding).toBe(false); } return false; } });
    expect(moved).toBeGreaterThan(0);
  });

  test('廃村と古戦場から来る群れの屍者の枠の 6% ほどが、三〜四匹の群れになる。5 日目から、一つの襲撃に二つまで', () => {
    const g = newGame();
    const N = 4000;
    let ruin = 0, battle = 0, farm = 0, early = 0;
    const sizes = new Set<number>();
    for (let i = 0; i < N; i++) {
      const a = UndeadSys.dogPackSize(g, {}, { kind: 'ruin', biome: B_FARM }, 6);
      if (a) { ruin++; sizes.add(a); }
      if (UndeadSys.dogPackSize(g, {}, { kind: 'graveyard', biome: B_BATTLE }, 6)) battle++;
      if (UndeadSys.dogPackSize(g, {}, { kind: 'graveyard', biome: B_FARM }, 6)) farm++;
      if (UndeadSys.dogPackSize(g, {}, { kind: 'ruin', biome: B_FARM }, 4)) early++;
    }
    expect(ruin / N).toBeGreaterThan(0.04); expect(ruin / N).toBeLessThan(0.08);
    expect(battle / N).toBeGreaterThan(0.04); expect(battle / N).toBeLessThan(0.08);
    expect(farm).toBe(0);
    expect(early).toBe(0);
    expect([...sizes].sort()).toEqual([3, 4]);
    const raid = {};
    let n = 0;
    for (let i = 0; i < 400; i++) if (UndeadSys.dogPackSize(g, raid, { kind: 'ruin' }, 6)) n++;
    expect(n).toBe(2);
  });
});
