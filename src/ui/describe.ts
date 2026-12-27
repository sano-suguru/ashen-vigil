// 装備・技の説明を組み立てる。
import type { Game } from '../game/game';
import type { Foe, Item, Mat, Mats, StatKey, Wound } from '../game/types';
import { FAMILY_NAMES, MAT_NAMES, WOUND_NAMES } from '../game/types';
import { affixText, affixName, BASES, basicType, baseStats, compareItems, familyOf, overlaps, fmt, itemLore, itemName, RANK_NAMES, SLOTS } from '../game/gear';
import { affinity, faced } from '../game/matchup';
import { FOES } from '../game/foes';
import { UNIQUES } from '../game/uniques';
import { VIRTUES } from '../game/properties';
import { TAINTS } from '../game/taints';
import { SKILLS } from '../game/skills';
import { knows, learnAt } from '../game/learn';
import { handling } from '../game/handling';
import { WEAPONS } from '../game/weapons';
import { bloodCost } from '../game/accessories';
import { paramsOf, powerOf } from '../game/hero';
import { el, img, type Child } from './dom';
import { itemArt, miscIcon } from './icons';

// 初めの一撃と地図で相手の性質を、個別の品や技でどれほど通るかを伝える。
export function weakness(f: Foe): string {
  const where = (sign: number) => (Object.keys(FOES[f.kind].weak ?? {}) as Wound[])
    .filter(t => sign * affinity(f, t) > 0).map(t => WOUND_NAMES[t]).join('・');
  const up = where(1), down = where(-1);
  return [up && '弱点　' + up, f.cds.shatter > 0 ? '鎧破壊中' : down && '耐性　' + down].filter(Boolean).join('　／　');
}
function matchup(g: Game, type: Wound): HTMLElement | null {
  const f = faced(g);
  if (!f) return null;
  const k = affinity(f, type);
  if (!k) return null;
  return el('span', k > 0 ? 'up' : 'down', `${FOES[f.kind].name}に${k > 0 ? ' +' : ' −'}${Math.round(Math.abs(k) * 100)}%`);
}

export function itemCard(it: Item, vs?: Item | null, g?: Game): HTMLElement {
  const u = it.unique ? UNIQUES[it.unique] : null, b = BASES[it.base];
  const out = el('div', `card rank${it.rank}`, el('div', 'head', el('span', `cell rank${it.rank}`, img(itemArt(it), 'art')), el('div', '', el('div', 'nm', itemName(it)), el('div', 'sub', `${RANK_NAMES[it.rank]}・${b.fam ? FAMILY_NAMES[b.fam] : SLOTS.find((s) => s.kind === it.kind)!.name}・レベル ${it.level}`))));
  const other = overlaps(g?.gear ?? {}, vs ?? it);
  const { after, before, lost, shared, onlyBefore } = compareItems(it, vs, other);
  const diff = (k: StatKey, v: number): Child => {
    if (!vs) return null;
    const d = v - (before.get(k) ?? 0);
    return Math.abs(d) < 0.05 ? null : el('span', (d > 0) !== (k === 'taken') ? 'up' : 'down', ` ${d > 0 ? '▲' : '▼'}${fmt(Math.abs(d))}`);
  };
  const base = new Set(baseStats(it).map(([k]) => k));
  for (const [k, v] of after) if (base.has(k)) out.append(el('div', 'base', affixText(k, v), diff(k, v)));
  if (b.fam) {
    const type = basicType(it);
    out.append(el('div', 'facts', el('span', '', '通常攻撃　' + WOUND_NAMES[type]), g ? matchup(g, type) : null));
  }
  if (b.fam && !u) {
    const hint = handling(b.fam, it).hint;
    const replaces = b.fam === 'bow' && (it.virtues.includes('plunge') || it.virtues.includes('stake'));
    out.append(el('div', 'method', replaces
      ? it.virtues.includes('plunge') ? '三射目は曲射が優先される。' : '大矢に合わせ、三射目も一本ずつ放つ。'
      : hint));
  }
  if (u) {
    out.append(el('div', 'uniq', u.text));
    if (g && u.skill) {
      const s = SKILLS[u.skill], hand = it.kind === 'weapon' ? familyOf(it) : g.family();
      const on = g.skillBar.some(q => q?.id === u.skill);
      const need = s.fam in WEAPONS && s.fam !== hand;
      if (!knows(g, s.id) || need || !on) {
        const how = !knows(g, s.id) ? `レベル ${learnAt(s.id)} で覚える` : need ? `${FAMILY_NAMES[s.fam]}を持つと使える` : '技の欄で選ぶと使える';
        out.append(el('div', 'small gold', `${s.name}　${how}`));
      }
    }
  }
  if (shared.length) out.append(el('div', 'small down', `${shared.join('・')}はほかの装備と重複。数値は両方、働きは一つ。`));
  if (lost.length) out.append(el('div', 'small down', `外れる効果　${lost.join('・')}`));
  for (const id of it.virtues) {
    const v = VIRTUES[id];
    out.append(el('div', 'uniq virtue', el('b', '', v.label), '　', v.text));
  }
  for (const [k, v] of after) if (!base.has(k)) out.append(el('div', 'aff', affixText(k, v), diff(k, v)));
  for (const [k] of onlyBefore) out.append(el('div', 'aff small', affixName(k), diff(k, 0)));
  out.append(el('div', 'lore', itemLore(it)));
  if (it.taint) out.append(el('div', 'taint', `宿る穢れ「${TAINTS[it.taint].name}」`), el('div', 'up', TAINTS[it.taint].gain), el('div', 'down', TAINTS[it.taint].loss));
  return out;
}
export const itemIcon = (it: Item): HTMLElement => { const e = el('span', `cell rank${it.rank}${it.taint ? ' bound' : ''}`, img(itemArt(it), 'art')); return e; };
export function skillFacts(g: Game, id: string): HTMLElement {
  const s = SKILLS[id], P = paramsOf(g, id), pow = powerOf(g, P.type, s.fam, s.tags) * s.mult * P.dmg, out = [`${WOUND_NAMES[P.type]}ダメージ ${Math.round(pow)}`];
  if (P.trap) out.unshift(P.f.has('carry') ? '設置・回避で沼が罠から流れる' : '設置');
  const blood = bloodCost(g, s, P);
  if (blood) out.push('体力 ' + Math.round(blood * 100) + '%');
  else if (P.cost) out.push(`気力 ${Math.round(P.cost)}`);
  if (P.hp) out.push(`体力 ${Math.round(P.hp * 100)}%`);
  if (P.cd > 0.05) out.push(`クールダウン ${fmt(P.cd)} 秒`);
  // 一つずつ折れない塊にする。数字と単位の間で行が替わると読めない。
  return el('span', 'facts', el('span', '', out[0]), matchup(g, P.type), ...out.slice(1).map((t) => el('span', '', t)));
}
export function costRow(cost: Partial<Mats>, have: Mats): HTMLElement {
  const e = el('span', 'cost');
  for (const [k, n] of Object.entries(cost)) e.append(img(miscIcon(k), 'mi'), el('span', have[k as Mat] >= (n as number) ? '' : 'down', String(n)));
  e.title = Object.entries(cost).map(([k, n]) => `${MAT_NAMES[k as Mat]} ${n}`).join('、');
  return e;
}
