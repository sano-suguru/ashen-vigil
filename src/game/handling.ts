// 武器そのものの握りと間合い。技の選択や細工の抽選で入れ替わることはない。
// 技を選ぶ前から、立ち位置と、何打目まで振って退くかを選べるようにする。
import type { Act, Family, Hero, Item } from './types';
import { WEAPONS, type Swing } from './weapons';

// 武器の姿、防御の向き、次の一撃を同じ間隔で刻む。時刻は攻撃速度を掛けた動作中の秒数。
// 盾を突き出し、一度引いてから剣を返す。攻撃速度が上がっても同じ二拍。
export const RIM_TIME = 0.054, BLADE_TIME = 0.156;
export function retortStep(a: Act): number {
  if (!a.retort || a.fired) return -1;
  const t = a.t + 1e-6;
  return t < RIM_TIME ? 0 : t < 0.091 ? 1 : t < 0.124 ? 2 : 3;
}

export const HEW_TIME = 0.16, BUTT_TIME = 0.078;

export function leverStep(a: Act): number {
  const age = a.t - a.hitAt + 1e-6;
  return age < 0.022 ? -1 : age < 0.048 ? 0 : age < BUTT_TIME ? 1 : age < 0.113 ? 2
    : age < 0.148 ? 3 : age < 0.202 ? 4 : 5;
}

/** 剣を振り抜く二打目だけ盾を背に送る。もとから盾を押し出す型は剣が後ろに回る。 */
export function shears(pose: string): string {
  return pose === 'press' ? 'rearEdge' : pose === 'inside' ? 'rearHigh' : 'rearGuard';
}

/** 盾を脇に引いてから背へ送る。右手の刃を返す型では盾は前を向いたまま。 */
export const guardTurn = (step: number) => step === 2 || step === 3 ? Math.PI : step === 1 || step === 4 ? -0.87 : 0;

export const WHIRL_STEP = 0.15, FLURRY_STEP = 0.065;

/** 通常攻撃で踏み込んでから振り切るまでの区切り。大回転では区切りごとに体も向き直る。 */
export function strokeStep(a: Act): number {
  const after = a.t - a.hitAt;
  return !a.fired ? (a.t < a.hitAt * 0.54 ? 0 : 1) : after < 0.06 ? 2 : after < 0.119 ? 3 : after < 0.204 ? 4 : 5;
}

/** 通常攻撃で振り終えた回数。振りかぶりではまだ狙いを変えたり、回避で取り消したりできる。 */
export function swingMarks(h: Hero): number {
  const a = h.act;
  if (a?.kind === 'attack' && !a.fired) return a.step;
  return h.comboT > 0 ? h.combo : 0;
}

/** 切り倒しの二歩目。刃が真後ろへ回る三枚目と命中をそろえる。 */
export function fellStep(a: Act): number {
  const age = a.t - a.hitAt + 1e-6;
  return age < 0.056 ? -1 : age < 0.107 ? 0 : age < HEW_TIME ? 1 : age < 0.205 ? 2 : age < 0.26 ? 3 : age < 0.31 ? 4 : 5;
}

/** 光を見ているかは戦装束の向きで決める。背後に盾を送る瞬間だけ盾と体の向きが分かれる。 */
export function heroFacing(h: Hero): number {
  const a=h.act;
  if (!a) return h.heading;
  if (a.kind==='stagger') return a.dir+Math.PI;
  if (a.felling) {
    const f = fellStep(a);
    if (f >= 0) return a.dir + (a.step === 1 ? 1 : -1) * [0.38, 1.43, 2.84, 3.95, 5.35, 6.15][f];
  }
  if (a.pose==='spin' && a.fired) return a.dir+Math.min(Math.max(3,a.step+1),Math.max(0,a.t-a.hitAt)/WHIRL_STEP)*2*Math.PI;
  if (a.pose==='flurry' && a.fired) return h.aim;
  if (a.pose==='wheel') return a.dir-[-0.36,-0.16,0,1.36,3.05,4.86][strokeStep(a)];
  return a.dir;
}

type Stroke = Partial<Swing>;
export interface Handling {
  hint: string;
  swings: readonly Swing[];
}
function hand(family: Family, hint: string, one?: Stroke, two?: Stroke, three?: Stroke): Handling {
  const cuts = [one, two, three];
  return { hint, swings: WEAPONS[family].swings.map((s, i) => cuts[i] ? { ...s, ...cuts[i] } : s) };
}

