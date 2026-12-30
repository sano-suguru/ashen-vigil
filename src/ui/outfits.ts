// 同じ武器でも別の一本なら絵が同じ。選んだ支度と今の装備が違う部位は、細工とともに示す。
import { missingSkills } from '../game/gift-skills';
import type { Game } from '../game/game';
import type { Item, SlotName, StatKey } from '../game/types';
import { FAMILY_NAMES } from '../game/types';
import { affixText, familyOf, itemName, patternName, shownDelta, shownValue, SLOTS } from '../game/gear';
import { statsFor } from '../game/hero';
import { fitOutfit, forgetOutfit, OUTFIT_COUNT, renameOutfit, recordOutfit, TITLE_LENGTH } from '../game/outfits';
import { SKILLS } from '../game/skills';
import { skillSlots } from '../game/learn';
import { LINES, lineCount, TALENT_LIST } from '../game/talents';
import { VIRTUES } from '../game/properties';
import { itemIcon, itemLabel } from './describe';
import { btn, el, img } from './dom';
import { skillIcon } from './icons';
import { portrait } from './portrait';

type Action = 'wear' | 'record' | 'forget' | 'select' | 'fail';
type Edit = 'view' | 'write' | 'forget' | 'name';
function gifts(q: Item) {
  return q.virtues.map(id=>el('span','work',VIRTUES[id].label));
}
const points = (v: Game['talents']) => Object.values(v).reduce((a,b)=>a+b,0);
const slotName = (slot:SlotName, name:string) => slot==='ring1'?'左指輪':slot==='ring2'?'右指輪':name;
const num = (k:StatKey,n:number) => String(k==='hp' || k==='spirit' ? Math.round(n) : shownValue(k,n));

export function compareOutfit(g: Game, gear: Game['gear'], talents: Game['talents'], name='支度') {
  const s = statsFor(g,gear,talents).stats, h = g.hero;
  const stats = el('div','outfit-stats small',el('span','','全身'),el('span','','今'),el('span','gold',name));
  for (const [k,label] of [
    ['wpn','武器攻撃'],['hp','体力'],['spirit','気力'],['armor','防御'],['resist','耐性'],['leech','吸収'],['dodge','回避'],['flask','薬'],
  ] as const) {
    const here=num(k,g.stats[k]), next=num(k,s[k]);
    if (here===next && k!=='wpn' && k!=='hp' && k!=='armor') continue;
    const unit = k==='leech' || k==='resist' ? '%' : '';
    stats.append(el('span','',label+unit),el('span','',here),el('span',here===next?'':s[k]>g.stats[k]?'up':'down',next));
  }
  const lost = [s.hp<h.hp?'体力':'',s.spirit<h.spirit?'気力':'',s.flask<h.flasks?'薬':'',s.dodge<h.dodges?'回避':''].filter(Boolean);
  const warning = lost.length ? '上限を超えた'+lost.join('・')+'は戻らない。' : '';
  const detail = el('details','outfit-details small');
  detail.append(el('summary','engraved','他の数値の差を見る'));
  const changes = Object.entries(s).filter(([key,n]) => {
    const k = key as StatKey;
    return !['wpn','hp','armor','spirit','resist','leech','hpPct','dodge','flask'].includes(key) && num(k,n)!==num(k,g.stats[k]);
  });
  if (!changes.length) detail.append(el('div','','他の数値は変わらない。'));
  for (const [key,n] of changes) {
    const k=key as StatKey, diff = shownDelta(k,n,g.stats[k]);
    detail.append(el('div',(diff>0)!==(k==='taken')?'up':'down',affixText(k,diff)));
  }
  return {stats,warning,detail};
}

export function whole(g: Game, gear: Game['gear'], remembered: Partial<Record<SlotName,number>> | null, focus?: Item[]) {
  const view=el('div','outfit-gear scroll');
  const order = focus ? SLOTS.slice().sort((a,b) => {
    const pick = (q?: Item) => !q || !focus.includes(q) ? focus.length : focus.indexOf(q);
    return pick(gear[a.slot])-pick(gear[b.slot]);
  }) : SLOTS;
  for (const {slot,name} of order) {
    const it = gear[slot], old = g.gear[slot], change = it!==old;
    const key = el('span','small place',slotName(slot,name));
    if (!it) {
      view.append(el('div','outfit-item vacant',key,el('span','small','空き')));
      continue;
    }
    const label = itemLabel(it);
    key.append(el('span','small','Lv.'+it.level));
    const names = gifts(it);
    const kept = remembered && !remembered[slot];
    const line = el('div','small',kept?el('span','gold','今のまま　'):null,
      el('span','engraved',...names),it.taint ? el('span','taint','　穢れ') : null);
    const desc = el('div','outfit-title',label,(names.length>0 || kept || it.taint) && line);
    const row=el('div','outfit-item'+(change?' changed':''),key,itemIcon(it),desc);
    if (change && old) {
      desc.append(el('span','small before',el('span','work','外す　'+patternName(old)),...gifts(old)));
    }
    row.title = [itemName(it),...it.virtues.map(id=>VIRTUES[id].text),change&&old?'外す　'+itemName(old):''].filter(Boolean).join('\n');
    view.append(row);
  }
  return view;
}

