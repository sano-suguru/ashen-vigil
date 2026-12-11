// 崖の段差を地面の絵に描き込む（設計書 §17）。モデルは立てない：壁を立てると、どちらが高いかが形から読めなかった。
// 段差の形は world の CliffMap（地形の等高線から測る。塞ぐマスと同じ測り方）から取る。高い側の縁を明るく、
// 岩肌に縦の筋を入れ（日を向いた岩肌は明るく、背を向けた岩肌は暗く）、低い側の足元を薄く暗くする。
// 日の影は地面の色に焼かない：濃さは時刻・天気・雲で変わるので、影の形（cliffShade）だけを塊ごとの型に焼き、
// ほかの物の影と同じ層に、同じ濃さで重ねる（renderer.ts の drawSunShadows）。太陽は世界に決まった向きなので、形は変わらない。
// 台の上の明るみと縁は地面に焼き、岩肌（切り立った壁）だけはカメラの向きごとに別の絵にする（faceLayer）。
import type { Prop } from '../game/types';
import type { CliffMap } from '../world/cliffs';
import { hash2 as hash2__, valueNoise as valueNoise__ } from '../core/rng';
import { CLIFF_HALF_W } from '../game/constants';
import { CLIFF_ALONG, CLIFF_SHADE_REACH } from '../world/cliffs';
import { SUN_DIR, SUN_ELEV, SUN_TUNE } from './sun';
const hash2 = hash2__, valueNoise = valueNoise__;

const HT = CLIFF_HALF_W;
/**
 * 日の影を求める時に、縁から低い側へ岩肌とみなす幅（影はカメラの向きによらないので、描く岩肌の幅とは別に決める）。
 * 通れない帯（幅 HT の 2 倍）より細くし、崖の影を足元から先へ伸ばす。太くすると、影がほとんど岩肌の上に落ちて、
 * 木や人の長い影と食い違った。
 */
const FACE = HT;
/** 崖の岩の色（岩肌）と、縁の白っぽい岩の色。高地の土の色より冷たい灰色にして、土の色の道と分ける。 */
const ROCK = [150, 148, 140], RIM = [206, 203, 192];
/** 足元の暗がりの幅。 */
const SHADOW = 5;
/** 崖の高さ（日の影の長さを決める。ワールドの単位）。 */
const RISE = 34;
/** 日と反対の向き（世界の単位ベクトル）と、縁から影が伸びる長さ（ほかの物の影と同じ長さの倍率で）。 */
const AWAY_X = -SUN_DIR[0], AWAY_Y = -SUN_DIR[1];
const SHADE_LEN = Math.min(CLIFF_SHADE_REACH, (RISE * SUN_TUNE.len) / Math.tan(SUN_ELEV));
/** 等高線から測る遠さ（高い側は縁の明るみまで、低い側は影の先まで）。 */
export const CLIFF_VMAX = FACE + SHADE_LEN + 4;
/** 崖の物から、段差か影がかかりうる遠さ。 */
export const CLIFF_REACH = CLIFF_ALONG + CLIFF_VMAX + 4;

/** 世界ごとの崖の物（物の並びは作った後に増えるが、崖は増えないので一度だけ拾う）。 */
const cliffsOf = new WeakMap<readonly Prop[], Prop[]>();
export function cliffProps(props: readonly Prop[]): readonly Prop[] {
  let all = cliffsOf.get(props);
  if (!all) cliffsOf.set(props, (all = props.filter((p) => p.kind === 'cliff')));
  return all;
}

/** 塊にかかる崖の物（集落を開いて片付けた崖は描かない）。 */
export function cliffsNear(props: readonly Prop[], x0: number, y0: number, x1: number, y1: number): Prop[] {
  const out: Prop[] = [];
  for (const p of cliffProps(props)) {
    if (p.hidden) continue;
    if (p.x < x0 - CLIFF_REACH || p.x > x1 + CLIFF_REACH || p.y < y0 - CLIFF_REACH || p.y > y1 + CLIFF_REACH) continue;
    out.push(p);
  }
  return out;
}

/** 縁を岩らしく欠けさせる揺れ。 */
function wobAt(x: number, y: number, seed: number): number {
  return (valueNoise(x / 7, y / 7, seed + 611) - 0.5) * 4;
}

/**
 * 測った点（map.at の後）の色に、カメラの向きによらない崖の段差（台の上の明るみと縁）を描き込む。rgb を書き換える。
 * v は等高線から低い側への距離、f は崖の高さ（物の並びの途切れる先で低くなり、縁の明るさも薄れる）。
 * 岩肌が描かれうる点なら、縁からの距離を返す（岩肌は向きごとに faceLayer で描く）。そうでなければ -1。
 */
