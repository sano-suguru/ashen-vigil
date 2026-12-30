// 装備のための技。候補を選ぶだけでは欄に触らない。外す技、使えなくなる品を先に示す。
import type { Game } from '../game/game';
import { familyOf, patternName } from '../game/gear';
import { fitGift, improves, missingSkills, type Missing } from '../game/gift-skills';
import { skillSlots } from '../game/learn';
import { VIRTUES } from '../game/properties';
import { fitWornArt, wornArts, type WornArt } from '../game/relic-arts';
import { forecast } from '../game/skill-forecast';
import { SKILLS } from '../game/skills';
import { FAMILY_NAMES, type Family, type Item } from '../game/types';
import { UNIQUES } from '../game/uniques';
import { WEAPONS } from '../game/weapons';
import { itemIcon, skillFacts, skillText } from './describe';
import { btn, el, img } from './dom';
import { skillIcon } from './icons';

interface Open {
  weapon: (family: Family) => void;
  skills: (slot: number) => void;
  changed: (slot: number) => void;
}
const nameOf = (it: Item) => UNIQUES[it.unique!].name;

function status({ step }: WornArt, keys: string[]): string {
  switch (step.kind) {
    case 'ready': return `技 ${step.slot + 1}　${keys[step.slot]}`;
    case 'choose': return '欄を選ぶ';
    case 'learn': return `レベル ${step.level} から`;
    case 'weapon': return `${FAMILY_NAMES[step.family]}が必要`;
  }
}

export function artButton(g: Game, open: () => void): HTMLButtonElement | null {
  const arts = wornArts(g), n=missingSkills(g).length;
  if (!arts.length && !n) return null;
  const ready = arts.filter(a => a.step.kind === 'ready').length;
  const b = btn(['装備と技',n ? el('span','small gold', '候補 '+n) : '　'+ready+'/'+arts.length], open, 'finds linked');
  b.title = [arts.length ? `装備中の固有品に関わる技が${arts.length}種類。そのうち${ready}種類を欄に入れている。` : '',
    n ? `${n}種類の細工を活かせる技がある。` : ''].join('\n');
  return b;
}

type Selection = WornArt | Missing;
function isGift(a: Selection): a is Missing { return 'source' in a; }

