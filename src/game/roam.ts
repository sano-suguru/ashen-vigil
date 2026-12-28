// 戻ってきた群れと道中で鉢合わせる一団。同じ日に門をくぐり直しても中身は変わらない。
import type { Game } from './game';
import type { Pack } from '../world/zone';
import { Rng } from '../core/rng';
import { regionOf } from './rewards';
import { GIANTS, standingRoom } from './giants';

export interface Passage {
  lead: string;
  party: readonly string[];
  sign: string;
  find: readonly string[];
  mat: 'wood' | 'iron' | 'dust' | 'stone';
  at?: readonly string[];
}
export interface Sighting { index: number; group: Passage; x: number; y: number }
const ROADS: Record<string, readonly Passage[]> = {
  field: [
    { lead: 'pavise', party: ['skeleton', 'dog', 'dog'], sign: '街道に新しい盾の据え跡。矢羽に徴税官の封蝋。', find: ['drill', 'salvo', 'reflect', 'disarm', 'watcher'], mat: 'iron' },
    { lead: 'gleaner', party: ['rat', 'rat', 'rat', 'rat', 'rat'], sign: '鎌の先に鼠がぶら下がっている。まだ温かい。', find: ['hook', 'scissor', 'harpoon', 'razor', 'mourner'], mat: 'wood' },
    { lead: 'cart', party: ['crow', 'crow', 'hanged'], sign: '軸の折れた荷車が通った。片方しか轍がない。', find: ['batter', 'trail', 'brace', 'wallop', 'quarry'], mat: 'wood', at: ['field', 'gallows', 'fort', 'wagonyard', 'bridge', 'taxcamp', 'shutvillage'] },
    { lead: 'deadknight', party: ['banner', 'archer', 'skeleton'], sign: '柄に黒い布を巻いた剣が、道の左右に立っている。', find: ['retort', 'giant', 'gale', 'second', 'drummer'], mat: 'iron' },
  ],
  marsh: [
    { lead: 'stilt', party: ['leech', 'leech', 'leech', 'boglight'], sign: '水際に三本指の長い足跡。泥に突き刺さったままの兜。', find: ['stake', 'spit', 'drill', 'slip', 'razor'], mat: 'iron' },
    { lead: 'hanged', party: ['wraith', 'boglight', 'hanged'], sign: '枝から濡れた縄が垂れる。土の上に似た形の筋が続く。', find: ['hook', 'harpoon', 'molt', 'rearguard', 'setpiece'], mat: 'wood' },
    { lead: 'bloated', party: ['worm', 'leech', 'leech', 'leech'], sign: '泡の帯が水辺を離れ、道に伸びている。', find: ['blight', 'contagion', 'ferry', 'bloom', 'butcher'], mat: 'dust' },
    { lead: 'werewolf', party: ['dog', 'dog', 'dog'], sign: '犬の足跡に、ひとの踵が混じる。', find: ['bite', 'hound', 'pursuit', 'butt', 'stray'], mat: 'wood', at: ['marsh', 'wolfden', 'tree', 'snarewood', 'watchpost', 'charcoaltown'] },
  ],
  high: [
    { lead: 'climber', party: ['climber', 'beetle', 'beetle'], sign: '杭が引き抜かれ、鎖が地面を削っている。', find: ['harpoon', 'toss', 'rubble', 'stake', 'load'], mat: 'iron' },
    { lead: 'coal', party: ['zombie', 'coal', 'beetle'], sign: '消えた窯の外で煤が赤く瞬いている。', find: ['flame', 'trail', 'brand', 'pyre', 'furnace'], mat: 'stone' },
    { lead: 'armor', party: ['wraith', 'skeleton', 'skeleton'], sign: '岩肌に跳ね返った矢が、射手の骨に刺さっている。', find: ['bank', 'fork', 'quake', 'anchored', 'wallop'], mat: 'stone' },
    { lead: 'kite', party: ['kite', 'archer', 'archer'], sign: '平らな石に割れた跡。巣には鉄の鏃が積んである。', find: ['plunge', 'javelin', 'fan', 'rubble', 'spines'], mat: 'iron', at: ['high', 'quarry', 'valley', 'tower', 'manor', 'windgraves', 'masoncamp'] },
  ],
  city: [
    { lead: 'penitent', party: ['armor', 'hand', 'hand'], sign: '二列の足跡。間にひと筋、膝を引きずった跡。', find: ['exchange', 'gong', 'lining', 'martyr', 'retort'], mat: 'stone' },
    { lead: 'organ', party: ['wraith', 'penitent'], sign: '古い楽譜が道に散っている。縁に金箔が残る。', find: ['conduit', 'echo', 'bellrope', 'hallow', 'cross'], mat: 'dust' },
    { lead: 'wraith', party: ['hand', 'hand', 'hand', 'hand', 'hand'], sign: '手形が壁を這い、一人分の背丈で消える。', find: ['double', 'molt', 'satellites', 'return', 'snatch'], mat: 'dust' },
  ],
};

