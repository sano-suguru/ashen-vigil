// 身に着けた品から必要な技を引く。操作するまで武器も欄も変えない。
import type { Game } from '../game/game';
import { familyOf } from '../game/gear';
import { skillSlots } from '../game/learn';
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
  const arts = wornArts(g);
  if (!arts.length) return null;
  const ready = arts.filter(a => a.step.kind === 'ready').length;
  const b = btn(`固有品と技　${ready}/${arts.length}`, open, 'finds linked');
  b.title = `装備中の固有品に関わる技。${arts.length}種類のうち、${ready}種類を欄に入れている。`;
  return b;
}

export function relicArts(g: Game, body: HTMLElement, keys: string[], focus: Item | undefined, open: Open): void {
  const box = el('div', 'page two relic-arts'), left = el('div', 'list scroll'), right = el('div', 'detail scroll');
  box.append(left, right);
  body.append(box);
  function draw(arts: WornArt[], a: WornArt, changed = false) {
    const { id, items, step } = a, s = SKILLS[id];
    const scroll = left.scrollTop;
    left.replaceChildren(el('h3', '', '装備中の品に関わる技'),
      ...arts.map(q => btn([img(skillIcon(q.id)), el('span', 'nm', SKILLS[q.id].name,
        el('span', 'small', q.items.map(nameOf).join('・'))),
        el('span', q.step.kind === 'ready' ? 'up' : 'gold', status(q, keys))],
      () => draw(arts, q), a === q ? 'sel' : '')));
    left.scrollTop = scroll;
    left.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
    right.replaceChildren(el('h3', '', FAMILY_NAMES[s.fam], '　', s.name));
    if (step.kind === 'choose' || step.kind === 'ready') {
      const f = forecast(g, id);
      right.append(el('div', '', skillText(f)), el('div', 'gold', skillFacts(g, f)));
    }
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
      right.append(el('p', 'up', status(a, keys) + (changed ? ' に入れた。' : ' で使える。')),
        btn('技の欄で見る', () => open.skills(step.slot)));
    } else {
      right.append(el('h3', '', `「${s.name}」を入れる欄`));
      const slots = el('div', 'art-slots');
      for (const [slot, old] of g.skillBar.slice(0, skillSlots(g.level)).entries()) {
        const current = old?.id ?? null;
        const leaves = arts.find(q => q.id === current)?.items.map(nameOf).join('・');
        const stops = current && g.toggles[current];
        const b = btn([el('span', 'kbd', keys[slot]), el('span', 'nm',
          current ? `${SKILLS[current].name}と入れ替える` : '空きに入れる',
          stops ? el('span', 'small down', '使用中の技が切れる') : null,
          leaves ? el('span', 'small', `外れる技に関わる品　${leaves}`) : null)], () => {
          if (!fitWornArt(g, id, slot, current)) return;
          open.changed(slot);
          const next = wornArts(g);
          draw(next, next.find(q => q.id === id)!, true);
        });
        slots.append(b);
      }
      right.append(slots);
    }
    right.scrollTop = 0;
  }
  const arts = wornArts(g);
  if (arts.length <= 5 && !arts.some(a => a.step.kind === 'choose')) box.classList.add('brief');
  if (arts.length) draw(arts, arts.find(a => focus && a.items.includes(focus)) ?? arts.find(a => a.step.kind === 'choose') ?? arts[0]);
}
