// 段階の強さの曲線。敵・武器・素材のすべてがここから決まる。
// 装備の数値は保ち、身につけた合計にだけ上限を掛ける。袋で試す時も同じ境目を使う。
export const LIMITS = { resist: 60, leech: 5, cost: 50, cdr: 50, move: 45, speed: 60, dodge: 3 } as const;
export const LIMITED = Object.keys(LIMITS) as (keyof typeof LIMITS)[];

/** 手に入る技・装備・能力が噛み合い始める段階 4〜12 で、敵も一段手強くする（0〜1）。始めの場所は易しいまま残す。 */
const grown = (l: number): number => Math.min(1, Math.max(0, (l - 4) / 8));
/** 武器の強さ。敵の体力との差は、能力・効果・技の組み合わせで埋める。終盤でも一撃が3桁に収まるよう、真っすぐにだけ伸ばす。 */
export const weaponPower = (l: number): number => 10 * (1 + 0.075 * (l - 1));
/** 桁の膨らむ曲線と、武器の強さとの比。倒すまでの手数の曲線はこの比で決まり、画面に出る数だけを小さく保つ。 */
const swell = (l: number): number => ((1 + 0.1 * (l - 1)) * 1.03 ** (l - 1)) / (1 + 0.075 * (l - 1));
/** 敵の体力の倍率。 */
const earlyHp = (l: number): number => (1.35 * (1 + 0.4 * grown(l)) * (1 + 0.15 * (l - 1)) * 1.066 ** (l - 1)) / swell(l);
/** 吸い取る体力の倍率。主人公の体力は一撃の大きさより速く伸びるので、その分を足す。 */
export const drainK = (l: number): number => swell(Math.min(l, LATE));
/** 主の体力の倍率。二つ目・三つ目の形を見せ切る長さ（一戦 1〜2 分）にする。 */
export const BOSS_HP = 3.4;
/** 敵の傷の倍率。主人公の体力と守りの伸びに合わせる。 */
const earlyDmg = (l: number): number => 2.05 * (1 + 0.25 * grown(l)) * (1 + 0.105 * (l - 1)) * 1.018 ** (l - 1);
// このあたりで能力点を使い切る。一撃の威力と敵の体力の伸びを揃え、
// 同じ敵に必要な手数を、レベルと夜の深さの両方で増やさない。
const ENDURANCE = 30;
// こちらの受ける傷と吸収は、聖都での防具と薬の伸びに合わせる。
const LATE = 32;
/** 装備を外した体力。 */
export const heroHp = (l: number): number => 100 + 13 * (l - 1);
const endurance = earlyHp(ENDURANCE) / weaponPower(ENDURANCE), lateDmg = earlyDmg(LATE);
export const foeHp = (l: number): number => l <= ENDURANCE ? earlyHp(l) : endurance * weaponPower(l);
export const foeDmg = (l: number): number => l <= LATE ? earlyDmg(l)
  : lateDmg * heroHp(l) / heroHp(LATE);
export const armorPower = (l: number): number => 6 * (1 + 0.16 * (l - 1));
/** 次の段階までの経験。 */
export const xpNeed = (l: number): number => Math.round(108 * l ** 1.58 + 50 * l);
export const foeXp = (l: number, rank: number): number => (6 + l * 2.2) * [1, 3.2, 8, 45][rank];
export const LEVEL_CAP = 50;
/** 守りが傷を減らす割合。 */
export const armorCut = (armor: number, l: number): number => armor / (armor + 90 + 34 * l);
/** 難しさ（設定でいつでも変えられる）と、クリア後の夜の深さ。 */
export const HARDNESS = [
  { name: '静かな夜', desc: '受けるダメージが小さい。物語と探索を主に遊ぶ人へ。', hp: 0.8, dmg: 0.6, luck: 0 },
  { name: '長い夜', desc: '本来の難しさ。', hp: 1, dmg: 1, luck: 0 },
  { name: '月のない夜', desc: '敵が硬く、受けるダメージが大きい。良い物が少し出やすい。', hp: 1.3, dmg: 1.4, luck: 0.25 },
] as const;
// 深い夜はどの土地も主人公の段階まで追いつく。段階を二重に上げず、夜ごとの上乗せも頭打ちにする。
export const DEPTH = { hp: 0.18, dmg: 0.18, luck: 0.4 } as const;
export const depthFactor = (depth: number): number => depth / (depth + 1.5);
