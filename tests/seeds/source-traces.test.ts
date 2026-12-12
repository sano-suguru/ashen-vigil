// 多くのシードでの約束：落ち方の跡のある廃村は、どれも穢れの元の前に跡を持つ（設計書 §51）。40 の世界を作って確かめる。
import { expect, test } from 'vitest';
import { World } from '../../src/world/world';

const N = 40;
const SCENE = { plague: 'plagueHeap', horde: 'hordeBreach', fire: 'fireAsh', famine: 'famineStore' } as const;

test('疫病・群れ・大火・飢えで落ちた廃村は、どの世界でも穢れの元の前に跡がある', () => {
  const missing: string[] = [];
  let famine = 0, bodies = 0, sheds = 0;
  for (let sd = 1; sd <= N; sd++) {
    const w = new World(sd);
    for (const s of w.sites) {
      const c = s.source?.cause;
      if (!c || c === 'abandoned' || s.source?.core === 'chapel') continue;
      const near = w.sceneItems.filter((it) => it.scene === SCENE[c] && it.site === s.id && Math.hypot(it.x - s.altarX, it.y - s.altarY) < 120);
      if (!near.length) missing.push(`${sd}:${s.name}（${c}/${s.source!.core}）`);
      if (c === 'famine') {
        famine++;
        // 蔵と穢れの元の間に、二人以上が力尽きている。
        const n = near.filter((it) => it.thing === 'starved' && Math.hypot(it.x - s.altarX, it.y - s.altarY) < 80).length;
        if (n < 2) missing.push(`${sd}:${s.name} の骸が ${n}`);
        bodies += n;
        if (near.some((it) => it.thing === 'granary')) sheds++;
      }
    }
  }
  expect(missing).toEqual([]);
  expect(famine).toBeGreaterThan(2);
  expect(bodies).toBeGreaterThan(famine * 2);
  // 空の蔵は建つ所がなければ省くが、たいていの町には建つ。
  expect(sheds).toBeGreaterThanOrEqual(famine * 0.75);
});
