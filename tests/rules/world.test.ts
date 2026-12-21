// 一つの世界の生成と負荷対策（設計書 §3・§14・§17）：地図・最初の三つの集落・墓所と廃村・地面は見えている所だけ焼く・
// 進路は集落の周りだけ・集落の性格と名前・古い記録と目印。いくつものシードでの約束は seeds/worldgen.test.ts。
import { describe, expect, test, vi } from 'vitest';
import { tier } from '../../src/game/village';
import { Ground } from '../../src/render/ground';
import { WORLD_W, WORLD_H, GRID_W, GRID_H } from '../../src/game/constants';
import { dayLen } from '../../src/game/time';
import { newGame, run, teleport, fencedOf, campOf, knightOf, wetGateFronts, roadsShortOfGate, roadsThroughVillages } from '../helpers/game';
import { townLabel } from '../../src/world/history';
import { World, G_RUIN, G_VILLAGE, G_WATER, G_FORD, G_BRIDGE, G_FOREST, RAGGED_OUT, CACHE_LEAN } from '../../src/world/world';
import { B_HIGH, B_SWAMP, B_FOREST, B_FARM } from '../../src/world/terrain';
import { Rng } from '../../src/core/rng';
import { SPECIALS } from '../../src/world/specials';
import { kindAt } from '../../src/game/wildlife';
import { valueNoise } from '../../src/core/rng';
import { CELL, RING_R, AREA_K } from '../../src/game/constants';

