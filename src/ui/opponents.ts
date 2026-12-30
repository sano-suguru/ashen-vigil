// 書を開いている間、装備も技も同じ相手を基準にする。予告のない大群や次々回の増援は見せない。
import type { Stop } from '../game/itinerary';
import type { Game } from '../game/game';
import { TROPHY } from '../game/rewards';
import { WORLD } from '../game/places';
import { BOSSES } from '../game/deep-bosses';
import { FOES } from '../game/foes';
import { announced, comingCompany, hordeKind } from '../game/hordes';
import { WOUND_NAMES, type Wound } from '../game/types';
import { affinity, faced, type Opponent } from '../game/matchup';
import { lastOpponent } from '../game/return-trip';
import { el, onChoice } from './dom';

interface Choice { id: string; from: string; foe: Opponent; region?: string }

function current(g: Game): Choice[] {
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

// 足跡に残るのは最後に戦った場所。主は間に入っただけでも戦利品を知るが、
// 相性を覚えるのは自分の一撃を入れた後。名前つきの個体の特性は種全体に当てはめない。
export function remembered(g: Game, kind: string): Choice | undefined {
  if (g.horde) return;
  const zone = g.tracks[kind], place = WORLD[zone], lord = BOSSES[kind];
  if (!place || !FOES[kind] || !g.flags['seen:' + zone] || zone === 'home') return;
  if (lord && !g.flags['faced:' + kind]) return;
  const from = lord ? (g.flags['slain:' + kind] ? '討伐済み' : '土地の主') : TROPHY[kind] ? '以前の巨体' : '以前の群れ';
  const foe: Opponent = { kind, traits: [], name: lord?.title ?? FOES[kind].name };
  return { id: 'track:' + kind, from, foe, region: place.name };
}

export function opponents(g: Game): Choice[] {
  const list = current(g);
  if (g.horde) return list;
  const known: Choice[] = [];
  // 主、巨体、群れ、倒した主の順。主が目の前にいれば、その体勢と鎧の状態を優先。
  for (const kind of Object.keys(g.tracks)) {
    if (list.some(q => q.id === 'lord' && q.foe.kind === kind)) continue;
    const past = remembered(g, kind);
    if (past) known.push(past);
  }
  const rank = (c: Choice) => c.from === '土地の主' ? 0 : c.from === '以前の巨体' ? 1 : c.from === '討伐済み' ? 3 : 2;
  known.sort((a, b) => rank(a) - rank(b));
  return list.concat(known);
}

// 店や拾い物の一枚だけの表示に、まだ選んでいない比較対象を並べない。
export const currentOpponent = (g: Game): Opponent | undefined => current(g)[0]?.foe;

function selected(list: Choice[], id: string): Choice | undefined {
  // ただ袋を開いただけで昔の敵に対する補正を混ぜない。
  return list.find(c => c.id === id) ?? (list[0]?.region ? undefined : list[0]);
}

export function against(list: Choice[], id = ''): Opponent | undefined {
  return selected(list, id)?.foe;
}

export function weakness(f: Opponent): string {
  const where = (sign: number) => (Object.keys(WOUND_NAMES) as Wound[])
    .filter(t => sign * affinity(f, t) > 0).map(t => WOUND_NAMES[t]).join('・');
  const up = where(1), down = where(-1);
  return [up && '弱点　' + up, (f.cds?.shatter ?? 0) > 0 ? '鎧破壊中' : down && '耐性　' + down].filter(Boolean).join('　／　');
}

const seam: Record<string, string> = {
  harrow: '鎌の内側へ入り、巻き終える前に膝の縄を斬る。',
  keel: '水面の泡を横へ避け、噛み損ねた顎の輪を叩く。',
  kiln: '両拳の間に立ち、火が来る前に背の通風口へ回る。',
  shrinebearer: '香炉が戻る前に足元へ。腰に垂れる枷を狙う。',
};

// 印を付けたばかりの未遭遇の相手や、夜の依頼の個体に同じ種の足跡を当てはめない。
export function fromStop(g: Game, stop?: Stop): string {
  if (!stop || stop.kind === 'relic' || stop.kind === 'chance' || stop.kind === 'land' || stop.kind === 'hunt' || g.tracks[stop.key] !== stop.zone) return '';
  if (faced(g)?.kind === stop.key) return 'lord';
  return remembered(g, stop.key)?.id ?? '';
}

export function chooseFoe(list: Choice[], id: string, pick: (id: string) => void, order = false): HTMLElement | null {
  if (!list.length || !order && list.length === 1 && !list[0].region) return null;
  const active = selected(list, id);
  const menu = document.createElement('select');
  menu.className = 'by-effect';
  menu.setAttribute('aria-label', '攻撃の相性を比べる相手');
  if (list[0].region) menu.append(new Option('戦った相手を選ぶ', '', false, !active));
  const groups = new Map<string, HTMLOptGroupElement>();
  for (const c of list) {
    const name = c.foe.name ?? FOES[c.foe.kind].name;
    if (!c.region) { menu.append(new Option(c.from + '　' + name, c.id, false, c === active)); continue; }
    let group = groups.get(c.from);
    if (!group) {
      group = document.createElement('optgroup');
      group.label = c.from; groups.set(c.from, group); menu.append(group);
    }
    group.append(new Option(name + '　' + c.region, c.id, false, c === active));
  }
  onChoice(menu, () => pick(menu.value));
  const row = el('label', 'sort versus small', order ? '通常攻撃の相性' : '攻撃の相性', menu);
  if (order || !active?.region) return row;
  const note = weakness(active.foe) || '傷の種類による差なし';
  menu.title = active.from + '　' + active.region + '　' + note;
  const info = el('div', 'past-foe', row, el('div', 'small', note));
  const gap = seam[active.foe.kind];
  if (gap) info.append(el('div', 'small', gap + ' 継ぎ目が光る間は体勢を崩しやすい。'));
  return info;
}
