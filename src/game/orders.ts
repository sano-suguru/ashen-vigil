// 主が手放すもう一品。戦闘用の乱数は使わず、見た品は夜を深めるまで同じ。
// 同じ型のうちどの品か、数値やまれに入る三つ目は、実際に相手を倒したときに初めて決まる。
import { Rng } from '../core/rng';
import { zoneSeed } from '../world/gen/orientation';
import type { Game } from './game';
import type { Foe } from './types';
import { BASES, makeItem } from './gear';
import { compatible, virtuesFor } from './properties';
import { UNIQUES } from './uniques';

type Piece = readonly [base: string, a: string, b: string];

interface Trade {
  boss: string;
  /** 先に仕事場へ寄るとどうなるか。主の名や居場所は明かさない。 */
  risk: string;
  stock: readonly Piece[];
}

export const ORDERS: Record<string, Trade> = {
  gallows: {
    boss: 'headsman', risk: '処刑剣がよく研げている。振り下ろした後の隙が短い。',
    stock: [['great','hew','hook'], ['gauntlets','load','piledriver'], ['mace','cleave','quarry'], ['charm','martyr','tally']],
  },
  fort: {
    boss: 'warden', risk: '初めのうちは盾を上げたまま歩いてくる。',
    stock: [['sword','retort','reflect'], ['gauntlets','wallop','gatewall'], ['mail','anchored','spines'], ['mace','batter','toss']],
  },
  swords: {
    boss: 'swordheap', risk: '剣塚から一度に三振りまで刃が上がる。',
    stock: [['sword','scissor','gale'], ['bow','fan','drill'], ['rite','return','satellites'], ['helm','cross','rearguard']],
  },
  bridge: {
    boss: 'rider', risk: '一往復した馬がもう一度引き返してくる。',
    stock: [['spear','spit','butt'], ['great','trail','flame'], ['spear','brace','hallow'], ['boots','razor','stubble']],
  },
  abbey: {
    boss: 'toller', risk: '鐘が鳴り返す。最初の一打をかわした場所にも届く。',
    stock: [['mace','gong','quake'], ['charm','bellrope','nightwatch'], ['ring','echo','radius'], ['mace','quake','rift']],
  },
  inn: {
    boss: 'plague', risk: '板に乗っていないと、膨れた死体も足元から起きる。',
    stock: [['leather','molt','lining'], ['ring','contagion','bloom'], ['ring','exchange','stray'], ['robe','lining','furnace']],
  },
  tree: {
    boss: 'root', risk: '足元の輪を踏むと根に捕まる。',
    stock: [['great','hook','second'], ['spear','harpoon','blight'], ['gauntlets','setpiece','duel'], ['gauntlets','snatch','piledriver']],
  },
  chapel: {
    boss: 'lampkeeper', risk: '灯が横に流れる。部屋の端まで光が届く。',
    stock: [['rite','satellites','hound'], ['rite','conduit','beacon'], ['bow','hound','bank'], ['gauntlets','switch','duel']],
  },
  quarry: {
    boss: 'quarry', risk: '蟲が続けて二度、弱ってからは三度潜る。',
    stock: [['mace','rubble','batter'], ['bow','plunge','tripwire'], ['mace','quake','hallow'], ['boots','slip','caltrops']],
  },
  valley: {
    boss: 'bones', risk: '迫ってくる骨の檻に、抜け口が一つしかない。',
    stock: [['spear','giant','javelin'], ['great','hook','butcher'], ['mace','quarry','gong'], ['helm','drummer','belfry']],
  },
  tower: {
    boss: 'stargazer', risk: '星が暦どおりに走る。床に軌道が出てからの猶予が短い。',
    stock: [['rite','drill','conduit'], ['bow','plunge','fork'], ['ring','radius','tally'], ['bow','drill','stake']],
  },
  manor: {
    boss: 'manor', risk: '主が傷を負うと、寄せ集めた屍を食べる。',
    stock: [['bow','hound','relay'], ['sword','pursuit','butcher'], ['ring','bite','contagion'], ['hood','drummer','watcher']],
  },
  crypt: {
    boss: 'reliquary', risk: '聖者の体から兵がこぼれ落ちる。',
    stock: [['rite','ferry','fan'], ['rite','satellites','hallow'], ['helm','gravewax','cross'], ['charm','mourner','rearguard']],
  },
  cathedral: {
    boss: 'firstkeeper', risk: '奥の間で閂を打つと、すぐに打ち返される。',
    stock: [['sword','reflect','scissor'], ['spear','brace','giant'], ['mail','anchored','gatewall'], ['boots','double','landing']],
  },
};

