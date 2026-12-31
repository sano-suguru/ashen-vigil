import { knownOrder, ordersFor, promised } from '../game/orders';
import { requirement } from './deliveries';
import type { PairChoice } from './try-pair';
import type { Game } from '../game/game';
import type { Item, ItemKind } from '../game/types';
import { FAMILY_NAMES } from '../game/types';
import { alreadyPaired, partners, type Choices } from '../game/partners';
import { UNIQUES } from '../game/uniques';
import { relicSource } from '../game/relic-search';
import { relicPool, SLOTS } from '../game/gear';
import { inlays, wishInlay } from '../game/craft';
import { VIRTUES } from '../game/properties';
import { FOES } from '../game/foes';
import { BOSSES } from '../game/deep-bosses';
import { WORLD, LANDS } from '../game/places';
import { spoilsOfRaid, GIFTS, giftsOf, TROPHY } from '../game/rewards';
import { pairTrail, type PairTrail } from '../game/pair-trail';
import { openHunts } from '../game/hunting';
import { announced, hordeKind } from '../game/hordes';
import { PAIRS, facedLords, fitsWish, leadSlot, leads, partnerGroups, sources, target, type Wish } from '../game/leads';
import { remembered, weakness } from './opponents';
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
const same = (w: Wish, v: Game['wish']) => v && w.unique === v.unique && w.family === v.family && w.slot === v.slot &&
  (w.id === v.id && w.pair === v.pair || w.pair === v.id && w.id === v.pair);
export function sought(w: Wish): string {
  if (w.unique) return UNIQUES[w.unique].name + '　' + label(w.id);
  return (w.pair ? label(w.pair) + ' ＋ ' : '') + label(w.id);
}
type Compare = (id: string) => void;
function quarry(g: Game, kind: string, text: string, compare: Compare): HTMLElement {
  const target = remembered(g, kind);
  if (!target || g.flags['slain:' + kind] || !weakness(target.foe))
    return el('span', '', text);
  const link = btn(text, () => compare(target.id), 'chip');
  link.title = '武器を比べる　' + weakness(target.foe);
  link.setAttribute('aria-label', '武器を比べる　' + text);
  return link;
}

function trail(g: Game, id: string, pair: boolean, compare: Compare, shown?: PairTrail): HTMLElement {
  const v = VIRTUES[id], s = sources(g, id);
  const box = el('div', 'trail', el('h3', '', v.label), el('div', '', v.text));
  const line = (title: string, a: string[]) => { if (a.length) box.append(el('div', 'small', el('span', 'gold', title + '　'), a.join('、'))); };
  const plan = announced(g), raid = plan && hordeKind(plan.kind);
  const jobs = openHunts(g).filter(q => q.find.includes(id));
  if (s.passing && shown?.via !== 'passing') box.append(el('div', 'up', 'この辺りに足跡を残した一団が持っていることがある。'));
  if (raid && shown?.via !== 'raid' && spoilsOfRaid(raid).includes(id)) box.append(el('div', 'up', `「${raid.name}」を退けたときの戦利品候補。`));
  line('夜の頼まれ事', jobs.filter(q=>!(shown?.via === 'hunt' && q.name === shown.name)).map(q=>`${q.name}（${WORLD[q.land].name}・${q.place}）`));
  line('出やすい土地', s.lands.filter(k => shown?.via !== 'land' || k !== shown.zone).map(place));
  const other = (k: string) => shown?.via !== 'track' || k !== shown.kind;
  const mark = (k: string) => FOES[k].name + '（' + WORLD[g.tracks[k]].name + '）';
  function row(title: string, kinds: string[], name = mark) {
    const group = kinds.filter(other);
    if (!group.length) return;
    const line = el('div', 'small quarry-gear', el('span', 'gold', title));
    for (const k of group) line.append(quarry(g, k, name(k), compare));
    box.append(line);
  }
  row('前に倒した敵', s.beasts);
  row('巨体の戦利品', s.giants);
  row('主の戦利品', s.lords, k => BOSSES[k].title + '（' + WORLD[g.tracks[k]].name + (g.flags['slain:' + k] ? '・討伐済み' : '') + '）');
  if (!pair && !v.foundOnly) box.append(el('div', 'small', '鍛冶場の「作る」でこの細工を選べる。'));
  if (!s.passing && !jobs.length && !(raid && spoilsOfRaid(raid).includes(id)) &&
      !s.lands.length && !s.beasts.length && !s.giants.length && !s.lords.length && v.foundOnly)
    box.append(el('div', 'small', '宝箱や敵の戦利品を探す。この細工を持ちやすい相手がいれば、ここに名が残る。'));
  return box;
}

