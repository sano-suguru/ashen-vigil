// 空を流れる雲の影（設計書 §24「空」）。雲そのものは描かず、地面に落ちる影だけをポストプロセス（post.ts）でかける。
// 模様は繰り返す小さなテクスチャ（二つのレイヤー）を地面に貼り付け、風で流す。量と濃さは天候と季節で決まり、夜は消える。
// 雲の量は日ごとに変わる：晴れの日は雲ひとつない日もあり、そうでなければ少ない日が多く、多い日はまれ。
// 春と夏の晴れは、日が高くなるにつれ雲が湧き、昼過ぎに最も多くなる。
import type { Game } from '../game/game';
import type { Weather } from '../game/types';
import type { Camera } from './camera';
import { seasonOf, dayLen } from '../game/time';
import { SQ } from './stack';
import * as Wx from '../game/weather';

/** 模様のテクスチャの一辺（ピクセル）と、一枚が覆うワールドの広さ。二枚目は大きさを変えて重ね、繰り返しを目立たせない。 */
export const CLOUD_TEX = 128;
const SPAN = 1500, SPAN2 = SPAN * 0.61;
/** 二枚の模様を重ねる割合（一枚目の分。二枚目は残り）。ポストプロセスのシェーダーも同じ値を使う。 */
export const CLOUD_MIX = 0.68;
/**
 * 影の縁の形。重ねた模様を切り目 ± CLOUD_SOFT でやわらかく切り（縮めたテクスチャに入れる値）、引き伸ばして読んでから、
 * 変わり目を CLOUD_SHARP 倍に狭める（ポストプロセスで縁だけを網点にするため）。ポストプロセスのシェーダーと日の影の画像（sunMask）が同じ値を使う。
 */
export const CLOUD_SOFT = 0.05, CLOUD_SHARP = 4;
/** 雲の影の画像（sunMask）を、画面のまわりにこの割合だけ広く作る（カメラが動いても、この分までは作り直さずにずらして使う）。 */
const MASK_PAD = 0.1;
/**
 * 雲の影の画像は、模様を粗い点で引き、その MASK_FINE 倍の細かさの点へ引き伸ばしてから縁を狭める（ポストプロセスと同じ順）。
 * 狭めた縁は粗い点より細いので、粗い点のまま狭めると、引き伸ばした時に縁がぼやけてずれる。
 */
const MASK_FINE = 4; // 偶数（細かい点の真ん中が粗い点の間にそろうように。sharpen）
/** アルファだけを 255 にした黒いピクセルを 32 ビットで書いた値（アルファの位置はバイトオーダーによる）。 */
const ON = new Uint32Array(new Uint8Array([0, 0, 0, 255]).buffer)[0];
/** やわらかく切った値がこれ以下なら、縁を狭めると 0、これ以上なら 1 になる。 */
const SHARP_LO = 0.5 - 0.5 / CLOUD_SHARP, SHARP_HI = 0.5 + 0.5 / CLOUD_SHARP;
/** その日の風が替わった時に、前の日の風から移り終えるまでの秒（降っている灰が入れ替わるくらい）。 */
const DAY_WIND_SHIFT = 20;
/** 二枚目の模様は、一枚目の流れの LAYER2_ALONG 倍と、LAYER2_ACROSS 倍の横向きに流れる（形が崩れては生まれるように見せる）。 */
const LAYER2_ALONG = 1.13, LAYER2_ACROSS = 0.2;
function layer2(ox: number, oy: number): [number, number] {
  return [ox * LAYER2_ALONG + oy * LAYER2_ACROSS, oy * LAYER2_ALONG - ox * LAYER2_ACROSS];
}
/** 雲が流れた量に対する、二枚の模様の流れの食い違い。 */
const MIX_SPREAD = Math.hypot(LAYER2_ALONG - 1, LAYER2_ACROSS);
/** 雲の影の画像と、画面へのマッピング。画面の (x, y) は、画像の ((x − x0)·kx, (y − y0)·ky)。濃さは fade を掛ける。 */
type MaskSlot = { data: Uint8ClampedArray; d32: Uint32Array };
export type SunMask = { data: Uint8ClampedArray; width: number; height: number; version: number; x0: number; y0: number; kx: number; ky: number; fade: number };

