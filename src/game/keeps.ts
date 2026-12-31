// 先に品を拾うことも、先に頼まれることもある。受け取る人が誰なのかは名乗るまで伏せる。
import type { Game } from './game';
import { BELONGINGS, type Belonging } from '../world/land/belongings';
import { KEEPS, PEOPLE } from './story';
import { knows } from './learn';
import { itemName, makeItem } from './gear';
import { SKILLS } from './skills';

interface Errand {
  who: string;
  from: string;
  to: string;
  near: string;
  clue: string;
  loose: string;
  end: readonly [string, string];
}

export const ERRANDS: Record<Belonging, Errand> = {
  ledger: {
    who: 'deserter', from: 'fort', to: 'home', near: '灯と門の間',
    clue: '武器庫の名簿から、自分の名を削りたがっていた。', loose: '砦の兵の名。檻の前で、まだ鎧の鳴る音がする。',
    end: ['トビアスに名簿を渡した。名の脇に「戦死」とあった。', 'トビアスの前で名簿を燃やした。'],
  },
  ring: {
    who: 'widow', from: 'swords', to: 'field', near: '市場',
    clue: '内側に名前を彫らせたという。溝にも兵が沈んでいる。', loose: '内側に名が彫ってある。街道の市場で戦死者の荷を調べたい。',
    end: ['リーゼに渡した。刻んだ字に覚えはないらしい。', '見つからなかったと答え、足代を受け取った。'],
  },
  key: {
    who: 'sinker', from: 'marsh', to: 'marsh', near: '高床の家',
    clue: '渡し舟の向こう。水門の番小屋に、鍵を掛ける杭がある。', loose: '鎖のちぎれた鍵。沼に骸を沈める者なら、水門のことも知っている。',
    end: ['鍵を渡した。「沈める場所が、増える」とオーセは言った。', '鍵を沼へ捨てた。浮いてはこなかった。'],
  },
  doll: {
    who: 'eelwife', from: 'inn', to: 'marsh', near: '高床の家',
    clue: '宿場を逃げる途中、人形を持っていた手を離したという。', loose: '右目は黒いボタンだ。裾に鰻を焼いた匂いが残っている。',
    end: ['右目のついた人形をドルテに渡した。', '自分で持っていることにした。ドルテは指輪を寄越した。'],
  },
  tooth: {
    who: 'foreman', from: 'quarry', to: 'high', near: '坑口',
    clue: '石切り場で、歯のような物を掘り出した者がいる。', loose: '根元に石切りの楔の跡。坑頭なら、この刃幅を見知っている。',
    end: ['バルドに歯を渡した。坑の守りにするという。', '人の骨を束ねた物だと答えた。鉄を受け取った。'],
  },
  lens: {
    who: 'cook', from: 'tower', to: 'high', near: '坑の賄い場',
    clue: '塔に、空を覗く硝子が残っているという。', loose: '硝子に空が映る。坑の中にいる者は、いつから外へ出ていないのか。',
    end: ['硝子はミラの手に残した。', 'ミラに空を見せ、硝子をしまった。'],
  },
  seal: {
    who: 'warder', from: 'city', to: 'city', near: '小窓',
    clue: '市門を開く印は運河のあたりで失われた。', loose: '運河に落ちていた印。柄に市門の狭間と同じ刻みがある。',
    end: ['印を小窓から返した。', '印を砕いた。門を開けられなかった証しになるという。'],
  },
};

export interface Lead {
  id: Belonging;
  name: string;
  state: 'seek' | 'held' | 'closed';
  place?: string;
  near?: string;
  person?: string;
  text: string;
}

const assigned = new Map(BELONGINGS.map(id => [ERRANDS[id].who, id]));

export const hasErrand = (who: string): boolean => assigned.has(who);
const met = (g: Game, id: Belonging) => g.flags['asked:' + id] || g.flags['spoke:' + ERRANDS[id].who] ||
  (id === 'ledger' && g.flags['join:deserter']);

export function handover(g: Game, who: string): Belonging | undefined {
  const id = assigned.get(who);
  return id && g.flags['got:' + id] && !g.flags['q:' + id] && met(g, id) ? id : undefined;
}

export function keeps(g: Game): Lead[] {
  const list: Lead[] = [];
  for (const id of BELONGINGS) {
    const held = !!g.flags['got:' + id], heard = !!g.flags['asked:' + id];
    if (!held && !heard) continue;
    const k = ERRANDS[id], name = KEEPS[id], who = PEOPLE[k.who].name;
    if (g.flags['q:' + id]) {
      const answer = g.flags['answer:' + id];
      list.push({ id, name, state: 'closed', person: who, text: k.end[answer - 1] ?? '話を済ませた。' });
    } else if (!held) {
      list.push({ id, name, state: 'seek', place: k.from, person: who, text: k.clue });
    } else if (met(g, id)) {
      list.push({ id, name, state: 'held', place: k.to, person: who, near: k.near, text: heard ? k.clue : k.loose });
    } else {
      list.push({ id, name, state: 'held', text: k.loose });
    }
  }
  return list;
}

// 既に技を知っていても同じ品を受け取る。習う時期をずらして装備の等級を変えることはできない。
export const LESSONS: Record<string, { base: string; gifts: readonly string[] }> = {
  warcry: { base: 'boots', gifts: ['sentry', 'caltrops'] },
  keg: { base: 'charm', gifts: ['brand', 'quack'] },
  corpseburst: { base: 'ring', gifts: ['ossuary', 'radius'] },
  smoke: { base: 'boots', gifts: ['slip', 'rewind', 'double'] },
  hammers: { base: 'gauntlets', gifts: ['wallop', 'piledriver'] },
  shroud: { base: 'robe', gifts: ['window', 'stitch', 'molt'] },
  warden: { base: 'helm', gifts: ['drummer', 'belfry'] },
  shadow: { base: 'hood', gifts: ['stray', 'watcher'] },
};

export function teach(g: Game, id: string): void {
  const fresh = !knows(g, id), h = g.hero;
  g.flags['learn:' + id] = 1;
  if (fresh) g.fx({ k: 'learn', x: h.x, y: h.y, text: id });
  const message = fresh ? `技「${SKILLS[id].name}」を教わった。` : `技「${SKILLS[id].name}」は習得済み。`;
  const lesson = LESSONS[id];
  if (!lesson) { g.note(message, 'place'); return; }
  const it = makeItem(g.rng, { base: lesson.base, level: g.level, rank: 1 });
  // この一品はその人の持ち物。土地の抽選とは違い、本人と無縁な細工は付けない。
  it.virtues = [g.rng.pick(lesson.gifts)];
  g.addItem(it);
  g.fx({ k: 'takeitem', x: h.x, y: h.y, n: it.rank, id: it.id });
  g.note(message, 'place');
  g.note(`「${itemName(it)}」を受け取った。`, 'info');
}
