import { expect, test } from 'vitest';
import { arena, run } from '../helpers/game';
import type { Item } from '../../src/game/types';
import { Game } from '../../src/game/game';
import { fitPair, recordOutfit } from '../../src/game/outfits';
import { makeItem, SLOTS, familyOf } from '../../src/game/gear';
import { statsFor } from '../../src/game/hero';
import { leads, target, fitsWish, PAIRS } from '../../src/game/leads';
import { saveGame, loadGame } from '../../src/game/save';
import { SKILLS } from '../../src/game/skills';

function bag(g: Game, base: string, gifts: string[], stats: Item['affixes'] = []) {
  const it=makeItem(g.rng,{ base, rank:1, level:1 });
  it.virtues=gifts; it.affixes=stats;
  g.addItem(it);
  return it;
}
const ids = (g:Game) => [...g.items,...Object.values(g.gear)].map(q=>q.id).sort((a,b)=>a-b);

test('引き寄せる手甲と大矢の弓。二品とも袋に残したまま、元の技から切り替えた後の数値と位置を見られる',()=>{
  const g=new Game({seed:42,origin:'knight'});
  g.enter('home');
  recordOutfit(g,0,'前衛');
  const a=bag(g,'bow',['stake']), b=bag(g,'gauntlets',['snatch']);
  const order=ids(g), before=saveGame(g);
  const w=target(a,leads(a).find(q=>q.id==='snatch')!);
  expect(fitsWish(b,w)).toBe(true);
  const next=fitPair(g,a,b)!;
  expect(next.changed).toEqual(['weapon','hands']);
  expect(next.gear.weapon).toBe(a);
  expect(next.gear.hands).toBe(b);
  expect(next.skills[0]?.id).toBe('volley');
  const preview=statsFor(g,next.gear,g.talents);
  expect(saveGame(g)).toEqual(before);
  expect(a.seen || b.seen).toBeFalsy();
  expect(g.equipPair(a,b)).toBe(true);
  expect(g.gear).toEqual(next.gear);
  expect(g.skillBar).toEqual(next.skills);
  expect(g.stats).toEqual(preview.stats);
  expect(a.seen && b.seen).toBe(true);
  expect(ids(g)).toEqual(order);
  const reload=loadGame(saveGame(g))!;
  expect(ids(reload)).toEqual(order);
  expect(reload.gear).toEqual(g.gear);
  expect(reload.skillBar).toEqual(g.skillBar);
  expect(reload.changeOutfit(0)).toBe(true);
  expect(reload.family()).toBe('sword');
  expect(ids(reload)).toEqual(order);
});

test('同じ品の二重装備、番号だけ同じ別の品、分解済みの品、同種の武器の二本差しを断る。先の一品も動かない',()=>{
  const g=new Game({seed:11,origin:'hunter'});
  g.enter('home');
  const a=bag(g,'bow',['stake']), b=bag(g,'gauntlets',['snatch']), c=bag(g,'ring',['bite']);
  const copy={...b};
  const before=saveGame(g);
  for (const [left,right] of [[a,g.gear.weapon!],[c,c],[a,copy],[a,{...b,id:a.id}]]) {
    expect(fitPair(g,left,right)).toBeNull();
    expect(g.equipPair(left,right)).toBe(false);
  }
  expect(saveGame(g)).toEqual(before);
  g.salvage(b);
  expect(g.equipPair(a,b)).toBe(false);
  expect(g.items).toContain(a);
});

test('着けている指輪を動かさない。もう一方に空きがあれば先にそこを使い、指を指定すれば残る側も確認できる',()=>{
  const g=arena(), a=bag(g,'ring',['tally']), b=bag(g,'ring',['miniature']), c=bag(g,'charm',['mourner']);
  const d=bag(g,'ring',['exchange']), e=bag(g,'ring',['bite']);
  g.equip(d,'ring1');
  expect(fitPair(g,c,a)!.choose).toBe('ring2');
  g.equip(e,'ring2');
  for (const hand of ['ring1','ring2'] as const) {
    const next=fitPair(g,c,a,hand)!;
    expect(next.gear[hand]).toBe(a);
    expect(next.gear[hand==='ring1'?'ring2':'ring1']).toBe(hand==='ring1'?e:d);
  }
  const before=ids(g);
  expect(g.equipPair(a,b,'ring2')).toBe(true);
  expect(g.gear.ring1).toBe(b);
  expect(g.gear.ring2).toBe(a);
  expect(g.equipPair(b,a,'ring2')).toBe(false);
  expect(g.equipPair(d,b,'ring1')).toBe(true);
  expect(g.gear.ring1).toBe(b);
  expect(g.gear.ring2).toBe(d);
  expect(g.equipPair(b,c,'ring2')).toBe(true);
  expect(g.gear.ring1).toBe(b);
  expect(ids(g)).toEqual(before);
});

