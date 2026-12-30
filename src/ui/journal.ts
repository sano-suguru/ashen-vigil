import type { Game } from '../game/game';
import { UNIQUES, UNIQUE_IDS } from '../game/uniques';
import { BASES } from '../game/gear';
import { regionOf } from '../game/rewards';
import { LANDS, WORLD, noteSite } from '../game/places';
import { BOSSES } from '../game/deep-bosses';
import { NOTES, noteText } from '../game/story';
import { ORIGINS, readInscription } from '../game/origins';
import { beside, TRACES, traceOf, traced } from '../game/heirlooms';
import { el, btn, img } from './dom';
import { memory } from './memories';
import { discovery } from './recognition';
import { keeps, type Lead } from '../game/keeps';
import { uniqueArt, baseIcon, keepIcon } from './icons';

export const seal = (id: string): HTMLElement => el('span', 'cell rank3', img(uniqueArt(id), 'art'));
const level = (g: Game, id: string): string =>
  g.level >= UNIQUES[id].from ? '鍛冶場で作れる' : `レベル ${UNIQUES[id].from} で製作可`;
export const owner = (id: string): string => {
  const u = UNIQUES[id];
  return u.boss ? BOSSES[u.boss].title : WORLD[traceOf[id].place].name;
};

/** 引用した文字と、読み手の目に入った物を同じ書き手の言葉に見せない。 */
function lines(g: Game, key: string): HTMLElement[] {
  const page = readInscription(g.origin, key, noteText(g.seed, key));
  const paragraphs = [el('p', 'pre', page.text)];
  if (page.memory) paragraphs.push(el('p', 'memory recognition', img(discovery(key), 'fragment'), page.memory));
  return paragraphs;
}

export function inscription(g: Game, key: string): HTMLElement {
  const n = NOTES[key], t = beside[key];
  const paper = el('div', 'parch', el('h3', '', n.title), ...lines(g, key));
  if (t) paper.append(el('p', 'trace', t.line));
  const doc = el('div', '', paper);
  if (t) doc.append(el('div', 'relic finding', seal(t.id), el('div', 'nm',
    el('span', 'rank3', UNIQUES[t.id].name), el('span', 'small gold', level(g, t.id)), el('span', 'small', UNIQUES[t.id].text))));
  return doc;
}

function rumor(place: string, id: string, note: string): HTMLElement {
  return el('div', 'relic finding', el('span', 'cell', img(baseIcon(UNIQUES[id].base), 'art')),
    el('div', 'nm', el('span', '', WORLD[place].name), el('span', 'small', `「${NOTES[note].title}」を探す　${BASES[UNIQUES[id].base].name}の手掛かり`)));
}

function finding(q: Lead) {
  const place = q.place && [WORLD[q.place].name, q.near].filter(Boolean).join('・');
  const location = [q.person, place].filter(Boolean).join('　');
  return el('div', 'relic finding', el('span', 'cell', img(keepIcon(q.id), 'art')), el('div', 'nm',
    el('span', 'gold', q.name), location ? el('span', 'small gold', location) : null, el('span', 'small', q.text)));
}