export function relicArts(g: Game, body: HTMLElement, keys: string[], focus: Item | undefined, open: Open): void {
  const box = el('div', 'page two relic-arts'), left = el('div', 'list scroll'), right = el('div', 'detail scroll');
  box.append(left, right);
  body.append(box);
  let arts=wornArts(g), gaps=missingSkills(g);

  function showSkill(id:string) {
    const f=forecast(g,id);
    right.append(el('div','',skillText(f)),el('div','gold',skillFacts(g,f)));
  }

  function chooseSlot(id:string, gift?:Missing) {
    right.append(el('h3','',`「${SKILLS[id].name}」を入れる欄`));
    const slots = el('div', 'art-slots');
    const oldGaps = new Set(gaps.map(q=>q.id));
    for (const [slot, old] of g.skillBar.slice(0,skillSlots(g.level)).entries()) {
      const current = old?.id ?? null;
      const keep = gift && !improves(g,gift.id,slot);
      const bar=g.skillBar.slice();
      bar[slot]={id};
      const leaves = arts.find(q => q.id === current)?.items.map(nameOf) ?? [];
      for (const q of missingSkills(g,g.gear,bar)) if (!oldGaps.has(q.id)) leaves.push(VIRTUES[q.id].label);
      const stops = current && g.toggles[current];
      const b = btn([el('span', 'kbd', keys[slot]), el('span', 'nm',
        current ? keep ? SKILLS[current].name+'を残す' : SKILLS[current].name+'と入れ替える' : '空きに入れる',
        keep ? el('span','small','エコーには攻撃技が二つ要る') : null,
        !keep && stops ? el('span','small down','使用中の技が切れる') : null,
        !keep && leaves.length ? el('span','small','外れる技に関わる品　'+leaves.join('・')) : null)], () => {
        if (!(gift ? fitGift(g,gift,id,slot,current) : fitWornArt(g,id,slot,current))) return;
        open.changed(slot);
        arts=wornArts(g); gaps=missingSkills(g);
        const next = gift ? gaps.find(q=>q.id===gift.id) : arts.find(q=>q.id===id);
        draw(next,undefined,{id,slot});
      },'',!!keep);
      slots.append(b);
    }
    right.append(slots);
  }

  function showArt(a:WornArt) {
    const { id, items, step }=a,s=SKILLS[id];
    right.append(el('h3','',FAMILY_NAMES[s.fam],'　',s.name));
    if (step.kind==='choose' || step.kind==='ready') showSkill(id);
    for (const it of items) right.append(el('div', 'art-source', itemIcon(it), el('div', '',
      el('div', 'gold', nameOf(it)), el('div', '', UNIQUES[it.unique!].text))));
    if (step.kind === 'weapon') {
      const hand = FAMILY_NAMES[step.family];
      const n = g.items.filter(it => it.kind === 'weapon' && familyOf(it) === step.family).length;
      right.append(el('p', '', `${hand}を持つと「${s.name}」を選べる。`),
        n ? btn(`袋の${hand}を見る　${n}点`, () => open.weapon(step.family), 'gold')
          : el('p', 'small', `袋に${hand}がない。鍛冶場でも作れる。`));
    } else if (step.kind === 'learn') {
      right.append(el('p', 'gold', `レベル ${step.level} で「${s.name}」を覚える。`));
      if (s.fam in WEAPONS && s.fam !== g.family()) {
        right.append(el('p', 'small', `使うには${FAMILY_NAMES[s.fam]}が要る。`));
      }
    } else if (step.kind === 'ready') {
      right.append(el('p', 'up',status(a,keys)+' で使える。'),
        btn('技の欄で見る', () => open.skills(step.slot)));
    } else chooseSlot(id);
  }

  function showGift(q:Missing, id=q.choices[0]) {
    const gift=VIRTUES[q.id];
    right.append(el('h3','',gift.label+'　'+q.need),el('div','small',gift.text),
      el('div','gift-choices', ...q.choices.map(s => btn([img(skillIcon(s),'ic'),SKILLS[s].name],
        ()=>draw(q,s),s===id?'sel':''))));
    showSkill(id);
    chooseSlot(id,q);
  }

  function draw(a?: Selection, preview?: string, changed?: {id:string;slot:number}) {
    const scrolling=left.scrollTop;
    left.replaceChildren();
    if (arts.length) left.append(el('h3','','固有品と技'),
      ...arts.map(q => btn([img(skillIcon(q.id)), el('span','nm',SKILLS[q.id].name,
        el('span','small',q.items.map(nameOf).join('・'))),
        el('span',q.step.kind==='ready'?'up':'gold',status(q,keys))],()=>draw(q),a===q?'sel':'')));
    if (gaps.length) left.append(el('h3','','細工に合う技の候補'),
      ...gaps.map(q=>btn([itemIcon(q.source),el('span','nm',el('span','engraved',VIRTUES[q.id].label),
        el('span','small',patternName(q.source)+'　'+q.need))],()=>draw(q),a===q?'sel':'')),
      el('p','small','今の武器で選べる技。敵や地形の火を借りるなど、他の手もある。'));
    if (!gaps.length && !arts.length) left.append(el('p','','他に足す技はない。'));
    left.scrollTop=scrolling;
    left.querySelector('.sel')?.scrollIntoView({block:'nearest'});
    right.replaceChildren();
    if (changed) {
      const {id,slot}=changed;
      const msg=el('div','up','「'+SKILLS[id].name+'」を '+keys[slot]+' に入れた。');
      msg.setAttribute('role','status');
      right.append(msg);
      if (!a) {
        showSkill(id);
        right.append(btn('技の欄で見る',()=>open.skills(slot)));
      }
    }
    if (a) {
      if (isGift(a)) showGift(a,preview); else showArt(a);
    }
    right.scrollTop=0;
  }

  if (!gaps.length && arts.length<=5 && !arts.some(a=>a.step.kind==='choose')) box.classList.add('brief');
  draw(arts.find(a=>focus && a.items.includes(focus)) ?? gaps.find(q=>q.source===focus)
    ?? arts.find(a=>a.step.kind==='choose') ?? gaps[0] ?? arts[0]);
}