/** 天候ごとの、影に入る地面の割合と、影の濃さと、雲の速さ（単位／秒）。霧の日は空が見えないので影はない。
 * 雨・嵐・雪は空が厚く覆われて影の境目がぼやけるので、量は多く、濃さは薄い（全体はもう暗い）。
 * 量は日ごとに揺らす（daySky）。晴れは雲の多い日の上限。 */
export const SKY: Record<Weather, { cov: number; k: number; speed: number }> = {
  clear: { cov: 0.48, k: 0.36, speed: 24 },
  cloudy: { cov: 0.62, k: 0.28, speed: 30 },
  rain: { cov: 0.78, k: 0.12, speed: 38 },
  storm: { cov: 0.82, k: 0.14, speed: 52 },
  snow: { cov: 0.7, k: 0.1, speed: 18 },
  fog: { cov: 0.5, k: 0, speed: 10 },
};

/** 晴れの日が雲ひとつない日になる確率（春・夏・秋・冬）。夏は晴れ渡りやすく、春は移ろいやすい。 */
const CLEAR_SKY = [0.25, 0.4, 0.3, 0.35];

/** その日の空：雲の量と速さの倍率。世界のシードと日で決まる（同じ世界の同じ日は同じ空）。 */
export function daySky(seed: number, day: number, w: Weather, season: number, dayFrac: number): { cov: number; speed: number } {
  const base = SKY[w] ?? SKY.clear;
  const speed = base.speed * (0.7 + 0.6 * hash01(seed, day, 3));
  if (w === 'clear') {
    if (hash01(seed, day, 1) < CLEAR_SKY[season]) return { cov: 0, speed };
    // 少ない日が多く、多い日はまれ（順位の 1.6 乗で低い方へ寄せる）。
    let cov = 0.1 + (base.cov - 0.1) * Math.pow(hash01(seed, day, 2), 1.6);
    // 春と夏は日に温められて雲が湧く：朝は少なく、昼過ぎに最も多い。
    if (season <= 1) cov *= 0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, Math.max(0, dayFrac * 0.85 - 0.01)));
    return { cov, speed };
  }
  if (w === 'fog') return { cov: base.cov, speed };
  // 曇り・雨・嵐・雪も、日ごとに空の厚さが少し違う。
  return { cov: base.cov + (hash01(seed, day, 2) - 0.5) * 0.24, speed };
}

/** 風の向き（ラジアン）：世界ごとに決まった吹きやすい向きがあり、日ごとにそのまわりで振れる（§15。一様には決めない）。 */
export function windAngle(seed: number, day: number): number {
  const prevail = hash01(seed, 0, 7) * Math.PI * 2;
  // 振れは小さい日が多く、大きい日はまれ（二つの和で真ん中に寄せる。おおよそ ±70°まで）。
  const dev = (hash01(seed, day, 0) + hash01(seed, day, 5) - 1) * 1.25;
  return prevail + dev;
}

export interface CloudParams {
  /** 画面（0..1、上が 0）から模様のテクスチャの座標への変換（一枚目・二枚目）。 */
  u: [number, number, number];
  v: [number, number, number];
  u2: [number, number, number];
  v2: [number, number, number];
  /** 模様をこの値で切ると、影に入る割合が雲の量になる（coverCut）。影の濃さ（0 ならかけない）。 */
  cut: number;
  k: number;
}