export function journal(g: Game, box: HTMLElement, inspect: (id: string) => void, reopen?: string): void {
  const left = el('div', 'scroll parch'), right = el('div', 'index'), list = el('div', 'scroll');
  box.append(left, right);
  const who = ORIGINS[g.origin];
  left.append(el('h3', '', who.name), el('p', 'memory', img(memory(g.origin), 'fragment'), who.past));
  if (g.flags['home/coffin']) left.append(el('p', 'memory coffin', img(memory(g.origin, true), 'fragment'), who.coffin));
  const read = Object.keys(g.flags).filter(k => k.startsWith('read:') && g.flags[k]).reverse().map(k => k.slice(5)).filter(n => NOTES[n]);
  if (!read.length) left.append(el('p', '', '拾った書き置きは、後でここから読み返せる。'));
  const entries = new Map<string, HTMLElement>(), bySite = new Map<string, string[]>();
  function turnTo(page: HTMLElement) {
    left.querySelector('.target')?.classList.remove('target');
    page.classList.add('target');
    page.scrollIntoView({ block: 'start', inline: 'nearest' });
  }
  for (const n of read) {
    const t = beside[n], site = noteSite(n);
    const title = el('h3', 'entry', NOTES[n].title, el('span', 'small', WORLD[site].name));
    entries.set(n, title);
    if (!bySite.has(site)) bySite.set(site, []);
    bySite.get(site)!.push(n);
    left.append(title, ...lines(g, n));
    if (t) {
      left.append(el('p', 'trace', t.line), el('p', 'small', `${owner(t.id)}　${UNIQUES[t.id].name}`));
    }
  }

  const learn = UNIQUE_IDS.filter(id => traced(g, id) && !g.found.has(id));
  const lost = TRACES.filter(t => g.flags[`seen:${t.place}`] && !g.flags[`read:${t.note}`] && !g.found.has(t.id));
  const tabs = el('div', 'tabs'), filters = el('div', 'tabs regions');
  right.append(tabs, filters, list);
  function line(id: string): HTMLElement {
    const u = UNIQUES[id], key = traceOf[id]?.note, page = key && entries.get(key);
    const children = [seal(id), el('span', 'nm', el('span', 'rank3', u.name),
      el('span', 'small gold', owner(id), '　', level(g, id)), el('span', 'small', u.text))];
    const entry = page ? btn(children, () => turnTo(page), 'relic finding') : el('div', 'relic finding', ...children);
    if (page) entry.title = `「${NOTES[key].title}」を読み返す`;
    const count = g.relicGifts[id]?.length ?? 0;
    const label = g.wish?.unique === id ? '◇ 探す細工' : count ? '細工を見る　発見 ' + count + '種' : '付く細工を探す';
    const open = btn(label, () => inspect(id), 'chip small gold');
    open.setAttribute('aria-label', u.name + '　' + label);
    open.dataset.relic = id;
    return el('div', 'relic-record', entry, el('div', 'acts', open));
  }
  function contents(land: string) {
    // 手記を手に入れた場所だけを並べる。未訪の区画数や残りの題を先に明かさない。
    const places = [...bySite.keys()];
    const here = places.indexOf(g.zone.id);
    if (here > 0) places.unshift(...places.splice(here, 1));
    const regions = LANDS.filter(l => places.some(s => regionOf(s) === l.id));
    filters.replaceChildren();
    function filter(id: string, name: string) {
      filters.append(btn(name, () => contents(id), land === id ? 'sel' : ''));
    }
    const personal = read.some(key => who.traces[key]);
    if (regions.length > 1 || personal) {
      filter('', 'すべて');
      if (regions.length > 1) for (const r of regions) filter(r.id, r.name.split('と')[0]);
      if (personal) filter('past', '生前');
    }
    list.replaceChildren();
    list.scrollTop = 0;
    if (!places.length) list.append(el('p', 'small', '土地で読んだものを場所ごとに記す。'));
    for (const site of places) {
      const p = WORLD[site];
      if (land && land !== 'past' && regionOf(site) !== land) continue;
      const chapters = bySite.get(site)!.filter(key => land !== 'past' || who.traces[key]);
      if (!chapters.length) continue;
      list.append(el('h3', '', p.name, site === g.zone.id ? el('span', 'small', '　現在地') : null));
      for (const key of chapters) {
        const t = beside[key];
        const b = btn([NOTES[key].title, t && el('span', 'rank3 small', UNIQUES[t.id].name)], () => {
          list.querySelector('.reading')?.classList.remove('reading');
          b.classList.add('reading');
          turnTo(entries.get(key)!);
        }, 'chapter');
        list.append(b);
      }
    }
  }
  const matters = keeps(g), open = matters.filter(m => m.state !== 'closed').length;
  type Tab = 'keeps' | 'hints' | 'found' | 'contents';
  function draw(tab: Tab): void {
    const tabFor = (id: Tab, label: string) => btn(label, () => draw(id), tab === id ? 'sel' : '');
    tabs.replaceChildren(tabFor('hints', `手掛かり ${learn.length + lost.length}`),
      tabFor('found', `固有装備 ${g.found.size}/${UNIQUE_IDS.length}`), tabFor('contents', `目次 ${read.length}`));
    if (matters.length) tabs.append(tabFor('keeps', open ? `探し物 ${open}` : '探し物'));
    list.replaceChildren();
    list.scrollTop = 0;
    if (tab === 'contents') { contents(''); return; }
    filters.replaceChildren();
    if (tab === 'keeps') {
      const group = (state: Lead['state'], heading: string) => {
        const items = matters.filter(q => q.state === state);
        if (items.length) list.append(el('h3', '', heading), ...items.map(finding));
      };
      group('held', '手元にある品');
      group('seek', '行方を聞いた品');
      group('closed', '話を済ませた品');
      return;
    }
    if (tab === 'found') {
      list.append(...[...g.found].reverse().map(line));
      if (!g.found.size) list.append(el('p', 'small', '主を討つと、最初の一度はその主ゆかりの品が手に入る。'));
      return;
    }
    if (learn.length) list.append(el('h3', '', '形の分かった品'), ...learn.map(line));
    if (lost.length) list.append(el('h3', '', '見落とした書き置き'), ...lost.map(t => rumor(t.place, t.id, t.note)));
    if (!learn.length && !lost.length) list.append(el('h3', '', '名のある品'), el('p', 'small', '書き置きのそばに持ち主の痕跡が残ることがある。形が分かれば鍛冶場で作れる。'));
    list.append(el('p', 'small', '野で拾う品には専用の力のほかに細工が一つ付く。土地の名が残る品は、その地で探すと見つけやすい。'));
  }
  if (reopen) {
    draw(g.found.has(reopen) ? 'found' : 'hints');
  } else if (learn.length || lost.length) draw('hints');
  else if (open) draw('keeps');
  else draw(g.found.size ? 'found' : 'hints');
}
