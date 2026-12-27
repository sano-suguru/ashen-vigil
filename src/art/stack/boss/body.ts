// 主の体を組む共通の骨組み。主はふつうの敵を引き伸ばさず、一体ずつ専用の姿をここから組む（設計書「場所」）。
// 単位は主人公と同じ（腰 14.8・肩 25・頭 28）。大きさは焼く細かさ r で変えるので、大きい主ほど細部が増える。
import { Model, Part, add, laid, lerp3, type Mat, type Ramp, type V3 } from '../kit';
import { fallBack } from './fall';
import { Arm, mul, norm } from '../arms';

export type BossPose = 'idle' | 'walk' | 'attack' | 'sweep' | 'chop' | 'slam' | 'guard' | 'kneel' | 'rise' | 'run' | 'rear' | 'stomp' | 'bash' | 'heave' | 'downbeat' | 'upbeat' | 'doused' | 'pour' | 'chart' | 'reel' | 'unveil' | 'grab' | 'horn' | 'crouch' | 'backhand' | 'bite' | 'feed' | 'chain' | 'trail' | 'call' | 'leap' | 'hang' | 'spill' | 'stagger' | 'down';
/** 主の絵。n は姿ごとの枚数で、書かない姿は attack で描く。打つ姿は 0 構え始め・1 溜め切り・2 当たる瞬間・3 振り抜き。 */
export interface BossArt {
  display?: number;
  r: number;
  half: number;
  height: number;
  /** 腕を伸ばした一振りだけ描画範囲を広げる。待機中まで長柄の振り幅を確保しない。 */
  span?: Partial<Record<BossPose, number>>;
  mats: Mat[];
  n: Partial<Record<BossPose, number>>;
  make(m: Model, pose: BossPose, f: number): void;
  /** down を、立った姿を寝かせて作る。 */ laid?: number }

export const R = (a: number, b: number, c: number, d: number): Ramp => [a, b, c, d];
/** 1 段目から順に、素材の表を作る。番号は arms.ts の素材（1..31）と重ならない 32 から。 */
export const at0 = 32;

