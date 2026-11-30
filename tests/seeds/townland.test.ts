// 多くの種での約束：町と跡の土地が食い違わない（設計書 §15 の 5・§18：一つの歴史から全部を導く）。種 1〜10。
// 以前の check:townland（sim:worlds の出力の文字を読む道具）と同じ突き合わせを、世界のデータで直接行う。
//   歴史の町「◯◯」と、場所の一覧の跡「◯◯◯◯跡」を名前で結んで（一番長く合う町に結ぶ）土地を比べる。
//   プレイヤーの町は、縛られた集落の土地と比べる。
import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { BIOME_NAMES } from '../../src/world/terrain';

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

test.each(SEEDS)('種 %i：町の土地と、その跡の土地が同じ', (sd) => {
  // TL-01
  const g = new Game(sd);
  const w = g.world;
  const towns = w.history.towns;
  const bad: string[] = [];
  for (const t of towns) {
    let land: string | null = null, where = '';
    if (t.home) {
      land = BIOME_NAMES[g.home.biome];
      where = '集落';
    } else {
      const ruin = w.sites.filter((s) => s.kind === 'ruin' && s.name.startsWith(t.name))
        .find((s) => !towns.some((o) => o !== t && o.name.length > t.name.length && s.name.startsWith(o.name)));
      if (ruin) { land = BIOME_NAMES[ruin.biome ?? 0]; where = ruin.name; }
    }
    if (land !== BIOME_NAMES[t.biome]) bad.push(`${t.name}（${BIOME_NAMES[t.biome]}）→ ${where || '跡が見つからない'}${land ? `（${land}）` : ''}`);
  }
  expect(towns.length).toBeGreaterThan(0);
  expect(bad).toEqual([]);
});
