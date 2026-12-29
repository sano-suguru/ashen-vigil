import type { Game } from '../game/game';
import type { Item, ItemKind } from '../game/types';
import { FAMILY_NAMES } from '../game/types';
import { BASES, SLOTS } from '../game/gear';
import { inlays } from '../game/craft';
import { VIRTUES } from '../game/properties';
import { FOES } from '../game/foes';
import { BOSSES } from '../game/deep-bosses';
import { WORLD, LANDS } from '../game/places';
import { spoilsOfRaid, GIFTS, giftsOf, TROPHY } from '../game/rewards';
import { pairTrail, type PairTrail } from '../game/pair-trail';
import { openHunts } from '../game/hunting';
import { announced, hordeKind } from '../game/hordes';
import { PAIRS, facedLords, fitsWish, leadSlot, leads, partnerGroups, sources, target, type Wish } from '../game/leads';
import { el, btn } from './dom';
import { itemIcon, itemLabel } from './describe';

const names: Record<ItemKind, string> = { weapon: '武器', hands: '手甲', head: '頭', body: '胴', feet: '靴', amulet: '首飾り', ring: '指輪' };
const label = (id: string) => VIRTUES[id].label;
const place = (id: string) => LANDS.find(l => l.id === id)?.name ?? '聖堂の防衛';
const slots = (w: Wish) => {
  const v = VIRTUES[w.id];
  if (w.family) return FAMILY_NAMES[w.family];
  if (w.slot) return names[w.slot];
  if (v.weapon) return v.weapon.map(f => FAMILY_NAMES[f]).join('・');
  return v.kinds.map(k => names[k]).join('・');
};
const same = (w: Wish, v: Game['wish']) => v && w.family === v.family && w.slot === v.slot &&
  (w.id === v.id && w.pair === v.pair || w.pair === v.id && w.id === v.pair);
export function sought(w: Wish): string {
  return (w.pair ? label(w.pair) + ' ＋ ' : '') + label(w.id);
}
function trail(g: Game, id: string, pair: boolean, shown?: PairTrail): HTMLElement {
  const v = VIRTUES[id], s = sources(g, id);
  const box = el('div', 'trail', el('h3', '', v.label), el('div', '', v.text));
  const line = (title: string, a: string[]) => { if (a.length) box.append(el('div', 'small', el('span', 'gold', title + '　'), a.join('、'))); };
  const plan = announced(g), raid = plan && hordeKind(plan.kind);
  if (s.passing && shown?.via !== 'passing') box.append(el('div', 'up', 'この辺りに足跡を残した一団が持っていることがある。'));
  if (raid && shown?.via !== 'raid' && spoilsOfRaid(raid).includes(id)) box.append(el('div', 'up', `「${raid.name}」を退けたときの戦利品候補。`));
  line('夜の頼まれ事', openHunts(g).filter(q=>q.find.includes(id) && !(shown?.via === 'hunt' && q.name === shown.name)).map(q=>`${q.name}（${WORLD[q.land].name}・${q.place}）`));
  line('出やすい土地', s.lands.filter(k => shown?.via !== 'land' || k !== shown.zone).map(place));
  const other = (k: string) => shown?.via !== 'track' || k !== shown.kind;
  const mark = (k: string) => FOES[k].name + '（' + WORLD[g.tracks[k]].name + '）';
  line('前に倒した敵', s.beasts.filter(other).map(mark));
  line('巨体の戦利品', s.giants.filter(other).map(mark));
  line('主の戦利品', s.lords.filter(other).map(k => BOSSES[k].title + '（' + WORLD[g.tracks[k]].name + (g.flags['slain:' + k] ? '・討伐済み' : '') + '）'));
  if (!pair && !v.foundOnly) box.append(el('div', 'small', '鍛冶場の「作る」でこの細工を選べる。'));
  if (!s.lands.length && !s.beasts.length && !s.giants.length && !s.lords.length && v.foundOnly)
    box.append(el('div', 'small', '宝箱や敵の戦利品を探す。この細工を持ちやすい相手がいれば、ここに名が残る。'));
  return box;
}