function sharedTrail(g: Game, q: PairTrail, w: Wish, compare: Compare): HTMLElement {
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
  hint.append(q.via === 'track' ? el('div', 'gold quarry-gear', quarry(g, q.kind, title, compare)) : el('div', 'gold', title),
    el('div', '', q.both
      ? `どちらも${from}の候補。一方が付いても、もう一つは抽選。`
      : `「${label(q.prize)}」は${from}の候補。${here}で出やすい「${label(q.local)}」と一緒に付くことがある。`));
  if (w.family) {
    const timing = q.via === 'passing' ? '荷を取る時' : q.via === 'raid' ? '大群を退ける時' : '討つ時';
    const strong = q.via === 'track' && !BOSSES[q.kind] && !TROPHY[q.kind];
    hint.append(el('div', 'small', `${strong ? 'この種の強敵を' : ''}${timing}に${slots(w)}を装備しておくと、同じ系統が出やすい。`));
  }
  return hint;
}

/** 品そのものの入手先と、細工の出方を混ぜない。未踏の区画や主の先にある道は載せない。 */
function onRelic(g: Game, unique: string, id: string, compare: Compare): HTMLElement {
  const u = UNIQUES[unique], v = VIRTUES[id];
  const { boss, place: site, favored, lands } = relicSource(g, unique);
  const detail = el('div', 'trail', el('h3', 'gold', v.label), el('div', '', v.text));
  const area = site && WORLD[site].name;
  if (boss) {
    const who = BOSSES[boss].title + (area ? '（' + area + '）' : '');
    const slain = g.flags['slain:' + boss];
    detail.append(el('div', 'pair-trail', quarry(g, boss, who, compare),
      el('div', 'small', slain ? '討伐済み。再びその主に会うまで手に入らない。' : 'この主だけが落とす。')));
  } else {
    detail.append(el('div', 'pair-trail', area ? area + 'に残りやすい品。' : '宝箱や強敵、大群を退けた報いにも入る。'));
  }
  if (favored(id)) detail.append(el('div', 'up', boss ? 'この主の品に付きやすい細工。' : 'ゆかりの地で付きやすい細工。'));
  if (!boss) {
    const regions = lands(id).filter(k => g.flags['seen:' + k]);
    if (regions.length) detail.append(el('div', 'small', regions.map(place).join('、') +
      (favored(id) ? 'でも' : 'で') + 'この細工が出やすい。品そのものは珍しい。'));
  }
  detail.append(el('h3', 'rank3', u.name), el('div', 'small', u.text),
    el('div', 'small', '野で得た固有品には細工が一つ。鍛冶場や店の品には付かない。同じ品では、まだ見ぬ細工が出やすい。'));
  return detail;
}

interface Row { w: Wish; use?: string; from?: string; back?:Row }