test('一方の指輪で失ってもう一方で補う上限は、二度に分けて切り捨てない。薬の使い直しもない',()=>{
  const g=arena(), h=g.hero;
  const extra:Item['affixes']=[['hp',80],['flask',1],['dodge',1],['spirit',14]];
  const a=bag(g,'ring',['bite'],extra), b=bag(g,'ring',['miniature']);
  const c=bag(g,'ring',['tally']), d=bag(g,'ring',['echo'],extra);
  g.equipPair(a,b);
  h.hp=g.stats.hp; h.spirit=g.stats.spirit; h.flasks=g.stats.flask; h.dodges=g.stats.dodge;
  const resources=()=>[h.hp,h.spirit,h.flasks,h.dodges];
  const start=resources();
  expect(g.equipPair(c,d)).toBe(true);
  expect(resources()).toEqual(start);
  expect(g.equipPair(c,b)).toBe(true);
  const reduced=resources();
  for (let i=0;i<4;++i) expect(reduced[i]).toBeLessThan(start[i]);
  expect(g.equipPair(a,b)).toBe(true);
  expect(resources()).toEqual(reduced);
});

test('射った直後の試着から戻っても次の一矢は早まらない。飛んでいる矢と構えの扱いは普段と同じ',()=>{
  const g=arena({origin:'hunter'}), a=g.gear.weapon!, b=bag(g,'gauntlets',['wallop']);
  const c=bag(g,'spear',['brace']), d=bag(g,'boots',['sentry']);
  for (let i=0; i<20 && !g.shots.length; i++) run(g,1,{attack:true});
  const arrow=g.shots[0], act=g.hero.act;
  expect(arrow.hit.kit?.weaponId).toBe(a.id);
  expect(fitPair(g,c,d)!.skills[0]?.id).not.toBe(g.skillBar[0]?.id);
  expect(g.hero.act).toBe(act);
  expect(g.equipPair(a,b)).toBe(true);
  expect(g.hero.act).toBe(act);
  expect(g.equipPair(c,d)).toBe(true);
  expect(g.hero.act?.kind).toBe('regrip');
  expect(g.equipPair(a,b)).toBe(true);
  expect(arrow.hit.kit?.weaponId).toBe(a.id);
  run(g,5,{attack:true});
  expect(g.shots).toHaveLength(1);
});

test('実際に両立する二品は起点を逆にしても同じ働きが残る。手順で名指した技と武器も一致する',()=>{
  const g=arena({seed:42});
  const items=Array.from({length:1600},()=>makeItem(g.rng,{level:30,rank:2}));
  for (const q of items) g.addItem(q);
  const known=new Set<string>();
  for (const a of items) for (const lead of leads(a)) {
    if (!lead.from || lead.together) continue;
    const w=target(a,lead);
    const b=items.find(q=>fitsWish(q,w) && q!==a && (q.kind!==a.kind || q.kind==='ring'));
    if (!b) continue;
    const key=[lead.id,lead.from].sort().join('/');
    if (known.has(key)) continue;
    known.add(key);
    const next=fitPair(g,a,b)!, other=fitPair(g,b,a)!;
    for (const test of [next,other]) {
      expect(test.changed).toHaveLength(2);
      expect(Object.values(test.gear)).toEqual(expect.arrayContaining([a,b]));
      for (const s of SLOTS) if (test.gear[s.slot]) expect(test.gear[s.slot]!.kind).toBe(s.kind);
    }
    const pair=PAIRS.find(p=>[p.lhs,p.rhs].sort().join('/')===key)!;
    if (pair.skill && a.kind==='weapon') expect(SKILLS[pair.skill].fam).toBe(familyOf(a));
  }
  expect(known.size).toBeGreaterThan(40);
  expect(known.has('snatch/stake')).toBe(true);
  expect(known.has('miniature/tally')).toBe(true);
});
