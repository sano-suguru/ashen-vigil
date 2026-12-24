// 場面の設計図（設計書「置き場所の決まり」）：役目を持った物の組を、アンカーのそばに関係の条件で組ごと置く。
// どの場面を置くかは、その場所の歴史と土地から選び（fit）、重みつきのシャッフルバッグで同じ場面を続けない。
// 場面の物はどれも飾り（調べられず、セーブもしない）。シードから毎回同じに決まる。ただし飢えた骸は、ゲームを始める時に弔える骨に移す（miasma.ts の placeBones）。当たらないが、人の背丈ほどある空の蔵だけは歩けるマスを塞ぐ（world.ts）。
import { hypot as hypot_ } from '../core/math';
import { Rng } from '../core/rng';
import type { FallCause } from './history';
import { RARITY_W, WeightedBag, placeBlueprint, type Anchor, type Blueprint } from './place';
const hypot = hypot_; // Vitest では import した関数の呼び出しが遅くなるので、ローカル変数にコピーする

/** 場面の物：場面の小物（relic）か、骨のかけら（bonebits）。 */
export type SceneThing = 'remains' | 'sword' | 'helm' | 'crow' | 'potspill' | 'barricade' | 'spear' | 'cart' | 'wheel' | 'sack' | 'bouquet' | 'candles' | 'flowers' | 'bones' | 'shrouded' | 'blackwater' | 'boneheap' | 'breach' | 'charred' | 'ashbed' | 'charbeam' | 'starved' | 'granary' | 'emptysack' | 'bellframe' | 'barredhut' | 'forsaken';

/** 場面を選ぶ時に見る、その場所のこと。 */
export interface SceneCtx {
  where: 'town' | 'grave' | 'road' | 'battle' | 'water' | 'purified' | 'source';
  /** 町が落ちた理由（町の跡だけ）。 */
  cause?: FallCause;
  /** 町を守っていた名のある騎士が、そこで倒れたか。 */
  knightFell?: boolean;
}

export type SceneId = 'fallenKnight' | 'fled' | 'lastStand' | 'cart' | 'offering' | 'flowers' | 'plagueHeap' | 'shroudedDoor' | 'hordeBreach' | 'fireAsh' | 'famineStore' | 'forsakenBell';

/** 空の蔵の置き場を試す回数（建つ所は狭いので、引いた乱数が悪くて建たないことのないよう多く試す）。 */
const GRANARY_TRIES = 60;

