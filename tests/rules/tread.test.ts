import { expect, test } from 'vitest';
import { Boots, stepOn } from '../../src/audio/tread';
import { HERO_RES, POSE_N, rigOf } from '../../src/art/stack/warrior';
import { STEP_DISTANCE, STRIDE_FRAMES, strideFrame } from '../../src/game/gait';
import { G_BRIDGE, G_FIELD, G_FORD, G_HEWN, G_MOSAIC, G_PLANK, G_ROAD, G_ROCK, G_WASTE, G_WATER } from '../../src/world/surface';

const ground = { act: null, moving: true, z: 0, hurtT: 0, dead: 0 };

test.each(['walk', 'back', 'left', 'right'] as const)('移動 %s は踵を下ろした時だけ鳴り、接地した足を同じ地点に残す', pose => {
  const boots = new Boots();
  const frames = POSE_N[pose];
  expect(frames).toBe(STRIDE_FRAMES);
  const rigs = Array.from({ length: frames }, (_, f) => rigOf('sword', pose, f));
  const axis = pose === 'back' || pose === 'walk' ? 1 : 0;
  const direction = pose === 'back' || pose === 'left' ? -1 : 1;
  let total = 0;
  for (let f = 0; f < frames; f++) {
    const now = rigs[f], old = rigs[(f + frames - 1) % frames];
    let down = false;
    for (const foot of ['footR', 'footL'] as const) {
      if (now[foot][2] !== 0) continue;
      if (old[foot][2] > 0) down = true;
      else expect((now[foot][axis] - old[foot][axis]) * HERO_RES * direction).toBeCloseTo(-STEP_DISTANCE * 2 / frames, 5);
    }
    const walk = f * 2 / frames;
    expect(strideFrame(walk)).toBe(f);
    const contact = boots.next({ ...ground, walk }, false);
    expect(contact).toBe(down);
    if (contact) total++;
  }
  expect(total).toBe(2);
});

test.each([24, 30, 60, 144])('加速・水・停止を挟んでも %i fps で踏んだ足が鳴る', fps => {
  const boots = new Boots();
  let n = 0, walk = 0;
  for (const speed of [108, 156.6, 70.2, 0, 0, 108]) {
    for (let i = 0; i < fps; i++) {
      walk += speed / STEP_DISTANCE / fps;
      if (boots.next({ ...ground, walk, moving: !!speed }, false)) n++;
    }
  }
  expect(n).toBe(15);
  for (const [i, state] of [{ z: 5 }, { dead: 1 }, { hurtT: 0.24 }, {}].entries()) {
    expect(boots.next({ ...ground, walk: 16 + i, ...state }, i === 3)).toBe(false);
  }
  expect(boots.next({ ...ground, walk: 19.01 }, false)).toBe(false);
});

test('濡れた靴でも橋や舟は板を鳴らし、敷石の系統は同じ足音にする', () => {
  expect([G_ROAD, G_ROCK, G_WASTE, G_FIELD, G_FORD, G_HEWN, G_MOSAIC, G_PLANK].map(f => stepOn(f, false, false)))
    .toEqual(['step', 'scree', 'cinders', 'stubble', 'wet_boot', 'cobbles', 'cobbles', 'boards']);
  expect(stepOn(G_ROAD, true, false)).toBe('wet_boot');
  expect(stepOn(G_BRIDGE, true, false)).toBe('boards');
  expect(stepOn(G_WATER, true, true)).toBe('boards');
});
