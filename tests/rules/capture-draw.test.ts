// 撮影の一枚目で待つものと、再撮影へ持ち越すもの。画素は実際の WebGL の試写でも確かめる。
import { expect, test, vi } from 'vitest';
import { restore, snapshot } from '../../src/capture/checkpoint';
import { CaptureDraw, sameGround } from '../../src/capture/draw';
import { GRID_H, GRID_W } from '../../src/game/constants';
import { lightSources } from '../../src/game/light';
import { dayLen } from '../../src/game/time';
import { Camera } from '../../src/render/camera';
import { Drift } from '../../src/render/drift';
import { CHUNK, Ground } from '../../src/render/ground';
import { GroundGL } from '../../src/render/groundgl';
import { Post, type Target } from '../../src/render/post';
import { clearShadeMasks, resetBakes } from '../../src/render/stack';
import { snowStep } from '../../src/render/snow';
import { SteadyFacing } from '../../src/render/facing';
import { SnowPrints } from '../../src/render/prints';
import { Renderer, type FrameControl } from '../../src/render/renderer';
import type { Scene } from '../../src/render/scene';
import type { World } from '../../src/world/world';
import { B_HIGH, B_SWAMP } from '../../src/world/terrain';
import { newGame } from '../helpers/game';

// 演出を更新・保存する所まで動かす。画面と文字の用意だけを省く。
function withoutScreen() {
  const canvas = { style: {} } as HTMLCanvasElement;
  const post = vi.spyOn(Post, 'create').mockReturnValue({
    canvas, scene: { batch: {}, flush() {} }, resize() {},
  } as unknown as Post);
  vi.stubGlobal('window', { innerWidth: 640, innerHeight: 360, devicePixelRatio: 1 });
  try {
    const r = new Renderer(canvas);
    r['control'] = { random: () => 0.5, reuseGround: false };
    return r;
  } finally {
    post.mockRestore();
    vi.unstubAllGlobals();
    resetBakes();
  }
}

test('冬の撮り直しは同じ地形の陰の形を使い、柵の位置・姿・有無を調べ直す', () => {
  const g = newGame(), r = withoutScreen();
  // Ground は画面なしで地面の雪まで準備する。
  Object.assign(r, { post: undefined });
  g.clock.day = Array.from({ length: 32 }, (_, i) => i + 1).find(day => snowStep(g.cal, day) > 0)!;
  const b = { ...g.buildings[0], type: 'palisade' as const, progress: 1, broken: false, patched: false };
  g.buildings = [b];
  const reset = (reuseGround: boolean) => {
    r.setWorld(g, { random: () => 0.5, reuseGround });
    return r['shadeList'];
  };
  try {
    const [original] = reset(false);
    b.x += 8;
    const [moved] = reset(true);
    expect(moved.x).toBe(original.x + 8);
    expect(moved.m).toBe(original.m);
    b.patched = true;
    expect(reset(true)[0].m).not.toBe(original.m);
    b.broken = true;
    expect(reset(true)).toHaveLength(0);
    b.patched = b.broken = false;
    expect(reset(false)[0].m).not.toBe(original.m);
  } finally {
    clearShadeMasks();
  }
});

test('篝火が消え柵が倒れた直後の写しでも、同じ刻みに地面の雪が変わる', () => {
  const g = newGame(), r = withoutScreen();
  const b = { ...g.buildings[0], broken: false, progress: 1, variant: 0 };
  g.buildings = [{ ...b, id: 1, type: 'brazier', unlit: false }, { ...b, id: 2, type: 'palisade' }];
  const step = () => r['warmSpots'](g, 3);
  step();
  g.buildings[0].unlit = g.buildings[1].broken = true;
  for (let i = 0; i < 8; i++) step();
  const resume = r['saveMotion'](g);
  const changes = () => Array.from({ length: 32 }, () => {
    step();
    return [r['warmList'].length, r['shadeList'].length];
  });
  const first = changes();
  expect(first[0]).toEqual([1, 1]);
  expect(first.at(-1)).toEqual([0, 0]);
  for (let i = 0; i < 2; i++) {
    // setWorld が撮影を再開する前に、現在の建物で雪の状態を作り直す。
    r['warmQuick'] = r['warmKey'] = '';
    step();
    resume(g);
    expect(changes()).toEqual(first);
  }
});

