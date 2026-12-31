// 照準には部位と今できることだけ。地図には動き始めと戦利品を記す。
import type { Foe } from '../game/types';

const loads: Record<string, { part: string; move: string; result: string; lost: string }> = {
  harrow: {
    part: '膝の縄', move: '大鎌の下へ。縄を巻いた膝の側で一振り待つ。',
    result: '鎌が外へ飛んで周りの敵を刈る。足も鈍る。', lost: '鎌が折れた。根と踏みつけに注意。',
  },
  keel: {
    part: '顎の輪', move: '二本の綱の間に入り、泡を避けて顎へ戻る。',
    result: '網が外れ、顎の前に雑兵を引き寄せて縛る。', lost: '網は切れた。船尾はまだ動く。',
  },
  kiln: {
    part: '背の通風口', move: '二つの拳の間を抜け、息を吸う隙に背へ。',
    result: '炉の火が正面の敵を焼いて消える。拳の跡も冷える。', lost: '炉の火が消えた。拳はまだ動く。',
  },
  shrinebearer: {
    part: '腰の枷', move: '香炉が戻る前に懐へ入り、枷の側へ抜ける。',
    result: '落ちた小箱が敵の矢を6秒止める。香炉の返しも消える。', lost: '枷が外れた。香炉は戻らない。',
  },
};

export function partNote(f: Foe): string {
  const q = loads[f.kind];
  if (!q) return '';
  if (f.loosed) return q.lost;
  return f.cds.expose > 0 || f.state === 'stagger'
    ? '今だ。' + q.part + 'の側から叩け'
    : q.part + 'が光ったら、その側から叩く';
}

export function looseHint(kind: string, loosed = false): string {
  const q = loads[kind];
  if (!q) return '';
  if (loosed) return q.lost;
  return q.move + q.part + 'が光ったら、同じ側から叩く。' + q.result;
}
