// 崖を地面のテクスチャに描き込む。崖の高い側は、描く時に地面ごと持ち上げる（world/cliffs.ts の lift、groundgl.ts）。
// 持ち上げると、等高線をはさむ細い帯（幅 CLIFF_WALL）が引き伸ばされて切り立った壁になる。壁の岩の模様は持ち上げて描く時に
// 塗る（groundgl.ts）。ここでは、台の端を白っぽい縁に、帯を岩の色に寄せ（持ち上げずに描く時の壁）、低い側の足元を薄く暗くする。
// 段差の形は world の CliffMap（地形の等高線から測る。塞ぐマスと同じ測り方）から取る。
// 日の影は地面の色に焼かない：濃さは時刻・天気・雲で変わるので、影の形（cliffShade）だけをチャンクごとのテクスチャに焼き、
// ほかの物の影と同じレイヤーに、同じ濃さで重ねる（renderer.ts の drawSunShadows）。太陽は世界に決まった向きなので、形は変わらない。
import type { Prop } from '../world/zone';
import type { CliffMap } from '../world/cliffs';
import { hash2 as hash2__, valueNoise as valueNoise__ } from '../core/rng';
import { CLIFF_ALONG, CLIFF_APRON as CLIFF_APRON__, CLIFF_JUT as CLIFF_JUT__, CLIFF_SHADE_REACH, CLIFF_RISE_HI as CLIFF_RISE_HI__, CLIFF_WALL } from '../world/cliffs';
import { SUN_DIR, SUN_ELEV, SUN_TUNE } from './sun';
// 地面のドットごとの重いループで使うので、import した値をローカル変数にコピーする（AGENTS.md「テストを書く時」）。
const hash2 = hash2__, valueNoise = valueNoise__, CLIFF_APRON = CLIFF_APRON__, CLIFF_JUT = CLIFF_JUT__, CLIFF_RISE_HI = CLIFF_RISE_HI__;

/** 壁の上の端と下の端（等高線から低い側への距離）。 */
const TOP = -CLIFF_WALL / 2, BOT = CLIFF_WALL / 2;
/** 崖の岩の色（壁）と、縁の白っぽい岩の色。高地の土の色より冷たい灰色にして、土の色の道と分ける。 */
const ROCK = [150, 148, 140], RIM = [206, 203, 192];
/** 地下の壁の材（zone.ts の WALL_*）ごとの、岩の代わりの色と縁の色。壁から落ちた欠片も同じ材にする。 */
const CUTS: readonly (readonly [readonly number[], readonly number[]])[] = [[ROCK, RIM], [[108, 82, 56], [132, 104, 70]], [[74, 76, 58], [106, 104, 78]], [[118, 118, 122], [156, 154, 150]], [[146, 140, 126], [186, 180, 162]], [[126, 78, 58], [158, 122, 96]], [[70, 64, 62], [112, 100, 92]], [[152, 140, 114], [186, 174, 146]]];
/** 足元の暗がりの幅。 */
const SHADOW = 6;
/** 日と反対の向き（世界の単位ベクトル）と、いちばん高い壁から影が伸びる長さ（ほかの物の影と同じ長さの倍率で）。 */
const AWAY_X = -SUN_DIR[0], AWAY_Y = -SUN_DIR[1];
const SHADE_LEN = Math.min(CLIFF_SHADE_REACH, (CLIFF_RISE_HI * SUN_TUNE.len) / Math.tan(SUN_ELEV));
/** 柔らかい崖の足元に石が溜まる幅（裾の先からさらに）と、石の大きさの目安。硬い崖の足元の、落ちた岩の塊の幅と大きさ。 */
const RUBBLE = 6, STONE = 2.4, BLOCK_W = 6, BLOCK = 3.6;
/** 等高線から測る遠さ（高い側は縁の明るみまで、低い側は影の先まで）。 */
export const CLIFF_VMAX = BOT + SHADE_LEN + 4;
/** 崖の物から、段差か影がかかりうる遠さ。 */
export const CLIFF_REACH = CLIFF_ALONG + CLIFF_VMAX + 4;

