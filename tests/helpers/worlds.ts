// 世界の作り置き：ある落ち方の廃村を持つ世界を、シードを順に作って探す（どのシードに出るかは生成しだいなので、決め打ちしない）。
import { World } from '../../src/world/world';
import type { FallCause } from '../../src/world/history';

const made = new Map<number, World>();

/** シードの世界を一度だけ作って使い回す（ファイルをまたいで共有する。世界を書き換えるテストは自分で new World する）。 */
export function worldOf(sd: number): World {
  let w = made.get(sd);
  if (!w) made.set(sd, (w = new World(sd)));
  return w;
}

/** 落ち方 cause の穢れの元を持つ世界を、シード 1 から順に n 個まで探す。 */
export function worldsWithCause(cause: FallCause, n: number): World[] {
  const out: World[] = [];
  for (let sd = 1; out.length < n && sd <= 60; sd++) {
    // 合わなかった世界は持ち続けない（作り置きを膨らませない）。
    const w = made.get(sd) ?? new World(sd);
    if (!w.sites.some((s) => s.source?.cause === cause)) continue;
    made.set(sd, w);
    out.push(w);
  }
  return out;
}
