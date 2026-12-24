// 崖の形。通れないマス（world.ts）・地面のテクスチャの段差と日の影（render/cliffpaint.ts）が、この一つの測り方を使う。
// 形は地形の等高線から取る：崖の物を区切りごとの直線の帯にすると、等高線の曲がる所で帯が折れ、継ぎ目で四角の角が飛び出した。
// 崖の物は、どこに崖があるか（峠・道や集落のそばを空ける・集落を開いて片付ける）だけを決める。物の並びが途切れる所では、
// 崖は低くなって消える（四角いまま途切れると、地面に箱が置かれたように見えた）。
// 高い側の地面ごと持ち上げて描く。岩の壁のモデルを立てると、どちらが高いかが形から読めず、ただの長い壁に見えた。地面のテクスチャに
// 段差を描くだけだと、高い壁は手前の地面を覆い、人が壁の途中に立って見えるので、すねの高さの段にしかできず、越えられないのが不自然だった。
import { CELL as CELL_, CLIFF_HALF_W as CLIFF_HALF_W_ } from '../game/constants';
import type { Prop } from '../game/types';
import { fbm as fbm_ } from '../core/rng';
import type { Terrain } from './terrain';
// 重いループで使うので、import した値はローカル変数にコピーする（tools/README.md「負荷に気をつける」）。
const CELL = CELL_, HT = CLIFF_HALF_W_, fbm = fbm_;

/** 壁が岩の硬さで張り出す・下がるいちばん大きい幅（下の shape）。 */
export const CLIFF_JUT = 4;
/** 崖の物からこの距離（等高線の上で）までは崖の高さいっぱい、そこから CLIFF_FADE かけて 0 まで低くなる。物の並びの間はいっぱいのまま。 */
const CLIFF_FULL = 12, CLIFF_FADE = 26;
/** 崖の物から、等高線に沿って崖が続く遠さ（ここで高さが 0 になる）。 */
export const CLIFF_ALONG = CLIFF_FULL + CLIFF_FADE;
/** 一つの崖の物が形にかかわる遠さ（塞ぐマスを探す広さ）。 */
export const CLIFF_CELL_REACH = CLIFF_FULL + CLIFF_FADE + HT * 3 + CLIFF_JUT + CELL;
/** 崖の影が低い側へ落ちる長さの上限（render/cliffpaint.ts の影の長さがこれに収まる。片付けた崖を描き直す広さに使う）。 */
export const CLIFF_SHADE_REACH = 80;
/** 崖の高さの目安（ワールドの単位。騎士の背丈くらい）。台の奥は、どこもこの高さまで持ち上げる。 */
export const CLIFF_RISE = 34;
/**
 * 描く壁の高さの幅。台がその奥で高く盛り上がる所ほど高い壁にする（奥の盛り上がりは CLIFF_BEHIND の先の地形の高さで測り、
 * CLIFF_DEPTH_LO〜HI を低い〜高いに当てる）。台の奥（等高線から CLIFF_RAMP より先）は、どこも CLIFF_RISE の高さに戻る：
 * 奥の高さまで壁ごとに変えると、壁の途切れた峠の坂が急になり、通れる所で高さが跳んだ。
 */
export const CLIFF_RISE_LO = 20, CLIFF_RISE_HI = 48;
const CLIFF_BEHIND = 80, CLIFF_DEPTH_LO = 0.008, CLIFF_DEPTH_HI = 0.045;
/**
 * 岩の硬さ（崖ごとの中くらいの凸凹の原因）：硬い岩は低い側へ張り出し、柔らかい所は削れて台の方へ下がる。
 * 柔らかい岩の広がる所（硬さの大きなむら）では、崖が崩れて低くなり、足元に石が溜まる。
 * HARD_BIG・HARD_FINE は硬さの大きなむらと細かいむらの大きさ、CLIFF_JUT は張り出し・下がりのいちばん大きい幅、
 * FALL_LO〜HI は崩れ始める大きなむらの硬さ（これより柔らかいほど崩れる）、FALL_DIP は崩れきった所で壁が低くなる割合。
 * 崩れ具合は大きなむらだけで、幅を持って変える：急に変えると、崩れた所の脇で、通れる台の上に段差ができた。
 */
