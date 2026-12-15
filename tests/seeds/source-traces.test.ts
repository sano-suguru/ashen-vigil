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
      const near = w.sceneItems.filter((it) => it.scene === SCENE[c] && it.site === s.id && Math.hypot(it.x - s.sourceX, it.y - s.sourceY) < 160);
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
  expect(missing).toEqual([]);
  expect(famine).toBeGreaterThan(2);
  // 見捨てられた町は、たいてい鐘の台と綱を握る骸があり、閉ざした家は一つの町に一軒以上。
  expect(abandoned).toBeGreaterThan(2);
  expect(bells).toBeGreaterThanOrEqual(abandoned * 0.8);
  expect(ringers).toBeGreaterThanOrEqual(bells * 0.9); // 足もとがふさがれば体を振って探すので、台の外に横たわる所はほとんどいつも見つかる
  expect(huts).toBeGreaterThanOrEqual(abandoned);
  expect(bodies).toBeGreaterThan(famine * 2);
  // 空の蔵は建つ所がなければ省くが、たいていの町には建つ。
  expect(sheds).toBeGreaterThanOrEqual(famine * 0.7); // 平らで、そばに高い地面のない所にだけ建つので、坂や崖の多い世界では建たない町もある
}, 600_000); // 40 の世界を作る（一つ数秒。既定の 2 分では足りない）