export const SCENES: readonly Blueprint<SceneThing, SceneCtx>[] = [
  {
    // 倒れた騎士：骸・折れた剣・錆びた兜・とまった鴉。町を守った騎士が倒れた跡と、古戦場に多い。
    id: 'fallenKnight', rarity: 'uncommon', anchors: ['door', 'road', 'fork', 'field'], clear: 34,
    parts: [
      { item: 'remains', rel: 'front', d: [4, 10], n: [1, 1] },
      { item: 'sword', rel: 'around', d: [14, 22], n: [1, 1] },
      { item: 'helm', rel: 'around', d: [12, 22], n: [1, 1] },
      { item: 'crow', rel: 'front', d: [2, 16], n: [1, 2], optional: true },
    ],
    fit: (c) => (c.where === 'battle' ? 3 : c.where === 'town' ? (c.knightFell ? 4 : 0.5) : c.where === 'road' ? 0.4 : 0),
  },
  {
    // 逃げ遅れた者：戸口の前の骨と、ひっくり返った壺。疫病と死者の群れで落ちた町に多い。
    id: 'fled', rarity: 'common', anchors: ['door'], clear: 26,
    parts: [
      { item: 'bones', rel: 'front', d: [4, 10], n: [1, 1] },
      { item: 'potspill', rel: 'beside', d: [8, 16], n: [1, 1] },
    ],
    fit: (c) => (c.where !== 'town' ? 0 : c.cause === 'plague' || c.cause === 'horde' ? 1.5 : 1),
  },
  {
    // 最後の守り：戸口に積んで打ちつけた木箱と、折れた槍。死者の群れと火で落ちた町に多い。
    id: 'lastStand', rarity: 'uncommon', anchors: ['door'], clear: 30,
    parts: [
      { item: 'barricade', rel: 'front', d: [2, 5], n: [1, 1] },
      { item: 'spear', rel: 'front', d: [16, 24], n: [1, 1] },
      { item: 'bones', rel: 'front', d: [18, 26], n: [0, 1], optional: true },
    ],
    fit: (c) => (c.where !== 'town' ? 0 : c.cause === 'horde' || c.cause === 'fire' ? 2 : 0.6),
  },
  {
    // 倒れた荷車：車輪と、裂けた麻袋。道ばたと、飢えと見捨てで空になった町に多い。
    id: 'cart', rarity: 'common', anchors: ['fork', 'road'], clear: 34,
    parts: [
      { item: 'cart', rel: 'front', d: [10, 14], n: [1, 1] },
      { item: 'wheel', rel: 'around', d: [16, 26], n: [1, 1] },
      { item: 'sack', rel: 'front', d: [18, 30], n: [1, 3] },
    ],
    fit: (c) => (c.where === 'road' ? 1 : c.where === 'town' ? (c.cause === 'famine' || c.cause === 'abandoned' ? 1.5 : 0.4) : 0),
  },
  {
    // 手向けの跡：墓石の前の枯れた花束と、燃え尽きた蝋燭。
    id: 'offering', rarity: 'common', anchors: ['grave'], clear: 18,
    parts: [
      { item: 'bouquet', rel: 'front', d: [2, 5], n: [1, 1] },
      { item: 'candles', rel: 'front', d: [3, 8], n: [1, 2] },
    ],
    fit: (c) => (c.where === 'grave' ? 1 : 0),
  },
  {
    // 疫病の穢れの元：移るのを恐れた生き残りが、布に包んだ死者を穢れの元の前へ運んで積んだ山と、にじむ黒い水。
    // 山は穢れの元の前に寄せ、外へ行くほどまばらに（そこから外へ薄くなる。運びきれずに置かれた亡骸）。
    id: 'plagueHeap', rarity: 'common', anchors: ['source'], clear: 40,
    parts: [
      { item: 'shrouded', rel: 'front', d: [2, 16], n: [4, 7] },
      { item: 'blackwater', rel: 'front', d: [36, 48], n: [1, 2], optional: true }, // 山の手前にじみ出る（溜まりの奥の縁が山の前の縁に届く所。亡骸にかかる所には置かない。world.ts）
      { item: 'shrouded', rel: 'around', d: [18, 40], n: [2, 3], optional: true },
      { item: 'shrouded', rel: 'front', d: [40, 80], n: [1, 2], optional: true },
    ],
    fit: (c) => (c.where === 'source' && c.cause === 'plague' ? 1 : 0),
  },
  {
    // 死者の群れの穢れの元：最後に人々が穢れの元に立て籠もり、戸口の前に家具を積んだが、外から破られた。
    // 内には立て籠もった者の骨が折り重なり、破られた囲いの外へ、逃げ出そうとした者の骨と折れた武器が散る。
    id: 'hordeBreach', rarity: 'common', anchors: ['source'], clear: 40,
    parts: [
      { item: 'boneheap', rel: 'front', d: [2, 6], n: [1, 1] },
      { item: 'breach', rel: 'front', d: [24, 30], n: [1, 1] },
      { item: 'bones', rel: 'front', d: [38, 70], n: [2, 4], optional: true },
      { item: 'spear', rel: 'front', d: [36, 60], n: [1, 2], optional: true },
      { item: 'helm', rel: 'around', d: [24, 50], n: [0, 1], optional: true },
    ],
    fit: (c) => (c.where === 'source' && c.cause === 'horde' ? 1 : 0),
  },
  {
    // 大火の穢れの元：逃げ込んだ人ごと焼けた所。灰はいまも燻り、焦げた骸が二人ずつ抱き合ったまま残る。
    // 焼け落ちた梁が倒れかかり、外へ、燃えながら逃げ出して倒れた骸が少し。
    id: 'fireAsh', rarity: 'common', anchors: ['source'], clear: 40,
    parts: [
      { item: 'ashbed', rel: 'front', d: [2, 8], n: [1, 1] },
      { item: 'charred', rel: 'front', d: [2, 16], n: [2, 3] },
      { item: 'charbeam', rel: 'around', d: [18, 30], n: [1, 1] },
      { item: 'charred', rel: 'front', d: [36, 64], n: [1, 2], optional: true },
    ],
    fit: (c) => (c.where === 'source' && c.cause === 'fire' ? 1 : 0),
  },
  {
    // 飢えの穢れの元：蓄えの尽きた冬、人々は空になった蔵のそばの穢れの元に集まり、そこで一人ずつ力尽きた。
    // 弔う者も残らず、骸には鴉が群がる（鴉は骸ごとに world.ts で足す）。食べ物を探しに出て倒れた骸と空けた麻袋が、外へ行くほどまばらに残る。
    // 町そのものは壊れずに中が空なのが飢えの姿なので、大火のように町全体の見た目は変えない。
    // 蔵は穢れの元の脇に寄せ（穢れの元の光の内に入れ、夜も見えるように）、建たなければ前の奥に建てる。
    id: 'famineStore', rarity: 'common', anchors: ['source'], clear: 40,
    parts: [
      { item: 'granary', rel: 'beside', d: [14, 26], n: [1, 1], optional: true, tries: GRANARY_TRIES },
      { item: 'granary', rel: 'front', d: [30, 46], n: [1, 1], optional: true, tries: GRANARY_TRIES }, // 脇に建たなかった時だけ（world.ts）。どちらにも建たなければ骸と鴉だけでも残す
      { item: 'starved', rel: 'front', d: [4, 40], n: [3, 5] },
      { item: 'emptysack', rel: 'around', d: [20, 50], n: [1, 3], optional: true },
      { item: 'starved', rel: 'around', d: [40, 75], n: [2, 3], optional: true },
      { item: 'starved', rel: 'around', d: [75, 110], n: [1, 2], optional: true },
    ],
    fit: (c) => (c.where === 'source' && c.cause === 'famine' ? 1 : 0),
  },
  {
    // 見捨てられた穢れの元：人々は町を捨てて散り、残った者は助けを呼んで鐘を鳴らし続けたが、誰も戻らなかった。
    // 穢れの元の脇に鐘の台が立ち、綱の端を握ったまま倒れた骸が足もとに残る（骸は world.ts で台に合わせて置く。目印の鐘の窓に鐘のない修道院の町にも立てる）。
    // まわりには、戸を内から閉ざした小さな家が、穢れの元から外へ行くほどまばらに残り、中で一人ずつ寝床のまま死んでいる（寝床の骸は描く側が家に合わせて描く）。
    id: 'forsakenBell', rarity: 'common', anchors: ['source'], clear: 40,
    parts: [
      { item: 'bellframe', rel: 'beside', d: [10, 20], n: [1, 1], optional: true },
      { item: 'bellframe', rel: 'front', d: [20, 34], n: [1, 1], optional: true }, // 脇に立たなかった時だけ（world.ts）
      { item: 'barredhut', rel: 'around', d: [34, 64], n: [1, 1], optional: true },
      { item: 'barredhut', rel: 'around', d: [64, 120], n: [0, 2], optional: true },
    ],
    fit: (c) => (c.where === 'source' && c.cause === 'abandoned' ? 1 : 0),
  },
  {
    // 戸口に出されたまま、運ばれずに残った布の亡骸（疫病で落ちた町。穢れの元から遠い、薄い跡）。
    id: 'shroudedDoor', rarity: 'common', anchors: ['door'], clear: 20,
    parts: [{ item: 'shrouded', rel: 'front', d: [3, 8], n: [1, 1] }],
    fit: (c) => (c.where === 'town' && c.cause === 'plague' ? 1.5 : 0),
  },
  {
    // 花の咲いた草むら：水辺と、浄めた祭壇のまわりにまれに。
    id: 'flowers', rarity: 'rare', anchors: ['water', 'source'], clear: 24,
    parts: [{ item: 'flowers', rel: 'around', d: [4, 20], n: [3, 6] }],
    fit: (c) => (c.where === 'water' || c.where === 'purified' ? 1 : 0),
  },
];