export class Clouds {
  private offX = 0;
  private offY = 0;
  private cov = SKY.clear.cov;
  /** 影の濃さ（昼の値。夜へ向かう暗さは night で掛ける）。 */
  private k = 0;
  private night = 1;
  /** 風の向き（ラジアン）と速さ。向きと速さを別に追いつかせ、向きが大きく変わる日にも雲が止まらないようにする。 */
  private ang = 0;
  private spd = 0;
  /** 雲を流す風の向き（ワールド、風下へ。wind.ts の木の揺れも同じ向きを使う）。 */
  get windDir(): number {
    return this.ang;
  }
  /**
   * その日の風の向き（windAngle）。windDir と違って移り変わりの間も回らず、冷たい風（§41）にも引かれない。
   * 時が流れる間や早送りの景色の間は、空と同じく止まる。灰の筋のように、回ると形が入れ替わる物が使う。
   */
  get dayWind(): number {
    return this.dayAng;
  }
  /** 日が替わった時の、前の日の風と、前の日の風から移り終えた割合（0..1。1 で dayWind だけ）。 */
  get prevDayWind(): number {
    return this.prevDayAng;
  }
  get dayWindMix(): number {
    return this.dayMix;
  }
  private dayAng = 0;
  private prevDayAng = 0;
  private dayMix = 1;
  /** 前の step が、時が流れる間などで止まっていたか。 */
  private held = false;
  private started = false;
  /** ポストプロセスに渡す濃さ（雲の量が少ない時は引いたもの）。 */
  private shown = 0;

  /** 雲の移動状態だけを保存し、画面に合わせて生成した影マップは再生成する。 */
  motion() {
    return { offX: this.offX, offY: this.offY, cov: this.cov, k: this.k, night: this.night,
      ang: this.ang, spd: this.spd, dayAng: this.dayAng, prevDayAng: this.prevDayAng,
      dayMix: this.dayMix, held: this.held, started: this.started, shown: this.shown };
  }

  /** 風で流し、天候の移り変わりにゆっくり追いつかせる。dt は止まっている間 0。
   * hold の間（これまでの早送りの景色や、時が流れる間：日が何日も駆け足で過ぎる）は、空と風を追わず、いまの空のまま流す。
   * gust は冷たい風（§41）の吹く向き。吹いている間は、雲もその向きへ流れる（二つの風が食い違わないように）。 */
  step(g: Game, dt: number, dk: number, hold = false, gust?: number): void {
    // 夜は消える（早送りの景色でも）。
    this.night = Math.pow(Math.max(0, 1 - dk * 1.6), 2);
    if (hold && this.started) {
      this.held = true;
      this.drift(dt);
      return;
    }
    // 荒れる前は先の天気の空へ寄せる（雲が厚くなる。§49）。
    const w = Wx.sky(g);
    const base = SKY[w] ?? SKY.clear;
    const season = seasonOf(g.cal, g.clock.day);
    // 冬は日が弱いので影も淡い。
    const k = base.k * (season === 3 ? 0.7 : 1);
    const sky = daySky(g.world.seed, g.clock.day, w, season, g.clock.t / dayLen(g.cal, g.clock.day));
    const cov = sky.cov;
    // 風の向きは世界と日で決まり、日が変わるとゆっくり向きを変える。
    const day = windAngle(g.world.seed, g.clock.day);
    // その日の風が替わったら、前の日の風からしばらくかけて移る（灰の筋と流れが一度に向きを変えないように）。
    // 初めてと、時が流れた後（何日も前の風から移らないように）は、移らずにその日の風にする。
    if (!this.started || this.held) { this.dayAng = this.prevDayAng = day; this.dayMix = 1; this.held = false; }
    else if (day !== this.dayAng) {
      // 移る途中にまた替わったら、いま重く見えている方の風から移る（軽い方を捨てる）。
      if (this.dayMix >= 0.5) this.prevDayAng = this.dayAng;
      this.dayAng = day; this.dayMix = 0;
    }
    this.dayMix = Math.min(1, this.dayMix + dt / DAY_WIND_SHIFT);
    const a = gust ?? this.dayAng;
    if (!this.started) {
      this.started = true;
      this.cov = cov; this.k = k; this.ang = a; this.spd = sky.speed;
    }
    const t = Math.min(1, dt * 0.25), tk = Math.min(1, dt * 1.5);
    this.cov += (cov - this.cov) * t;
    this.k += (k - this.k) * tk;
    let da = a - this.ang;
    da -= Math.round(da / (Math.PI * 2)) * Math.PI * 2; // 近い回り方で
    this.ang += da * t;
    this.spd += (sky.speed - this.spd) * t;
    this.drift(dt);
  }