test('夜に主人公から離れた広角の端にも灯りがあり、通常の灯りと死霊の判定には持ち込まない', () => {
  const g = newGame(), r = withoutScreen();
  const chapel = g.bOf(g.home).find(b => b.type === 'chapel')!;
  g.clock.t = dayLen(g.cal, g.clock.day) + 50;
  g.body.x = chapel.x + 4000;
  const door = (l: { x: number; y: number }) => l.x === chapel.doorX && l.y === chapel.doorY - 6;
  const view = lightSources(g), rule = lightSources(g, true);
  expect(view.some(door)).toBe(false);
  expect(rule.some(door)).toBe(false);
  Object.assign(r.cam, { x: chapel.x + 1500, y: chapel.y, angle: 0, zoom: 0.18 });
  expect(r['lightsOf'](g).some(door)).toBe(true);
  r.cam.x = g.body.x;
  expect(r['lightsOf'](g).some(door)).toBe(false);
  r['control'] = undefined;
  r.cam.x = chapel.x;
  expect(r['lightsOf'](g)).toBe(view);
  expect(lightSources(g, true)).toBe(rule);
});

test('撮影の初めからカメラの土地の霧になり、時刻を演出しても足跡は本来の経過で進む', () => {
  const g = newGame(), r = withoutScreen();
  r.cam.x = g.body.x + 2500;
  g.world.biomeAt = x => x === g.body.x ? B_HIGH : B_SWAMP;
  g.clock.t = dayLen(g.cal, g.clock.day) + 50;
  r['advanceSky'](g, 0, 0, false, 12);
  expect(r['atmo'].fog).toBeCloseTo(1.8);
  r['advanceSky'](g, 1 / 60, 1 / 60, false, 13);
  expect(r['printGameDt']).toBe(1);
  r['control'] = undefined;
  r['updateAtmo'](g, Infinity);
  expect(r['atmo'].fog).toBeCloseTo(0.75);
});

test('戻った時の地面は同じ写しからだけ再利用し、見える範囲は変更したコマで焼き終える', () => {
  const game = newGame(), w = game.world, point = snapshot(game);
  const a = new Ground(w), box = { x0: 20, y0: 20, x1: 40, y1: 40 }, m = [1, 0, 0, 1, 0, 0];
  a.draw(m, box, 0, true);
  expect(a.count).toBe(1); // 周囲の塊を先読みしない
  const next = restore(point).world;
  expect(sameGround(w, next)).toBe(true);
  const b = new Ground(next, undefined, a);
  a.dispose();
  b.draw(m, box, 0, true);
  expect(b.baked).toBe(0);
  b.setSnow(1, [], [], true);
  b.draw(m, box, 0, true);
  expect(b.baked).toBe(1);
  expect(b.snowFade).toBeNull();
  next.groundDirty.push(box);
  expect(sameGround(next, w)).toBe(false);
  b.draw(m, box, 0, true);
  expect(b.baked).toBe(2);
  b.dispose();

  next.ground[0] ^= 1;
  expect(sameGround(w, next)).toBe(false);
  next.ground[0] ^= 1;
  next.blightSafe.push({ x: 1, y: 1, r: 5 });
  expect(sameGround(w, next)).toBe(false);
  next.blightSafe.pop();
  next.props.find(p => p.kind === 'cliff')!.hidden = true;
  expect(sameGround(w, next)).toBe(false);
});

