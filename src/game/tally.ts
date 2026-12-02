// 集落ごとの記録（設計書 §32）。四の段に届いた時に、どの頂になるかをこの重みで決める。
// 一人ずつ動かす集落でも、数字で進める遠くの集落でも、同じ所で数える。
import type { Settlement } from './types';

/**
 * 数える記録。越えた夜襲の数は Settlement.raidsSurvived を使う。
 * burials：埋葬した数、cremations：火葬した数、heals：感染と呪いを治した数、joined：迎え入れた流れ者・移り住んだ人、
 * harvest：刈り入れた食料、forged：打ち上げた武具、cleansed：近くで鎮まった祭壇、priests：司祭になった人。
 */
export type TallyKey = 'burials' | 'cremations' | 'heals' | 'joined' | 'harvest' | 'forged' | 'cleansed' | 'priests';

export function tally(s: Settlement | undefined, k: TallyKey, n = 1): void {
  if (!s || s.fallen) return;
  s.tally[k] = (s.tally[k] ?? 0) + n;
}

export function tallyOf(s: Settlement, k: TallyKey): number {
  return s.tally[k] ?? 0;
}
