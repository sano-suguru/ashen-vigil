// 読める物。触る前に見える形だけを案内し、何が書いてあるかは調べた時に明かす。
// 行動、ボクセルの幅、正面の振り。文章と探し物の照合には手記と同じキーを使う。
const OBJECTS = {
  'gd-order': ['注文書を読む', 1.51, -0.31],
  'gd-loom': ['綯いかけの縄を見る', 1.55, 0.34],
  'wd-price': ['値札を裏返す', 1.38, 0.31],
  'wd-hole': ['穴をのぞく', 1.56, -0.5],
  'bd-pay': ['普請の帳面を読む', 1.32, 0.47],
  'bd-wall': ['橋脚の字をなぞる', 1.71, -0.36],
  'cl-oil': ['壺の控えを読む', 1.43, -0.13],
  'cl-turn': ['札を灯にかざす', 1.48, 0.3],
  'vd-drum': ['太鼓を調べる', 1.65, -0.37],
  'vd-names': ['札をより分ける', 1.36, -0.24],
  'fd-wall': ['牢の壁を読む', 1.57, 0.31],
  'fd-meal': ['腰袋を開ける', 1.34, -0.72],
  'ad-hymn': ['水際の歌詞を読む', 1.53, -0.35],
  'ad-breath': ['溝に手を当てる', 1.53, 0.27],
  'id-fare': ['渡し賃を確かめる', 1.69, 0.37],
  'id-boat': ['舟底にかがむ', 1.64, -0.46],
  'td-egg': ['殻をのぞく', 1.28, -0.25],
  'td-rope': ['根元の縄を調べる', 1.43, -0.63],
  'qd-count': ['段数を読む', 1.52, 0.39],
  'qd-song': ['掘り歌を読む', 1.45, -0.2],
  'sd-pit': ['星図を広げる', 1.44, 0.45],
  'sd-ear': ['耳栓の箱を見る', 1.27, -0.43],
  'md-bed': ['掛け布に触れる', 1.49, 0.39],
  'md-song': ['楽譜を読む', 1.35, -0.25],
  'cd-stone': ['削り跡を見る', 1.59, 0.43],
  'cd-lot': ['箱の底を探る', 1.42, -0.3],
} as const;

export type Testimony = keyof typeof OBJECTS;
export const TESTIMONIES = Object.keys(OBJECTS) as Testimony[];
export const sizeOfTestimony = (v: number) => OBJECTS[TESTIMONIES[v]][1];

export function testimony(key: string) {
  const v = TESTIMONIES.indexOf(key as Testimony);
  if (v < 0) return;
  const [label, , rot] = OBJECTS[TESTIMONIES[v]];
  return { label, look: ['testimony', v, rot] as [string, number, number] };
}