export function paintCliff(map: CliffMap, x: number, y: number, seed: number, rgb: number[]): number {
  const v = map.v, f = map.f;
  if (f <= 0.01) return -1;
  const top = -HT + wobAt(x, y, seed);
  if (v < top - 10) return -1;
  if (v < top) {
    // 高い側の地面：縁に向かって少し明るく（台地の上に光が当たる）。
    const k = 1 + 0.06 * f * (1 - (top - v) / 10);
    rgb[0] *= k; rgb[1] *= k; rgb[2] *= k;
    return -1;
  }
  if (v < top + RIM_W) {
    // 縁の明るい線。地面の色を明るくするのでなく、白っぽい岩の色に寄せる（地面の色のまま明るくすると、土の色の細い線になり、道に見えた）。
    const a = 0.6 * Math.min(1, f * 1.5);
    rgb[0] += (RIM[0] - rgb[0]) * a; rgb[1] += (RIM[1] - rgb[1]) * a; rgb[2] += (RIM[2] - rgb[2]) * a;
    return -1;
  }
  return v - top < FACE_MAX * f + SHADOW ? v - top : -1;
}

/** 縁の明るい線の幅。岩肌はその下から描く。 */
const RIM_W = 2;
/**
 * 真正面から見た岩肌の幅（等高線を横切る向き）。見下ろしでは、切り立った壁は手前に倒れて地面に重なって見え、
 * 正面から見た幅は壁の高さで決まる。通れない帯（幅 HT の 2 倍）に収め、帯の外を歩く人が壁の上に立って見えないようにする。
 */
const FACE_MAX = HT * 2 - RIM_W - 2;

/** 岩肌を描くかもしれない点を、塊ごとに覚えておく（向きが変わるたびに地面を焼き直さずに、岩肌だけを描き直す）。 */
export class FaceSrc {
  /** 塊の中の位置（px + py * 塊の幅）・縁からの距離・崖の高さ・面の向き・その点の地面の色。 */
  readonly idx: number[] = []; readonly dv: number[] = []; readonly f: number[] = [];
  readonly fx: number[] = []; readonly fy: number[] = []; readonly rgb: number[] = [];
  x0 = Infinity; y0 = Infinity; x1 = -Infinity; y1 = -Infinity;

  add(map: CliffMap, px: number, py: number, w: number, dv: number, r: number, g: number, b: number): void {
    this.idx.push(px + py * w); this.dv.push(dv); this.f.push(map.f); this.fx.push(map.fx); this.fy.push(map.fy); this.rgb.push(r, g, b);
    if (px < this.x0) this.x0 = px; if (px > this.x1) this.x1 = px;
    if (py < this.y0) this.y0 = py; if (py > this.y1) this.y1 = py;
  }

  get size(): number {
    return this.idx.length;
  }
}

/**
 * カメラの向き（rot は 45° 刻みの番号）から見た岩肌の絵（FaceSrc の囲みの大きさ。描かない点は透明）。
 * 切り立った壁は、こちらを向く崖では手前に倒れて見え、奥を向く崖では台に隠れて見えない。地面の絵に一緒に描くと、
 * カメラを回した時に、見えるはずのない向きの岩肌まで見えた。壁が画面の手前へ倒れる向き（世界の向き）に面が向く度合いで、幅を決める。
 */
