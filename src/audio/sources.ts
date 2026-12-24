// 世界の中の、音の出どころを選ぶ（音の側。ゲームの状態を読むだけで、乱数は Math.random でよい。AGENTS.md）。
/** 音の出どころになる敵の、要る所だけ。 */
export interface Undead { id: number; kind: string; x: number; y: number; heading: number; moving: boolean; deadT: number; lurk?: boolean }

/** 夜のうめき声の出どころ：左右（-1..1）と、主人公からの遠さ。 */
export interface GroanSource {
  pan: number;
  d: number;
}

/** うめく亡者（屍者とその変わり種・膨れ屍・吊られ屍・屍騎士）。骸骨・死霊・獣・鴉・荷車などはうめかない。 */
const GROANERS = new Set<string>(['zombie', 'bloated', 'hanged', 'deadknight']);
/** これより遠い亡者の声は届かない。 */
export const GROAN_FAR = 1400;
/** 灯りの縁からこれだけ外にいる亡者を「闇の中」とみなす。 */
const DARK_MARGIN = 30;
/** 選ぶ候補は近い順にこの数まで。 */
const MAX_SOURCES = 12;

/**
 * 夜のうめき声を鳴らせる亡者（灯りの外の闇にいて、うめく種類）の、左右と遠さ。近い順。
 * 本物の亡者から鳴らす（左から聞こえて右から来る、とならないように）。いなければ鳴らさず、静かな夜は本当に静かにする。
 * panOf は世界の位置を画面の左右（-1..1）に直す（main.ts の効果音と同じ向き）。
 */
export function groanSources(undead: readonly Undead[], x: number, y: number, light: number, panOf: (x: number, y: number) => number): GroanSource[] {
  const out: GroanSource[] = [];
  for (const u of undead) {
    // 潜む者は黙っている（待ち伏せを声で明かさない）。
    if (u.deadT > 0 || u.lurk || !GROANERS.has(u.kind)) continue;
    const d = Math.hypot(u.x - x, u.y - y);
    if (d <= light + DARK_MARGIN || d > GROAN_FAR) continue;
    out.push({ pan: panOf(u.x, u.y), d });
  }
  out.sort((a, b) => a.d - b.d);
  return out.length > MAX_SOURCES ? out.slice(0, MAX_SOURCES) : out;
}

/** 声を出す一体を選ぶ。近いほど選ばれやすい（遠さに反比例）。候補がなければ null（その時はうめき声を鳴らさない）。 */
export function pickGroan(list: readonly GroanSource[], rnd: () => number = Math.random): GroanSource | null {
  if (!list.length) return null;
  let sum = 0;
  for (const s of list) sum += 1 / s.d;
  let r = rnd() * sum;
  for (const s of list) { r -= 1 / s.d; if (r <= 0) return s; }
  return list[list.length - 1];
}

/** 近づいてくる亡者の足音の種類。 */
export type StepSound = 'shuffle' | 'bone_step' | 'armor_step';

/** 近づいてくる亡者の一体：足音の種類・拍子（秒）・音量と、左右・遠さ。 */
export interface Approacher {
  id: number;
  sound: StepSound;
  every: number;
  volume: number;
  pan: number;
  d: number;
}

/**
 * 足音を立てる亡者と、その足音。屍者は足を引きずり、膨れ屍はもっと遅く重く、
 * 骸骨は骨が鳴り、屍騎士は鎧が鳴る。死霊は浮いているので音がない。獣・鴉・荷車などは今の音のまま。
 */
const STEPPERS: Partial<Record<string, { sound: StepSound; every: number; volume: number }>> = {
  zombie: { sound: 'shuffle', every: 1.1, volume: 0.28 },
  bloated: { sound: 'shuffle', every: 1.5, volume: 0.34 },
  skeleton: { sound: 'bone_step', every: 0.5, volume: 0.35 },
  banner: { sound: 'bone_step', every: 0.55, volume: 0.35 },
  deadknight: { sound: 'armor_step', every: 0.55, volume: 0.55 },
};
/** 足音を鳴らす遠さ。これより近いと攻撃の音に任せ、遠いと鳴らさない。 */
export const STEP_NEAR = 60, STEP_FAR = 350;
/** 足音を鳴らすのは、近い順にこの数まで（襲撃で何十体も歩く夜に、足音の塊にしない）。 */
export const MAX_STEPPERS = 2;