/** 世界ごとの崖の物（物の並びは作った後に増えるが、崖は増えないので一度だけ拾う）。 */
const cliffsOf = new WeakMap<readonly Prop[], Prop[]>();
export function cliffProps(props: readonly Prop[]): readonly Prop[] {
  let all = cliffsOf.get(props);
  if (!all) cliffsOf.set(props, (all = props.filter((p) => p.kind === 'cliff')));
  return all;
}

/** チャンクにかかる崖の物。 */
export function cliffsNear(props: readonly Prop[], x0: number, y0: number, x1: number, y1: number): Prop[] {
  const out: Prop[] = [];
  for (const p of cliffProps(props)) {
    if (p.hidden) continue;
    if (p.x < x0 - CLIFF_REACH || p.x > x1 + CLIFF_REACH || p.y < y0 - CLIFF_REACH || p.y > y1 + CLIFF_REACH) continue;
    out.push(p);
  }
  return out;
}

/**
 * 台の端の白っぽい縁の太さ（0 は縁なし）。一本の線にすると定規で引いたように見えたので、1 単位ごとに不規則に太さを変え、
 * 所々で途切れさせる。柔らかい岩ほど太く乱れる。
 */
function rimAt(x: number, y: number, seed: number, soft: number): number {
  if (valueNoise(x / 9, y / 9, seed + 641) < 0.22) return 0;
  return (0.4 + 1.6 * valueNoise(Math.floor(x) / 2.3, Math.floor(y) / 2.3, seed + 611)) * (0.7 + 0.6 * soft);
}

/**
 * 測った点（map.at の後）の色に崖を描き込む。rgb を書き換える。
 * v は等高線から低い側への距離、f は崖の高さ（物の並びの途切れる先で低くなる。壁の高さは f の 2 乗）。
 */
export function paintCliff(map: CliffMap, x: number, y: number, seed: number, rgb: number[], wall = 0): void {
  const cut = CUTS[wall], rock = cut[0], edge = cut[1];
  const v = map.v, f = map.f;
  if (f <= 0.01) return;
  const a = f * f, fk = Math.min(1, a * 2);
  if (v < TOP - 10) return;
  let k: number;
  const rim = TOP - rimAt(x, y, seed, map.soft);
  if (v < rim) {
    // 高い側の地面：縁に向かって少し明るく（台地の上に光が当たる）。
    k = 1 + 0.06 * fk * (1 - (TOP - v) / 10);
  } else if (v < TOP) {
    // 台の端の縁（壁の上の平らな所。壁にかかると、壁と一緒に引き伸ばされる）。地面の色を明るくするのでなく、白っぽい岩の色に寄せる（地面の色のまま明るくすると、土の色の細い線になり、道に見えた）。
    const c = 0.6 * fk;
    rgb[0] += (edge[0] - rgb[0]) * c; rgb[1] += (edge[1] - rgb[1]) * c; rgb[2] += (edge[2] - rgb[2]) * c;
    return;
  } else if (v < BOT) {
    // 壁：地面の色を岩の色に寄せ、下ほど暗く、等高線を横切る向きの縦の筋と岩の柱を入れる。日を向いた壁は明るく、
    // 日に背を向けた壁は暗い（向きで変えないと、日を向いた壁の暗い面が、日の側へ落ちた影に見え、木や人の影と向きが食い違った）。
    // 日に背を向けた壁には、描く時に日の影も重なる（cliffShade）。
    const t = (v - TOP) / (BOT - TOP);
    const along = -x * map.fy + y * map.fx;
    const streak = valueNoise(along / 2.2, t * 1.2 + along * 0.01, seed + 613);
    const c = 0.6 * fk;
    rgb[0] += (rock[0] - rgb[0]) * c; rgb[1] += (rock[1] - rgb[1]) * c; rgb[2] += (rock[2] - rgb[2]) * c;
    const back = backOf(map);
    const col = valueNoise(along / 2.8, t * 0.8, seed + 625);
    const lit = (col > 0.56 ? 1.18 : col > 0.38 ? 1.02 : 0.8) * (1 - t * 0.12) * (0.95 + streak * 0.1);
    const dark = (0.76 - t * 0.2) * (0.8 + streak * 0.4);
    k = 1 - (1 - (lit + (dark - lit) * back)) * fk;
    // 岩の層の割れ目（壁を横切る、ところどころの暗い線）。
    if (Math.abs(t - 0.45 - (valueNoise(along / 9, 3, seed + 627) - 0.5) * 0.5) < 0.07) k *= 1 - 0.25 * fk;
    if (hash2(x, y, seed + 617) > 0.97) k *= 1.15;
  } else {
    if (rubble(map, x, y, v, seed, fk, rgb, rock)) return;
    if (v >= BOT + SHADOW) return;
    // 足元の暗がり（窪みに光が届きにくい分）。日を向いた崖の足元には付けない（日の側へ落ちた薄い影に見えた）。
    const t = (v - BOT) / SHADOW;
    k = 1 - 0.3 * (1 - t) * fk * backOf(map);
  }
  rgb[0] *= k; rgb[1] *= k; rgb[2] *= k;
}

