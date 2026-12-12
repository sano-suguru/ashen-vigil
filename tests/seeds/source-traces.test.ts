// 多くのシードでの約束：落ち方の跡のある廃村は、どれも穢れの元の前に跡を持つ（設計書 §51）。40 の世界を作って確かめる。
import { expect, test } from 'vitest';
import { World } from '../../src/world/world';

const N = 40;
const SCENE = { plague: 'plagueHeap', horde: 'hordeBreach', fire: 'fireAsh', famine: 'famineStore', abandoned: 'forsakenBell' } as const;

test('疫病・群れ・大火・飢え・見捨てられたで落ちた廃村は、どの世界でも穢れの元の前に跡がある', () => {
  const missing: string[] = [];
  let famine = 0, bodies = 0, sheds = 0, abandoned = 0, bells = 0, ringers = 0, huts = 0;
  for (let sd = 1; sd <= N; sd++) {
    const w = new World(sd);
    for (const s of w.sites) {
      const c = s.source?.cause;
      if (!c || s.source?.core === 'chapel') continue;
      const near = w.sceneItems.filter((it) => it.scene === SCENE[c] && it.site === s.id && Math.hypot(it.x - s.altarX, it.y - s.altarY) < 160);
      if (!near.length) missing.push(`${sd}:${s.name}（${c}/${s.source!.core}）`);
      if (c === 'abandoned') {
        abandoned++;
        if (near.some((it) => it.thing === 'bellframe')) bells++;
        if (near.some((it) => it.thing === 'forsaken')) ringers++;
        huts += near.filter((it) => it.thing === 'barredhut').length;
      }
      if (c === 'famine') {
        famine++;
        // 穢れの元のまわりに、三人以上が力尽きている（重なる向きしかない骸を除いて、数を減らさない）。
        const n = near.filter((it) => it.thing === 'starved').length;
        if (n < 3) missing.push(`${sd}:${s.name} の骸が ${n}`);
        bodies += n;
        if (near.some((it) => it.thing === 'granary')) sheds++;
      }
    }
  }
  console.log('abandoned', abandoned, 'bells', bells, 'ringers', ringers, 'huts', huts);
  expect(missing).toEqual([]);
  expect(famine).toBeGreaterThan(2);
  expect(bodies).toBeGreaterThan(famine * 2);
  // 空の蔵は建つ所がなければ省くが、たいていの町には建つ。
  expect(sheds).toBeGreaterThanOrEqual(famine * 0.85);
});