export function training(g: Game, skills: Game['skillBar'], talents: Game['talents'], keys: string[], withPoints=true) {
  const panel=el('div','outfit-training');
  const bar=el('div','outfit-skills');
  for (const [i,q] of skills.slice(0,skillSlots(g.level)).entries()) {
    const art = q ? SKILLS[q.id] : null;
    const cell=el('div','small',el('span','kbd',keys[i]),art&&img(skillIcon(art.id),'ic'),
      el('span',g.skillBar[i]?.id===q?.id?'':'gold',art?.name ?? '空き'));
    if (art) cell.title=art.name+'　'+art.desc;
    bar.append(cell);
  }
  panel.append(bar);
  if (!withPoints) return panel;
  const budget = el('details','outfit-details small');
  budget.append(el('summary','engraved',`振った能力　${points(talents)}点`));
  for (const l of LINES) {
    const total = lineCount(talents,l.id);
    if (!total && !lineCount(g.talents,l.id)) continue;
    budget.append(el('div','gold',l.name+'　'+lineCount(g.talents,l.id)+' → '+total));
    for (const t of TALENT_LIST) {
      if (t.line!==l.id) continue;
      const n = talents[t.id] ?? 0, old = g.talents[t.id] ?? 0;
      if (n || old) budget.append(el('div',n>old?'up':n<old?'down':'',t.name+'　'+(n===old?n:old+' → '+n)));
    }
  }
  if (!points(talents)) budget.append(el('div','','まだ能力に振っていない。'));
  panel.append(budget);
  return panel;
}