/** 袋の一品から探す。地図からは探している品と、今いる土地の手掛かりを先に出す。 */
export function study(g: Game, box: HTMLElement, it: Item | null, set: (w: Wish | null) => void, see: (i: Item, wish: Wish) => void, compare: Compare, preview: (plan: PairChoice) => void, focus?: string | Wish, journal?: string, reopen?: PairChoice): void {
  const col = el('div', 'scroll list'), page = el('div', 'scroll');
  box.append(col, page);
  const found = el('div', 'search-mark');
  const rows: [Row, HTMLButtonElement][] = [];
  const worn = SLOTS.map(s => g.gear[s.slot]).filter((i): i is Item => !!i);
  // 右側だけを替える。選びかけで閉じた時は、地図と分解保護に前の目印が残る。
  function select(row:Row, groups:Choices[], at=0) {
    const { first, choices }=groups[at];
    const main=label(first.id);
    const pick=el('div','pair-pick');
    const base=it && fitsWish(it,first) ? it : null;
    page.replaceChildren(
      el('div','acts pair-add',btn('戻る',()=>show(row)), el('h3','gold',main+'　＋　もう一つ')),
      el('div','',VIRTUES[first.id].text));
    if (groups.length>1) page.append(el('div','choice-tabs',
      ...groups.map(({first:q},i)=>btn(slots(q),()=>select(row,groups,i),at===i?'sel':''))));
    const title=slots(first);
    const ask=base?.unique ? '固有品に細工は足せない。二つがそろう別の逸品を探す。' :
      '目印は選んだ後で付ける。今の品は変わらない。';
    page.append(el('h3','',title+'　同じ品に付く候補　'+choices.length),el('div','small',ask),pick);
    const have=new Set<string>(), held=new Set<string>();
    for (const it of g.items) if (fitsWish(it,first)) for (const id of it.virtues) have.add(id);
    for (const it of worn) if (fitsWish(it,first)) for (const id of it.virtues) held.add(id);
    const able=base && inlays(base);
    for (const w of choices) {
      const note=held.has(w.id)?'装備中':have.has(w.id)?'袋にある':able?.some(v=>v.id===w.id)?'鍛冶で足せる':'';
      const b=btn([label(w.id),note?el('span','up small',note):null],()=>show({w,back:row.back ?? row}),same(row.w,w)?'sel':'');
      b.title=VIRTUES[w.id].text;
      pick.append(b);
    }
    page.scrollTop=0;
  }

  function show(row: Row, keep = false) {
    selected = row;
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
    const title = w.unique ? '固有装備　' + names[UNIQUES[w.unique].kind] : w.pair ? slots(w) + '　同じ品に二つの細工' : slots(w);
    const top = page.scrollTop;
    const origin = row.back ?? row;
    const groups = partners(origin.w);
    const preselect = groups.findIndex(q=>q.choices.some(choice=>same(w,choice)));
    const start = preselect >= 0 ? preselect : Math.max(0,groups.findIndex(q=>it && fitsWish(it,q.first)));
    const mix = w.unique && !rows.some(([r]) => r.w.unique === w.unique)
      ? btn('他の細工を見る', () => browseFrom(w.unique!, w.id)) : groups.length ? btn(w.pair ? '組み直す' : '二つ一緒に探す',()=>select(row,groups,start)) : null;
    page.replaceChildren(el('div', 'small', title), el('h3', 'gold', sought(w)),
      use ? el('div', 'past', use) : '',
      el('div', 'acts pair-add', btn(same(w, g.wish) ? '◇ 探すのをやめる' : g.wish ? 'この品に目印を移す' : 'この品を探す', toggle, 'main'),mix),
      el('div', 'small', w.unique ? '地面と袋に◇が付く。目印で抽選は変わらない。' : '地面と袋に◇が付き、まとめて分解する候補から外れる。'));
    const deals = ordersFor(g,w);
    for (const q of deals) {
      const pair = promised(q);
      page.append(el('div', 'pair-trail', el('div', 'gold', WORLD[q.zone].name + '　' + slots(pair) + '　' + sought(pair)),
        el('div', 'small', requirement(g,q) + '討つとこの一品が残る。')));
    }
    const hint = w.pair ? pairTrail(g, w) : undefined;
    if (hint) page.append(sharedTrail(g, hint, w, compare));
    else if (!deals.length && w.family && w.pair && !match.length && VIRTUES[w.id].foundOnly && VIRTUES[w.pair].foundOnly)
      page.append(el('div', 'small', `片方の細工を狙って、もう一方も付くか確かめよう。強敵を討つ時は${slots(w)}を装備しておくと、同じ系統が出やすい。`));
    if (match.length) {
      const bag = match.filter(i => !worn.includes(i));
      if (it && row.from && !w.pair) {
        const from=row.from;
        const choices=match.filter(q=>q!==it && (it.kind==='ring' || q.kind!==it.kind));
        if (choices.length) {
          const on=new Set(worn);
          choices.sort((a,b)=>Number(on.has(b))-Number(on.has(a)) || b.id-a.id);
          page.append(btn('二品を試着　'+choices.length+'通り',()=>preview({anchor:it,from,id:w.id,choices}),'gold fit-pair'));
        }
      }
      for (const m of match) if (worn.includes(m)) page.append(el('div', 'up', '装備中　', itemLabel(m)));
      if (bag.length) {
        const newest = bag.reduce((a, b) => a.id > b.id ? a : b);
        const to=leadSlot(g.gear,newest,w,it);
        const hand=to==='ring1' ? '　左手で比べる' : to==='ring2' ? '　右手で比べる' : '';
        page.append(btn([itemIcon(newest), el('span', 'nm', itemLabel(newest),
          el('span', 'small', '袋に' + bag.length + '点　新しい品を見る' + hand))], () => see(newest, w)));
      }
    }
    if (w.unique) {
      page.append(onRelic(g, w.unique, w.id, compare));
      page.scrollTop = keep ? top : 0;
      return;
    }
    if (w.pair) {
      // 製作で二枠を指定できるようには見せない。今まさに選んだ並を使える時は先に知らせる。
      const first=VIRTUES[w.id], other=VIRTUES[w.pair];
      const add = it && wishInlay(it, w);
      if (add) page.append(el('div','up',`この品なら鍛冶場の「鍛え直す」で「${add.label}」を足せる。数値の空き枠が一つ埋まる。`));
      else if (!first.foundOnly || !other.foundOnly) {
        const stock = [...worn, ...g.items].filter(i => wishInlay(i, w));
        if (stock.length) {
          const ready = stock[0], gift = wishInlay(ready,w)!;
          const source: Wish = { ...w, pair: undefined, id: ready.virtues[0] };
          const where = worn.includes(ready) ? '装備中' : '袋の中';
          const line = `${where}の並に「${gift.label}」を足せる。${stock.length > 1 ? '候補は' + stock.length + '点。' : ''}`;
          // まだ一つしか付いていない。両方で絞ると、見るはずの現物が一覧から消える。
          page.append(el('div', 'up', line));
          if (worn.includes(ready)) page.append(el('div', 'small', itemLabel(ready)));
          else page.append(btn([itemIcon(ready), el('span', 'nm', itemLabel(ready),
            el('span','small','袋でこの並を見る'))], () => see(ready,source)));
          if (same(w,g.wish)) page.append(el('div','small','鍛冶場の「鍛え直す」で「◇ 探す品・細工を足せる並」を選ぶ。'));
        } else {
          const [keep,extra] = first.foundOnly ? [first,other] : [other,first];
          page.append(el('div','small',`「${keep.label}」付きの並なら、鍛冶場で数値の空き枠に「${extra.label}」を足す手もある。`));
        }
      } else page.append(el('div', 'small', hint || match.length
        ? 'どちらも鍛冶場では付けられない。' : '鍛冶では足せない。二つそろった逸品を探す。'));
    }
    page.append(trail(g, w.id, !!w.pair, compare, hint));
    if (w.pair) page.append(trail(g, w.pair, true, compare, hint));
    else if (row.from) page.append(el('h3', '', '組み合わせる細工　' + label(row.from)), el('div', 'small', VIRTUES[row.from].text));
    page.scrollTop = keep ? top : 0;
  }
  function browse(unique: string, current?: string) {
    const records = g.relicGifts[unique] ?? [];
    const held = new Set(worn.filter(q => q.unique === unique).flatMap(q => q.virtues));
    const bag = new Set(g.items.filter(q => q.unique === unique).flatMap(q => q.virtues));
    const choice = current ?? (g.wish?.unique === unique ? g.wish.id : undefined);
    const back = btn('戻る', () => {
      const previous = previousPages.pop();
      if (!previous) return;
      col.replaceChildren(...previous.nodes);
      rows.splice(0, rows.length, ...previous.rows);
      show(previous.row);
      col.scrollTop = previous.top;
    }, 'chip');
    const title = el('h3', 'rank3', UNIQUES[unique].name);
    col.replaceChildren(found, el('div', 'acts pair-add', previousPages.length ? back : null, title),
      el('div', 'small', 'この固有品に付いた細工を記す。分解しても記録は残る。'));
    col.scrollTop = 0;
    rows.length = 0;
    const { favored } = relicSource(g, unique);
    const best = (id: string) => (records.includes(id) ? 0 : 2) + Number(favored(id));
    const gifts = relicPool(unique).sort((a, b) => best(b.id) - best(a.id));
    for (const {id} of gifts) {
      const row = { w: { unique, id } };
      const note = held.has(id) ? '装備中' : bag.has(id) ? '袋にある' : records.includes(id) ? '発見済み' : '未発見';
      const line = btn([el('span', '', label(id)), el('span', note === '未発見' ? 'small gold' : 'small', note)], () => show(row), 'relic-gift');
      rows.push([row, line]);
      col.append(line);
    }
    const first = rows.find(([r]) => r.w.id === choice) ?? rows[0];
    show(first[0]);
    first[1].scrollIntoView({ block: 'nearest' });
  }
  let selected: Row;
  const previousPages: { nodes: ChildNode[]; rows: typeof rows; top: number; row: Row }[] = [];
  function browseFrom(unique: string, id?: string) {
    previousPages.push({ nodes: [...col.childNodes], rows: rows.slice(), top: col.scrollTop, row: selected });
    browse(unique, id);
  }
  if (journal) { browse(journal); return; }
  col.append(found);
  const add = (r: Row) => {
    const t = r.w.pair ? slots(r.w) + 'に両方' : !r.from ? slots(r.w) : label(r.from) + ' と併用　' + slots(r.w);
    const b = btn(el('span', 'nm', sought(r.w), el('span', 'small', t)), () => show(r));
    col.append(b); rows.push([r, b]);
  };
  if (it) {
    col.append(el('div', 'focus-item', itemIcon(it), itemLabel(it)));
    if (it.unique) {
      if (!it.virtues.length) { browse(it.unique); return; }
      col.append(btn('この固有品に付く細工', () => browseFrom(it.unique!), 'gold'));
    }
    const list = leads(it);
    const complete = alreadyPaired(it);
    if (complete.length) col.append(el('h3', '', 'この品にそろった細工'));
    for (const w of complete) add({w});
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
    for (const l of list) if (!l.from) add({ w: { ...target(it,l), slot:it.kind==='weapon' ? undefined : it.kind } });
  } else {
    function group(title: string, list: readonly string[]): void {
      const rest = [...new Set(list)].filter(id => !rows.some(([r]) => r.w.id === id && !r.w.pair));
      if (!rest.length) return;
      col.append(el('h3', '', title));
      for (const id of rest) add({ w: { id } });
    }
    const q = knownOrder(g, g.zone.id);
    if (q && !q.lost) {
      col.append(el('h3', '', q.token ? '遺品に応える主' : '仕事場からの届け物'));
      add({ w: promised(q) });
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
    if (typeof focus === 'string') group('地図で選んだ細工', [focus]);
    const ids = [...new Set([...worn, ...g.items].flatMap(i => i.virtues))].filter(id => !rows.some(([r]) => r.w.id === id));
    if (ids.length) col.append(el('h3', '', '持っている他の細工'));
    for (const id of ids.sort((a, b) => label(a).localeCompare(label(b), 'ja'))) add({ w: { id } });
  }
  const back = reopen && rows.find(([q])=>q.from===reopen.from && q.w.id===reopen.id);
  if (back) { show(back[0]); return; }
  show(focus ? { w: typeof focus === 'string' ? { id: focus } : focus } : !it && g.wish ? { w: g.wish } : rows[0][0]);
}