  private drift(dt: number): void {
    // 雲がほとんどない時は影の濃さも引く（模様のいちばん濃い所だけが薄く残らないように）。
    this.shown = this.k * this.night * Math.min(1, this.cov / 0.1);
    // 模様は繰り返すので、変換を作る時に一枚の広さで巻き戻す（params の frac）。ここでは足すだけ。
    this.offX -= Math.cos(this.ang) * this.spd * dt;
    this.offY -= Math.sin(this.ang) * this.spd * dt;
  }

  /**
   * 雲の影の中で、日の影（建物・木などが落とす影）をどれだけ薄めるか 0..1 を、画面を縮めた画像のアルファで返す（雲がなければ null）。
   * 雲が日を遮る所では、物の影も消える。ポストプロセスのシェーダーと同じ模様を、同じ変換と同じ縁の形（CLOUD_SOFT・CLOUD_SHARP）で CPU で求め、
   * 地面の雲の影と同じ所・同じ幅で薄める。
   * 画面の (x, y) は、画像の ((x − x0)·kx, (y − y0)·ky) の所。濃さには fade を掛けて使う（画像には入れない）。
   *
   * 毎フレーム作り直すと重いので、画面より MASK_PAD だけ広く作り、カメラと雲が動いた分は x0・y0 をずらして使い回す。
   * カメラが動いても二枚の模様は同じだけずれるが、雲が流れると二枚目は少し別の向きへ流れるので、二枚の重みで均した分だけずらし、
   * 残る食い違いが粗い点の 5 分の 1 を超えないうちに作り直す（縁を狭めたので、食い違いが濃さの違いとして大きく出る。縦は SQ だけ縮んで投影されるが、横と同じに見積もる）。向き・寄せ・画面の大きさ・雲の量が変わった時（縁を狭めた分だけ、雲の量はわずかに変わっても）と、ずらしが余白を超えた時も作り直す。
   */
  sunMask(cam: Camera, W: number, H: number): SunMask | null {
    if (this.shown <= 0.002) { this.maskOn = false; return null; }
    const mix = CLOUD_MIX, z = cam.zoom, c = Math.cos(cam.angle), s = Math.sin(cam.angle);
    // 二枚の模様を流した量（params の row に渡す ox・oy）を、重みで均したもの。カメラの位置と同じ働きをする。
    const [o2x, o2y] = layer2(this.offX, this.offY);
    const ex = cam.x + mix * this.offX + (1 - mix) * o2x, ey = cam.y + mix * this.offY + (1 - mix) * o2y;
    const cut = coverCut(this.cov);
    // 雲は画面より大きな形なので、細かさは画面の大きさ（とピクセルの細かさ）によらず、長い辺 160 点ほどで足りる。
    const sc = Math.min(1 / 8, 160 / Math.max(W, H));
    const mk = this.mask;
    mk.fade = Math.min(1, this.shown / 0.3);
    let m = this.maskAt, turning = false;
    if (m) {
      // 均した位置が動いた分だけ、模様は画面の上で逆へずれる（toScreen と同じ回し方）。
      const dx = ex - m.ex, dy = ey - m.ey;
      const sx = -(dx * c - dy * s) * z, sy = -(dx * s + dy * c) * z * SQ;
      // 二枚それぞれの、均した位置からの食い違い（ワールド）。
      const fx = this.offX - m.offX, fy = this.offY - m.offY;
      const off = Math.hypot(fx, fy) * MIX_SPREAD * Math.max(mix, 1 - mix) * z;
      turning = m.angle !== cam.angle || m.zoom !== z;
      if (turning || m.W !== W || m.H !== H || Math.abs(m.cut - cut) > 0.002 / CLOUD_SHARP || Math.abs(sx) > m.M || Math.abs(sy) > m.M || off * sc > 0.2) m = null;
      else { mk.x0 = m.gx + sx; mk.y0 = m.gy + sy; }
    }
    if (!m) {
      // 回している・寄せている間は毎フレーム作り直すので、余白を付けない（付けると作る点が 1.6 倍ほどになる）。
      const M = turning ? 0 : Math.ceil(Math.max(W, H) * MASK_PAD);
      const p = this.params(cam, W, H);
      // 粗い点は、模様に貼り付けた格子に置く（1 点 st ピクセル。均した位置が投影される所 ax・ay が格子の上に来る）。作り直しても同じ所を引くので、
      // 使い回した画像と作り直した画像は、二枚の模様の食い違いの分しか変わらない（格子が毎回ずれると、狭めた縁が作り直しのたびに揺れる）。
      const st = 1 / sc, ax = -(ex * c - ey * s) * z, ay = -(ex * s + ey * c) * z * SQ;
      const gx = -M - mod(-M - ax, st), gy = -M - mod(-M - ay, st);
      // 模様を引くのは重いので、粗い点 cw×ch で、やわらかく切った値（ポストプロセスの縮めた空のテクスチャと同じ値）を求める。格子がずれる分、1 点多く取る。
      const cw = Math.ceil((W + 2 * M) * sc) + 1, ch = Math.ceil((H + 2 * M) * sc) + 1;
      const w = cw * MASK_FINE, h = ch * MASK_FINE;
      // 余白の有る無しで画像の大きさが変わるので、バッファを分けておく（回し始めと止まった時に作り直さない）。
      const key = turning ? 'maskBare' : 'maskPadded';
      let slot = this[key];
      if (!slot || slot.data.length !== w * h * 4) {
        const data = new Uint8ClampedArray(w * h * 4);
        slot = this[key] = { data, d32: new Uint32Array(data.buffer) };
      }
      this.maskImg = slot;
      const coarse = this.maskCoarse.length >= cw * ch ? this.maskCoarse : (this.maskCoarse = new Float32Array(cw * ch));
      const tex = texData(), lo = cut - CLOUD_SOFT, inv = 1 / (2 * CLOUD_SOFT);
      // 粗い点 (x, y) の真ん中が投影される、画面の上の割合（0..1 が画面。余白の分だけ外へはみ出す）。
      const ux = st / W, uy = st / H, bx = gx / W, by = gy / H;
      for (let y = 0; y < ch; y++) {
        const sy = by + (y + 0.5) * uy;
        for (let x = 0; x < cw; x++) {
          const sx = bx + (x + 0.5) * ux;
          const a = sample(tex, 0, sx * p.u[0] + sy * p.u[1] + p.u[2], sx * p.v[0] + sy * p.v[1] + p.v[2]);
          const b = sample(tex, 1, sx * p.u2[0] + sy * p.u2[1] + p.u2[2], sx * p.v2[0] + sy * p.v2[1] + p.v2[2]);
          let t = (b + (a - b) * mix - lo) * inv;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          coarse[y * cw + x] = t * t * (3 - 2 * t);
        }
      }
      sharpen(coarse, cw, ch, slot.data, slot.d32, w, h);
      this.maskCW = cw; this.maskCH = ch;
      mk.width = w; mk.height = h; mk.version++;
      this.maskAt = { W, H, M, gx, gy, angle: cam.angle, zoom: z, cut, ex, ey, offX: this.offX, offY: this.offY };
      mk.data = slot.data; mk.x0 = gx; mk.y0 = gy; mk.kx = mk.ky = MASK_FINE / st;
      this.maskBuilds++;
    }
    this.maskOn = true;
    return mk;
  }
  /** 最後に返した sunMask の、画面の (x, y) で日の影を薄める量 0..1。 */
  coverAt(x: number, y: number): number {
    const img = this.maskImg, mk = this.mask;
    if (!img || !this.maskOn) return 0;
    const iw = mk.width, ih = mk.height;
    const mx = Math.min(iw - 1, Math.max(0, Math.floor((x - mk.x0) * mk.kx)));
    const my = Math.min(ih - 1, Math.max(0, Math.floor((y - mk.y0) * mk.ky)));
    return (img.data[(my * iw + mx) * 4 + 3] / 255) * mk.fade;
  }
  /** 最後に返した sunMask が、画面の四角 (x, y, w, h) のどこかで日の影を薄めるか（引き伸ばしてにじむ 1 点も含めて見る）。 */
  coversIn(x: number, y: number, w: number, h: number): boolean {
    const img = this.maskImg, mk = this.mask;
    if (!img || !this.maskOn) return false;
    const iw = mk.width, ih = mk.height;
    const x0 = Math.max(0, Math.floor((x - mk.x0) * mk.kx) - 1), x1 = Math.min(iw - 1, Math.ceil((x + w - mk.x0) * mk.kx) + 1);
    const y0 = Math.max(0, Math.floor((y - mk.y0) * mk.ky) - 1), y1 = Math.min(ih - 1, Math.ceil((y + h - mk.y0) * mk.ky) + 1);
    // 細かい点を一つずつ見ると重いので、その点を引き伸ばした元の粗い点（ます目の四隅）を見る。四隅がどれも狭めた変わり目より下なら、
    // 引き伸ばした細かい点もすべて 0（sharpen）。
    const F = MASK_FINE, H = MASK_FINE >> 1, cw = this.maskCW, src = this.maskCoarse;
    const cx0 = Math.max(0, Math.floor((x0 - H) / F)), cx1 = Math.min(cw - 1, Math.floor((x1 - H) / F) + 1);
    const cy0 = Math.max(0, Math.floor((y0 - H) / F)), cy1 = Math.min(this.maskCH - 1, Math.floor((y1 - H) / F) + 1);
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) if (src[cy * cw + cx] > SHARP_LO) return true;
    return false;
  }
  /** 画像のバッファ。d32 は img のピクセルを 32 ビットずつ書くためのビュー。 */
  private maskBare: MaskSlot | null = null;
  private maskPadded: MaskSlot | null = null;
  private maskImg: MaskSlot | null = null;
  /** 粗い点の、やわらかく切った値（作り直すたびに書き換えて使い回す）。 */
  private maskCoarse = new Float32Array(0);
  private maskCW = 0;
  private maskCH = 0;
  /** 最後に作った画像の、作った時の様子（使い回せるかを見る）。M は画面のまわりに付けた余白（ピクセル）。 */
  private maskAt: { W: number; H: number; M: number; gx: number; gy: number; angle: number; zoom: number; cut: number; ex: number; ey: number; offX: number; offY: number } | null = null;
  /** sunMask が返す物（毎フレーム中身を書き換えて使い回す）。maskOn は最後の sunMask が画像を返したか。 */
  private mask: SunMask = { data: new Uint8ClampedArray(0), width: 0, height: 0, version: 0, x0: 0, y0: 0, kx: 1, ky: 1, fade: 0 };
  private maskOn = false;
  /** 雲の影の画像を作った数（使い回しのテストが数える）。 */
  private maskBuilds = 0;

  /** いまのカメラ（zoom は画面のピクセルあたり）で、ポストプロセスに渡す変換を作る。 */
  params(cam: Camera, W: number, H: number): CloudParams {
    const c = Math.cos(cam.angle), s = Math.sin(cam.angle), z = cam.zoom;
    const ax = W / z, ay = H / (z * SQ);
    const row = (span: number, ox: number, oy: number): [[number, number, number], [number, number, number]] => {
      const k = 1 / span;
      const u0 = (cam.x + ox - (ax / 2) * c - (ay / 2) * s) * k;
      const v0 = (cam.y + oy + (ax / 2) * s - (ay / 2) * c) * k;
      return [[ax * c * k, ay * s * k, frac(u0)], [-ax * s * k, ay * c * k, frac(v0)]];
    };
    const [u, v] = row(SPAN, this.offX, this.offY);
    // 二枚目は少しだけ別の向きへ流し、形が崩れては生まれるように見せる。
    const [u2, v2] = row(SPAN2, ...layer2(this.offX, this.offY));
    return { u, v, u2, v2, cut: coverCut(this.cov), k: this.shown };
  }
}

