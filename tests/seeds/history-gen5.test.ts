// 多くの種での約束：始まる前の歴史の出やすさ（設計書 §18・§19）。第5段階の作り方の 40 の世界を作って数える。
// 第4段階の作り方の方は history-gen4.test.ts（重いので分けて同時に走らせる）。
import { expect, test } from 'vitest';
import { World } from '../../src/world/world';

const N = 40;

test('行方知れずの騎士は、第5段階の作り方では約 7 割で、騎士の人数の出やすさは §18 のまま、結末は二通り出る', () => {
  let missing = 0, risen = 0, origin = 0;
  const counts = [0, 0, 0, 0, 0];
  for (let sd = 1; sd <= N; sd++) {
    const w = new World(sd, 5);
    counts[w.history.knights.length]++;
    const mk = w.history.knights.find((k) => k.fate === 'missing');
    if (mk) missing++;
    if (mk?.end === 'risen') risen++;
    if (mk?.end === 'origin') origin++;
  }
  // S5-71
  expect(missing).toBeGreaterThanOrEqual(22);
  expect(missing).toBeLessThanOrEqual(34);
  // S5-72（2 人 3・3 人 5・4 人 2 の割合）
  expect(counts[2]).toBeGreaterThanOrEqual(6); expect(counts[2]).toBeLessThanOrEqual(18);
  expect(counts[3]).toBeGreaterThanOrEqual(13); expect(counts[3]).toBeLessThanOrEqual(27);
  expect(counts[4]).toBeGreaterThanOrEqual(3); expect(counts[4]).toBeLessThanOrEqual(14);
  // S5-73
  expect(risen).toBeGreaterThan(0);
  expect(origin).toBeGreaterThan(0);
});