export function otherPassages(zone: string): readonly Passage[] {
  return ROADS[regionOf(zone)]?.filter((q) => !q.at || q.at.includes(zone)) ?? [];
}

export function passing(g: Game, done: Record<number, number>, days: number): Sighting | null {
  const z = g.zone, choices = otherPassages(z.id);
  if (!choices.length) return null;
  const day = g.day + g.depth * 13, rng = new Rng(z.seed ^ Math.imul(day, 413869)), post = z.marks.get('post');
  const skip = (p: Pack) => p.wake || p.guard || p.boss || p.name || p.rank || p.foes.some((k) => GIANTS[k]) ||
    z.portals.some((b) => Math.hypot(b.x - p.x, b.y - p.y) < 330 + p.r) ||
    post && Math.hypot(post.x - p.x, post.y - p.y) < 420 + p.r ||
    z.packs.some((b) => b.boss && Math.hypot(b.x - p.x, b.y - p.y) < 564);
  const candidates = z.packs.flatMap((p, i) => skip(p) ? [] : [i]);
  if (!candidates.length) return null;
  // 初日の足跡は風車か畑の向こう。門・納屋前・もう一つの群れのただ中を避け、追わずに通れる余地を取る。
  const first = z.id === 'field' && day === 1;
  const close = first ? candidates.filter(i => {
    const p = z.packs[i], from = z.mark('in'), latch = z.mark('latch'), d = Math.hypot(p.x-from.x,p.y-from.y);
    return d >= 568 && d <= 1320 && Math.hypot(p.x-latch.x,p.y-latch.y) > 328 &&
      !z.packs.some(q => q!==p && !q.wake && Math.hypot(p.x-q.x,p.y-q.y) < 210 + p.r + q.r);
  }) : [];
  const index = rng.pick(close.length ? close : candidates);
  // 掃討直後に入り直して別の一団を湧かせない。
  if (done[index] !== undefined && g.day - done[index] < days) return null;
  const group = choices[((z.seed >>> 1) + day) % choices.length];
  const { x, y } = z.packs[index];
  return { group, index, x, y };
}

/** 番や主はそのまま。同じ道でも再び湧いた群れには土地の異なる住人を混ぜる。 */
export function returned(g: Game, i: number, p: Pack): readonly string[] {
  if (p.guard || p.boss || p.name || p.wake || p.foes.some((k) => GIANTS[k])) return p.foes;
  if (g.sighting?.index === i) return [g.sighting.group.lead, ...g.sighting.group.party];
  const day = g.cleared[g.zone.id]?.[i];
  if (day === undefined && !g.depth) return p.foes;
  const options = otherPassages(g.zone.id);
  if (!options.length) return p.foes;
  const rng = new Rng(g.zone.seed + i * 271 + (day ?? 0) * 109 + g.depth);
  if (!p.rank && !g.zone.indoor && rng.chance(0.06)) {
    const kind = ({ field: 'harrow', marsh: 'keel', high: 'kiln', city: 'shrinebearer' } as Record<string, string>)[regionOf(g.zone.id)];
    if (standingRoom(g.zone, kind, p.x, p.y)) return [kind];
  }
  const q = rng.pick(options);
  return [p.rank ? p.foes[0] : q.lead, ...p.foes.slice(1, Math.max(1, p.foes.length - 2)), ...q.party.slice(0, 2)];
}