let texCache: Uint8Array | null = null;
/** 模様の画像（一度だけ作る）。ポストプロセスのテクスチャと CPU の雲の影の両方がこれを使い、ずれないようにする。 */
export function texData(): Uint8Array {
  return (texCache ??= cloudTexture());
}

/** 模様の画像の一つのチャンネル（ch）を、繰り返しで、なめらかに読む（WebGL の LINEAR・REPEAT と同じ）。0..1。 */
function sample(tex: Uint8Array, ch: number, u: number, v: number): number {
  const N = CLOUD_TEX;
  const x = u * N - 0.5, y = v * N - 0.5;
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const xa = ((x0 % N) + N) % N, xb = (xa + 1) % N, ya = ((y0 % N) + N) % N, yb = (ya + 1) % N;
  const ra = ya * N * 4 + ch, rb = yb * N * 4 + ch;
  const p00 = tex[ra + xa * 4], p10 = tex[ra + xb * 4], p01 = tex[rb + xa * 4], p11 = tex[rb + xb * 4];
  const top = p00 + (p10 - p00) * fx, bot = p01 + (p11 - p01) * fx;
  return (top + (bot - top) * fy) / 255;
}

/**
 * やわらかく切った粗い点 src（sw×sh）を、細かい点 dst（RGBA。dw×dh、粗い点の MASK_FINE 倍）のアルファへ、
 * なめらかに引き伸ばしてから変わり目を CLOUD_SHARP 倍に狭めて書く（ポストプロセスで縮めた空のテクスチャを読んでから狭めるのと同じ）。
 * 粗い点の四隅がどれも狭めた変わり目の外にあるます目（雲の影のほとんど）は、引き伸ばさずに続けて塗る。
 */