const HARD_BIG = 150, HARD_FINE = 45, FALL_LO = 0.22, FALL_HI = 0.4, FALL_DIP = 0.35;
/** 切り立った壁の厚み（等高線をはさむ幅）。通れない帯（幅 HT の 2 倍）の真ん中に収める。 */
export const CLIFF_WALL = 6;
/**
 * 柔らかさ（SOFT_LO〜HI の硬さを、柔らかい〜硬いに当てる。崩れた所はいちばん柔らかい）。柔らかい崖ほど、落ちた土と石が足元に
 * 裾（壁の下の端から低い側への、なだらかな坂）を作る。硬い崖には裾がなく、壁がそのまま地面に立つ。裾は塞いだ帯の中に収める
 * （CLIFF_APRON が壁の下の端からの長さのいちばん長い所、APRON_H が壁の高さに対する裾の高さのいちばん高い所）。
 */
const SOFT_LO = 0.36, SOFT_HI = 0.5, APRON_H = 0.14;
/**
 * 縁の小さな凸凹（崖ごとの大きな形とは別に、数単位ごとの乱れ。一本のきれいな線では定規で引いたように見えた）：
 * 壁の上の端は所々で欠けて低くなり（NOTCH_D〜NOTCH_D_SOFT が硬い〜柔らかい岩の深さのいちばん深い所、欠けは台の方へ NOTCH_BACK で消える）、
 * 足元には所々に落ちた土と石の小山ができる（硬い崖にもまばらに、柔らかい崖ほど多く。小山は裾と同じ形）。
 * NOTCH_SCALE・CONE_SCALE は欠けと小山の大きさ。
 */
const NOTCH_SCALE = 6, NOTCH_D = 5, NOTCH_D_SOFT = 9, NOTCH_BACK = 4, CONE_SCALE = 9;
export const CLIFF_APRON = HT - CLIFF_WALL / 2 - 0.5;
/** 崖のない所の坂の、等高線から片側の長さ。 */
export const CLIFF_RAMP = 48;
/** これより低い壁は、人がまたいで見えるので塞がない。 */
export const CLIFF_STEP = 4;
/** 地面の見た目の高さの上限（等高線の数だけ持ち上がる）。 */
export const CLIFF_LIFT_MAX = CLIFF_RISE_HI * 2;
/** 勾配を測る幅の半分（地形の高さは粗いマスの間を直線でつないでいて、狭く測るとマスの境で折れる）。 */
const GRAD = 8;
/** 崖の向き（日の当たり方を決める）を測る幅の半分。縁の上で、粗いマスより広く測る（狭いと、マスの境で向きが跳ね、
 *  日を向くか背を向けるかの境で影が斑に入れ替わった）。 */
const FACE_GRAD = 16;
/** 物を探す粗いマス。 */
const BIN = 64;

/**
 * 崖のない時の見た目の高さ（CliffMap.lift の坂だけ）。崖を置く前に、集落の置き場の坂を測るのに使う。
 * 崖の物は集落から離して置くので、集落のまわりでは lift と、崖の張り出し（CLIFF_JUT）の分しか違わない。
 */
export function rampLift(t: Terrain, levels: readonly number[], x: number, y: number): number {
  const h = t.hAt(x, y);
  let g = -1, out = 0;
  for (const L of levels) {
    const dh = L - h;
    if (g < 0) {
      const gx = (t.hAt(x + GRAD, y) - t.hAt(x - GRAD, y)) / (GRAD * 2), gy = (t.hAt(x, y + GRAD) - t.hAt(x, y - GRAD)) / (GRAD * 2);
      g = Math.sqrt(gx * gx + gy * gy);
    }
    const v = g > 1e-9 ? dh / g : dh > 0 ? Infinity : -Infinity;
    if (v >= CLIFF_RAMP) continue;
    out += v <= -CLIFF_RAMP ? CLIFF_RISE : CLIFF_RISE * (0.5 - v / (2 * CLIFF_RAMP));
  }
  return out;
}

