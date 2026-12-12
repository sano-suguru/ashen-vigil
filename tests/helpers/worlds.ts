// 世界を探す：ある落ち方の廃村を持つ世界を、シードを順に作って探す（どのシードに出るかは生成しだいなので、決め打ちしない）。
// 世界の作り置きは tests/setup.ts が持ち、new World は写しを渡すので、ここでは持たない（テストが書き換えても、ほかのファイルへ漏れない）。
import { World } from '../../src/world/world';
import type { FallCause } from '../../src/world/history';

/** 落ち方 cause の穢れの元を持つ世界を、シード 1 から順に n 個まで探す。 */
export function worldsWithCause(cause: FallCause, n: number): World[] {
  const out: World[] = [];
  for (let sd = 1; out.length < n && sd <= 60; sd++) {
    const w = new World(sd);
    if (w.sites.some((s) => s.source?.cause === cause)) out.push(w);
  }
  return out;
}