function sharedTrail(q: PairTrail, w: Wish): HTMLElement {
  const hint = el('div', 'pair-trail');
  if (q.via === 'land') {
    hint.append(el('div', 'gold', '両方が出やすい土地　' + place(q.zone)),
      el('div', 'small', slots(w) + 'の逸品なら、二つとも付くことがある。'));
    return hint;
  }
  const area = WORLD[q.zone].name;
  const title = q.via === 'hunt' ? `夜の頼まれ事　${q.name}（${area}・${q.place}）`
    : q.via === 'track' ? `戦った相手　${BOSSES[q.kind]?.title ?? FOES[q.kind].name}（${area}）`
    : q.via === 'raid' ? '次の大群　' + q.name : 'この辺りに足跡を残した一団';
  const from = q.via === 'passing' ? '積み荷' : q.via === 'raid' ? '防衛の報い' : '相手の戦利品';
  const here = q.zone === 'home' ? '聖堂の防衛' : area;
  hint.append(el('div', 'gold', title),
    el('div', '', `「${label(q.prize)}」は${from}の候補。${here}で出やすい「${label(q.local)}」と一緒に付くことがある。`));
  if (w.family && (VIRTUES[q.prize].weapon?.length ?? 0) > 1) {
    const timing = q.via === 'passing' ? '荷を取る時' : q.via === 'raid' ? '大群を退ける時' : '討つ時';
    hint.append(el('div', 'small', `${timing}に${slots(w)}を装備しておくと、同じ系統が出やすい。`));
  }
  return hint;
}

interface Row { w: Wish; use?: string; from?: string }