export interface Rig { /** 腰を落とす深さ。 */ drop: number; /** 前への傾き。 */ lean: number; /** 胴のひねり（右肩が引けると負）。 */ twist: number; footR: V3; footL: V3; handR: V3; handL: V3; dir: V3; edge: V3; /** うつむき。 */ nod: number; /** 布や鎖の揺れ。 */ sway: number; kneel?: boolean }
export const rig = (o: Partial<Rig> = {}): Rig => ({ drop: 0.6, lean: 0.08, twist: 0, footR: [-3, -1.4, 0], footL: [3, 1.8, 0], handR: [-7.4, 2.4, 14], handL: [7, 3, 15], dir: [-0.2, 0.3, 0.92], edge: [0, 1, 0], nod: 0, sway: 0.4, ...o });
/** 歩く足（4 枚）。 */
export function stride(g: Rig, f: number, len = 4.6, lift = 2): void {
  const a = (f / 4) * 6.2832, s = Math.sin(a + 0.4), c = Math.cos(a + 0.4);
  g.footR = [g.footR[0], s * len, Math.max(0, c) * lift]; g.footL = [g.footL[0], -s * len, Math.max(0, -c) * lift]; g.drop += Math.abs(s) * 0.8; g.twist -= s * 0.14; g.sway = 1 + Math.abs(s);
}
/** 両手の大物を振る四枚。薙ぐ・叩き割る・下から掬う。 */
export function heavySwing(kind: 'sweep' | 'chop' | 'rise', f: number): Rig {
  const g = rig({ footL: [3.4, [2.4, 1.6, 6, 6.4][f], 0], footR: [-3.4, [-2.2, -3, -4.6, -4.8][f], 0], drop: [1, 1.6, 2.6, 2.8][f], sway: [0.4, 0, 2.6, 1.6][f] });
  const set = (h: V3, d: V3, e: V3, tw: number, ln: number): void => { g.handR = h; g.dir = d; g.edge = e; g.twist = tw; g.lean = ln; };
  if (kind === 'sweep') { if (f === 0) set([-6.6, 0, 18], [-0.72, -0.62, 0.28], [-0.6, 0.8, 0], -0.55, 0.02); else if (f === 1) set([-6.4, -4, 19.6], [-0.4, -0.9, 0.16], [-0.9, 0.4, 0], -1, -0.06); else if (f === 2) set([-0.4, 9, 18.4], [0.16, 0.98, -0.04], [1, -0.1, 0], 0.15, 0.3); else set([6.4, 4.4, 16.4], [0.93, -0.32, -0.16], [-0.3, -0.95, 0], 0.95, 0.2); }
  else if (kind === 'chop') { if (f === 0) set([-2.2, 3, 26], [-0.06, -0.34, 0.94], [0, 0.94, 0.34], -0.1, -0.08); else if (f === 1) set([-1.4, -2.6, 30.4], [0, -0.84, 0.54], [0, 0.54, 0.84], 0, -0.28); else if (f === 2) set([-0.8, 9, 14], [0.02, 0.94, -0.32], [0, -0.32, -0.94], 0, 0.5); else { set([-0.8, 8.4, 11.6], [0.02, 0.9, -0.42], [0, -0.42, -0.9], 0, 0.56); g.drop = 3.6; } }
  else { if (f === 0) set([-5, -2, 13], [-0.4, -0.7, -0.5], [0, -0.6, 0.8], -0.5, 0.2); else if (f === 1) set([-5, -4.4, 12], [-0.2, -0.94, -0.26], [0, -0.3, 0.95], -0.8, 0.28); else if (f === 2) set([-1, 8.6, 20], [0.1, 0.8, 0.6], [0, -0.6, 0.8], 0.2, -0.02); else set([2.4, 4, 29], [0.2, -0.1, 0.97], [0, -1, 0], 0.5, -0.2); }
  g.handL = add(g.handR, mul(norm(g.dir), 4.4)); return g;
}
/** のけぞり（2 枚）。 */
export const reel = (f: number, o: Partial<Rig> = {}): Rig => rig({ lean: -0.3 - f * 0.08, drop: 1.6 + f, footR: [-3.6, -4, 0], footL: [3.6, 2.4, 0], handR: [-10, 0, 18], dir: [-0.6, 0.3, -0.74], handL: [9.6, 1, 22], nod: -0.3, sway: -1, ...o });

