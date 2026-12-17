// 多くのシードでの約束（設計書 §18・§51）。歴史と廃村の跡を同じ40の世界で調べる。
import { beforeAll, expect, test } from 'vitest';
import * as WorldMod from '../../src/world/world';

const N = 40;
const RealWorld = (WorldMod as unknown as { RealWorld: typeof WorldMod.World }).RealWorld;

// 世界は最後まで作る。各検査が読む部分だけを別々に残し、使い終えた地形などはキャッシュに残さない。
const histories: WorldMod.World['history']['knights'][] = [];
const ruins: Pick<WorldMod.World, 'sites' | 'sceneItems'>[] = [];
beforeAll(() => {
  for (let sd = 1; sd <= N; sd++) {
    const w = new RealWorld(sd);
    histories.push(w.history.knights);
    ruins.push({ sites: w.sites, sceneItems: w.sceneItems });
  }
}, 600_000); // 40 の世界を作る（一つ数秒。既定の 2 分では足りない）

test('行方知れずの騎士は約 7 割で、騎士の人数の出やすさは §18 のまま、結末は二通り出る', () => {
  let missing = 0, risen = 0, origin = 0;
  const counts = [0, 0, 0, 0, 0];
  for (const knights of histories) {
    counts[knights.length]++;
    const mk = knights.find((k) => k.fate === 'missing');
    if (mk) missing++;
    if (mk?.end === 'risen') risen++;
    if (mk?.end === 'origin') origin++;
  }
  expect(missing).toBeGreaterThanOrEqual(22);
  expect(missing).toBeLessThanOrEqual(34);
  // 2 人 3・3 人 5・4 人 2 の割合。
  expect(counts[2]).toBeGreaterThanOrEqual(6); expect(counts[2]).toBeLessThanOrEqual(18);
  expect(counts[3]).toBeGreaterThanOrEqual(13); expect(counts[3]).toBeLessThanOrEqual(27);
  expect(counts[4]).toBeGreaterThanOrEqual(3); expect(counts[4]).toBeLessThanOrEqual(14);
  expect(risen).toBeGreaterThan(0);
  expect(origin).toBeGreaterThan(0);
});

const SCENE = { plague: 'plagueHeap', horde: 'hordeBreach', fire: 'fireAsh', famine: 'famineStore', abandoned: 'forsakenBell' } as const;

test('疫病・群れ・大火・飢え・見捨てられたで落ちた廃村は、どの世界でも穢れの元の前に跡がある', () => {
  const missing: string[] = [];
  let famine = 0, bodies = 0, sheds = 0, abandoned = 0, bells = 0, ringers = 0, huts = 0;
  for (let sd = 1; sd <= N; sd++) {
    const w = ruins[sd - 1];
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
});