/** 袋の一品から探す。地図からは探している品と、今いる土地の手掛かりを先に出す。 */
export function study(g: Game, box: HTMLElement, it: Item | null, set: (w: Wish | null) => void, see: (i: Item, wish: Wish) => void, focus?: string): void {
  const col = el('div', 'scroll list'), page = el('div', 'scroll');
  box.append(col, page);
  const found = el('div', 'search-mark');
  const rows: [Row, HTMLButtonElement][] = [];
  const worn = SLOTS.map(s => g.gear[s.slot]).filter((i): i is Item => !!i);
  function show(row: Row, keep = false) {
    const w = row.w;
    const use = row.use ?? (w.pair && PAIRS.find(p => p.lhs === w.id && p.rhs === w.pair || p.rhs === w.id && p.lhs === w.pair)?.use);
    found.replaceChildren();
    if (g.wish) {
      const q = g.wish;
      found.append(btn(['◇ 探す品　', sought(q)], () => show(same(w,q) ? row : rows.find(([r])=>same(r.w,q))?.[0] ?? {w:q}), same(w, q) ? 'gold' : ''));
    }
    for (const [other, b] of rows) b.classList.toggle('sel', same(w, other.w) === true);
    const match = [...worn, ...g.items].filter(i => fitsWish(i, w));
    const toggle = () => { set(same(w, g.wish) ? null : w); show(row, true); };
    const title = w.pair ? '同じ' + slots(w) + 'に二つの細工' : slots(w);
    const top = page.scrollTop;
    page.replaceChildren(el('div', 'small', title), el('h3', 'gold', sought(w)),
      use ? el('div', 'past', use) : el('div', 'small', '手に入る場所は一つに限らない。土地や敵で、出やすい細工が変わる。'),
      el('div', 'acts', btn(same(w, g.wish) ? '◇ 探すのをやめる' : g.wish ? 'この品に目印を移す' : 'この品を探す', toggle, 'main')),
      el('div', 'small', '探す品は地面と袋に◇が付く。まとめて分解する候補からも外れる。'));
    const hint = w.pair && !match.length ? pairTrail(g, w) : undefined;
    if (hint) page.append(sharedTrail(hint, w));
    if (match.length) {
      const bag = match.filter(i => !worn.includes(i));
      for (const m of match) if (worn.includes(m)) page.append(el('div', 'up', '装備中　', itemLabel(m)));
      if (bag.length) {
        const newest = bag.reduce((a, b) => a.id > b.id ? a : b);
        const to=leadSlot(g.gear,newest,w,it);
        const hand=to==='ring1' ? '　左手で比べる' : to==='ring2' ? '　右手で比べる' : '';
        page.append(btn([itemIcon(newest), el('span', 'nm', itemLabel(newest),
          el('span', 'small', '袋に' + bag.length + '点　新しい品を見る' + hand))], () => see(newest, w)));
      }
    }
    if (w.pair) {
      // 製作で二枠を指定できるようには見せない。今まさに選んだ並を使える時は先に知らせる。
      const first=VIRTUES[w.id], other=VIRTUES[w.pair];
      const add=it && inlays(it).find(v=>
        v===first && it.virtues.includes(other.id) || v===other && it.virtues.includes(first.id));
      if (add) page.append(el('div','up',`この品なら鍛冶場の「鍛え直す」で「${add.label}」を足せる。数値の空き枠が一つ埋まる。`));
      else if (!first.foundOnly || !other.foundOnly) {
        const [keep,extra]=first.foundOnly ? [first,other] : [other,first];
        page.append(el('div','small',`「${keep.label}」付きの並なら、鍛冶場で数値の空き枠に「${extra.label}」を足す手もある。`));
      } else page.append(el('div', 'small', hint || match.length
        ? 'どちらも鍛冶場では付けられない。' : 'どちらも鍛冶場では付けられない。二つ揃った逸品を探す。'));
    }
    page.append(trail(g, w.id, !!w.pair, hint));
    if (w.pair) page.append(trail(g, w.pair, true, hint));
    else if (row.from) page.append(el('h3', '', '組み合わせる細工　' + label(row.from)), el('div', 'small', VIRTUES[row.from].text));
    page.scrollTop = keep ? top : 0;
  }
  col.append(found);
  const add = (r: Row) => {
    const t = r.w.pair ? slots(r.w) + 'に両方' : !r.from ? slots(r.w) : label(r.from) + ' と併用　' + slots(r.w);
    const b = btn(el('span', 'nm', sought(r.w), el('span', 'small', t)), () => show(r));
    col.append(b); rows.push([r, b]);
  };
  if (it) {
    col.append(el('div', 'focus-item', itemIcon(it), itemLabel(it)));
    const list = leads(it);
    const complete = PAIRS.filter(p => it.virtues.includes(p.lhs) && it.virtues.includes(p.rhs));
    if (complete.length) col.append(el('h3', '', 'この品で試せる戦い方'));
    for (const p of complete) add({ w: { id: p.rhs, pair: p.lhs, family: BASES[it.base].fam, slot: it.kind === 'weapon' ? undefined : it.kind }, use: p.use });
    const { wearing, carried, replace, seek } = partnerGroups(it, list, worn, g.items);
    function group(title: string, options: Row[]) {
      if (options.length) col.append(el('h3', '', title));
      for (const r of options) add(r);
    }
    group('装備中の品と組む', wearing);
    group('袋の品と組む', carried);
    group('手持ちの別の一品でそろう', replace);
    group('相性のよい細工を探す', seek);
    col.append(el('h3', '', 'この品の細工'));
    for (const l of list) if (!l.from) add({ w: target(it, l) });
  } else {
    function group(title: string, list: readonly string[]): void {
      const rest = [...new Set(list)].filter(id => !rows.some(([r]) => r.w.id === id));
      if (!rest.length) return;
      col.append(el('h3', '', title));
      for (const id of rest) add({ w: { id } });
    }
    for (const id of facedLords(g)) group('主の戦利品　' + BOSSES[id].title, GIFTS[id]);
    if (g.sighting) group('足跡を残した一団', g.sighting.group.find);
    const plan = announced(g);
    if (plan) {
      const raid = hordeKind(plan.kind);
      group(`防衛　${raid.name}`, spoilsOfRaid(raid));
    }
    for (const f of g.foes) if (TROPHY[f.kind] && g.flags[`known:${f.kind}`] && f.state !== 'dead' && !f.horde)
      group(FOES[f.kind].name, TROPHY[f.kind]);
    group('夜の頼まれ事', openHunts(g).filter(q => q.land === g.zone.id).flatMap(q => q.find));
    group(g.zone.id === 'home' ? '防衛で見つけやすい細工' : 'この土地で見つけやすい細工', giftsOf(g.zone.id));
    if (focus) group('地図で選んだ細工', [focus]);
    const ids = [...new Set([...worn, ...g.items].flatMap(i => i.virtues))].filter(id => !rows.some(([r]) => r.w.id === id));
    if (ids.length) col.append(el('h3', '', '持っている他の細工'));
    for (const id of ids.sort((a, b) => label(a).localeCompare(label(b), 'ja'))) add({ w: { id } });
  }
  show(focus ? { w: { id: focus } } : !it && g.wish ? { w: g.wish } : rows[0][0]);
}
