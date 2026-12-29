// 書を開いている間、装備も技も同じ相手を基準にする。予告のない大群や次々回の増援は見せない。
import type { Game } from '../game/game';
import { FOES } from '../game/foes';
import { announced, comingCompany, hordeKind } from '../game/hordes';
import { faced, type Opponent } from '../game/matchup';
import { lastOpponent } from '../game/return-trip';
import { el, onChoice } from './dom';

interface Choice { id: string; from: string; foe: Opponent }

export function opponents(g: Game): Choice[] {
  const lord = faced(g);
  if (lord) return [{ id: 'lord', from: '主', foe: lord }];
  if (g.zone.id !== 'home') return [];

  const last = lastOpponent(g);
  const list: Choice[] = last ? [{ id: 'last', from: '前の戦い', foe: last }] : [];
  const plan = announced(g);
  if (!plan) return list;
  const army = hordeKind(plan.kind);
  // 先頭はその群れの特色を表す敵。強敵につく性質や出現順はまだ分からない。
  const add = (id: string, from: string) => {
    if (!list.some(c => c.id === id)) list.push({ id, from, foe: { kind: id, traits: [] } });
  };
  for (const [kind] of army.mix) add(kind, '大群');
  if (army.front) add(army.front.giant, '巨体');
  const guest = g.horde && comingCompany(g.horde);
  if (guest) for (const [kind] of guest.mix) add(kind, '増援');
  return list;
}

export function against(list: Choice[], id = ''): Opponent | undefined {
  return (list.find(c => c.id === id) ?? list[0])?.foe;
}

export function chooseFoe(list: Choice[], id: string, pick: (id: string) => void): HTMLElement | null {
  if (list.length < 2) return null;
  const menu = document.createElement('select');
  menu.className = 'by-effect';
  menu.setAttribute('aria-label', '攻撃の相性を比べる相手');
  for (const c of list) {
    const name = c.foe.name ?? FOES[c.foe.kind].name;
    menu.append(new Option(c.from + '　' + name, c.id, false, id === c.id));
  }
  onChoice(menu, () => pick(menu.value));
  return el('label', 'sort versus small', '攻撃の相性', menu);
}
