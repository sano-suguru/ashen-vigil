import { expect, it } from 'vitest';
import { DamageNumbers, type Block } from '../../src/render/numbers';

const screen = (x: number, y: number, z: number) => ({ x, y: y - z });
const stamp = (id: number, n = 10, x = 300, y = 250) => ({ k: 'hit', id, n, x, y });

it('足すのは同じ相手の短い連撃だけ。動いた後の傷が前の足場に残らない', () => {
  const d = new DamageNumbers();
  const read = () => d.labels(screen, 800, 450, 1, []);
  d.add(stamp(1, 12.2), 1, 35);
  d.step(0.09);
  d.add({ ...stamp(1, 20.3, 303), r: 1 }, 1, 35);
  expect(read()).toMatchObject([{ text: '33', x: 303 }]);
  d.step(0.14);
  d.add(stamp(1, 80), 1, 35);
  expect(read()).toMatchObject([{ text: '80' }]);
  d.add(stamp(1, 60, 430), 1, 35);
  expect(read()).toMatchObject([{ text: '60', x: 430 }]);
  d.clear();
  expect(read()).toHaveLength(0);
});

it('百二十四体が重なっても、指している一体か主を読む。選ばれなかった数字も消える', () => {
  const d = new DamageNumbers();
  for (let id = 1; id <= 124; id++) d.add(stamp(id, id), id === 5 ? 3 : 0, 35);
  expect(d.labels(screen, 800, 450, 1, [])).toMatchObject([{ text: '5' }]);
  expect(d.labels(screen, 800, 450, 1, [], 61)).toMatchObject([{ text: '61' }]);
  d.step(1);
  expect(d.labels(screen, 800, 450, 1, [])).toHaveLength(0);
  d.add(stamp(1, 49), 1, 35);
  expect(d.labels(screen, 800, 450, 1, [])).toMatchObject([{ text: '49' }]);
});

it.each([1, 1.5, 2])('画面と体力の棒を避け、文字の枠を重ねない（倍率 %s）', dpr => {
  const d = new DamageNumbers();
  const bars: Block[] = [{ x: 265*dpr, half: 32*dpr, top: 159*dpr, bottom: 200*dpr }];
  for (let i = 1; i <= 115; i++) {
    d.add(stamp(i, i*8, (i*41 % 823)*dpr, (i*21 % 433)*dpr), i%3, 35*dpr);
  }
  const labels = d.labels(screen, 800*dpr, 450*dpr, dpr, bars);
  expect(labels.length).toBeGreaterThanOrEqual(5);
  expect(labels.length).toBeLessThanOrEqual(6);
  for (const a of labels) {
    expect(a.top).toBeGreaterThanOrEqual(0);
    expect(a.bottom).toBeLessThanOrEqual(450*dpr);
    expect(a.x - a.half).toBeGreaterThanOrEqual(0);
    expect(a.x + a.half).toBeLessThanOrEqual(800*dpr);
    for (const b of [...bars, ...labels]) {
      if (a !== b) expect(a.bottom <= b.top || a.top >= b.bottom || Math.abs(a.x - b.x) >= a.half + b.half).toBe(true);
    }
  }
});

it('棒との重なりが毎フレーム変わっても、一度消えた同じ傷を繰り返し点滅させない', () => {
  const d = new DamageNumbers();
  d.add(stamp(1), 0, 35);
  const block = { x: 300, half: 32, top: 173, bottom: 202 };
  expect(d.labels(screen, 800, 450, 1, [])).toHaveLength(1);
  for (let i = 0; i < 10; i++) {
    d.step(1/60);
    expect(d.labels(screen, 800, 450, 1, i%2 ? [] : [block])).toHaveLength(0);
  }
  d.add(stamp(1), 0, 35);
  expect(d.labels(screen, 800, 450, 1, [])).toMatchObject([{ text: '20' }]);
});