/**
 * 崖の足元（rgb を書き換えたら true）。落ちた土の裾と小山（CliffMap.lift。柔らかい崖ほど大きい）を岩の混じった土の色にし、
 * 裾とその先に小さな石を、壁の下ほど多く溜める。裾のない所（硬い崖）は、落ちた岩の大きな塊がまばらにあるだけ。
 * 石は上の面を明るく、下の縁を暗くする。
 */
function rubble(map: CliffMap, x: number, y: number, v: number, seed: number, fk: number, rgb: number[], rock: readonly number[]): boolean {
  const soft = map.apron, al = CLIFF_APRON * soft, u = v - BOT;
  let changed = false;
  if (soft > 0.01 && u < al) {
    // 裾の土（壁に近いほど岩の色が混じる）。
    const c = 0.3 * soft * fk * (1 - u / al);
    rgb[0] += (rock[0] * 0.8 - rgb[0]) * c; rgb[1] += (rock[1] * 0.8 - rgb[1]) * c; rgb[2] += (rock[2] * 0.8 - rgb[2]) * c;
    changed = true;
  }
  const reach = al + RUBBLE;
  // 裾の壁に近い所は急で、石を描くと縦に引き伸ばされて歯のように並んだので、土の色だけにする。
  if (soft > 0.01 && u >= al * 0.4 && u < reach && stone(x, y, seed + 631, STONE, 1 - 0.62 * soft * fk * (1 - u / reach), rgb, rock)) return true;
  if (soft < 0.99 && u < BLOCK_W && stone(x, y, seed + 651, BLOCK, 1 - 0.14 * (1 - soft) * fk * (1 - u / BLOCK_W), rgb, rock)) return true;
  return changed;
}

/** 大きさ size の石を、noise が th を越える所に描く（石の上なら true）。 */
function stone(x: number, y: number, seed: number, size: number, th: number, rgb: number[], rock: readonly number[]): boolean {
  const n = valueNoise(x / size, y / size, seed);
  if (n < th) {
    // 石の影（石の下の縁）。
    if (valueNoise(x / size, (y - size / 2) / size, seed) >= th) { rgb[0] *= 0.55; rgb[1] *= 0.55; rgb[2] *= 0.55; return true; }
    return false;
  }
  // 石の上ほど明るく、縁ほど暗い（壁と同じ岩の色。白っぽくすると、地面の上で浮いて見えた）。
  const k = 0.72 + 0.3 * Math.min(1, (n - th) / 0.12);
  const c = 0.85;
  rgb[0] += (rock[0] * k - rgb[0]) * c; rgb[1] += (rock[1] * k - rgb[1]) * c; rgb[2] += (rock[2] * k - rgb[2]) * c;
  return true;
}