export class CliffMap {
  /**
   * 測った値：等高線から低い側への距離（台の上が負）・崖の高さ（1 がいっぱい）・低い側の向き（単位）・高さの勾配の大きさ・等高線の高さ・
   * 崖の面の向き（低い側。縁の上でなめらかに測った単位ベクトル）と、同じ所でなめらかに測った勾配の大きさ（日の当たり方と影に使う）。
   */
  v = 0; f = 0; nx = 0; ny = 0; g = 0; level = 0; fx = 0; fy = 0; fg = 0;
  /** 測った所の、壁が等高線から台の方へ下がる幅（張り出す所は負）・壁の高さ（ワールドの単位。崩れた分を引いた）・崩れ具合（0〜1。足元に石が溜まる）。 */
  jut = 0; rise = CLIFF_RISE; fall = 0;
  /** shape の結果（at・lift の途中で使う。呼んだ側は at の後の jut・rise・fall を見る）。 */
  sJut = 0; sRise = CLIFF_RISE; sFall = 0; sHard = 0.5; sSoft = 0; sNotch = 0; sApron = 0;
  /** 測った所の岩の硬さ（0〜1）・柔らかさ（0〜1）・裾の大きさ（0〜1。柔らかい崖の裾と、足元の小山）。 */
  hard = 0.5; soft = 0; apron = 0;
  private readonly seed: number;
  /** 測った等高線の番号（崖の物の level と同じ）。 */
  li = -1;
  private readonly bins = new Map<number, number[]>();
  private readonly cols: number;
  /**
   * 盛り土の丘（処刑場の丘）：頂 top の内は高さ h の平ら、裾 foot まで滑らかに下りる。崖ではないので塞がず、見た目だけ足す。
   * 崖は高地の大きな縁にだけ置く（小さな丘を崖で囲むと、飾りの縁取りに見えた）ので、丘は坂だけで作る。
   */
  mounds: readonly Mound[] = [];

  constructor(readonly terrain: Terrain, readonly levels: readonly number[], readonly props: readonly Prop[], worldW: number) {
    this.cols = Math.ceil(worldW / BIN);
    this.seed = terrain.seed;
    props.forEach((p, i) => {
      if (p.kind !== 'cliff') return;
      const k = Math.floor(p.x / BIN) + Math.floor(p.y / BIN) * this.cols;
      let b = this.bins.get(k);
      if (!b) this.bins.set(k, (b = []));
      b.push(i);
    });
  }

  hAt(x: number, y: number): number {
    return this.terrain.hAt(x, y);
  }

