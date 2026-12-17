// 灯りに寄る蛾（設計書 §10「灯りに寄る蛾」）。夕暮れから夜、据え置きの火（篝火・松明台・炉）と人の住む家の灯りのまわりをひらひら舞う。
// 蛾はシーンの画像に描くので、火に照らされた所だけ淡く浮かび、灯りから離れると闇に溶ける。
// 数は灯りごとに、季節（夏に多く冬はいない）・天気（雨・嵐・雪の夜は出ない）・土地（沼と森に多く、灰の荒野にはいない）で決まる（§15）。
// 灯りのそばに亡者が来ると消える（虫の声が途切れる決まり §19 と同じ合図）。動きは灯りと番号と時刻だけで決め、保持する状態は持たない。
import type { LightSource } from '../game/light';
import type { Weather } from '../game/types';

/** 季節（春・夏・秋・冬）ごとの、一つの火に寄る蛾の数の目安。 */
const SEASON = [2, 4, 2, 0];
/** 天気ごとの倍率。雨・嵐・雪の夜は飛ばず、霧の夜は少ない。 */
const WEATHER: Record<Weather, number> = { clear: 1, cloudy: 1, fog: 0.5, rain: 0, storm: 0, snow: 0 };
/** 一つの灯りに寄る数の上限。 */
const MAX = 7;

export interface MothSky {
  season: number;
  weather: Weather;
  /** 闇の濃さ 0..1（夕暮れから増え始める）。 */
  dk: number;
  /** 灯りのまわりの脅威 0..1（亡者が近いと消える）。 */
  threat: number;
}

/** 灯りの位置から決まる 0..1（灯りごとに数と舞い方を変える）。 */
function hashAt(x: number, y: number, i: number): number {
  let h = (Math.imul(Math.round(x), 374761393) + Math.imul(Math.round(y), 668265263) + Math.imul(i, -2048144777)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** 一つの灯りに寄る蛾の多さの倍率（季節・天気・闇の濃さと、その灯りのまわりの亡者から）。0 なら一匹も出ない。 */
export function mothSky(s: MothSky): number {
  const night = Math.min(1, Math.max(0, (s.dk - 0.2) / 0.3));
  const calm = 1 - Math.min(1, Math.max(0, (s.threat - 0.3) / 0.3));
  return SEASON[s.season] * WEATHER[s.weather] * night * calm;
}

/** 蛾が寄る灯りか。据え置きの火と、人の住む家の灯り（人の持つ松明・祈りの灯り・色ガラス・穢れの光には寄らない）。 */
export function mothLight(l: LightSource): boolean {
  return !l.person && (!!l.fire || !!l.home);
}

/** この灯りに寄る蛾の数。biome は灯りのある土地の倍率（沼・森は多く、灰の荒野は 0）。家の灯りは火より少ない。 */
export function mothCount(l: LightSource, sky: number, biome: number): number {
  if (sky <= 0 || !mothLight(l)) return 0;
  const k = sky * biome * (l.home ? 0.5 : 1) * (0.4 + 1.2 * hashAt(l.x, l.y, 99));
  return Math.min(MAX, Math.floor(k + 0.5));
}

/**
 * i 番目の蛾の、いまの位置（ワールド座標と高さ）と羽の開き（0 で閉じ、1 で開く）。
 * 火のまわりをいびつに回り、ときどき火へ飛び込みかけては離れる。
 */
export function mothAt(l: LightSource, i: number, t: number): { x: number; y: number; z: number; wing: number } {
  const h = !!l.home;
  const cx = l.x, cy = l.y, cz = l.z + (h ? 0 : 6);
  const a0 = hashAt(cx, cy, i) * 6.283, sp = 1.4 + hashAt(cx, cy, i + 20) * 1.8, dir = hashAt(cx, cy, i + 40) < 0.5 ? -1 : 1;
  const a = a0 + dir * sp * t + 0.9 * Math.sin(t * 2.3 + a0 * 3);
  // 輪の大きさは、ゆっくり縮んでは広がる（火へ寄っては離れる）。
  const r = (h ? 5 : 8) * (0.6 + 0.4 * Math.sin(t * 0.7 + a0 * 5)) + 2.5 * Math.sin(t * 5.1 + a0);
  const z = cz + 3 * Math.sin(t * 1.9 + a0 * 2) + 1.5 * Math.sin(t * 7.3 + a0);
  const wing = Math.sin(t * 38 + a0 * 7) > 0 ? 1 : 0;
  return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * 0.8, z, wing };
}