test('広角でも水面まで全ての塊を残し、同じ画角では焼き直さず、離れたら網も手放す', () => {
  const ground = new Ground({ groundDirty: [] } as unknown as World);
  const cam = Object.assign(new Camera(), { w: 640, h: 360, x: 6144, y: 3072, frame: 0.04, angle: Math.PI / 4 });
  cam.fit(cam.h);
  const view = cam.viewRect(120), m = cam.matrix();
  // 絵を焼く計算と WebGL への転送だけ省き、実際の画角、塊の生成、入れ替え、水面の列挙を使う。
  const meshes = new Map<number, { seen: number }>();
  let painted = 0, released = 0;
  const gl = Object.assign(Object.create(GroundGL.prototype), {
    meshes, frame: 0, deleteMesh() { released++; },
    render(_layer: string, chunks: { cx: number; cy: number }[]) {
      painted = chunks.length;
      for (const c of chunks) meshes.set(c.cx + c.cy * 4096, { seen: this.frame });
    },
  });
  const img = { width: 1, height: 1, data: new Uint8ClampedArray(4) };
  Object.assign(ground, {
    gl,
    startBake(_w: World, cx: number, cy: number) { return { key: cx + cy * ground.cols, cx, cy, img, k: { sheen: img } }; },
    bakeRows() { return true; },
  });
  const warmed = [...ground.warm(view, true)].length;
  expect(warmed).toBeGreaterThan(96);
  for (let i = 0; i < 2; i++) {
    ground.draw(m, view, i, true);
    ground.water('s', {} as Target, m, view);
    expect(painted).toBe(warmed);
    expect(ground.baked).toBe(warmed);
  }
  const small = { x0: 10, y0: 10, x1: CHUNK - 1, y1: CHUNK - 1 };
  ground.draw(m, small, 2, true);
  expect(ground.count).toBeLessThanOrEqual(96);
  expect(released).toBe(warmed - ground.count + 1);
  expect(meshes.size).toBe(ground.count - 1); // 新しい場所の水面はまだ描いていない

  // 一番引いた16:9は入り、さらに横に広い時は画像を確保する前に止める。
  cam.frame = 0.015;
  cam.fit(cam.h);
  const widest = [...ground.warm(cam.viewRect(120), true)].length;
  expect(widest).toBeGreaterThan(warmed);
  expect(ground.count).toBe(widest);
  cam.w = 4096;
  const before = ground.baked;
  expect(() => [...ground.warm(cam.viewRect(120), true)]).toThrow(/frame/);
  expect(() => ground.draw(m, cam.viewRect(120), 3, true)).toThrow(/frame/);
  expect(ground.baked).toBe(before);
  expect(ground.count).toBe(widest);
});

test('同じ歩行の途中の写しに何度戻っても、次の向きと雪の足跡を引き継ぐ', () => {
  const actor = {}, facing = new SteadyFacing(), snow = new SnowPrints();
  const walk = (key: object, x: number) => snow.update(x / 40, [{ key, x, y: 0, feet: 'boot' }], () => 1, () => 0.5);
  facing.step(actor, 1, true, 1, 0);
  facing.step(actor, 2, true, 1, 0.05);
  walk(actor, 0);
  walk(actor, 4);
  const aim = facing.motion([actor]), prints = snow.motion([actor]);
  walk(actor, 12);
  const result = snow.motion([actor]);
  for (let i = 0; i < 2; i++) {
    const next = {};
    facing.resume(aim, [next]);
    snow.resume(prints, [next]);
    expect(facing.step(next, 2, true, 2, 0.06)).toBe(1);
    expect(facing.step(next, 2, true, 3, 0.2)).toBe(2);
    walk(next, 12);
    expect(snow.motion([next])).toEqual(result);
  }
});

test('夜の一枚目でも火の影にはその姿を使い、前の角度や立ち姿が次の一枚に残らない', () => {
  const game = newGame(), actor = game.body;
  // 日の影を描かない所までなら、WebGL なしで姿を決められる。
  const r = Object.assign(Object.create(Renderer.prototype), {
    control: {}, castBy: new WeakMap(), lookFrame: 0, sunState: () => ({ k: 0 }),
  });
  const night = (sprite?: string) => {
    r.lookFrame++;
    r.drawSunShadows(game, [{ figure: actor, draw(pass: string) {
      expect(pass).toBe('shadow');
      if (sprite) r.rememberCast(actor, sprite, true);
    } }], 1);
    return r.castOf(actor)?.sp;
  };
  expect(night('正面')).toBe('正面');
  expect(night('背中')).toBe('背中');
  expect(night()).toBeUndefined();
  r.control = undefined;
  expect(night('通常のプレイでは描く前に姿を作らない')).toBeUndefined();
});