export interface SceneItem {
  thing: SceneThing;
  x: number;
  y: number;
  rot: number;
  scene: string;
  /** どの場所の場面か（なければ -1）。 */
  site: number;
  /** その場所を浄めた後だけ見える（浄めた祭壇のまわりの花）。 */
  purified?: boolean;
  /** 下の物に積んだ高さ（積み上げた亡骸の山）。 */
  z?: number;
  /** 集落の土に覆われて片付いた（空の蔵だけ。後で集落が落ちて土が荒れ地に変わっても、片付いたまま）。 */
  cleared?: boolean;
  /** 鴉がついばんでいる飢えた骸の、場面の物の番号（骸が運ばれると鴉もいなくなる）。 */
  on?: number;
}

export interface PlacedScene {
  id: string;
  x: number;
  y: number;
  clear: number;
  site: number;
}

/**
 * アンカーの群れに、場面を n 個まで置く。場面は重みつきのシャッフルバッグから、その場所に合う物（fit × よくある・たまに・まれ）を引く。
 * 一つのアンカーには一つの場面だけ。ok(x, y) が false の所には物を置かない。
 */
export function placeScenes(
  rng: Rng, bag: WeightedBag<Blueprint<SceneThing, SceneCtx>>, anchors: readonly Anchor[], ctx: SceneCtx, n: number,
  ok: (x: number, y: number, thing: SceneThing) => boolean, out: SceneItem[], placed: PlacedScene[], purified = false, begin?: () => void,
): number {
  let made = 0;
  // 手前（南）を向いたアンカーを先に使う（回していないカメラで、場面が家の陰に隠れないように）。
  const free = rng.shuffle(anchors.slice()).sort((a, b) => (Math.sin(b.dir) > -0.3 ? 1 : 0) - (Math.sin(a.dir) > -0.3 ? 1 : 0));
  for (let tries = 0; made < n && tries < n * 4 && free.length; tries++) {
    const bp = bag.draw(SCENES, (b) => (b.anchors.some((k) => free.some((a) => a.kind === k)) ? RARITY_W[b.rarity] * (b.fit?.(ctx) ?? 1) : 0));
    if (!bp) break;
    const ai = free.findIndex((a) => bp.anchors.includes(a.kind));
    if (ai < 0) continue;
    const a = free.splice(ai, 1)[0];
    // ほかの場面の空ける範囲には重ねない。
    if (placed.some((p) => hypot(p.x - a.x, p.y - a.y) < p.clear + bp.clear * 0.5)) continue;
    begin?.(); // 設計図を一つ試す前に（ok が試しの途中で記録する物を空にする）
    const items = placeBlueprint(bp as Blueprint<SceneThing, never>, a, rng, ok);
    if (!items?.length) continue; // 何も置けなかった設計図は置いたと数えない（どの部分も省ける設計図が、空のまま場所を取らないように）
    for (const it of items) out.push({ thing: it.item, x: it.x, y: it.y, rot: it.rot, scene: bp.id, site: a.site, ...(purified ? { purified: true } : {}) });
    placed.push({ id: bp.id, x: a.x, y: a.y, clear: bp.clear, site: a.site });
    made++;
  }
  return made;
}