export interface Dims { hip: number; waist: number; sho: number; head: number; /** 肩の半分の幅。 */ wide: number }
type At = (x: number, y: number, z: number) => number;
/** 骨組みに肉を付ける。胴と頭は、立った姿の座標で書けば、傾きとひねりに従って回る。 */
export class Body {
  constructor(readonly m: Model, readonly g: Rig, readonly d: Dims = { hip: 14.8, waist: 17.4, sho: 25, head: 28.2, wide: 7.4 }) {}
  private tw(z: number): number { return this.g.twist * Math.max(0, Math.min(1, (z - this.d.hip) / (this.d.sho - this.d.hip))); }
  /** 胴の中の点を世界へ。 */
  T(p: V3): V3 { const { g, d } = this, a = this.tw(p[2]), c = Math.cos(a), s = Math.sin(a), x = p[0] * c - p[1] * s, y = p[0] * s + p[1] * c, z = p[2] - d.hip, ca = Math.cos(g.lean), sa = Math.sin(g.lean); return [x, y * ca + z * sa, d.hip - y * sa + z * ca - g.drop]; }
  Ti(x: number, y: number, z: number): V3 { const { g, d } = this, q = z + g.drop - d.hip, ca = Math.cos(g.lean), sa = Math.sin(g.lean), y0 = y * ca - q * sa, z0 = d.hip + y * sa + q * ca, a = -this.tw(z0), c = Math.cos(a), s = Math.sin(a); return [x * c - y0 * s, x * s + y0 * c, z0]; }
  private neck(): V3 { const { d } = this, g = this.g, z = d.head - 1.6 - d.hip, ca = Math.cos(g.lean), sa = Math.sin(g.lean); return [0, z * sa, d.hip + z * ca - g.drop]; }
  /** 頭の座標（首の付け根が head - 1.6）。胴のひねりには付いて行かず、前を見る。 */
  H(p: V3): V3 { const n = this.neck(), a = this.g.nod + this.g.lean * 0.35, c = Math.cos(a), s = Math.sin(a), z = p[2] - this.d.head + 1.6; return [p[0] + n[0], p[1] * c + z * s + n[1], -p[1] * s + z * c + n[2]]; }
  Hi(x: number, y: number, z: number): V3 { const n = this.neck(), a = -(this.g.nod + this.g.lean * 0.35), c = Math.cos(a), s = Math.sin(a), y0 = y - n[1], z0 = z - n[2]; return [x - n[0], y0 * c + z0 * s, -y0 * s + z0 * c + this.d.head - 1.6]; }
  /** 胴の座標で塗る。 */
  torso(lo: V3, hi: V3, f: At, part: Part = Part.Body, thin = false): void {
    const c = this.T([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]), q = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + 1.5;
    this.m.fill(part, [c[0] - q, c[1] - q, c[2] - q], [c[0] + q, c[1] + q, c[2] + q], (x, y, z) => { const p = this.Ti(x, y, z); return p[0] < lo[0] || p[0] > hi[0] || p[1] < lo[1] || p[1] > hi[1] || p[2] < lo[2] || p[2] > hi[2] ? 0 : f(p[0], p[1], p[2]); }, thin);
  }
  head(lo: V3, hi: V3, f: At, part: Part = Part.Head, thin = false): void {
    const c = this.H([(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]), q = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + 1;
    this.m.fill(part, [c[0] - q, c[1] - q, c[2] - q], [c[0] + q, c[1] + q, c[2] + q], (x, y, z) => { const p = this.Hi(x, y, z); return p[0] < lo[0] || p[0] > hi[0] || p[1] < lo[1] || p[1] > hi[1] || p[2] < lo[2] || p[2] > hi[2] ? 0 : f(p[0], p[1], p[2]); }, thin);
  }
  /** 太さの変わる柱（高さごとの半幅と半奥行き）を胴の座標で。 */
  barrel(z0: number, z1: number, w: (k: number) => readonly [number, number], col: number | At, part: Part = Part.Body, pow = 2.6): void {
    let a = 0, b = 0; for (let i = 0; i <= 10; i++) { const [x, y] = w(i / 10); a = Math.max(a, x); b = Math.max(b, y); }
    this.torso([-a, -b, z0], [a, b, z1], (x, y, z) => { const [p, q] = w((z - z0) / (z1 - z0)); return Math.abs(x / p) ** pow + Math.abs(y / q) ** pow > 1 ? 0 : typeof col === 'number' ? col : col(x, y, z); }, part);
  }
  tcap(a: V3, b: V3, r: number, mat: number, part: Part = Part.Body): void { this.m.cap(part, this.T(a), this.T(b), r, mat, r < 0.8); }
  hcap(a: V3, b: V3, r: number, mat: number, part: Part = Part.Head): void { this.m.cap(part, this.H(a), this.H(b), r, mat, r < 0.8); }
  hball(c: V3, rx: number, ry: number, rz: number, mat: number | At, part: Part = Part.Head): void { this.head([c[0] - rx, c[1] - ry, c[2] - rz], [c[0] + rx, c[1] + ry, c[2] + rz], (x, y, z) => (((x - c[0]) / rx) ** 2 + ((y - c[1]) / ry) ** 2 + ((z - c[2]) / rz) ** 2 > 1 ? 0 : typeof mat === 'number' ? mat : mat(x, y, z)), part); }
  eyes(x: number, y: number, z: number, mat: number, n: V3 = [0, 1, 0]): void { for (const s of [-1, 1]) this.m.feature(this.H([s * x, y, z]), n, mat, false); }
  /** 脚。膝は前へ曲がり、足首から先は boot。 */
  legs(o: { thigh: number; shin: number; mat: number; low?: number; boot: number; foot?: number; hipX?: number }): void {
    const { g, d, m } = this;
    for (const s of [-1, 1] as const) {
      const part = s < 0 ? Part.LegR : Part.LegL, ft = s < 0 ? g.footR : g.footL, top: V3 = [s * (o.hipX ?? 2.8), 0, d.hip - g.drop], ank: V3 = [ft[0], ft[1], ft[2] + 2.2], mid = lerp3(top, ank, 0.5), knee: V3 = g.kneel ? [ft[0] * 1.1, 4.4, 2.4] : [mid[0] + s * 0.5, mid[1] + 1.4 + g.drop * 0.9, mid[2] + 0.4], fk = o.foot ?? 2;
      if (g.kneel) { m.cap(part, top, knee, o.thigh, o.mat); m.cap(part, knee, [ft[0] * 1.1, -4.4, 2], o.shin, o.low ?? o.mat); m.cap(part, [ft[0] * 1.1, -4.4, 2], [ft[0] * 1.1, -6, 1.4], fk * 0.9, o.boot); continue; }
      m.cap(part, top, knee, o.thigh, o.mat); m.cap(part, knee, ank, o.shin, o.low ?? o.mat); m.cap(part, [ft[0], ft[1] - 0.6, ft[2] + 1.5], [ft[0] + s * 0.4, ft[1] + 3, ft[2] + 1.2], fk * 0.8, o.boot); m.cap(part, add(ank, [0, 0, 2.4]), ank, o.shin * 1.08, o.boot);
    }
  }
  /** 腕。肩から肘、手まで。返すのは肘。 */
  arm(s: -1 | 1, o: { up: number; fore: number; mat: number; low?: number; hand: number; fist?: number; out?: number; hand3?: V3 }): V3 {
    const { g, d, m } = this, part = s < 0 ? Part.ArmR : Part.ArmL, sh = this.T([s * d.wide, 0, d.sho - 1]), h = o.hand3 ?? (s < 0 ? g.handR : g.handL), mid = lerp3(sh, h, 0.5), el = add(mid, [s * (o.out ?? 1.4), -1, -1.2]);
    m.ell(part, sh, o.up * 1.3, o.up * 1.2, o.up * 1.2, o.mat); m.cap(part, sh, el, o.up, o.mat); m.cap(part, el, h, o.fore, o.low ?? o.mat); const q = o.fist ?? 1.5; m.ell(part, h, q, q, q, o.hand); return el;
  }
  hold(o: V3 = this.g.handR, d: V3 = this.g.dir, e: V3 = this.g.edge, part: Part = Part.ItemR): Arm { return new Arm(this.m, part, o, d, e); }
  /** 点を結んだ、垂れる鎖や縄。 */
  line(ps: readonly V3[], r: number, mat: number | ((i: number) => number), part: Part = Part.Extra): void { let k = 0; for (let i = 0; i + 1 < ps.length; i++) { const n = Math.max(1, Math.round(Math.hypot(ps[i + 1][0] - ps[i][0], ps[i + 1][1] - ps[i][1], ps[i + 1][2] - ps[i][2]) / 1.1)); for (let j = 0; j < n; j++) this.m.cap(part, lerp3(ps[i], ps[i + 1], j / n), lerp3(ps[i], ps[i + 1], (j + 0.7) / n), r, typeof mat === 'number' ? mat : mat(k++), true); } }
}

/** 主の立体を作る（姿ごとにキャッシュする）。 */
const models = new Map<string, Model>();
export function bossModel(id: string, a: BossArt, pose: BossPose, f: number): Model {
  const key = `${id}:${pose}:${f}`; let m = models.get(key);
  if (m) { models.delete(key); models.set(key, m); return m; }
  m = new Model(a.r, a.mats, a.span?.[pose] ?? a.half, a.height);
  if (pose === 'down' && a.laid) {
    // 膝をついた人は膝を畳んだまま倒れ込み、横になる間に初めて脚が伸びる。
    a.make(m, pose, a.n.kneel ? f : 0);
    m = f + 1 < a.n.down! ? fallBack(m, f ? 1.04 : 0.42) : laid(m, a.laid);
  } else a.make(m, pose, f);
  // 土地を越えて全姿勢の三次元配列を抱え込まない。焼いた絵は別のキャッシュに残る。
  if (models.size >= 42) models.delete(models.keys().next().value!);
  models.set(key, m); return m;
}