test('岸の木を伐った日の写しに戻っても、翌日までは通し撮りと同じ葉が流れる', () => {
  // 川を画面外に置いてその日の葉の量を決め、伐採後に初めて川を映す。
  const pts = [1000, 1008, 1016].map(x => ({ x, y: 1000, w: 5, v: 1 }));
  const tree = { x: 1000, y: 1020, kind: 'tree', variant: 1, amount: 1 };
  const world = {
    rivers: [{ pts }], lakes: [], water: { lake: new Int16Array(GRID_W * GRID_H).fill(-1), edge: [] },
    terrain: { biome: [] }, props: [tree],
  } as unknown as World;
  world.eachPropNear = (_x, _y, _x1, _y1, visit) => visit(0);
  const away = { x0: 0, y0: 0, x1: 400, y1: 400 }, river = { x0: 800, y0: 800, x1: 1200, y1: 1200 };
  const live = new Drift(() => 0.01), replay = new Drift(() => 0.01);
  live.update(world, 0, away, true, false, 1);
  tree.kind = 'stump';
  tree.amount = 0;
  const point = live.motion();
  live.update(world, 1 / 60, river, true, false, 1);
  expect(live.count).toBe(1);
  replay.resume(point, world);
  replay.update(world, 1 / 60, river, true, false, 1);
  expect(replay.motion().items).toEqual(live.motion().items);
  replay.resume(point, world);
  replay.update(world, 1 / 60, river, true, false, 2);
  expect(replay.count).toBe(0);
});

test('流木は撮らないコマでも向きの境を越え、同時刻の試し撮りは向きの覚えを変えない', () => {
  const world = { rivers: [{ pts: [{ x: 0, y: 0, w: 5 }, { x: 1, y: 0, w: 5 }] }] } as unknown as World;
  const plain = new Drift(), fixed = new Drift(), start = plain.motion();
  start.items.push({
    ri: 0, t: 0, off: 0, branch: true, color: '', variant: 0, head: 0, spin: 0, vel: 0,
    hold: 0, eddy: false, phase: 0, cool: 0, seed: 0, shown: -1, age: 2, gone: -1,
  });
  plain.resume(start, world);
  fixed.resume(start, world);
  const cam = new Camera(), step = Math.PI / 8;
  const draw = (d: Drift, dir: number) => {
    cam.angle = dir * step;
    let shown = -1;
    d.draw({} as Scene, world, cam, (_v, _x, _y, angle) => { shown = angle / step; }, d === fixed);
    return shown;
  };
  expect(draw(plain, 0)).toBe(0);
  expect(draw(plain, 0.8)).toBe(1);
  expect(draw(plain, 0.55)).toBe(1); // 境を越えた後に少しだけ戻っても、前の向きを保つ
  for (const dir of [0, 0.8, 0.55]) fixed.faceBranches(dir * step);
  expect(draw(fixed, 0.55)).toBe(1);
  expect(draw(fixed, 0)).toBe(0);
  expect(draw(fixed, 0.55)).toBe(1);
});

test('撮影の更新と描画の乱数を分け、WebGL 失敗時にも揺れや拡大を持ち越さない', () => {
  const game = newGame(), before = game.rng.state;
  const eye = { x: 12, y: 32, zoom: 2 };
  const gl = { isContextLost: () => false, drawingBufferWidth: 64, drawingBufferHeight: 36, NO_ERROR: 0, getError: () => 0 };
  const particles: number[] = [], shake: number[] = [];
  let control: FrameControl;
  const renderer = {
    canvas: { width: 64, height: 36 }, cam: { ...eye }, post: { gl }, photo: true, ground: { baked: 0 },
    setWorld(_g: unknown, c: FrameControl) { control = c; c.step = () => { particles.push(c.random()); }; },
    *warm() { yield { done: 1, total: 1 }; },
    render() { this.cam.x += 5; this.cam.zoom *= 2; shake.push(control.random()); },
  };
  const draw = new CaptureDraw(renderer as unknown as Renderer);
  draw.reset(game);
  draw.step(game, 20);
  expect(draw.frame(game, 20).ready).toBe(true);
  draw.step(game, 21);
  draw.reset(game);
  draw.step(game, 20);
  draw.step(game, 21);
  expect(particles.slice(0, 2)).toEqual(particles.slice(2));
  gl.getError = () => 0x0502;
  expect(() => draw.frame(game, 20)).toThrow(/WebGL2.*0x502/);
  expect(shake[0]).toBe(shake[1]);
  expect(renderer.cam).toEqual(eye);
  expect(game.rng.state).toBe(before);
});
