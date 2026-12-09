// 灯りのゆらぎ（設計書 §10「灯りのゆらぎ」）。灯りの種類ごとに揺れ方を変え、地面の灯りの輪・光る物の芯（にじみ）・面の陰影を同じ値で揺らす。
// 火：決まった周期ではなく不規則にゆらぎ、ときどき大きく沈む。風が強いほど大きく揺れる（冷たい風の中では松明があおられる）。
// 穢れた祭壇の光：ゆっくり脈打つ（刻印の光と地面の光が同じ鼓動で）。火のように細かく揺れない。
// 祈りの灯り・浄めた祭壇・色ガラス・家の灯り：揺れの強さ（LightSource.flicker）が小さく、ほとんど揺れない（手当ての間だけ強まって揺らぐ §40）。
import type { LightSource } from '../game/light';

function hash1(n: number): number {
  let h = Math.imul(n | 0, 374761393) ^ 0x5bd1e995;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** なめらかな 1 次元の値の揺れ 0..1。 */
function wobble(x: number): number {
  const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f);
  const a = hash1(i), b = hash1(i + 1);
  return a + (b - a) * s;
}

/** 灯りの場所から決まる 0..1（灯りごとに揺れをずらす）。動かない灯りは、灯りの一覧の並びが変わっても同じ揺れを続ける。 */
export function seedAt(x: number, y: number): number {
  return hash1(Math.imul(Math.round(x), 73856093) ^ Math.imul(Math.round(y), 19349663));
}

/**
 * 火のゆらぎ（1 からのずれ）。速い揺れと細かい揺れを重ね、ときどき沈む（炎が風に伏せる）。
 * wind は風の強さ（凪 0.1 ほど・ふだん 0.5 ほど・嵐 1.4・冷たい風でさらに強い）。強いほど揺れも沈みも大きい。
 */
export function flame(t: number, seed: number, wind: number): number {
  const o = seed * 977;
  const fast = wobble(t * 9 + o) - 0.5, fine = wobble(t * 23 + o * 1.7) - 0.5;
  // 沈み：ゆっくりした揺れが上の方にある間だけ、炎が伏せる。
  const g = wobble(t * 1.1 + o * 0.3), dip = g > 0.72 ? (g - 0.72) / 0.28 : 0;
  const amp = 0.55 + 0.45 * Math.min(2, wind);
  return (fast * 0.13 + fine * 0.06) * amp - dip * dip * 0.14 * amp;
}

/** 穢れた祭壇のゆっくりした鼓動 0..1（およそ 3.7 秒で一巡り。少しだけ不揃い）。 */
export function breath(t: number, seed: number): number {
  const ph = t * 1.7 + seed * 6.283 + 0.6 * (wobble(t * 0.25 + seed * 31) - 0.5);
  return 0.5 + 0.5 * Math.sin(ph);
}

/**
 * 灯りの、このフレームの強さの倍率（1 のまわり）。地面の灯りの輪の大きさと明るさ、光る物の芯に掛ける。
 * 動く灯り（人の持つ松明）は場所が毎フレーム変わるので、場所でなく key（一覧の中の決まった番号など）でずらす。
 * wind は火にだけ効く（祈りの灯り・家の灯りは屋内やガラスの向こうなので、風に揺れない）。
 */
export function waver(l: LightSource, t: number, wind: number, key: number): number {
  if (l.pulse) return 0.86 + 0.28 * breath(t, seedAt(l.x, l.y));
  const seed = l.person ? hash1(key * 7919 + 13) : seedAt(l.x, l.y);
  return 1 + flame(t, seed, l.fire ? wind : 0.4) * l.flicker;
}