/** 測った点の壁が日に背を向けている度合い（0 は日を向く、1 は背を向く。cliffShade が影を落とすのは背を向けた崖）。 */
function backOf(map: CliffMap): number {
  return Math.max(0, Math.min(1, (map.fx * AWAY_X + map.fy * AWAY_Y + 0.15) / 0.3));
}

/**
 * 日に背を向けた崖の影の濃さ（0..1）。背を向ける度合いでなだらかに濃くする（向きで入れる・入れないを切り替えると、
 * 崖が日を向く側へ曲がる所で、影がすぱっと切れた。曲がった岩の面は、日を向くにつれて少しずつ明るくなる）。
 */
function shadeOf(away: number): number {
  const t = Math.max(0, Math.min(1, away / SHADE_RAMP));
  return t * t * (3 - 2 * t);
}
/** 影が濃さいっぱいになる、背を向ける度合い。 */
const SHADE_RAMP = 0.4;

/** 日へ向かってたどる刻み（ワールドの単位）。 */
const SHADE_STEP = 1.5;

/**
 * 測った点（map.at の後）の崖の日の影の濃さ（0 は影なし）。日の方へたどり、壁と台（崖の高さ）に遮られるかで決める。
 * 崖を区切りごとの四角い影にすると、曲がった所で区切りの角が飛び出して縁がぎざぎざになったので、ドットごとに求める。
 * たどる間は、等高線からの距離をその点の高さだけで測り直す（勾配と向きは出発点のまま。近い所では変わらない）。
 * 台の上の点と、日を向いた崖の低い側は影にしない。
 */
export function cliffShade(map: CliffMap, x: number, y: number, seed: number): number {
  const away = map.fx * AWAY_X + map.fy * AWAY_Y;
  if (away <= 0.01) return 0;
  const k = shadeOf(away);
  // たどる間の等高線からの距離は、縁の上でなめらかに測った勾配で測る（その点の勾配だと、地形の粗いマスの境で跳ね、
  // 影の先がマスの境でまっすぐ切れた）。
  const v = map.v, g = map.fg, level = map.level, li = map.li, nx = map.nx, ny = map.ny;
  if (v < TOP) return 0;
  // 日の方へ SHADE_LEN たどっても壁に届かない遠さなら、影はない（等高線をまっすぐとみなして、少し余して見る）。
  if (v - SHADE_LEN * away > BOT + 6) return 0;
  // 壁は、日に背を向ける度合いのとおり自分の影に入る（日の方へたどって決めると、日を向く側へ曲がる所で、
  // 遮られる点と遮られない点が入り混じって斑になった）。
  if (v < BOT) return map.f > 0.01 ? k : 0;
  for (let t = SHADE_STEP; t <= SHADE_LEN; t += SHADE_STEP) {
    const qx = x - AWAY_X * t, qy = y - AWAY_Y * t;
    const vq0 = (level - map.hAt(qx, qy)) / g;
    if (vq0 - CLIFF_JUT > BOT) continue;
    // 壁は岩の硬さで張り出し・下がり、高さも崖ごとに違う（CliffMap.shape）。
    const rx = qx - nx * vq0, ry = qy - ny * vq0;
    map.shape(rx, ry, li, -nx, -ny);
    if (vq0 + map.sJut > BOT) continue;
    // 遮る壁の高さ（物の並びの途切れる先では低く、影も短くなって、端が日の向きに斜めに切れる）。
    // 壁の高さは岩らしく少しずつ違う（揃えると、崖の低くなる端で影の先がまっすぐに切れた）。
    const fq = map.cover(rx, ry, li);
    const hq = (fq * fq * map.sRise) / CLIFF_RISE_HI;
    return hq * (0.82 + 0.36 * valueNoise((qy * nx - qx * ny) / 9, level * 50, seed + 621)) - t / SHADE_LEN > 0 ? k : 0;
  }
  return 0;
}