export function faceLayer(src: FaceSrc, rot: number, w: number, X0: number, Y0: number, seed: number, out: ImageData): void {
  const a = (rot * Math.PI) / 4, dX = Math.sin(a), dY = Math.cos(a);
  const d = out.data, bw = out.width, ox = src.x0, oy = src.y0;
  d.fill(0);
  for (let i = 0; i < src.idx.length; i++) {
    const fx = src.fx[i], fy = src.fy[i], f = src.f[i], dv = src.dv[i];
    const facing = fx * dX + fy * dY;
    const fk = Math.min(1, f * 1.5);
    const px = src.idx[i] % w, py = (src.idx[i] - px) / w, x = X0 + px, y = Y0 + py;
    let r = src.rgb[i * 3], g = src.rgb[i * 3 + 1], b = src.rgb[i * 3 + 2], alpha = 0;
    const span = FACE_MAX * Math.max(0, facing) * f, t0 = dv - RIM_W;
    const back = backOf(fx, fy);
    if (t0 < span) {
      // 岩肌：地面の色を岩の色に寄せ、下ほど暗く、等高線を横切る向きの縦の筋を入れる。日を向いた岩肌は明るく、日に背を向けた岩肌は暗い
      // （向きで変えないと、日を向いた岩肌の暗い帯が、日の側へ落ちた影に見え、木や人の影と向きが食い違った）。
      // 日に背を向けた岩肌には、描く時に日の影も重なる（cliffShade）。
      const t = t0 / span;
      const along = -x * fy + y * fx;
      const streak = valueNoise(along / 2.2, (t * 16 + along * 0.15) / 14, seed + 613);
      const ca = 0.55 * fk;
      r += (ROCK[0] - r) * ca; g += (ROCK[1] - g) * ca; b += (ROCK[2] - b) * ca;
      // 日を向いた岩肌は、縁を横切る向きの岩の柱（明るい面と暗い割れ目が並ぶ）にして、足元を細い暗い線で切る。
      // 縁に沿った明るい帯にすると土の道に見え（道に縁を横切る模様はない）、なめらかな暗い帯にすると薄い影に見えた。
      const col = valueNoise(along / 2.4, (t * 16) / 16, seed + 625);
      const lit = (col > 0.56 ? 1.2 : col > 0.38 ? 1.02 : 0.76) * (1 - t * 0.08) * (0.96 + hash2(x, y, seed + 623) * 0.08);
      const dark = (0.74 - t * 0.2) * (0.8 + streak * 0.4);
      let k = 1 - (1 - (lit + (dark - lit) * back)) * fk;
      if (t0 > span - 1.6) k *= 1 - 0.38 * fk; // 足元の割れ目
      if (hash2(x, y, seed + 617) > 0.97) k *= 1.2;
      r *= k; g *= k; b *= k;
      alpha = 255;
    } else if (facing > 0 && t0 < span + SHADOW) {
      // 足元の暗がり（窪みに光が届きにくい分）。日を向いた崖の足元には付けない（日の側へ落ちた薄い影に見えた）。
      // 奥を向く崖の足元は台に隠れて見えないので、こちらを向くほど濃くする。
      const k = 0.28 * (1 - (t0 - span) / SHADOW) * f * back * Math.min(1, facing * 4);
      r = g = b = 0; alpha = k * 255;
    } else if (facing < 0 && t0 < 1.5) {
      // 奥を向く崖：縁のすぐ向こうは、台に隠れた段の切れ目として細く暗く。
      r = g = b = 0; alpha = 0.35 * fk * Math.min(1, -facing * 3) * 255;
    }
    if (alpha <= 0) continue;
    const o = (px - ox + (py - oy) * bw) * 4;
    d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = alpha;
  }
}

/** 測った点の岩肌が日に背を向けている度合い（0 は日を向く、1 は背を向く。cliffShade が影を落とすのは背を向けた崖）。 */
function backOf(fx: number, fy: number): number {
  return Math.max(0, Math.min(1, (fx * AWAY_X + fy * AWAY_Y + 0.15) / 0.3));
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
 * 測った点（map.at の後）の崖の日の影の濃さ（0 は影なし）。日の方へたどり、崖の高さ（縁と岩肌）に遮られるかで決める。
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
  const v = map.v, f = map.f, g = map.fg, level = map.level, li = map.li, nx = map.nx, ny = map.ny;
  const wob = wobAt(x, y, seed);
  const top = -HT + wob;
  if (v <= top + 1) return 0;
  const span = FACE - wob * 0.4;
  const bot = top + span * f;
  // 日の方へ SHADE_LEN たどっても岩肌に届かない遠さなら、影はない（等高線をまっすぐとみなして、少し余して見る）。
  if (v - SHADE_LEN * away > FACE + 6) return 0;
  // 岩肌は、日に背を向ける度合いのとおり自分の影に入る（日の方へたどって決めると、日を向く側へ曲がる所で、
  // 遮られる点と遮られない点が入り混じって斑になった）。
  if (v < bot) return k;
  const h0 = 0;
  for (let t = SHADE_STEP; t <= SHADE_LEN; t += SHADE_STEP) {
    const qx = x - AWAY_X * t, qy = y - AWAY_Y * t;
    const vq = (level - map.hAt(qx, qy)) / g;
    if (vq > -HT + FACE + 4) continue;
    const qt = -HT + wobAt(qx, qy, seed);
    // 遮る所の崖の高さ（物の並びの途切れる先では低く、影も短くなって、端が日の向きに斜めに切れる）。
    const fq = map.cover(qx - nx * vq, qy - ny * vq, li);
    // 台の上まで来たら、その先は同じ高さなので、遮るかどうかはここで決まる。
    // 縁の高さは岩らしく少しずつ違う（揃えると、崖の低くなる端で影の先がまっすぐに切れた）。
    if (vq < qt) return fq * (0.82 + 0.36 * valueNoise((qy * nx - qx * ny) / 9, level * 50, seed + 621)) - t / SHADE_LEN > h0 ? k : 0;
    const qb = qt + (FACE - (qt + HT) * 0.4) * fq;
    if (vq < qb && (fq * (qb - vq)) / (qb - qt) - t / SHADE_LEN > h0) return k;
  }
  return 0;
}
