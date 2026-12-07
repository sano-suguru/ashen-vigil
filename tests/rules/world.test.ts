// 一つの世界の生成と重さ対策（設計書 §3・§14・§17）：地図・最初の三つの集落・墓所と廃村・地面は見えている所だけ焼く・
// 進路は集落の周りだけ・集落の性格と名前・古い記録と目印。いくつもの種での約束は seeds/worldgen.test.ts。
import { describe, expect, test } from 'vitest';
import { tier } from '../../src/game/village';
import { Ground } from '../../src/render/ground';
import { WORLD_W, WORLD_H, GRID_W, GRID_H } from '../../src/game/constants';
import { dayLen } from '../../src/game/time';
import { newGame, run, teleport, fencedOf, campOf, knightOf } from '../helpers/game';
import { townLabel } from '../../src/world/history';
import { World, G_RUIN, G_VILLAGE, G_WATER, G_FORD, G_BRIDGE, RAGGED_OUT } from '../../src/world/world';
import { valueNoise } from '../../src/core/rng';
import { CELL, RING_R } from '../../src/game/constants';

describe('世界のはじまり', () => {
  test('地図は 6144×3072', () => {
    // 世界の広さの定数。
    expect(WORLD_W).toBe(6144);
    expect(WORLD_H).toBe(3072);
  });

  test('集落が三つで始まる：プレイヤーの集落（住民 4 人）・騎士のいる柵の村・騎士のいない野営地', () => {
    const g = newGame();
    const village = fencedOf(g);
    const camp = campOf(g);
    expect(g.settlements).toHaveLength(3);
    expect(village).toBeDefined();
    expect(camp).toBeDefined();
    expect(g.rOf(g.home).filter((r) => r.id !== g.heroRid)).toHaveLength(4); // 主人公の騎士も住民の一人（§29）
    expect(knightOf(g, village!)).toBeTruthy();
    expect(tier(g, village!).index).toBeGreaterThanOrEqual(1);
    const gaps = g.settlements.flatMap((a, i) => g.settlements.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y)));
    expect(Math.min(...gaps)).toBeGreaterThan(1000);
  });

  test('墓所は世界の性格どおりの数、廃村は 5〜7', () => {
    const g = newGame();
    expect(g.world.sites.filter((s) => s.kind === 'graveyard').length).toBe(g.world.mods.graves);
    expect([5, 6, 7]).toContain(g.world.sites.filter((s) => s.kind === 'ruin').length);
  });

  test('集落は性格を持ち、名前は重ならず、プレイヤーの集落は最後に落ちた町の呼び名（種類つき）を受け継ぐ', () => {
    const g = newGame();
    expect(g.settlements.every((s) => !!s.kind)).toBe(true);
    expect(new Set(g.settlements.map((s) => s.name)).size).toBe(g.settlements.length);
    expect(g.home.name).toBe(townLabel(g.world.history.towns.find((t) => t.home)!));
  });
});

describe('起動の画面のための、段ごとの生成（§9）', () => {
  test('段ごとに作っても、一気に作った世界と同じになり、段は §17 の順に返る', () => {
    const whole = new World(11);
    const step = new World(11, true);
    const stages = [...step.build()];
    expect(stages).toEqual(['land', 'rivers', 'biomes', 'settle', 'history', 'roads', 'things', 'dead']);
    expect(step.traits).toEqual(whole.traits);
    expect(step.starts).toEqual(whole.starts);
    expect(step.history.towns.map((t) => t.name)).toEqual(whole.history.towns.map((t) => t.name));
    expect(step.props.length).toBe(whole.props.length);
    expect(step.sites.map((x) => x.name)).toEqual(whole.sites.map((x) => x.name));
    expect(step.ground).toEqual(whole.ground);
    expect(step.baseNav).toEqual(whole.baseNav);
  });

  test('見える地面を前もって焼くと、最初のコマで新しく焼く塊はない', () => {
    const g = newGame();
    const ground = new Ground(g.world);
    const k = g.body;
    const view = { x0: k.x - 700, y0: k.y - 450, x1: k.x + 700, y1: k.y + 450 };
    const steps = [...ground.warm(view)];
    expect(steps.length).toBeGreaterThan(0);
    expect(steps.at(-1)).toEqual({ done: steps.length, total: steps.length });
    const baked = ground.baked;
    const noop = { setTransform() {}, drawImage() {}, imageSmoothingEnabled: false } as unknown as CanvasRenderingContext2D;
    ground.draw(noop, [1, 0, 0, 1, 0, 0], view);
    // 先の塊を一つ前もって焼く（PREFETCH_PER_FRAME）ほかは、焼かない。
    expect(ground.baked - baked).toBeLessThanOrEqual(1);
  });
});

