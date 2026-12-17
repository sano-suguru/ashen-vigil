// 同じシードと操作で同じ結果になるか。起動時と同じく世界を段ごとに作り、テスト用のキャッシュは通さない。
import { expect, test, vi } from 'vitest';
import { Game, type SaveData } from '../../src/game/game';
import { World } from '../../src/world/world';
import { idle, jumpToDawn, jumpToDusk, run, SEED } from '../helpers/game';

function replay(seed: number) {
  localStorage.clear();
  const world = new World(seed, true);
  for (const _stage of world.build()) { /* 最後の段まで作る */ }
  const g = new Game(seed, undefined, {}, world);
  // save() は住民などを参照のまま返すので、その場で保存時と同じ形に切り離す。
  const snapshot = (): SaveData => JSON.parse(JSON.stringify(g.save()));
  const start = snapshot();
  const opts = { keepKnight: false };
  run(g, 2, { ...opts, input: () => ({ ...idle(g), mx: 1 }) });
  jumpToDusk(g, opts);
  expect(g.night).toBe(true);
  run(g, 5, { ...opts, input: () => ({ ...idle(g), attack: true }) });
  const night = snapshot();
  jumpToDawn(g, opts);
  expect(g.clock.day).toBe(start.clock.day + 1);
  return { start, night, dawn: snapshot() };
}

test(`シード ${SEED} で同じ操作を繰り返すと、始まり・夜・翌朝の保存内容が一致する`, () => {
  const random = vi.spyOn(Math, 'random').mockImplementation(() => {
    throw new Error('世界の生成とゲームの進行には Math.random ではなくシードから決まる Rng を使う');
  });
  try {
    const first = replay(SEED);
    const second = replay(SEED);
    expect(second.start, '始まり').toStrictEqual(first.start);
    expect(second.night, '夜').toStrictEqual(first.night);
    expect(second.dawn, '翌朝').toStrictEqual(first.dawn);
  } finally {
    random.mockRestore();
  }
});
