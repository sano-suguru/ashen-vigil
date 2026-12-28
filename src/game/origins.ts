// 出自は生前の身分。始めるときの持ち物と、見覚えのある遺品を決める。職業による装備制限はない。
import type { SlotName } from './types';
export type OriginId = 'knight' | 'watch' | 'cleanser' | 'sexton' | 'herbalist' | 'hunter';
export interface Origin {
  name: string; arms: string; desc: string; past: string; coffin: string;
  gear: readonly (readonly [string, SlotName])[]; skills: readonly string[]; look: number;
  traces: Record<string, string>;
}
export const ORIGINS: Record<OriginId, Origin> = {
  knight: {
    name: '亡国騎士', arms: '剣と盾', desc: '盾で正面を守り、懐へ踏み込む。',
    past: '王旗を焼けと命じられた。半分を焼き、残りを外套の裏に縫いつけた。',
    coffin: '棺に焦げた布が掛けてある。王旗の、焼いたほうの半分だ。',
    gear: [['sword', 'weapon'], ['helm', 'head']], skills: ['lunge', 'smite'], look: 0,
    traces: {
      'swords-list': '帳面に挟まれた赤い羽根。煤で汚れた先を、兜の飾りに継ぎ足せそうだ。',
      'swordsmid-b': '縁には獅子の後ろ脚が残る。外套をめくると、胴の続きが出てくる。',
      'city-oath': '石の裏に、亡国の兵を一人ずつ買い取った額が彫ってある。旗手は銀貨六枚。',
    },
  },
  watch: {
    name: '近衛兵', arms: '槍', desc: '間合いを取り、縦に並んだ敵を突く。',
    past: '御車を通したあと、橋を焼いた。青い房飾りは、車の中で拾った。',
    coffin: '棺の底に青い房飾り。御車で拾ったものと、左右で一組になる。',
    gear: [['spear', 'weapon'], ['leather', 'body']], skills: ['pierce', 'torch'], look: 1,
    traces: {
      'fort-order': '命令書を留めた鋲には青い絹が巻かれている。近衛の合図だ。御車は空。',
      'bridge-fire': '早いほうには署名の代わりに、欠けた槍先の焼き印がある。穂先を当てると刃こぼれまで合う。',
      'city-gate': '布告の継ぎ目に御者の通行証が残っている。乗客の欄には、毛布一枚。',
    },
  },
  cleanser: {
    name: '異端審問官', arms: '杖', desc: '離れて灯を放ち、群れには光を落とす。',
    past: '耳の聞こえない写字生を、鐘を鳴らさなかった罪で裁いた。判決は蝋で封じてある。',
    coffin: '判決の写しが棺に入っていた。封蝋に、爪で突いた穴が三つ。',
    gear: [['rite', 'weapon'], ['hood', 'head']], skills: ['sending', 'smite'], look: 2,
    traces: {
      'gallows-road': '札を剥がすと執行の控えが出た。鐘楼の写字生、一名。赤い角印が逆さに捺してある。',
      'abbey-order': '文字の下に浅い穴が三つ。穴に指をかけて、鐘楼の揺れを数える。',
      'crypt-list': '目録を開くと、赤い封蝋が崩れた。写字生の判決に、あなたの印で訂正が入っている。執行済を未決に。',
    },
  },
  sexton: {
    name: '墓守', arms: '鈍器', desc: '重い一打で崩し、骸を起こして戦わせる。',
    past: '埋めた棺の鍵を腰に提げている。最後の一本は、どの錠にも合わなかった。',
    coffin: '藁の下から鈴が出た。紐は、手に届かない長さに切ってある。',
    gear: [['mace', 'weapon'], ['boots', 'feet']], skills: ['crush', 'raise'], look: 3,
    traces: {
      'gallows-pit': '縁に古い仕事道具がある。棺の外へ鈴を吊す、短い黄銅の棒。',
      'marsh-graves': '石を押すと、泥の下で鈴が鳴る。隣の墓、その隣の墓でも。',
      'high-pyre': '灰の中に鉄の箱がある。最後の鍵が回る。中には、紐を切った鈴が詰まっていた。',
    },
  },
  herbalist: {
    name: '疫病医', arms: '両手斧と油', desc: '足元に油をまき、斧で広く薙ぐ。',
    past: '隔離した家の扉に斧で印をつけた。往診の帰りに、自分の戸にも印があった。',
    coffin: '戸板の切れ端が棺に渡してある。白墨の印を、斧でなぞった跡。',
    gear: [['great', 'weapon'], ['robe', 'body']], skills: ['wave', 'oil'], look: 4,
    traces: {
      'field-farm': '板の隅の切り込みは二本。刃の欠けた斧なら、一振りでつく。',
      'inn-doctor': '裏表紙から往診の切符が落ちた。宿代は四人分。面の貸出は五つ。',
      'city-alms': 'パンの下に、薬包紙の勘定が透ける。隔離の印を一つ増やすたび、配給が一戸分増えている。',
    },
  },
  hunter: {
    name: '密猟者', arms: '弓', desc: '矢を扇状に放つ。近寄る敵には血の槍。',
    past: '領主の森で犬を射た。肉を取ったあと、首輪にある娘の名に気づいた。',
    coffin: '首輪を留め直してみる。いちばん奥の穴でも、片手が通る。',
    gear: [['bow', 'weapon'], ['boots', 'feet']], skills: ['volley', 'lance'], look: 5,
    traces: {
      'field-cross': '削られた文字の奥に矢羽根が一枚。矢を抜くとき、逆向きに挿して帰り道を示した。',
      'marsh-kiln': '薪の勘定の下に、猟犬の値が書き足されている。仔一頭につき、猟場に入った者の名を一つ。',
      'manor-dogs': '壁に列をなす首輪。どれも裏に小さな字で、母親の名と生まれた時刻が刻んである。',
    },
  },
};
export const ORIGIN_IDS = Object.keys(ORIGINS) as OriginId[];
export function readInscription(who: OriginId, note: string, text: string): string {
  const trace = ORIGINS[who].traces[note];
  return trace ? text + '\n\n' + trace : text;
}
