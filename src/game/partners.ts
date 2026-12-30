// 自分で二つを選ぶ時は「おすすめ」の例を条件にしない。戦利品の抽選と同じ候補から引く。
import { BASES, BY_KIND } from './gear';
import type { Wish } from './leads';
import { compatible, VIRTUES, virtuesFor } from './properties';
import type { Item, Family, ItemKind } from './types';

export interface Choices {
  first: Wish;
  choices: Wish[];
}

/** 同じ細工でも、剣と槍、兜と指輪では、次に選べる相手が異なる。 */
export function partners(from: Wish): Choices[] {
  const id=from.pair ?? from.id, main=VIRTUES[id];
  if (!main || from.unique) return [];
  const groups: Choices[]=[];
  function add(kind:ItemKind, family?:Family) {
    const first:Wish=family ? {id, family} : {id, slot:kind};
    const pool=virtuesFor(kind,undefined,family);
    if (!pool.includes(main)) return;
    const choices=pool.filter(v=>compatible(v.id,[id])).map(v=>({...first, pair:id, id:v.id}));
    if (choices.length) groups.push({first,choices});
  }
  for (const kind of main.kinds) {
    if (from.slot && kind!==from.slot) continue;
    if (kind==='weapon') {
      for (const base of BY_KIND.weapon) {
        const fam=BASES[base].fam;
        if (!from.family || fam===from.family) add(kind,fam);
      }
    } else if (!from.family) add(kind);
  }
  return groups;
}

/** 同列の例でも、指輪二つで併用する場合と、一つの指輪で両方を得る場合を分ける。 */
export function alreadyPaired(it: Item): Wish[] {
  const family=BASES[it.base].fam, v=it.virtues, pairs:Wish[]=[];
  for (let i=0; i<v.length; ++i) for (let j=i+1; j<v.length; ++j) {
    const pair=v[i], id=v[j];
    if (compatible(id,[pair])) pairs.push(family ? {pair,id,family} : {pair,id,slot:it.kind});
  }
  return pairs;
}