describe('世界のはじまり', () => {
  test('地図は 12288×6144（§3）', () => {
    expect(WORLD_W).toBe(12288);
    expect(WORLD_H).toBe(6144);
    expect(AREA_K).toBe(4);
  });

  test('集落は面積に合わせた数で始まる：プレイヤーの集落（住民 4 人）と、騎士のいる柵の村・騎士のいない野営地を代わる代わる', () => {
    const g = newGame();
    const village = fencedOf(g);
    const camp = campOf(g);
    // ほかに聖都が一つ（§34）。聖都に寄せた村は二つとも小屋だけの集落なので、騎士のいる村は一つ減る。
    expect(g.settlements.filter((s) => !s.holy)).toHaveLength(1 + 2 * AREA_K);
    expect(g.settlements.filter((s) => s.holy)).toHaveLength(1);
    const others = g.settlements.slice(1).filter((s) => !s.holy);
    expect(others.filter((s) => !!knightOf(g, s))).toHaveLength(AREA_K - 1);
    expect(village).toBeDefined();
    expect(camp).toBeDefined();
    expect(g.rOf(g.home).filter((r) => r.id !== g.heroRid)).toHaveLength(4); // 主人公の騎士も住民の一人（§29）
    expect(knightOf(g, village!)).toBeTruthy();
    expect(tier(g, village!).index).toBeGreaterThanOrEqual(1);
    // 聖都に寄りかかる二つの村は、聖都の市壁のすぐ外に寄り合うので、ほかより近くてよい（聖都との間は rules/holycity-world.test.ts）。
    const leaning = (a: { x: number; y: number }) => g.world.starts.some((st) => st.holy && Math.hypot(st.x - a.x, st.y - a.y) < 1);
    const towns = g.settlements.filter((s) => !s.holy);
    const gaps = towns.flatMap((a, i) => towns.slice(i + 1).map((b) => ({ d: Math.hypot(a.x - b.x, a.y - b.y), both: leaning(a) && leaning(b) })));
    expect(Math.min(...gaps.filter((o) => !o.both).map((o) => o.d))).toBeGreaterThan(1000);
    expect(Math.min(...gaps.map((o) => o.d))).toBeGreaterThan(640);
  });

  test('墓所は世界の性格どおりの数、廃村は 5〜7、どちらも面積に合わせて増える', () => {
    const g = newGame();
    expect(g.world.sites.filter((s) => s.kind === 'graveyard').length).toBe(g.world.mods.graves * AREA_K);
    expect([5, 6, 7].map((n) => n * AREA_K)).toContain(g.world.sites.filter((s) => s.kind === 'ruin').length);
  });

  test('集落の門の前は水に掛からず、門から出る道は陸から始まる（§48「門の前」）', () => {
    // シード 2 では、プレイヤーの集落の西の門と道の始まりの間を細い川が切っていた。
    expect(wetGateFronts(new World(2))).toEqual([]);
  });

  test('道は集落の一番内側の門まで届く（§48「門と道」）', () => {
    // シード 2 では、小屋だけの集落の西の門の手前で道が切れていた。
    expect(roadsShortOfGate(new World(2))).toEqual([]);
  });

  test('道は集落の輪の内を門の線からしか通らない（§48「門と道」）', () => {
    // シード 1 では、集落の東の門を出た道が門のすぐ外で西へ引き返し、輪の内を通って北の橋へ向かっていた。
    expect(roadsThroughVillages(new World(1))).toEqual([]);
  });

  test('森の集落は、川べりに置かれていれば木こりの村になる（設計書 §55）', () => {
    // シード 7 の三つ目の集落は、川べりの森。
    const g = newGame(7);
    const st = g.world.starts[2];
    expect([st.biome, st.edge]).toEqual([B_FOREST, 'water']);
    expect(g.settlements.find((s) => s.x === st.x && s.y === st.y)!.kind).toBe('woodcut');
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

  test('見える地面を前もって焼くと、最初のフレームで新しく焼くチャンクはない', () => {
    const g = newGame();
    const ground = new Ground(g.world);
    const k = g.body;
    const view = { x0: k.x - 700, y0: k.y - 450, x1: k.x + 700, y1: k.y + 450 };
    const steps = [...ground.warm(view)];
    expect(steps.length).toBeGreaterThan(0);
    expect(steps.at(-1)).toEqual({ done: steps.length, total: steps.length });
    const baked = ground.baked;
    ground.draw([1, 0, 0, 1, 0, 0], view);
    // 先のチャンクを決めた時間だけ前もって焼く（BAKE_MS）ほかは、焼かない。
    expect(ground.baked - baked).toBeLessThanOrEqual(1);
  });
});

describe('地面のチャンクを何フレームかに分けて焼く', () => {
  type Inner = { job: { cx: number; cy: number; py: number } | null; chunks: Map<number, { stale?: boolean; c: unknown }> };
  /** 時刻を読むたびに 1ms 進む時計：先読みと焼き直しに使う時間は、実時間によらず 1 フレームに数行ぶんになる。 */
  const steppingClock = () => { let t = 1000; return vi.spyOn(performance, 'now').mockImplementation(() => t++); };

  test('先のチャンクは何フレームかけて焼き、焼き終えるまでキャッシュしない', () => {
    const g = newGame(), k = g.body, ground = new Ground(g.world), inner = ground as unknown as Inner;
    const view = { x0: k.x - 700, y0: k.y - 450, x1: k.x + 700, y1: k.y + 450 };
    [...ground.warm(view)];
    const clock = steppingClock();
    try {
      const n = ground.count;
      ground.draw([1, 0, 0, 1, 0, 0], view);
      expect(inner.job).not.toBeNull();
      expect(ground.count).toBe(n);
      let frames = 1;
      while (ground.count === n && frames < 1000) { ground.draw([1, 0, 0, 1, 0, 0], view); frames++; }
      expect(ground.count).toBe(n + 1);
      expect(frames).toBeGreaterThan(4);
    } finally {
      clock.mockRestore();
    }
  });

  test('ビューのスタンプは、ビューの範囲の外のチャンクを焼いても変わらず、範囲の中のチャンクを焼き直すと変わる', () => {
    const g = newGame(), k = g.body, ground = new Ground(g.world);
    const view = { x0: k.x - 300, y0: k.y - 200, x1: k.x + 300, y1: k.y + 200 };
    [...ground.warm(view)];
    const stamp = ground.viewStamp(view);
    const clock = steppingClock();
    try {
      // 広く見て、範囲の外のチャンクを焼く。
      const wide = { x0: view.x0 - 600, y0: view.y0 - 400, x1: view.x1 + 600, y1: view.y1 + 400 };
      const n = ground.baked;
      for (let i = 0; i < 1000 && ground.baked === n; i++) ground.draw([1, 0, 0, 1, 0, 0], wide);
      expect(ground.baked).toBeGreaterThan(n);
      expect(ground.viewStamp(view)).toBe(stamp);
      // 範囲の中の地面が変わると、メッシュを作り直すのですぐ変わり、チャンクを焼き直し終えるとまた変わる。
      g.world.groundDirty.push({ x0: k.x - 1, y0: k.y - 1, x1: k.x + 1, y1: k.y + 1 });
      ground.draw([1, 0, 0, 1, 0, 0], view);
      const dirty = ground.viewStamp(view);
      expect(dirty).not.toBe(stamp);
      for (let i = 0; i < 1000 && ground.viewStamp(view) === dirty; i++) ground.draw([1, 0, 0, 1, 0, 0], view);
      expect(ground.viewStamp(view)).not.toBe(dirty);
    } finally {
      clock.mockRestore();
    }
  });

  test('見えているチャンクの焼き直しは、前のテクスチャを描きながら少しずつ焼き、焼きかけの所が変われば初めから焼き直す', () => {
    const g = newGame(), k = g.body, ground = new Ground(g.world), inner = ground as unknown as Inner;
    const view = { x0: k.x - 300, y0: k.y - 200, x1: k.x + 300, y1: k.y + 200 };
    [...ground.warm(view)];
    const keys = [...inner.chunks.keys()];
    const old = new Map(keys.map((key) => [key, inner.chunks.get(key)!.c]));
    const clock = steppingClock();
    try {
      g.world.groundDirty.push({ x0: view.x0, y0: view.y0, x1: view.x1, y1: view.y1 });
      ground.draw([1, 0, 0, 1, 0, 0], view);
      // 1 フレームでは焼き直し終えず、まだ前のテクスチャのまま。
      expect(keys.every((key) => inner.chunks.get(key)!.stale)).toBe(true);
      for (let i = 0; i < 6; i++) ground.draw([1, 0, 0, 1, 0, 0], view);
      const job = inner.job!, py = job.py;
      expect(py).toBeGreaterThan(32);
      // 焼きかけのチャンクがまた変わったら、焼きかけを捨てて初めから焼く。
      g.world.groundDirty.push({ x0: job.cx * 256 + 10, y0: job.cy * 256 + 10, x1: job.cx * 256 + 20, y1: job.cy * 256 + 20 });
      ground.draw([1, 0, 0, 1, 0, 0], view);
      expect(inner.job).not.toBe(job);
      expect(inner.job!.py).toBeLessThan(py);
      let frames = 0;
      while (keys.some((key) => inner.chunks.get(key)!.stale) && frames < 5000) { ground.draw([1, 0, 0, 1, 0, 0], view); frames++; }
      expect(keys.every((key) => !inner.chunks.get(key)!.stale && inner.chunks.get(key)!.c !== old.get(key))).toBe(true);
    } finally {
      clock.mockRestore();
    }
  });

  test('焼くべきチャンクが多い時だけ 1 フレームに焼く行を増やし、それでもチャンクを丸ごと一つは焼かない', () => {
    const g = newGame(), k = g.body;
    const view = { x0: k.x - 300, y0: k.y - 200, x1: k.x + 300, y1: k.y + 200 };
    const cx = Math.floor(k.x / 256), cy = Math.floor(k.y / 256);
    /** 一フレーム描いて、焼きかけのチャンクを何行焼いたか（そのフレームに焼き始めたチャンク）。 */
    const rowsOfOneFrame = (ground: Ground) => {
      const clock = steppingClock();
      try {
        const baked = ground.baked;
        ground.draw([1, 0, 0, 1, 0, 0], view);
        expect(ground.baked).toBe(baked);
        return (ground as unknown as Inner).job!.py;
      } finally {
        clock.mockRestore();
      }
    };
    // 少ない：まわりの輪まで焼いてあり、見えているチャンクの一つだけが焼き直しを待つ。
    const few = new Ground(g.world);
    [...few.warm({ x0: view.x0 - 256, y0: view.y0 - 256, x1: view.x1 + 256, y1: view.y1 + 256 })];
    g.world.groundDirty.push({ x0: cx * 256 + 100, y0: cy * 256 + 100, x1: cx * 256 + 110, y1: cy * 256 + 110 });
    const rowsFew = rowsOfOneFrame(few);
    // 多い：見えているチャンクがすべて焼き直しを待ち、まわりの輪はまだない（夜明けに引いて見ていた時のような）。
    const many = new Ground(g.world);
    [...many.warm(view)];
    g.world.groundDirty.push({ ...view });
    const rowsMany = rowsOfOneFrame(many);
    expect(rowsFew).toBeGreaterThan(0);
    expect(rowsMany).toBeGreaterThan(rowsFew * 2);
    expect(rowsMany).toBeLessThan(256);
  });

  test('多くなって延ばした時間は、焼くべきチャンクがなくなるまで延ばしたままにし、なくなれば元に戻す', () => {
    const g = newGame(), k = g.body, ground = new Ground(g.world), inner = ground as unknown as Inner;
    const view = { x0: k.x - 700, y0: k.y - 450, x1: k.x + 700, y1: k.y + 450 };
    // まわりの輪まで焼いておく。
    [...ground.warm({ x0: view.x0 - 256, y0: view.y0 - 256, x1: view.x1 + 256, y1: view.y1 + 256 })];
    const cx = Math.floor(k.x / 256), cy = Math.floor(k.y / 256), center = cx + cy * ground.cols;
    const staleKeys = () => [...inner.chunks.entries()].filter(([, e]) => e.stale).map(([key]) => key);
    const clock = steppingClock();
    try {
      /** 真ん中のチャンク一つだけを焼き直させ、焼き終えるまでのフレーム数。 */
      const one = () => {
        g.world.groundDirty.push({ x0: cx * 256 + 100, y0: cy * 256 + 100, x1: cx * 256 + 110, y1: cy * 256 + 110 });
        let frames = 0;
        do { ground.draw([1, 0, 0, 1, 0, 0], view); frames++; } while (inner.chunks.get(center)!.stale && frames < 1000);
        return frames;
      };
      const few = one();
      // 見えているチャンクをすべて焼き直させる。残りが一つになってからも、一つだけの時より速く焼く。
      g.world.groundDirty.push({ ...view });
      ground.draw([1, 0, 0, 1, 0, 0], view);
      expect(staleKeys().length).toBeGreaterThan(10);
      let frames = 0;
      while (staleKeys().length > 1 && frames < 5000) { ground.draw([1, 0, 0, 1, 0, 0], view); frames++; }
      expect(staleKeys().length).toBe(1);
      let last = 0;
      while (staleKeys().length && last < 1000) { ground.draw([1, 0, 0, 1, 0, 0], view); last++; }
      expect(last).toBeLessThan(few / 2);
      // なくなったら元の時間に戻る。
      expect(one()).toBe(few);
    } finally {
      clock.mockRestore();
    }
  });

  test('歩いてチャンクの境を越えても、焼く時間は延ばさない', () => {
    const g = newGame(), k = g.body;
    // 標準の寄せと、いちばん引いて 45° 回した時の広さ。
    for (const [hw, hh] of [[342, 370], [565, 565]]) {
      const ground = new Ground(g.world), inner = ground as unknown as Inner;
      let x = k.x, y = k.y;
      const view = () => ({ x0: x - hw, y0: y - hh, x1: x + hw, y1: y + hh });
      [...ground.warm({ x0: x - hw - 256, y0: y - hh - 256, x1: x + hw + 256, y1: y + hh + 256 })];
      const baked = ground.baked, clock = steppingClock();
      try {
        const rows: number[] = [];
        for (let i = 0; i < 1500; i++) {
          x += 0.8; y += 0.5;
          const job = inner.job, py = job?.py ?? 0;
          ground.draw([1, 0, 0, 1, 0, 0], view());
          if (job && inner.job === job) rows.push(inner.job.py - py);
        }
        // 境を何度も越え、そのたびに先のチャンクを焼いている。
        expect(ground.baked - baked).toBeGreaterThan(5);
        expect(Math.max(...rows)).toBeLessThanOrEqual(16);
      } finally {
        clock.mockRestore();
      }
    }
  });

  test('見えているチャンクと輪がキャッシュできる数より多い時は、焼く時間を延ばさない（捨てては焼き直すのが止まないので）', () => {
    const g = newGame(), ground = new Ground(g.world), inner = ground as unknown as Inner;
    // 輪まで含めると 12×11 チャンクになる広さ（5120×1080 のウィンドウをいちばん引いて 45° 回すと、輪は 100 チャンクになる）。
    const view = { x0: 1000, y0: 300, x1: 3300, y1: 2300 };
    const clock = steppingClock();
    try {
      const rows: number[] = [];
      for (let i = 0; i < 400; i++) {
        const job = inner.job, py = job?.py ?? 0;
        ground.draw([1, 0, 0, 1, 0, 0], view);
        if (job && inner.job === job) rows.push(inner.job.py - py);
      }
      const late = rows.slice(-50);
      expect(late.length).toBeGreaterThan(10);
      expect(Math.max(...late)).toBeLessThanOrEqual(16);
    } finally {
      clock.mockRestore();
    }
  });
});

describe('負荷対策（§14）', () => {
  test('地面は見えている所だけを焼く', () => {
    const g = newGame();
    const ground = new Ground(g.world);
    const k = g.body;
    ground.draw([1, 0, 0, 1, 0, 0], { x0: k.x - 700, y0: k.y - 450, x1: k.x + 700, y1: k.y + 450 });
    expect(ground.count).toBeLessThanOrEqual(40);
  });

  test('アンデッドの進路は集落の周りだけを計算し、遠くの集落のフローフィールドは作らない', () => {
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

describe('崩れた大橋の置き場所（§48）', () => {
  test('太くまっすぐな所の上位に場所がなくても、置ける所があれば架かる', () => {
    // 乱数で大橋が選ばれるかは世界の形で変わるので、大橋を直に置かせる。太さの上位30か所を、どれも始まりの集落の上
    // （置けない所）にして、その後ろに本当の候補を並べる。キャッシュの世界は汚さないよう、世界は新しく作る。
    type Spot = { x: number; y: number; s: number };
    type Inner = {
      bigRiverSpots(): Spot[];
      siteRoom(x: number, y: number, r: number, gap: number, onRiver: boolean, edge: number): boolean;
      placeSpecial(rng: Rng, id: 'bridge'): boolean;
    };
    const SITE_EDGE = 550; // world.ts の SITE_EDGE
    // 太い川に置ける所のある世界を三つ選ぶ（どの世界にあるかは川の形で変わる）。
    let tried = 0;
    for (let seed = 1; seed <= 30 && tried < 3; seed++) {
      const w = new World(seed), inner = w as unknown as Inner;
      const real = inner.bigRiverSpots();
      const farFromStarts = (p: { x: number; y: number }) => w.starts.every((st) => Math.hypot(st.x - p.x, st.y - p.y) >= 900);
      const placeable = real.filter((p) => farFromStarts(p) && inner.siteRoom(p.x, p.y, SPECIALS.bridge.r, 300, true, SITE_EDGE));
      if (!placeable.length) continue;
      tried++;
      const top = Array.from({ length: 30 }, () => ({ x: w.starts[0].x, y: w.starts[0].y, s: real[0].s + 1 }));
      inner.bigRiverSpots = () => [...top, ...real];
      w.brokenBridge = null;
      expect(inner.placeSpecial(new Rng(seed), 'bridge'), `seed ${seed}`).toBe(true);
      expect(w.brokenBridge, `seed ${seed}`).toBeTruthy();
      const s = w.sites.find((x) => x.id === w.brokenBridge!.siteId)!;
      expect(farFromStarts(s)).toBe(true);
      expect(placeable.some((p) => p.x === s.x && p.y === s.y)).toBe(true);
    }
    expect(tried).toBe(3);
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
  test('縁が外へ揺れた所まで塗り、グリッドの四角で直線に切れない。焼き直す範囲も揺れた縁のいちばん外まで', () => {
    const g = newGame();
    const w = g.world;
    // 落ちた集落の跡（半径 198）と、柵の輪を広げた時の村の土（半径 360）。
    const cases: [number, number, (x: number, y: number) => void][] = [
      [RING_R * 0.6, G_RUIN, (x, y) => w.burnSettlement(x, y)],
      [360, G_VILLAGE, (x, y) => w.paintVillage(x, y, 360)],
    ];
    // 前は、中心から縦か横に 半径＋20 より外のグリッドを見ていなかった。そこに縁が揺れ出る所を数える。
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

describe('岩・茂み・薬草・壺と木箱・獣の種類は原因から（§15）', () => {
  const w = new World(12345);
  const of = (k: string) => w.props.filter((p) => p.kind === k);
  /** 一番近い同じ物までの平均の距離と、同じ数を一様に散らした時のそれとの比（小さいほど群れている）。 */
  const clump = (a: { x: number; y: number }[], area: number): number => {
    let sum = 0;
    for (const p of a) {
      let best = 1e9;
      for (const q of a) {
        if (q === p || Math.abs(q.x - p.x) >= best || Math.abs(q.y - p.y) >= best) continue;
        best = Math.min(best, Math.hypot(q.x - p.x, q.y - p.y));
      }
      sum += best;
    }
    return sum / a.length / (0.5 / Math.sqrt(a.length / area));
  };
  /** 世界のグリッド点のうち、条件に合う割合（一様な点の目安）。 */
  const share = (f: (x: number, y: number) => boolean): number => {
    let n = 0, hit = 0;
    for (let y = 40; y < WORLD_H; y += 61) for (let x = 40; x < WORLD_W; x += 67) { n++; if (f(x, y)) hit++; }
    return hit / n;
  };
  const wet = (p: { x: number; y: number }) => w.waterEdge(p.x, p.y) < 90;

  test('岩は高地と崖の足元に寄り、沼にはほとんどなく、群れで置く', () => {
    const rocks = of('rock');
    expect(rocks.length).toBeGreaterThan(400);
    const hi = rocks.filter((p) => w.biomeAt(p.x, p.y) === B_HIGH).length / rocks.length;
    const sw = rocks.filter((p) => w.biomeAt(p.x, p.y) === B_SWAMP).length / rocks.length;
    expect(hi).toBeGreaterThan(share((x, y) => w.biomeAt(x, y) === B_HIGH) * 2);
    expect(sw).toBeLessThan(share((x, y) => w.biomeAt(x, y) === B_SWAMP) * 0.5);
    expect(clump(rocks, WORLD_W * WORLD_H)).toBeLessThan(0.65);
  });

  test('茂みは水辺に寄り、群れで置く', () => {
    const bush = of('bush');
    expect(bush.filter(wet).length / bush.length).toBeGreaterThan(share((x, y) => wet({ x, y })) * 1.3);
    expect(clump(bush, WORLD_W * WORLD_H)).toBeLessThan(0.5);
  });

  test('薬草は沼の中でも水際に寄り、二つ三つの株で生える', () => {
    const herbs = of('herb');
    expect(herbs.length).toBeGreaterThan(40);
    for (const h of herbs) expect(w.biomeAt(h.x, h.y)).toBe(B_SWAMP);
    const swampWet = share((x, y) => w.biomeAt(x, y) === B_SWAMP && wet({ x, y })) / share((x, y) => w.biomeAt(x, y) === B_SWAMP);
    expect(herbs.filter(wet).length / herbs.length).toBeGreaterThan(swampWet * 1.2);
    // 一番近い薬草が 20 より近い株が半分を超える（一つずつ散らばらない）。
    const close = herbs.filter((h) => herbs.some((o) => o !== h && Math.hypot(o.x - h.x, o.y - h.y) < 20)).length;
    expect(close / herbs.length).toBeGreaterThan(0.5);
  });

  test('壺か木箱か・中身が残るかは、町が落ちた訳で変わる（飢えた町の壺は空、火の町は壺が多く、疫病の町は蓄えが残る）', () => {
    const g = new World(12345);
    const tally = (lean: typeof CACHE_LEAN.famine) => {
      const rng = new Rng(7), caches: typeof g.caches = [];
      g.caches.length = 0;
      // 中心から最大12ずれても、隣の行とは37 − 12 × 2 = 13以上離れ、置く時の間隔9を満たす。
      for (let y = 200; y < WORLD_H - 200; y += 37) {
        for (let x = 200; x < WORLD_W - 200; x += 41) g.placeCaches(rng, x, y, 1, false, undefined, lean);
        caches.push(...g.caches);
        g.caches.length = 0;
      }
      const pots = caches.filter((c) => c.kind === 'pot');
      return { n: caches.length, pot: pots.length / caches.length, potFull: pots.filter((c) => c.res).length / pots.length, full: caches.filter((c) => c.res).length / caches.length };
    };
    const famine = tally(CACHE_LEAN.famine), plague = tally(CACHE_LEAN.plague), fire = tally(CACHE_LEAN.fire), horde = tally(CACHE_LEAN.horde);
    expect(famine.n).toBeGreaterThan(200);
    expect(famine.potFull).toBeLessThan(0.2);
    expect(plague.full).toBeGreaterThan(famine.full + 0.2);
    expect(fire.pot).toBeGreaterThan(horde.pot + 0.2);
  });

  test('獣の種類は土地で変わる（森は猪、畑の跡は兎が多い）', () => {
    const g = newGame();
    const spot = (b: number) => { for (let y = 60; y < WORLD_H; y += 47) for (let x = 60; x < WORLD_W; x += 53) if (g.world.biomeAt(x, y) === b && g.world.groundAt(x, y) !== G_FOREST) return { x, y }; return null; };
    const count = (b: number) => {
      const p = spot(b)!;
      expect(p, `土地 ${b} がある`).toBeTruthy();
      const c = { deer: 0, rabbit: 0, boar: 0 };
      for (let i = 0; i < 600; i++) c[kindAt(g, p.x, p.y)]++;
      return c;
    };
    const forest = count(B_FOREST), farm = count(B_FARM);
    expect(forest.boar).toBeGreaterThan(farm.boar * 1.8);
    expect(farm.rabbit).toBeGreaterThan(forest.rabbit * 2);
  });
});

describe('森の中の水辺の開け（§48・§15）', () => {
  test('森の中の川は所々で開け（曲がりの内側の州と、ところどころの水飲み場）、ほかは森が水際まで来る', () => {
    const w = new World(12345);
    const trees = w.props.filter((p) => p.kind === 'tree');
    let inner = 0, innerOpen = 0, outer = 0, outerOpen = 0;
    for (const r of w.rivers)
      for (let i = 6; i < r.pts.length - 6; i += 2) {
        const P = r.pts;
        let k = 0;
        for (let j = i - 3; j <= i + 3; j++) {
          const a = P[j - 1], c = P[j], d = P[j + 1], ax = c.x - a.x, ay = c.y - a.y, bx = d.x - c.x, by = d.y - c.y;
          k += (ax * by - ay * bx) / ((Math.hypot(ax, ay) || 1) * (Math.hypot(bx, by) || 1));
        }
        if (Math.abs(k) < 0.45) continue;
        const a = P[i - 1], b = P[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l;
        for (const s of [1, -1]) {
          const x = P[i].x + nx * s * (P[i].w + 14), y = P[i].y + ny * s * (P[i].w + 14);
          if (w.groundAt(x, y) !== G_FOREST) continue;
          const open = !trees.some((t) => Math.abs(t.x - x) < 16 && Math.abs(t.y - y) < 16);
          // (-fy, fx) の側が、外積が正の曲がりの内側。
          if (s * k > 0) { inner++; if (open) innerOpen++; } else { outer++; if (open) outerOpen++; }
        }
      }
    expect(inner).toBeGreaterThan(10);
    expect(outer).toBeGreaterThan(10);
    // 内側（州）は開け、外側（削られる岸）は森が水際まで来る。
    expect(innerOpen / inner).toBeGreaterThan(outerOpen / outer + 0.3);
    expect(outerOpen / outer).toBeLessThan(0.6);
  });
});