export const HANDS: Record<Family, readonly Handling[]> = {
  sword: [
    hand('sword', '素早く二度斬り、三打目で踏み込んで薙ぐ。'),
    hand('sword', '二打目は左脇、三打目は右脇まで払う。', undefined,
      { pose: 'inside', bias: -0.72, w: 2.94, reach: 41, push: 70, mult: 1 },
      { pose: 'outside', bias: 0.76, w: 3.22, reach: 47, lunge: 90, mult: 1.66 }),
    hand('sword', '三打目は盾の脇から長く突く。縦の列に強い。', undefined, { lunge: 65 },
      { pose: 'fence', shape: 'line', reach: 76, w: 8, lunge: 210, push: 106, mult: 1.84 }),
    hand('sword', '二打目で盾を押し当て、追いすがって斬り下ろす。', undefined,
      { pose: 'press', w: 2.55, reach: 34, push: 216, mult: 0.86, poise: 23, stop: 3 },
      { pose: 'splitter', shape: 'line', reach: 58, w: 15, lunge: 248, wind: 0.16, mult: 2, poise: 33 }),
  ],
  great: [
    hand('great', '左右に薙ぎ、踏み込んで斧を叩きつける。'),
    hand('great', '三打目に両手で刃を一周させ、背後まで斬る。', undefined, { lunge: 55 },
      { pose: 'wheel', w: 0, reach: 58, push: 164, mult: 2.82, lunge: 0, poise: 44 }),
    hand('great', '初撃は長い穂先で突き、二打目は斧で大きく払う。',
      { pose: 'pike', shape: 'line', w: 10, reach: 83, lunge: 76, push: 65, mult: 2.06 },
      { pose: 'beard', w: 3.25, reach: 57, lunge: 94, mult: 1.85 }, { w: 43, reach: 34 }),
    hand('great', '三打目は正面に振り下ろし、返す刃で背後も割る。', undefined,
      { pose: 'beard', w: 2.42, reach: 51, lunge: 72 },
      { pose: 'bit', shape: 'arc', w: 1.83, reach: 58, lunge: 112, mult: 3.17 }),
  ],
  spear: [
    hand('spear', 'まっすぐ二度突き、最後は深く踏み込む。'),
    hand('spear', '二突き目に後ろへ歩くと、突いたまま身を引く。', undefined,
      { pose: 'withdraw', reach: 77, lunge: 0, push: 36 }, { lunge: 166, reach: 90 }),
    hand('spear', '二打目だけ横に刃を寝かせ、近くの敵を払う。', undefined,
      { pose: 'part', shape: 'arc', reach: 52, w: 2.99, mult: 0.98, push: 93, poise: 16 }),
    hand('spear', '二打目の爪で左右の敵を正面に寄せてから貫く。', undefined,
      { pose: 'prongs', reach: 59, w: 29, lunge: 32, mult: 0.84, push: 0 },
      { reach: 80, w: 13, lunge: 211 }),
  ],
  mace: [
    hand('mace', '柄を短く握り、三打目を足元近くに叩き込む。'),
    hand('mace', '三打目は一体に嘴を打ち込む。盾を上げていても通る。', undefined,
      { lunge: 56 }, { pose: 'pick', shape: 'line', reach: 55, w: 10, mult: 3.08, poise: 89, push: 40 }),
    hand('mace', '三打目で鉄球を前に落とす。落ちた所から四方に弾く。', undefined,
      { pose: 'lower', w: 2.87, mult: 1.24, lunge: 59 }, { pose: 'starfall', reach: 36, w: 39, push: 280, lunge: 76 }),
    hand('mace', '三打目は下からすくい、前の列をまとめて押し出す。', undefined,
      { pose: 'lower', w: 2.13, reach: 44 }, { pose: 'lift', shape: 'arc', reach: 58, w: 1.98, push: 302, poise: 64 }),
  ],
  bow: [
    hand('bow', '三射目で二本に射分け、斜めに開く。'),
    hand('bow', '三射目は盾を抜く一矢。遠くまで届く。', undefined, undefined,
      { pose: 'longdraw', n: 1, w: 0, reach: 566, mult: 2.89, wind: 0.16, poise: 29, push: 144 }),
    hand('bow', '三射目の二本は狙った位置で交差する。', undefined, undefined,
      { pose: 'cant', w: 0.09, mult: 1.48 }),
    hand('bow', '三射目は今の向きと、二射目に狙った向きへ一本ずつ。', undefined,
      { pose: 'drawback' }, { pose: 'parting', mult: 1.51 }),
  ],
  rite: [
    hand('rite', '灯を二つ放ち、三打目は自分を中心に敵を退ける。'),
    hand('rite', '三打目は杖をかざし、狙った地点で灯を弾けさせる。', undefined, undefined,
      { pose: 'beacon', reach: 43, w: 188, push: 66, mult: 1.35 }),
    hand('rite', '三打目で香炉を横に振り、遠い敵を手前に引く。', undefined, undefined,
      { pose: 'cense', shape: 'arc', reach: 91, w: 2.76, push: -140, mult: 1.41 }),
    hand('rite', '三打目は杖で地を叩き、一直線に光を走らせる。', undefined, undefined,
      { pose: 'crook', shape: 'line', reach: 172, w: 15, push: 147, mult: 1.56 }),
  ],
};

export function handling(fam: Family, weapon?: Item): Handling {
  return HANDS[fam][weapon?.unique ? 0 : weapon?.make ?? 0] ?? HANDS[fam][0];
}
