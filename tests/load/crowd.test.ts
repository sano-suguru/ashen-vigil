import { expect, test } from 'vitest';
import { appendFileSync } from 'node:fs';
import { crowdLoad } from '../../tools/lib/load';

test.each(['home', 'field'] as const)('敵 100 体と戦っても、一更新の CPU 時間の p99 は 8ms 以内（%s）', (where) => {
  const r = crowdLoad(where);
  if (process.env.LOAD_REPORT) appendFileSync(process.env.LOAD_REPORT, `| 敵100体・${where} p99 | ${r.p99.toFixed(2)}ms | 8ms | ${Math.round((r.p99 / 8) * 100)}% |\n`);
  expect(r.p99).toBeLessThanOrEqual(8);
});