function sharpen(src: Float32Array, sw: number, sh: number, dst: Uint8ClampedArray, d32: Uint32Array, dw: number, dh: number): void {
  const F = MASK_FINE, H = MASK_FINE >> 1, K = CLOUD_SHARP, e0 = SHARP_LO, e1 = SHARP_HI;
  // ます目 (cx, cy) は粗い点 cx..cx+1 と cy..cy+1 の間（端の外は端の値）。細かい点 X の真ん中は、粗い点の座標で (X + 0.5) / F − 0.5 なので、
  // ます目 cx に入る細かい点は cx·F + F/2 から F 個。
  for (let cy = -1; cy < sh; cy++) {
    const ya = cy < 0 ? 0 : cy, yb = cy + 1 >= sh ? sh - 1 : cy + 1;
    const Y0 = Math.max(0, cy * F + H), Y1 = Math.min(dh, cy * F + H + F);
    let run = -1, runV = 0; // 続けて塗るます目の始めの細かい点と、その値
    for (let cx = -1; cx <= sw; cx++) {
      let v = -1; // 0・ON なら塗る、-1 なら引き伸ばす
      if (cx < sw) {
        const xa = cx < 0 ? 0 : cx, xb = cx + 1 >= sw ? sw - 1 : cx + 1;
        const p00 = src[ya * sw + xa], p10 = src[ya * sw + xb], p01 = src[yb * sw + xa], p11 = src[yb * sw + xb];
        const mn = Math.min(p00, p10, p01, p11), mx = Math.max(p00, p10, p01, p11);
        if (mx <= e0) v = 0;
        else if (mn >= e1) v = ON;
        else {
          const X0 = Math.max(0, cx * F + H), X1 = Math.min(dw, cx * F + H + F);
          for (let Y = Y0; Y < Y1; Y++) {
            const fy = (Y + 0.5) / F - 0.5 - cy, gy = fy < 0 ? 0 : fy > 1 ? 1 : fy;
            const l = p00 + (p01 - p00) * gy, r = p10 + (p11 - p10) * gy;
            for (let X = X0; X < X1; X++) {
              const fx = (X + 0.5) / F - 0.5 - cx, gx = fx < 0 ? 0 : fx > 1 ? 1 : fx;
              const k = (l + (r - l) * gx - 0.5) * K + 0.5;
              d32[Y * dw + X] = 0;
              dst[(Y * dw + X) * 4 + 3] = k <= 0 ? 0 : k >= 1 ? 255 : k * 255;
            }
          }
        }
      }
      // 塗るます目が途切れたら、それまでの続きを塗る。
      if (run >= 0 && v !== runV) {
        const X1 = Math.min(dw, cx * F + H);
        for (let Y = Y0; Y < Y1; Y++) d32.fill(runV, Y * dw + run, Y * dw + X1);
        run = -1;
      }
      if (v >= 0 && run < 0) { run = Math.max(0, cx * F + H); runV = v; }
    }
  }
}