export function outfitBook(g: Game, box: HTMLElement, index: number, keys: string[],
    notice: (index:number, action:Action)=>void) {
  let usePoints=true, edit: Edit='view';
  const choose=(i:number,action:Action='select',msg='')=>{
    index=i; edit='view';
    if (action==='select' || action==='forget') usePoints=true;
    notice(i,action);
    draw(msg);
  };
  const editing=(mode: Edit)=>{
    edit=mode; draw();
    if (mode==='write' || mode==='name') box.querySelector<HTMLInputElement>('input')?.select();
  };

  function draw(message='') {
    const saved = g.outfits[index], preview = saved ? fitOutfit(g,index,usePoints) : null;
    const unavailable = !!saved && !preview && edit==='view';
    const showNow = !saved || !preview || edit==='write';
    const gear = showNow ? g.gear : preview.gear;
    const previous = box.querySelector('.outfit-index')?.scrollTop ?? 0;
    const inspected = Array.from(box.querySelectorAll<HTMLDetailsElement>('details')).map(d=>d.open);
    const left = el('div','outfit-index scroll',el('h3','','支度を選ぶ'));
    const all = new Map([...Object.values(g.gear),...g.items].map(q=>[q.id,q]));
    for (let i=0; i<OUTFIT_COUNT; ++i) {
      const set=g.outfits[i], held=all.get(set?.slots.weapon ?? 0);
      const entry=btn([el('span','small',String(i+1)), held ? itemIcon(held) : el('span','cell'),
        el('span','nm',el('span',set?'gold':'',set?.name??'未記録'),
        el('span','small',held ? patternName(held) : '今の支度を残す'))],
        ()=>choose(i),i===index?'sel':'');
      entry.setAttribute('aria-pressed',String(i===index));
      left.append(entry);
    }
    left.append(el('div','small explanation','登録した品は分解から守られる。鍛冶や穢れで変えた所は、どの支度にも残る。'));
    const middle=el('div','outfit-mid',el('h3','',showNow?'今の装備':saved.name,el('span','small',FAMILY_NAMES[familyOf(gear.weapon)])),
      whole(g,gear,showNow?null:saved.slots));
    const extra = el('div','outfit-overview scroll');
    const art = portrait(g,gear);
    const {stats,warning,detail} = compareOutfit(g,gear,showNow ? g.talents : preview.talents);
    extra.append(el('div','outfit-stand',art,stats),detail,
      training(g,showNow ? g.skillBar : preview.skills,showNow ? g.talents : preview.talents,keys));
    const gaps=missingSkills(g,gear,showNow ? g.skillBar : preview.skills,showNow ? g.talents : preview.talents);
    if (gaps.length) {
      const suggestions=el('details','outfit-details small',el('summary','gold','細工に合う技の候補　'+gaps.length+'件'));
      for (const q of gaps) suggestions.append(el('div','',el('span','engraved',VIRTUES[q.id].label+'　'),
        q.need+'　例「'+SKILLS[q.choices[0]].name+'」'));
      extra.append(suggestions);
    }
    const controls=el('div','outfit-controls');
    const tell=el('div','small gold outfit-message',message);
    tell.setAttribute('role','status');
    if (unavailable) {
      tell.textContent='この支度を揃えられない。今の装備を表示している。';
      controls.append(tell,el('div','acts',btn('上書き…',()=>editing('write')),btn('記録を消す…',()=>editing('forget'))));
    } else if (edit==='forget' && saved) {
      const free = Object.values(saved.slots).filter(id=>!all.get(id)?.lock &&
        !g.outfits.some(s=>s && s!==saved && Object.values(s.slots).includes(id))).length;
      tell.textContent=`「${saved.name}」を消す。手元の品は残り、${free}点は支度の保護を失う。`;
      controls.append(tell,el('div','acts',
        btn('記録を消す',()=>{ forgetOutfit(g,index); choose(index,'forget','記録を消した。装備は手元に残っている。'); },'warn'),
        btn('やめる',()=>editing('view'))));
    } else if (showNow || edit==='name') {
      const rename = edit==='name';
      const input=document.createElement('input');
      input.className='outfit-name'; input.type='text'; input.autocomplete='off'; input.maxLength=TITLE_LENGTH;
      input.value = saved?.name ?? '';
      input.placeholder = `支度 ${index+1}`;
      input.setAttribute('aria-label','支度の名前');
      const write=()=>{
        if (rename && saved) {
          if (renameOutfit(g,index,input.value)) choose(index,'record','名前を変えた。');
          else choose(index,'fail','名前を変えられなかった。');
        } else if (recordOutfit(g,index,input.value)) choose(index,'record','今の装備・技・能力を記録した。');
        else choose(index,'fail','支度を記録できなかった。');
      };
      input.onkeydown=e=>{ if (!e.isComposing && (e.code==='Enter' || e.code==='NumpadEnter')) { e.preventDefault(); write(); } };
      if (rename) tell.textContent='登録した装備・技・能力はそのまま残る。';
      else if (saved) tell.textContent=`「${saved.name}」を今の支度で書き替える。他の支度にも手動の保護にも残らない品は、分解できるようになる。`;
      else if (!message) tell.textContent='今の装備・技・能力を記録する。空き部位は後で着けた品を残す。';
      controls.append(tell,el('label','small','名前',input),el('div','acts',
        btn(rename?'名前を決める':saved?'書き替える':'今の支度を記録',write,'main'),saved&&btn('やめる',()=>editing('view'))));
    } else {
      const same=preview.wearing && preview.trained;
      const wear=()=>{
        if (g.changeOutfit(index,usePoints)) choose(index,'wear','「'+saved.name+'」に着替えた。');
        else choose(index,'fail','着替えられなかった。');
      };
      const trained=btn(usePoints ? `◆ 能力も戻す　残り${preview.points}点` : '◇ 今の能力を保つ',
        ()=>{ usePoints=!usePoints; draw(); },'small outfit-toggle');
      trained.setAttribute('aria-pressed',String(usePoints));
      controls.append(tell,trained,warning&&!same ? el('div','small down',warning) : '',
        el('div','acts',btn(same?'今の支度':preview.wearing?'能力を戻す':'着替える',wear,'main',same),btn('上書き…',()=>editing('write'))),
        el('div','acts',btn('名前を変える',()=>editing('name'),'chip small'),btn('記録を消す…',()=>editing('forget'),'chip small')));
    }
    box.replaceChildren(left,middle,el('div','outfit-right',extra,controls));
    const sections=extra.querySelectorAll<HTMLDetailsElement>('details');
    sections.forEach((d,i)=>{ if (inspected[i]) d.open=true; });
    left.scrollTop=previous;
    // 小さな窓で一番下の支度を選んだ時、選んだ行を一覧の中に残す。
    const active = left.querySelector<HTMLElement>('.sel');
    queueMicrotask(() => {
      if (!active || !left.isConnected) return;
      const dy = active.getBoundingClientRect().top-left.getBoundingClientRect().top;
      const space = left.clientHeight-parseFloat(getComputedStyle(left).paddingBottom)-active.offsetHeight;
      if (dy<0) left.scrollTop+=dy;
      else if (dy>space) left.scrollTop+=dy-space;
    });
  }
  draw();
}
