// 装備・技の説明を組み立てる。
import type { Game } from '../game/game';
import type { Item, Mat, Mats } from '../game/types';
import { FAMILY_NAMES, MAT_NAMES, WOUND_NAMES } from '../game/types';
import { affixText, BASES, baseStats, fmt, itemLore, itemName, RANK_NAMES, SLOTS } from '../game/gear';
import { UNIQUES } from '../game/uniques';
import { VIRTUES } from '../game/properties';
import { TAINTS } from '../game/taints';
import { SKILLS } from '../game/skills';
import { bloodCost } from '../game/accessories';
import { paramsOf, powerOf } from '../game/hero';
import { el, img, type Child } from './dom';
import { itemArt, miscIcon } from './icons';

const stat = (k: string, v: number): string => (k === 'wpn' ? `攻撃力 ${fmt(v)}` : affixText(k as never, v));
export function itemCard(it: Item, vs?: Item | null): HTMLElement {
  const u = it.unique ? UNIQUES[it.unique] : null, b = BASES[it.base];
  const out = el('div', `card rank${it.rank}`, el('div', 'head', el('span', `cell rank${it.rank}`, img(itemArt(it), 'art')), el('div', '', el('div', 'nm', itemName(it)), el('div', 'sub', `${RANK_NAMES[it.rank]}・${b.fam ? FAMILY_NAMES[b.fam] : SLOTS.find((s) => s.kind === it.kind)!.name}・レベル ${it.level}`))));
  const diff = (k: string, v: number): Child => { if (!vs) return null; const o = [...baseStats(vs), ...vs.affixes].filter((x) => x[0] === k).reduce((s, x) => s + x[1], 0), d = v - o; return Math.abs(d) < 0.05 ? null : el('span', d > 0 ? 'up' : 'down', ` ${d > 0 ? '▲' : '▼'}${fmt(Math.abs(d))}`); };
  for (const [k, v] of baseStats(it)) out.append(el('div', 'base', stat(k, v), diff(k, v)));
  if (u) out.append(el('div', 'uniq', u.text));
  for (const id of it.virtues) {
    const v = VIRTUES[id];
    out.append(el('div', 'uniq virtue', el('b', '', v.label), '　', v.text));
  }
  if (vs) {
    const lost = vs.virtues.filter(id => !it.virtues.includes(id)).map(id => VIRTUES[id].label);
    if (vs.unique && it.unique !== vs.unique) lost.unshift(UNIQUES[vs.unique].name);
    if (lost.length) out.append(el('div', 'small down', '外れる効果　' + lost.join('・')));
  }
  for (const [k, v] of it.affixes) out.append(el('div', 'aff', stat(k, v), diff(k, v)));
  out.append(el('div', 'lore', itemLore(it)));
  if (it.taint) out.append(el('div', 'taint', `宿る穢れ「${TAINTS[it.taint].name}」`), el('div', 'up', TAINTS[it.taint].gain), el('div', 'down', TAINTS[it.taint].loss));
  return out;
}
export const itemIcon = (it: Item): HTMLElement => { const e = el('span', `cell rank${it.rank}${it.taint ? ' bound' : ''}`, img(itemArt(it), 'art')); return e; };
export function skillFacts(g: Game, id: string): HTMLElement {
  const s = SKILLS[id], P = paramsOf(g, id), pow = powerOf(g, P.type, s.fam, s.tags) * s.mult * P.dmg, out = [`${WOUND_NAMES[P.type]}ダメージ ${Math.round(pow)}`];
  if (P.trap) out.unshift('設置');
  const blood = bloodCost(g, s, P);
  if (blood) out.push('体力 ' + Math.round(blood * 100) + '%');
  else if (P.cost) out.push(`気力 ${Math.round(P.cost)}`);
  if (P.hp) out.push(`体力 ${Math.round(P.hp * 100)}%`);
  if (P.cd > 0.05) out.push(`クールダウン ${fmt(P.cd)} 秒`);
  // 一つずつ折れない塊にする。数字と単位の間で行が替わると読めない。
  return el('span', 'facts', ...out.map((t) => el('span', '', t)));
}
export function costRow(cost: Partial<Mats>, have: Mats): HTMLElement {
  const e = el('span', 'cost');
  for (const [k, n] of Object.entries(cost)) e.append(img(miscIcon(k), 'mi'), el('span', have[k as Mat] >= (n as number) ? '' : 'down', String(n)));
  e.title = Object.entries(cost).map(([k, n]) => `${MAT_NAMES[k as Mat]} ${n}`).join('、');
  return e;
}