/** x を st で割った余り（0..st）。 */
function mod(x: number, st: number): number {
  return x - Math.floor(x / st) * st;
}

function frac(x: number): number {
  return x - Math.floor(x);
}

/**
 * 雲の量 cov（影に入る地面の割合）にするための、模様の切り目。二枚の模様はそれぞれ 0..1 に均してあるが、
 * 重ねた値（a×一枚目＋b×二枚目）は均されていない（真ん中に寄った台形の分布）。その分布の上側 cov の所で切る。
 */
export function coverCut(cov: number): number {
  const a = Math.max(CLOUD_MIX, 1 - CLOUD_MIX), b = 1 - a;
  const F = 1 - Math.min(1, Math.max(0, cov)); // 切り目より下にある割合
  const lo = b / (2 * a); // 0..b の三角の部分の面積
  if (F <= lo) return Math.sqrt(2 * a * b * F);
  if (F <= 1 - lo) return F * a + b / 2;
  return 1 - Math.sqrt(2 * a * b * (1 - F));
}

/** 世界のシード・日・用途から決まる 0..1。 */
function hash01(seed: number, day: number, salt: number): number {
  let h = (Math.imul(seed, 374761393) + Math.imul(day, 668265263) + Math.imul(salt, -2048144777)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/**
 * 模様の画像：つなぎ目なく繰り返す、なめらかなノイズを重ねた雲の形。R が一枚目、G が二枚目。
 * 値は大きさの順位に置き直して 0..1 に均す（重ねた後の切り目は coverCut で求める）。シードは決まっている（どの世界でも同じ模様で、流れ方が違う）。
 */
export function cloudTexture(): Uint8Array {
  const N = CLOUD_TEX, out = new Uint8Array(N * N * 4);
  for (let ch = 0; ch < 2; ch++) {
    const vals = new Float32Array(N * N);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        let v = 0, amp = 0.5, f = 4;
        for (let o = 0; o < 5; o++) {
          v += periodicNoise((x / N) * f, (y / N) * f, f, 17 + ch * 101 + o * 7) * amp;
          amp *= 0.5;
          f *= 2;
        }
        vals[y * N + x] = v;
      }
    }
    const order = Array.from(vals.keys()).sort((a, b) => vals[a] - vals[b]);
    for (let r = 0; r < order.length; r++) out[order[r] * 4 + ch] = Math.round((r / (order.length - 1)) * 255);
  }
  for (let i = 0; i < N * N; i++) out[i * 4 + 3] = 255;
  return out;
}

/** 周期 p で繰り返す値のノイズ。 */
function periodicNoise(x: number, y: number, p: number, seed: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const h = (i: number, j: number) => {
    let n = (((i % p) + p) % p) * 73856093 ^ (((j % p) + p) % p) * 19349663 ^ seed * 83492791;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