interface Token extends Trade {
  /** 下へ持ち込む、上の主の品。鍛冶場の見本でもよい。 */
  unique: string;
  /** 品を見た時に取る構え。戦闘中の二度目はない。 */
  move: string;
  line: string;
}

export const TOKENS: Record<string, Token> = {
  gallowsdeep: {
    boss: 'ropewife', unique: 'headsman', move: 'measure', line: 'これで、幾人目だい。',
    risk: '処刑剣の丈を測った縄が振れ、最後に輪が閉じる。',
    stock: [['great','hew','toss'], ['gauntlets','setpiece','load'], ['spear','harpoon','giant'], ['boots','slip','rewind']],
  },
  fortdeep: {
    boss: 'turnkey', unique: 'gatekeeper', move: 'bolt', line: 'その手で閉めたな。',
    risk: '手甲を見た牢番が閂を抜く。格子の隙間を先に探す。',
    stock: [['sword','disarm','retort'], ['gauntlets','wallop','snatch'], ['bow','stake','salvo'], ['gauntlets','setpiece','shards']],
  },
  swordsdeep: {
    boss: 'swordchild', unique: 'thousand', move: 'pledge', line: 'それも、勘定に入れる。',
    risk: '地面の剣に値札が付く。刃と違う方へ誘う。',
    stock: [['sword','scissor','pursuit'], ['rite','return','fan'], ['spear','javelin','gale'], ['gauntlets','switch','knives']],
  },
  bridgedeep: {
    boss: 'pierman', unique: 'riderboot', move: 'wheel', line: 'もう一台、通すのか。',
    risk: '拍車を合図に荷車が渡る。二筋の轍の間に入る。',
    stock: [['spear','brace','spit'], ['bow','stake','bank'], ['gauntlets','wallop','knives'], ['rite','bank','fork']],
  },
  abbeydeep: {
    boss: 'undersong', unique: 'clapper', move: 'rest', line: 'そこは、休み。',
    risk: '槌の拍に合わせた斉唱。鳴っている間は足を止める。',
    stock: [['ring','echo','exchange'], ['rite','relay','conduit'], ['hood','drummer','stray'], ['ring','echo','tally']],
  },
  inndeep: {
    boss: 'ferryman', unique: 'censer', move: 'fare', line: '医者も払え。',
    risk: '仮面の口に渡し賃を放る。水際へ押される前に横へ。',
    stock: [['bow','return','salvo'], ['spear','javelin','butt'], ['boots','rewind','razor'], ['rite','return','blight']],
  },
  treedeep: {
    boss: 'broodmother', unique: 'hangrope', move: 'nest', line: '編み直す。',
    risk: '母が糸を吐いて卵を繋ぐ。卵を潰せば糸が切れる。',
    stock: [['great','hook','batter'], ['mace','quarry','batter'], ['leather','molt','window'], ['ring','contagion','ossuary']],
  },
  chapeldeep: {
    boss: 'wickman', unique: 'lampoil', move: 'refill', line: '油なら、ここに。',
    risk: '足元を伝う油に灯を落とされる。火が移る前に離れる。',
    stock: [['great','trail','pursuit'], ['boots','rewind','stubble'], ['charm','brand','rearguard'], ['mail','lining','stitch']],
  },
  quarrydeep: {
    boss: 'foreman', unique: 'abyss', move: 'shaft', line: '底には届くな。',
    risk: '護符の形を坑口に刻む。中央の足場は長くもたない。',
    stock: [['mace','rubble','quake'], ['great','hew','cleave'], ['gauntlets','load','wallop'], ['mace','rubble','toss']],
  },
  valleydeep: {
    boss: 'heartward', unique: 'marrow', move: 'cagebird', line: '返せ。空になる。',
    risk: '籠から骨の鳥を放つ。飛び立った後ろを取る。',
    stock: [['mace','giant','gong'], ['helm','gravewax','drummer'], ['leather','stitch','pawned'], ['sword','giant','disarm']],
  },
  towerdeep: {
    boss: 'fallenstar', unique: 'starfall', move: 'quiver', line: '射かけるな。',
    risk: '弓の光を写した星が降る。落ちる場所を先に決められる。',
    stock: [['bow','drill','salvo'], ['rite','conduit','fork'], ['bow','salvo','plunge'], ['charm','brand','bellrope']],
  },
  manordeep: {
    boss: 'nurse', unique: 'hound', move: 'lullaby', line: '外につないだはずなのに。',
    risk: '首輪を見た子守りが猟犬を探す。灯が過ぎるまで死角に入る。',
    stock: [['rite','hound','ferry'], ['bow','relay','tripwire'], ['charm','mourner','quack'], ['robe','stitch','window']],
  },
  cryptdeep: {
    boss: 'nameless', unique: 'finger', move: 'signature', line: '印だけでいい。',
    risk: '聖者の指が名をなぞる。彫った跡が繋がる前に石の陰へ。',
    stock: [['helm','watcher','gravewax'], ['sword','scissor','disarm'], ['boots','double','caltrops'], ['sword','disarm','hallow']],
  },
};

