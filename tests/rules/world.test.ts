// 一つの世界の生成と重さ対策（設計書 §3・§14・§17）：地図・最初の三つの集落・墓所と廃村・地面は見えている所だけ焼く・
// 進路は集落の周りだけ・集落の性格と名前・古い記録と目印。いくつもの種での約束は seeds/worldgen.test.ts。
import { describe, expect, test } from 'vitest';
import { tier } from '../../src/game/village';
import { Ground } from '../../src/render/ground';
import { WORLD_W, WORLD_H, GRID_W, GRID_H } from '../../src/game/constants';
import { dayLen } from '../../src/game/time';
import { newGame, run, teleport } from '../helpers/game';

describe('世界のはじまり', () => {
  test('地図は 6144×3072', () => {
    // S3-01（確認の上で残した：世界の広さの定数）
    expect(WORLD_W).toBe(6144);
    expect(WORLD_H).toBe(3072);
  });

  test('集落が三つで始まる：プレイヤーの集落（住民 4 人）・騎士のいる柵の村・騎士のいない野営地', () => {
    const g = newGame();
    const village = g.settlements.find((s) => s.knightId != null);
    const camp = g.settlements.find((s) => s !== g.home && s.knightId == null);
    // S3-02
    expect(g.settlements).toHaveLength(3);
    expect(village).toBeDefined();
    expect(camp).toBeDefined();
    expect(g.rOf(g.home)).toHaveLength(4); // S3-03
    expect(g.npc(village!.knightId)).toBeTruthy(); // S3-04
    expect(tier(g, village!).index).toBeGreaterThanOrEqual(1); // S3-05
    // S3-07
    const gaps = g.settlements.flatMap((a, i) => g.settlements.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y)));
    expect(Math.min(...gaps)).toBeGreaterThan(1000);
  });

  test('墓所は世界の性格どおりの数、廃村は 5〜7', () => {
    // S3-06
    const g = newGame();
    expect(g.world.sites.filter((s) => s.kind === 'graveyard').length).toBe(g.world.mods.graves);
    expect([5, 6, 7]).toContain(g.world.sites.filter((s) => s.kind === 'ruin').length);
  });

  test('集落は性格を持ち、名前は重ならず、プレイヤーの集落は最後に落ちた町の名を受け継ぐ', () => {
    const g = newGame();
    expect(g.settlements.every((s) => !!s.kind)).toBe(true); // S4-17
    expect(new Set(g.settlements.map((s) => s.name)).size).toBe(g.settlements.length); // S4-18
    expect(g.home.name).toBe(g.world.history.towns.find((t) => t.home)?.name); // S4-19
  });
});

describe('重さ対策（§14）', () => {
  test('地面は見えている所だけを焼く', () => {
    // S3-08
    const g = newGame();
    const ground = new Ground(g.world);
    const noop = { setTransform() {}, drawImage() {}, imageSmoothingEnabled: false } as unknown as CanvasRenderingContext2D;
    const k = g.knight;
    ground.draw(noop, [1, 0, 0, 1, 0, 0], { x0: k.x - 700, y0: k.y - 450, x1: k.x + 700, y1: k.y + 450 });
    expect(ground.count).toBeLessThanOrEqual(40);
  });

  test('アンデッドの進路は集落の周りだけを計算し、遠くの集落の流れ場は作らない', () => {
    const g = newGame();
    const village = g.settlements.find((s) => s.knightId != null)!;
    const camp = g.settlements.find((s) => s !== g.home && s.knightId == null)!;
    g.clock.t = dayLen(1) + 10;
    g.flowDirty = true;
    run(g, 1);
    const flow = g.flows.get(g.home.id);
    // S3-09
    expect(flow).toBeDefined();
    expect(flow!.w * flow!.h).toBeLessThan((GRID_W * GRID_H) / 3);
    // S3-10
    expect(g.flows.has(village.id)).toBe(false);
    expect(g.flows.has(camp.id)).toBe(false);
  });
});

describe('古い記録と目印（§17）', () => {
  test('始まりに古い記録が開いている', () => {
    // S4-20
    expect(newGame().loreSeen).toContain('start');
  });

  test('廃村を訪ねると、その町の記録が開く', () => {
    // S4-29
    const g = newGame();
    const ruin = g.world.sites.find((s) => s.kind === 'ruin')!;
    expect(g.loreSeen).not.toContain(`town:${ruin.town}`);
    teleport(g, ruin.x, ruin.y + ruin.r);
    run(g, 1);
    expect(g.loreSeen).toContain(`town:${ruin.town}`);
  });

  test('特別な場所の目印は、遠くから地図に載る', () => {
    // S4-30
    const g = newGame();
    const sp = g.world.sites.find((s) => s.kind === 'special')!;
    expect(g.sighted).not.toContain(sp.id);
    teleport(g, sp.x + 900, sp.y);
    run(g, 1);
    expect(g.sighted).toContain(sp.id);
  });
});