  /**
   * (x, y) を測る。いちばん近い等高線から vmax より遠いか、崖の物がそばにない（崖の高さが 0）なら false。
   * bare なら、崖の高さが 0 の所も測る（崖の途切れる先の、横から落ちる日の影を見る時）。
   * 等高線からの距離は、その点の高さと勾配から測る（近い所では等高線をまっすぐとみなす）。
   */
  at(x: number, y: number, vmax: number, bare = false): boolean {
    const t = this.terrain;
    const h = t.hAt(x, y);
    const gx = (t.hAt(x + GRAD, y) - t.hAt(x - GRAD, y)) / (GRAD * 2), gy = (t.hAt(x, y + GRAD) - t.hAt(x, y - GRAD)) / (GRAD * 2);
    const g = Math.sqrt(gx * gx + gy * gy);
    if (g < 1e-6) return false;
    let li = -1, bv = 0;
    const vm = vmax + CLIFF_JUT;
    for (let i = 0; i < this.levels.length; i++) {
      const v = (this.levels[i] - h) / g;
      if (v > vm || v < -vm) continue;
      if (li < 0 || Math.abs(v) < Math.abs(bv)) { li = i; bv = v; }
    }
    if (li < 0) return false;
    const nx = -gx / g, ny = -gy / g;
    // 等高線の上の点（ここから崖の物までの近さで、崖の高さを決める）。
    const rx = x - nx * bv, ry = y - ny * bv;
    const f = this.cover(rx, ry, li);
    if (f <= 0 && !bare) return false;
    this.shape(rx, ry, li, -nx, -ny);
    const ve = bv + this.sJut;
    if (ve > vmax || ve < -vmax) return false;
    const ax = t.hAt(rx - FACE_GRAD, ry) - t.hAt(rx + FACE_GRAD, ry), ay = t.hAt(rx, ry - FACE_GRAD) - t.hAt(rx, ry + FACE_GRAD);
    const al = Math.sqrt(ax * ax + ay * ay);
    this.fx = al > 0 ? ax / al : nx; this.fy = al > 0 ? ay / al : ny;
    this.fg = al > 0 ? al / (FACE_GRAD * 2) : g;
    this.jut = this.sJut; this.rise = this.sRise; this.fall = this.sFall; this.hard = this.sHard; this.soft = this.sSoft; this.apron = this.sApron;
    this.v = ve; this.f = f; this.nx = nx; this.ny = ny; this.g = g; this.level = this.levels[li]; this.li = li;
    return true;
  }

  /**
   * 等高線 li の上の点 (rx, ry) での崖の形を、sJut（壁が台の方へ下がる幅。張り出す所は負）・sRise（壁の高さ。崩れた分を引いた）・
   * sFall（崩れ具合）・sHard（硬さ）・sSoft（柔らかさ。崩れた所を含む）・sNotch（壁の上の端の欠けの深さ）・sApron（裾の大きさ）に入れる。
   * (ux, uy) は台の奥へ向かう単位ベクトル。
   */
  shape(rx: number, ry: number, li: number, ux: number, uy: number): void {
    const t = this.terrain;
    const big = fbm(rx / HARD_BIG, ry / HARD_BIG, this.seed + 8801, 2);
    const hard = big * 0.5 + fbm(rx / HARD_FINE, ry / HARD_FINE, this.seed + 8803, 2) * 0.5;
    this.sJut = Math.max(-1, Math.min(1, (0.5 - hard) / 0.2)) * CLIFF_JUT;
    const fall = smooth((FALL_HI - big) / (FALL_HI - FALL_LO));
    const depth = smooth((t.hAt(rx + ux * CLIFF_BEHIND, ry + uy * CLIFF_BEHIND) - this.levels[li] - CLIFF_DEPTH_LO) / (CLIFF_DEPTH_HI - CLIFF_DEPTH_LO));
    this.sRise = (CLIFF_RISE_LO + (CLIFF_RISE_HI - CLIFF_RISE_LO) * depth) * (1 - FALL_DIP * fall);
    this.sFall = fall;
    this.sHard = hard;
    const soft = Math.max(fall, smooth((SOFT_HI - hard) / (SOFT_HI - SOFT_LO)));
    this.sSoft = soft;
    const nn = fbm(rx / NOTCH_SCALE, ry / NOTCH_SCALE, this.seed + 8805, 2);
    this.sNotch = smooth((nn - 0.55) / 0.3) * (NOTCH_D + (NOTCH_D_SOFT - NOTCH_D) * soft);
    const cn = fbm(rx / CONE_SCALE, ry / CONE_SCALE, this.seed + 8807, 2);
    this.sApron = Math.max(soft, 0.7 * smooth((cn - 0.62 + 0.2 * soft) / 0.15));
  }

  /** 等高線 li の上の点 (x, y) での崖の高さ（1 がいっぱい。物の並びの途切れる先で 0 まで下がる）。 */
  cover(x: number, y: number, li: number): number {
    const d = this.nearest(x, y, li, CLIFF_FULL + CLIFF_FADE);
    return Math.min(1, (CLIFF_FULL + CLIFF_FADE - d) / CLIFF_FADE);
  }

