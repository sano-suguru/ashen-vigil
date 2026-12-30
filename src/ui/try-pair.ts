// 袋の起点を手放さず、相性のよい二品を着けた全身を比べる。現物には触れない。
import type { Game } from '../game/game';
import { FAMILY_NAMES, type Item } from '../game/types';
import { fitPair } from '../game/outfits';
import { PAIRS } from '../game/leads';
import { familyOf, itemName, overlaps, patternName } from '../game/gear';
import { missingSkills } from '../game/gift-skills';
import { artStep } from '../game/relic-arts';
import { SKILLS } from '../game/skills';
import { TAINTS } from '../game/taints';
import { UNIQUES } from '../game/uniques';
import { VIRTUES } from '../game/properties';
import { btn, el } from './dom';
import { itemIcon, itemLabel } from './describe';
import { bagPages, details } from './inventory';
import { compareOutfit, training, whole } from './outfits';
import { portrait } from './portrait';

export interface PairChoice {
  anchor: Item;
  from: string;
  id: string;
  choices: Item[];
}

const name = (id:string) => VIRTUES[id].label;
type Hand = 'ring1' | 'ring2';
type Preview = NonNullable<ReturnType<typeof fitPair>>;

function warnings(g: Game, next: Preview, pair: Item[], from: string, id: string, keys: string[]) {
  const tips = el('div','small fit-tips');
  const before = overlaps(g.gear), after = overlaps(next.gear);
  const fam = familyOf(next.gear.weapon);
  const cards = new Set<string>();
  const line = (cls:string,s:string) => {
    if (!cards.has(s)) tips.append(el('div',cls,s));
    cards.add(s);
  };
  function check(skill: string, subject: string) {
    const step = artStep(g,skill,fam,next.skills), skillName = '「' + SKILLS[skill].name + '」';
    switch (step.kind) {
      case 'weapon': line('gold',subject+'の'+skillName+'には'+FAMILY_NAMES[step.family]+'が必要。'); break;
      case 'choose': line('gold',subject+'には技の欄で'+skillName+'を選ぶ。'); break;
      case 'learn': line('gold',subject+'の'+skillName+'はレベル'+step.level+'で覚える。'); break;
      case 'ready': line('engraved',subject+'　'+skillName+'　'+keys[step.slot]); break;
    }
  }
  const hint = PAIRS.find(q => q.lhs===from && q.rhs===id || q.lhs===id && q.rhs===from);
  if (hint?.skill) check(hint.skill, 'この手順');
  for (const q of missingSkills(g,next.gear,next.skills)) {
    line('gold',name(q.id)+'　'+q.need+'　例「'+SKILLS[q.choices[0]].name+'」');
  }
  const shared = new Set<string>();
  for (const it of Object.values(next.gear)) {
    if (it.unique) {
      const relic=UNIQUES[it.unique];
      if (relic.skill && (pair.includes(it) || fam!==g.family())) check(relic.skill,relic.name);
    }
    if (!pair.includes(it)) continue;
    const other = overlaps(next.gear,it);
    for (const k of it.virtues) if (other.gifts.has(k)) shared.add(name(k));
    if (it.unique && other.relics.has(it.unique)) shared.add(UNIQUES[it.unique].name);
  }
  const lost = [...before.gifts].filter(k=>!after.gifts.has(k)).map(name);
  for (const k of before.relics) if (!after.relics.has(k)) lost.push(UNIQUES[k].name);
  for (const k of next.changed) {
    const mark=g.gear[k]?.taint;
    if (mark && !Object.values(next.gear).some(it=>it.taint===mark)) lost.push('穢れ「'+TAINTS[mark].name+'」');
  }
  if (shared.size) line('gold','重複　'+[...shared].join('・')+'の働きは一つ。');
  if (lost.length) tips.append(el('div','down','外れる効果　',...lost.map((s,i)=>el('span','work',(i?'・':'')+s))));
  return tips;
}

export function tryPair(g:Game, box:HTMLElement, plan:PairChoice, keys:string[],
                        wear:(picked:Item, preview:Preview)=>void) {
  const { anchor, from, id, choices } = plan;
  const worn = new Set(Object.values(g.gear));
  const hint = PAIRS.find(q => q.lhs===from && q.rhs===id || q.lhs===id && q.rhs===from);
  const left = el('div','mid outfit-index'), middle = el('div','outfit-mid'), right = el('div','outfit-right');
  const goods=el('div','scroll list goods');
  const first=el('div','fit-anchor',itemIcon(anchor),el('span','nm',itemLabel(anchor),
    el('span','small engraved',name(from)+'　Lv.'+anchor.level)));
  box.append(left,middle,right);
  let hand: Hand | undefined;
  const size=12;
  function show(index:number) {
    const pick=choices[index], pair=[anchor,pick], next=fitPair(g,anchor,pick,hand);
    if (!next) { box.replaceChildren(el('div','','この二品は手元にない。')); return; }
    const page=Math.floor(index/size);
    const top=goods.scrollTop;
    goods.replaceChildren(...choices.slice(page*size,(page+1)*size).map((q,i)=>{
      const entry=btn([itemIcon(q),el('span','nm',itemLabel(q),
        el('span','small',worn.has(q)?'装備中　':'','Lv.'+q.level),
        el('span','small engraved',details(q)))],()=>{
        if (pick!==q) { hand=undefined; show(page*size+i); }
      },q===pick?'sel':'');
      entry.setAttribute('aria-pressed',String(q===pick));
      entry.title=itemName(q)+'　'+q.virtues.map(k=>VIRTUES[k].text).join('\n');
      return entry;
    }));
    const pages=bagPages(page,Math.ceil(choices.length/size),i=>{ hand=undefined; show(i*size); });
    left.replaceChildren(first,el('h3','',name(id),el('span','small',choices.length+'点')),goods);
    if (pages) left.append(pages);
    goods.scrollTop=top;
    goods.querySelector('.sel')?.scrollIntoView({block:'nearest'});

    const center=el('div','scroll fit-info');
    const head=el('h3','gold',name(from)+' ＋ '+name(id));
    if (next.choose && !(anchor.kind==='ring' && pick.kind==='ring')) {
      const other = next.choose==='ring1'?'ring2':'ring1';
      head.append(btn(other==='ring1'?'左に替える':'右に替える',()=>{hand=other;show(index);},'chip small'));
    }
    middle.replaceChildren(head,center);
    const view=whole(g,next.gear,null,pair);
    view.classList.remove('scroll');
    center.append(el('div','past',hint?.use),warnings(g,next,pair,from,id,keys),view);
    for (const q of pair) {
      if (q.unique) center.append(el('div','small',el('span','gold',patternName(q)+'　'),UNIQUES[q.unique].text));
      for (const k of q.virtues) center.append(el('div','small',el('span','engraved',name(k)+'　'),VIRTUES[k].text));
    }
    const extra=el('div','outfit-overview scroll');
    const {stats,warning,detail}=compareOutfit(g,next.gear,g.talents,'試着');
    extra.append(el('div','outfit-stand',portrait(g,next.gear),stats),detail,training(g,next.skills,g.talents,keys,false));
    const count=next.changed.length;
    const submit=btn(count===2?'二品を装備する':count?'一品を着替える':'装備中',()=>wear(pick,next),'gold',!count);
    right.replaceChildren(extra,el('div','outfit-controls',el('div','small gold outfit-message',warning),
      el('div','acts',submit)));
  }
  show(0);
}
