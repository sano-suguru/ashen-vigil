// 多くの種での約束：始まる前の歴史の出やすさ（設計書 §18・§19）。40 の世界を作って数える。
// 世界を 40 作るのは重いので、作り方の版ごとにファイルを分けて同時に走らせる（history-gen5.test.ts）。
import { expect, test } from 'vitest';
import { World } from '../../src/world/world';

const N = 40;

test('行方知れずの騎士は、第4段階の作り方では約 3 割', () => {
  // S5-70
  let n = 0;
  for (let sd = 1; sd <= N; sd++) if (new World(sd, 4).history.knights.some((k) => k.fate === 'missing')) n++;
  expect(n).toBeGreaterThanOrEqual(6);
  expect(n).toBeLessThanOrEqual(18);
});