  /** 等高線 li の、片付けていない崖の物のうち、いちばん近いものまでの距離（r より遠ければ r）。 */
  private nearest(x: number, y: number, li: number, r: number): number {
    let best = r;
    const c0 = Math.floor((x - r) / BIN), c1 = Math.floor((x + r) / BIN), r0 = Math.floor((y - r) / BIN), r1 = Math.floor((y + r) / BIN);
    for (let cy = r0; cy <= r1; cy++)
      for (let cx = c0; cx <= c1; cx++) {
        const b = this.bins.get(cx + cy * this.cols);
        if (!b) continue;
        for (const i of b) {
          const p = this.props[i];
          if (p.hidden || p.level !== li) continue;
          const dx = p.x - x, dy = p.y - y;
          if (dx > best || dx < -best || dy > best || dy < -best) continue;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < best) best = d;
        }
      }
    return best;
  }

  /**
   * 崖の通れない帯：壁を真ん中に、両側へ HT まで（壁とその上下の縁）。描く壁の高さ（rise に、崖の高さ f の 2 乗をかける。崖の消える先で、
   * 壁が坂へなだらかに変わる）が、人がまたいで見える高さ（CLIFF_STEP）より高い所だけ塞ぐ。壁は帯の真ん中に立つので、帯の外に立つ人は壁にかからない。
   * v・f・rise は at で測った値。
   */
  static blocks(v: number, f: number, rise: number): boolean {
    return CliffMap.tall(f, rise) && v >= -HT && v <= HT;
  }

  /** 描く壁の高さ（rise に崖の高さ f の 2 乗をかける）が、人がまたいで見える高さ（CLIFF_STEP）より高いか。 */
  static tall(f: number, rise: number): boolean {
    return f * f * rise > CLIFF_STEP;
  }

  /**
   * 塞ぐ高さの壁（blocks と同じ高さの決まり）の中か。等高線からの距離 v は高さと勾配からの見積もりで、勾配の変わる所では
   * 本当の距離とずれるので、帯（±HT）の外と測った所でも壁にかかることがある。通れるマスが壁にかからないかを確かめるのに使う（world.ts の eachCliffCell は、角の距離の幅で同じことを見る）。
   */
  static inWall(v: number, f: number, rise: number): boolean {
    return CliffMap.tall(f, rise) && v > -CLIFF_WALL / 2 && v < CLIFF_WALL / 2;
  }

  /** (x, y) が崖の帯（崖が低くなって消える先も含む）から m より近いか。崖の上に物を置かないために使う。 */
  onBand(x: number, y: number, m: number): boolean {
    if (!this.at(x, y, HT + m)) return false;
    return this.f > 0.01 && this.v > -HT - m && this.v < HT + m;
  }

  /**
   * 地面の見た目の高さ（ワールドの単位。描くだけで、歩く・当たるは平らなまま）。等高線ごとに、高い側を CLIFF_RISE 持ち上げる。
   * 崖のある所は等高線の上で切り立った壁（幅 CLIFF_WALL）、崖のない所（峠・崖の消える先・片付けた崖）は等高線をまたぐ
   * なだらかな坂（幅 CLIFF_RAMP の 2 倍）にし、その間は崖の高さで混ぜる。通れる所どうしで高さが跳ばないように、
   * 跳ぶのは塞いだ帯の中だけにする（blocks）。
   */
  lift(x: number, y: number, wall?: CliffWall): number {
    const t = this.terrain;
    if (wall) { wall.d = -CLIFF_RAMP; wall.a = 0; wall.v = CLIFF_RAMP; wall.nx = 0; wall.ny = 0; wall.hard = 0.5; }
    const h = t.hAt(x, y);
    let gx = 0, gy = 0, g = -1, out = 0;
    for (let i = 0; i < this.levels.length; i++) {
      const dh = this.levels[i] - h;
      if (g < 0) {
        gx = (t.hAt(x + GRAD, y) - t.hAt(x - GRAD, y)) / (GRAD * 2); gy = (t.hAt(x, y + GRAD) - t.hAt(x, y - GRAD)) / (GRAD * 2);
        g = Math.sqrt(gx * gx + gy * gy);
      }
      // 等高線から低い側への距離（台の上が負）。勾配のない所は、高い側か低い側かだけ。
      const v0 = g > 1e-9 ? dh / g : dh > 0 ? Infinity : -Infinity;
      if (v0 >= CLIFF_RAMP + CLIFF_JUT) continue;
      if (v0 <= -CLIFF_RAMP - CLIFF_JUT) { out += CLIFF_RISE; continue; }
      const ux = gx / g, uy = gy / g, rx = x + ux * v0, ry = y + uy * v0;
      this.shape(rx, ry, i, ux, uy);
      // 壁は岩の硬さで、等高線から台の方へ下がり、低い側へ張り出す。
      const v = v0 + this.sJut;
      if (v >= CLIFF_RAMP) continue;
      if (v <= -CLIFF_RAMP) { out += CLIFF_RISE; continue; }
      // 崖の高さ f の所は、壁のある形 cliff と、壁のない坂を f の 2 乗で混ぜる（崖の消える先で、壁が坂へなだらかに変わる）。
      // 壁のある形：低い側は 0（柔らかい崖は足元に裾）、壁、台は壁の高さから奥の CLIFF_RISE へなだらかに戻る。
      const W = this.sRise, top = -CLIFF_WALL / 2, bot = CLIFF_WALL / 2;
      const ap = this.sApron, al = CLIFF_APRON * ap, wb = al > 0.05 ? W * APRON_H * ap : 0, nt = this.sNotch;
      let cliff: number;
      if (v >= bot) { const u = al > 0.05 ? 1 - (v - bot) / al : 0; cliff = u > 0 ? wb * u * Math.sqrt(u) : 0; }
      else if (v > top) cliff = wb + ((W - nt - wb) * (bot - v)) / CLIFF_WALL;
      else cliff = W + (CLIFF_RISE - W) * smooth((top - v) / (CLIFF_RAMP + top)) - nt * Math.max(0, 1 - (top - v) / NOTCH_BACK);
      const ramp = 0.5 - v / (2 * CLIFF_RAMP);
      const f = Math.max(0, this.cover(rx, ry, i)), a = f * f;
      out += a * cliff + (1 - a) * CLIFF_RISE * ramp;
      // 壁の内側からの近さ（壁の中が正。等高線からの距離なので、描くメッシュの上で直線に近く、縁がまっすぐ引ける）。
      const d = CLIFF_WALL / 2 - Math.abs(v);
      if (wall && a > 0.02 && d > wall.d) { wall.d = d; wall.a = a; wall.v = v; wall.nx = gx / g; wall.ny = gy / g; wall.hard = this.sHard; }
    }
    return out + this.moundAt(x, y);
  }

  /** 盛り土の丘の高さ（丘の外は 0）。 */
  moundAt(x: number, y: number): number {
    let out = 0;
    for (const m of this.mounds) {
      const dx = x - m.x, dy = y - m.y;
      if (dx > m.foot || dx < -m.foot || dy > m.foot || dy < -m.foot) continue;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d >= m.foot) continue;
      out += m.h * smooth((m.foot - d) / (m.foot - m.top));
    }
    return out;
  }
}

/** 盛り土の丘（CliffMap.mounds）。 */
export interface Mound {
  x: number;
  y: number;
  top: number;
  foot: number;
  h: number;
}

/**
 * lift が添えて返す、いちばん近い壁：d は壁の内側からの近さ（壁の中が正）、a は壁の立ち具合（0〜1）、
 * v はその等高線からの距離（台の上が負）、(nx, ny) は台の方へ向かう向き（v が減る向き）、hard はその崖の岩の硬さ。
 */
export interface CliffWall {
  d: number;
  a: number;
  v: number;
  nx: number;
  ny: number;
  hard: number;
}

/** 0〜1 に収めて、両端をなだらかにする。 */
function smooth(t: number): number {
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return t * t * (3 - 2 * t);
}
