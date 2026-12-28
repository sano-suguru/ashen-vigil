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
  'gallowsmid-a': ['掘り割りの札を読む', 1.45, 0.12],
  'gallowsmid-b': ['鋤を差し入れる', 1.36, -0.48],
  'fortmid-a': ['桶に挟んだ紙を読む', 1.47, 0.42],
  'fortmid-b': ['壁を見上げる', 1.82, -0.6],
  'swordsmid-a': ['外套の指図を読む', 1.48, -0.25],
  'swordsmid-b': ['旗の縫い目を見る', 1.5, 0.22],
  'bridgemid-a': ['詰所の日記を読む', 1.35, -0.77],
  'bridgemid-b': ['松明の先を見る', 1.53, -0.32],
  'abbeymid-a': ['回廊の決まりを読む', 1.7, 0.26],
  'abbeymid-b': ['蝋の玉を数える', 1.35, -0.47],
  'innmid-a': ['鍵棚の帳面を開く', 1.4, -0.31],
  'innmid-b': ['寝床の閂を調べる', 1.6, 0.17],
  'treemid-a': ['枝の割り当てを読む', 1.61, 0.41],
  'treemid-b': ['結び目をほどく', 1.45, -0.15],
  'chapelmid-a': ['起床表を読む', 1.62, -0.27],
  'chapelmid-b': ['椅子の向きを確かめる', 1.63, -0.69],
  'quarrymid-a': ['数え歌を読む', 1.49, -0.65],
  'quarrymid-b': ['背負い紐に触れる', 1.65, -0.36],
  'valleymid-a': ['束ね方を読む', 1.5, 0.28],
  'valleymid-b': ['籠の櫛を見る', 1.39, -0.27],
  'towermid-a': ['手習いを読む', 1.41, -0.28],
  'towermid-b': ['破れ目を透かす', 1.27, 0.22],
  'manormid-a': ['献立を読む', 1.58, -0.57],
  'manormid-b': ['板の釘を見る', 1.65, 0.37],
  'cryptmid-a': ['札の作り方を読む', 1.46, -0.19],
  'cryptmid-b': ['札の色を見る', 1.45, -0.42],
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
