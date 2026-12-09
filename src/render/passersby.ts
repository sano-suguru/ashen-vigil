// 早送りの景色の、淡い人影（設計書 §33 の 31・32）。早送りの間は集落を数字で進めていて人は動かないので、
// 本当の住民の代わりに、人の数に見合った人影を家と仕事場の間に行き交わせ、人が増え減りするのを見せる。
// 人影は誰とは分からない（いまの人を過去の景色に立たせない）。行き先は暮らしに沿って選ぶ（§15）：畑（冬は少ない）・井戸・聖堂・鍛冶場・倉、時々よその家。
import type { Building, BuildingType, Settlement } from '../game/types';

export interface Passer {
  x: number;
  y: number;
  /** 歩く向き（ラジアン、世界の向き）。 */
  heading: number;
  /** 0..1（家や仕事場の戸口に近いほど薄れる）。 */
  alpha: number;
  /** 見た目を借りる住民の番号（その集落の住民から、決まった順に）。 */
  look: number;
  /** 歩きのフレーム。 */
  frame: number;
}

/** 人影の数（住民の何割か）と、上限。 */
const SHARE = 1, MAX = 30;
/** 歩く速さ（世界の長さ／秒。早送りの景色なので、本当の歩みより速い）。 */
const SPEED = 48;

/** 行き先の重み（季節で変わる物は関数で）。 */
const DEST: Partial<Record<BuildingType, (season: number) => number>> = {
  farm: (season) => (season === 3 ? 0.4 : 3),
  well: () => 2,
  chapel: () => 1.5,
  smithy: () => 1,
  storehouse: () => 1,
  noticeboard: () => 0.5,
  graveplot: () => 0.3,
  house: () => 0.8,
};

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * 集落 s の、いまのフレームの人影。bs は景色に描く建物（これまでの早送りでは、その年に建っていた物）。
 * 人の数は住民の数（これまでの早送りでは、その年の家の数で抑える）。夜は家に帰って少なくなる。
 */
export function passersby(s: Settlement, bs: Building[], people: number, time: number, dk: number, season: number): Passer[] {
  const houses = bs.filter((b) => b.type === 'house' && b.progress >= 1 && !b.broken);
  if (!houses.length || people <= 0) return [];
  const dests: { b: Building; w: number }[] = [];
  for (const b of bs) {
    const f = DEST[b.type];
    if (!f || b.progress < 1 || b.broken) continue;
    const w = f(season);
    if (w > 0) dests.push({ b, w });
  }
  if (!dests.length) return [];
  const pop = Math.min(people, houses.length * 3);
  const n = Math.min(MAX, Math.round(pop * SHARE));
  // 夜は外にいる人が減る（同じ人影が、夜の間は家にいる）。暗さに沿ってなだらかに減らし、一度に消えないようにする。
  const out_ = Math.max(0.25, 1 - dk * 0.75);
  const out: Passer[] = [];
  for (let i = 0; i < n; i++) {
    const seed = s.id * 1009 + i * 17;
    const h1 = hash(seed + 1);
    if (h1 > out_) continue;
    // 家に入る境目の人影は、消える前に薄れる。
    const fade = Math.min(1, (out_ - h1) / 0.05);
    // 家と行き先は、建物ごとのハッシュ値で選ぶ（いちばん小さい値の建物）。建物が増え減りしても、ほかの人影の家と行き先は変わらない。
    let home = houses[0], hb = Infinity;
    for (const b of houses) { const v = hash(seed * 31 + b.id * 7 + 2); if (v < hb) { hb = v; home = b; } }
    let dest = dests[0].b, db = Infinity;
    for (const d of dests) { const v = -Math.log(hash(seed * 37 + d.b.id * 11 + 3) + 1e-9) / d.w; if (v < db) { db = v; dest = d.b; } }
    if (dest === home) continue;
    const ax = home.doorX, ay = home.doorY, bx = dest.doorX, by = dest.doorY;
    const len = Math.hypot(bx - ax, by - ay);
    if (len < 12) continue;
    // 行って、しばらく仕事場にいて、帰って、しばらく家にいる。
    const walk = len / SPEED, stay = 0.8 + hash(seed + 4) * 1.6;
    const period = walk * 2 + stay * 2;
    const p = ((time / period + hash(seed + 5)) % 1) * period;
    let u: number, back = false;
    if (p < walk) u = p / walk;
    else if (p < walk + stay) continue;
    else if (p < walk * 2 + stay) { u = (p - walk - stay) / walk; back = true; }
    else continue;
    const k = back ? 1 - u : u;
    // まっすぐ歩かず、少し膨らむ。
    const sway = Math.sin(k * Math.PI) * (hash(seed + 6) - 0.5) * len * 0.25;
    const nx = -(by - ay) / len, ny = (bx - ax) / len;
    const x = ax + (bx - ax) * k + nx * sway, y = ay + (by - ay) * k + ny * sway;
    const heading = Math.atan2(by - ay, bx - ax) + (back ? Math.PI : 0);
    const edge = Math.min(1, u / 0.12, (1 - u) / 0.12);
    out.push({ x, y, heading, alpha: edge * fade, look: i, frame: Math.floor(time * 7 + hash(seed + 7) * 4) % 4 });
  }
  return out;
}