describe('重さ対策（§14）', () => {
  test('地面は見えている所だけを焼く', () => {
    const g = newGame();
    const ground = new Ground(g.world);
    const noop = { setTransform() {}, drawImage() {}, imageSmoothingEnabled: false } as unknown as CanvasRenderingContext2D;
    const k = g.body;
    ground.draw(noop, [1, 0, 0, 1, 0, 0], { x0: k.x - 700, y0: k.y - 450, x1: k.x + 700, y1: k.y + 450 });
    expect(ground.count).toBeLessThanOrEqual(40);
  });

  test('アンデッドの進路は集落の周りだけを計算し、遠くの集落の流れ場は作らない', () => {
    const g = newGame();
    const village = fencedOf(g);
    const camp = campOf(g);
    g.clock.t = dayLen(g.cal, 1) + 10;
    g.flowDirty = true;
    run(g, 1);
    const flow = g.flows.get(g.home.id);
    expect(flow).toBeDefined();
    expect(flow!.w * flow!.h).toBeLessThan((GRID_W * GRID_H) / 3);
    expect(g.flows.has(village.id)).toBe(false);
    expect(g.flows.has(camp.id)).toBe(false);
  });
});

describe('古い記録と目印（§17）', () => {
  test('始まりに古い記録が開いている', () => {
    expect(newGame().loreSeen).toContain('start');
  });

  test('廃村を訪ねると、その町の記録が開く', () => {
    const g = newGame();
    const ruin = g.world.sites.find((s) => s.kind === 'ruin')!;
    expect(g.loreSeen).not.toContain(`town:${ruin.town}`);
    teleport(g, ruin.x, ruin.y + ruin.r);
    run(g, 1);
    expect(g.loreSeen).toContain(`town:${ruin.town}`);
  });

  test('特別な場所の目印は、遠くから地図に載る', () => {
    const g = newGame();
    const sp = g.world.sites.find((s) => s.kind === 'special')!;
    expect(g.sighted).not.toContain(sp.id);
    teleport(g, sp.x + 900, sp.y);
    run(g, 1);
    expect(g.sighted).toContain(sp.id);
  });
});

describe('縁をぼかして塗る円（集落の土・落ちた集落の跡）', () => {
  test('縁が外へ揺れた所まで塗り、格子の四角で直線に切れない。焼き直す範囲も揺れた縁のいちばん外まで', () => {
    const g = newGame();
    const w = g.world;
    // 落ちた集落の跡（半径 198）と、柵の輪を広げた時の村の土（半径 360）。
    const cases: [number, number, (x: number, y: number) => void][] = [
      [RING_R * 0.6, G_RUIN, (x, y) => w.burnSettlement(x, y)],
      [360, G_VILLAGE, (x, y) => w.paintVillage(x, y, 360)],
    ];
    // 前は、中心から縦か横に 半径＋20 より外の格子を見ていなかった。そこに縁が揺れ出る所を数える。
    let beyond = 0;
    for (const [r, gnd, paint] of cases)
      for (let i = 0; i < 4; i++) {
        const R = r * RAGGED_OUT, x = 900 + i * 1400, y = i % 2 ? 1000 : 2000;
        w.groundDirty.length = 0;
        paint(x, y);
        for (let gy = Math.floor((y - R - CELL) / CELL); gy <= Math.floor((y + R + CELL) / CELL); gy++)
          for (let gx = Math.floor((x - R - CELL) / CELL); gx <= Math.floor((x + R + CELL) / CELL); gx++) {
            const k = gx + gy * GRID_W, px = gx * CELL + CELL / 2, py = gy * CELL + CELL / 2;
            const edge = r * (0.85 + valueNoise(px / 40, py / 40, w.seed + 77) * (RAGGED_OUT - 0.85));
            const wet = w.ground[k] === G_WATER || w.ground[k] === G_FORD || w.ground[k] === G_BRIDGE;
            if (Math.hypot(px - x, py - y) >= edge || wet) continue;
            expect(w.ground[k]).toBe(gnd);
            if (Math.max(Math.abs(px - x), Math.abs(py - y)) > r + 20 + CELL) beyond++;
          }
        expect(w.groundDirty.some((d) => d.x0 <= x - R && d.x1 >= x + R && d.y0 <= y - R && d.y1 >= y + R)).toBe(true);
      }
    expect(beyond).toBeGreaterThan(0);
  });
});

describe('物の索引（近くの物だけを探す）', () => {
  test('四角にかかる物をすべて渡し、物が増えたら作り直す', () => {
    const w = newGame().world;
    const inBox = (x0: number, y0: number, x1: number, y1: number) => {
      const got = new Set<number>();
      w.eachPropNear(x0, y0, x1, y1, (i) => got.add(i));
      return got;
    };
    const [x0, y0, x1, y1] = [800, 600, 1400, 1100];
    const got = inBox(x0, y0, x1, y1);
    const want = w.props.map((p, i) => [p, i] as const).filter(([p]) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1).map(([, i]) => i);
    expect(want.length).toBeGreaterThan(0);
    for (const i of want) expect(got.has(i), `物 ${i}`).toBe(true);
    w.props.push({ kind: 'rock', variant: 0, x: 1000, y: 900, r: 4, amount: 3 });
    expect(inBox(x0, y0, x1, y1).has(w.props.length - 1), '足した物も渡す').toBe(true);
  });
});
