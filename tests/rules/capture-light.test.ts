import { expect, test, vi } from 'vitest';
import { CaptureDraw } from '../../src/capture/draw';
import { guarding, parrying } from '../../src/game/brawl';
import { armed } from '../../src/game/hands';
import { lightSources } from '../../src/game/light';
import { holdOf } from '../../src/game/motion';
import { nowOf } from '../../src/game/residents';
import { dayLen } from '../../src/game/time';
import { spawn } from '../../src/game/undead';
import { Camera } from '../../src/render/camera';
import { Renderer, type FrameControl } from '../../src/render/renderer';
import { newGame } from '../helpers/game';

test('撮影用の照明を夜にしても夜番は選ばれず、選出済みの夜番の装備は昼の照明でも表示される', () => {
  const g = newGame(), s = g.home;
  const r = g.rOf(s).find(o => o.id !== g.heroRid && o.age >= 15 && o.job !== 'knight' && o.job !== 'watchman')!;
  Object.assign(r, { state: 'idle', inside: undefined });
  g.detailed.add(s.id);
  g.watchDuty.clear();
  g.watchServed.clear();
  const night = dayLen(g.cal, g.clock.day) + 50;
  const seen: boolean[] = [];
  const draw = new CaptureDraw({
    setWorld(_g: unknown, c: FrameControl) { c.step = () => { seen.push(armed(g, r, true)); }; },
  } as unknown as Renderer);
  draw.reset(g);
  g.clock.t = 12;
  draw.step(g, 0, night);
  g.clock.t = night;
  draw.step(g, 1, night);
  expect(g.watchDuty.size).toBe(0);
  expect(g.watchServed.size).toBe(0);
  g.watchDuty.set(s.id, { day: g.clock.day, rids: [r.id] });
  draw.step(g, 2, 12);
  expect(seen).toEqual([false, false, true]);
  // 通常プレイでは armed の呼び出し時に夜番が選ばれる。
  g.watchDuty.clear();
  armed(g, r);
  expect(g.watchDuty.has(s.id)).toBe(true);
});

test('光だけ夜にしても、盾・弓・聖堂の手当て・前日の骸は本来の時刻まで残る', () => {
  const g = newGame(), clock = g.clock;
  clock.day = 2; clock.t = 12;
  const night = dayLen(g.cal, clock.day) + 50;
  const chapel = g.bOf(g.home).find(b => b.type === 'chapel')!;
  const { x, y } = chapel;
  const r = g.residents.find(r => r.age >= 15)!;
  const guard = { kind: 'resident' as const, id: r.id, x, y };
  const z = spawn(g, 'zombie', x + 10, y, -1);
  z.winding = true; z.attackT = 0.2;
  const now = nowOf(g);
  g.parryPlan.set('r' + r.id, { last: -1e9, plans: [{ foe: z.id, start: now - z.attackT, parry: true, dodge: false, end: now + 0.2 }] });
  const hunter = g.residents.find(h => h.age >= 15 && h.id !== r.id)!;
  g.crowShot.set(hunter.id, now + 0.2);
  g.chapelTend.set(chapel.id, now);
  g.debris.push({ x, y, day: 1, bone: true, clear: clock.t + 2 });

  // 演出の更新時と指定フレームの描画時の両方で、装備や光源の実際の判定を使う。
  const cam = Object.assign(new Camera(), { x, y, w: 640, h: 360 });
  const check = vi.fn(() => {
    expect(g.night).toBe(true);
    expect(guarding(g, guard)).toBe(true);
    expect(parrying(g, guard)).toBe(true);
    expect(holdOf(g, hunter)).toBe('bow');
    const door = lightSources(g, false, cam.viewRect(400)).find(l => l.x === chapel.doorX && l.y === chapel.doorY - 6);
    expect(door?.r).toBe(130);
    const ctx = { fillRect: vi.fn() };
    Renderer.prototype['drawDebris'].call({ cam, ctx } as unknown as Renderer, g);
    expect(ctx.fillRect).toHaveBeenCalled();
  });
  const gl = { isContextLost: () => false, drawingBufferWidth: 640, drawingBufferHeight: 360, NO_ERROR: 0, getError: () => 0 };
  const draw = new CaptureDraw({
    cam, canvas: { width: 640, height: 360 }, post: { gl }, ground: { baked: 0 },
    setWorld(_g: unknown, c: FrameControl) { c.step = check; },
    *warm() {}, render: check,
  } as unknown as Renderer);
  draw.reset(g);
  draw.step(g, 0, night);
  expect(g.clock).toBe(clock);
  draw.frame(g, 0, night);
  expect(check).toHaveBeenCalledTimes(2);
  expect(g.clock).toBe(clock);
  expect(g.clock).toEqual({ day: 2, t: 12 });
  check.mockImplementationOnce(() => { throw new Error('描画に失敗'); });
  expect(() => draw.frame(g, 0, night)).toThrow('描画に失敗');
  expect(g.clock).toBe(clock);
  expect(g.night).toBe(false);
});
