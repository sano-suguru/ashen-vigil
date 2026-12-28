// 主と一度刃を交えれば、退いた後も同じ土地で比較できる。討伐や戦利品を知る印とは別にする。
import type { Game } from './game';
import type { Foe, Wound } from './types';
import { FOES } from './foes';

export function faced(g: Game): Foe | undefined {
  const live = (f: Foe) => f.boss && !f.horde && f.state !== 'dead' && f.hp > 0 && !!g.flags['faced:' + f.boss];
  if (g.boss && live(g.boss)) return g.boss;
  return g.foes.find(live);
}

export type Opponent = Pick<Foe, 'kind' | 'traits' | 'name'> & Partial<Pick<Foe, 'cds'>>;

/** 盾を回り込む、体勢を崩す等で変わる部分を除いた、傷の種類だけの補正。鎧が割れている間は弱点だけ残る。 */
export function affinity(f: Opponent, type: Wound, broken = (f.cds?.shatter ?? 0) > 0): number {
  const k = FOES[f.kind].weak?.[type] ?? 0;
  // 「硬化」は鎧を割れば剝げる。「再起」の聖への弱さは、もう一度起き上がるまで。
  let hit = broken ? Math.max(0, k) : k;
  if (!broken && type !== 'blunt' && f.traits.includes('hard')) hit = (1 + hit)*0.75 - 1;
  if (type === 'holy' && f.traits.includes('unquiet')) hit = (1 + hit)*1.4 - 1;
  return hit;
}