// 全組を見るまで同じ品へ戻らず、夜を深めた直後は必ず前と違う組にする。
export function order(g: Game, zone: string) {
  const token = TOKENS[zone], offer = token ?? ORDERS[zone];
  if (!offer || g.flags['slain:' + offer.boss]) return;
  const seed = Math.imul(zoneSeed(g.seed, zone), 0x373d59ef);
  const deal = (pass:number) => new Rng(seed ^ Math.imul(pass,0x19d43ac7)).shuffle([...offer.stock]);
  const pass = Math.floor(g.depth/offer.stock.length);
  const deck = deal(pass);
  // 四組を見終わったら並べ直す。境目では先頭の二品だけを入れ替えるので、前の末尾を求め直せる。
  if (pass && deal(pass-1).at(-1) === deck[0]) [deck[0],deck[1]] = [deck[1],deck[0]];
  const [base,a,b] = deck[g.depth % deck.length];
  const f = g.boss?.boss === offer.boss ? g.boss : undefined;
  const lost = token ? f?.recognized === false : !!g.flags['won:' + zone + '/wing'];
  const active = token ? f?.recognized ?? carries(g, token) : !lost;
  return { zone, boss: offer.boss, risk: offer.risk, token, active, lost, base, pair: [a,b] };
}

export type Order = NonNullable<ReturnType<typeof order>>;

const carries = (g: Game, t: Token) => Object.values(g.gear).some(item => item?.unique === t.unique);

/** 着けたまま対面したかを一度だけ見る。その後の持ち替えで技を消したり報いだけを得たりはできない。 */
export function recognize(g: Game, f: Foe) {
  const token = TOKENS[g.zone.id];
  if (!token || token.boss !== f.boss || f.horde || f.recognized !== undefined) return;
  f.recognized = carries(g, token);
  if (f.recognized) g.note('「' + UNIQUES[token.unique].name + '」に気づいた。', 'place');
}

export function takenOrder(g: Game, f: Foe): Order | undefined {
  if (f.horde || !f.boss || g.flags['slain:' + f.boss]) return;
  const q = order(g,g.zone.id);
  if (!q || q.boss !== f.boss || (q.token ? !f.recognized : q.lost)) return;
  return q;
}

/** 約束する二枠のほかは野の逸品のまま。三つ目も同じ武器に実際に付く物だけ。 */
export function delivery(g: Game, level: number, q: Order) {
  const item = makeItem(g.rng, { base: q.base, rank: 2, level });
  const rolls = [...q.pair];
  if (item.virtues.length > 2) {
    const third = item.virtues.find(id => compatible(id,rolls));
    if (third) rolls.push(third);
    else {
      const options = virtuesFor(item.kind, undefined, BASES[item.base].fam).filter(v => compatible(v.id,rolls));
      if (options.length) rolls.push(g.rng.pick(options).id);
    }
  }
  item.virtues = rolls;
  return item;
}

export function promised(q: Order): NonNullable<Game['wish']> {
  const base = BASES[q.base], [pair,id] = q.pair;
  return base.fam ? { id, pair, family: base.fam } : { id, pair, slot: base.kind };
}

/** 地図に載っている仕事だけ。知らない持ち主や未踏の階の名前を明かさない。 */
export function knownOrder(g: Game, zone: string) {
  if (!g.flags['seen:' + zone]) return;
  const q = order(g,zone);
  if (q?.token) {
    const holder = UNIQUES[q.token.unique].boss;
    if (!g.flags['known:' + holder] && !g.found.has(q.token.unique)) return;
  }
  return q;
}

/** 同じ一品にそろう場合だけ確約。希少品の専用の働きと組み合わせては探せない。 */
export function ordersFor(g: Game, w: NonNullable<Game['wish']>): Order[] {
  if (w.unique) return [];
  const results: Order[] = [];
  for (const zone of zones) {
    const q = knownOrder(g,zone);
    if (!q || q.lost || !q.pair.includes(w.id) || w.pair && !q.pair.includes(w.pair)) continue;
    const base = BASES[q.base];
    if (w.family && base.fam !== w.family || w.slot && base.kind !== w.slot) continue;
    results.push(q);
  }
  return results;
}

const zones = [...Object.keys(ORDERS), ...Object.keys(TOKENS)];