/** 主人公の方へ歩いてくる亡者のうち、近い MAX_STEPPERS 体の足音（灯りの外から黙って来て殴られないように。昼の番人も）。 */
export function approachers(undead: readonly Undead[], x: number, y: number, panOf: (x: number, y: number) => number): Approacher[] {
  const out: Approacher[] = [];
  for (const u of undead) {
    const st = STEPPERS[u.kind];
    if (!st || !u.moving || u.deadT > 0 || u.lurk) continue;
    const d = Math.hypot(u.x - x, u.y - y);
    if (d < STEP_NEAR || d > STEP_FAR) continue;
    // こちらへ向かって歩いている（向きと、主人公への向きの差が 60 度より小さい）。
    if (Math.cos(u.heading - Math.atan2(y - u.y, x - u.x)) < 0.5) continue;
    out.push({ id: u.id, sound: st.sound, every: st.every, volume: st.volume, pan: panOf(u.x, u.y), d });
  }
  out.sort((a, b) => a.d - b.d);
  return out.length > MAX_STEPPERS ? out.slice(0, MAX_STEPPERS) : out;
}

/** 近くの水の音：大きさ 0..1、速さ 0..1（早瀬ほど高く荒い音）、左右 -1..1。 */
export interface WaterSound {
  loud: number;
  rush: number;
  pan: number;
}

/** これより遠い水の音は届かない。 */
export const WATER_FAR = 300;
/** 水を探す向きの数と、外へたどる一歩。 */
const WATER_DIRS = 16, WATER_STEP = 12;
/** 湖と淀みの音の強さ（早瀬を 1 として）。止まった水はほとんど鳴らない。 */
const STILL = 0.15;
/** 大きさの倍率（太い早瀬の岸で 1 に届くくらい）。 */
const WATER_K = 2.6;

/** 水の音を読むのに要る、世界の一部。 */
interface WaterWorld {
  riverMode: string;
  rivers: readonly { pts: readonly { w: number }[] }[];
  water: { edge: ArrayLike<number>; near: ArrayLike<number> };
  cellOf(x: number, y: number): number;
  iceDepth(k: number): number;
}

/**
 * 主人公のまわりの水の音。向きごとに外へたどって最初に当たった水を、近いほど・流れが速いほど・川が太いほど大きく数える
 * （水が見込む広さと近さで決まる：岸に立てば半分の向きが水になる）。早瀬は大きく、淀みと湖は静か、凍った水は鳴らない（冬の初めの岸の氷は越えて、その先の流れを聞く）。増水の間は大きく荒い。
 * panOf は世界の位置を画面の左右（-1..1）に直す。speedOf は川の点の流れの速さ（0..1。白波の描画と同じ値：render/shore の riverLooks）。音を見た目の早瀬にそろえる。
 */
export function waterSound(w: WaterWorld, x: number, y: number, panOf: (x: number, y: number) => number, speedOf: (river: number, i: number) => number): WaterSound {
  if (w.riverMode === 'frozen') return { loud: 0, rush: 0, pan: 0 };
  const flood = w.riverMode === 'flood', icing = w.riverMode === 'icing';
  const edge = w.water.edge, near = w.water.near;
  let sum = 0, rush = 0, px = 0, py = 0;
  for (let a = 0; a < WATER_DIRS; a++) {
    const dx = Math.cos((a / WATER_DIRS) * Math.PI * 2), dy = Math.sin((a / WATER_DIRS) * Math.PI * 2);
    for (let r = 0; r <= WATER_FAR; r += WATER_STEP) {
      const sx = x + dx * r, sy = y + dy * r, k = w.cellOf(sx, sy);
      if (!(edge[k] < 0) || (icing && -edge[k] < w.iceDepth(k))) continue;
      const nr = near[k];
      // 川の点なら、その点の速さと太さ。湖と、川の点の分からない沖は止まった水。
      const ri = nr >> 16, i = nr & 0xffff;
      const p = nr >= 0 && nr !== 0x7fffffff ? w.rivers[ri]?.pts[i] : undefined;
      const v = p ? Math.min(1, speedOf(ri, i) * (flood ? 1.4 : 1)) : 0;
      const fall = (1 - r / (WATER_FAR + WATER_STEP)) ** 2;
      const s = fall * (STILL + (1 - STILL) * v) * (p ? Math.min(1, 0.45 + p.w / 30) : 1);
      sum += s; rush += s * v; px += s * dx * Math.max(r, 1); py += s * dy * Math.max(r, 1);
      break;
    }
  }
  if (sum <= 0) return { loud: 0, rush: 0, pan: 0 };
  const loud = Math.min(1, (sum / WATER_DIRS) * WATER_K * (flood ? 1.3 : 1));
  return { loud, rush: rush / sum, pan: panOf(x + px / sum, y + py / sum) };
}
