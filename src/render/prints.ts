import type { Scene } from './scene';
// 雪の上の足跡。歩いた者の足元に小さなくぼみを残し、すぐに薄れて消える。描くだけの物で、ゲームの状態にも保存にも持たない。
// 雪のない所（地面の見える所・水・氷・橋）には残さない。どこに雪があるかは、地面を焼く時と同じ決まり（snow.ts）で見る。
// 跡の形は歩く者で変える（人の靴・蹄・肉球・兎の跳ね跡・鳥の三本指・屍者の引きずった筋。
// どれも同じ点だと、誰が通ったのか読めない）。形は歩いた向きに沿わせ、
// 地面の上で回すので、カメラを回しても地面に刻まれたままに見える。
import type { Camera } from './camera';

/** 一つの足跡が見えている秒数と、そのうち薄れていく秒数。 */
const LIFE = 2.6, FADE = 1.4;
/** 足跡の数の上限（多い時は古い物から捨てる）。 */
const MAX = 500;
/** 一フレームでこれより遠くへ動いた者は、歩いたのではなく移った（入れ替わり・扉を出た）とみて、そこまでの足跡を残さない。 */
const JUMP = 30;
/**
 * 一フレームの間にゲームがこれより長く（秒）進んだ時（休む間の早送り）は、足跡を残さないフレームにする（間に歩いた道が分からず、前の所から一直線の跡になる）。
 * ふだんのループはフレームを 0.05 秒で切り、1/60 秒刻みで進めるので、重い画面でも 4/60 秒ほどまでしか進まない。
 * 休む間は 1/30 秒刻みなので、三回で起きたフレームから早送りとみる（二回までは、ふだんの重いフレームと見分けられず、違いも目に見えない）。
 */
export const RUSH_SEC = 0.08;
/** これより速く動く者は走っているとみて、速いほど一歩を長くする（走った跡は歩幅が広い）。 */
const WALK_PACE = 40, RUN_PACE = 90, RUN_STRIDE = 1.5;

/** 跡の種類：人の靴・二つに割れた蹄・肉球・兎の跳ね跡・鳥の三本指・虫の細かい点・足を引きずった筋。 */
export type Feet = 'boot' | 'hoof' | 'paw' | 'hop' | 'bird' | 'bug' | 'drag';

/** 種類ごとの一歩の長さと左右の開き（地面の単位）。兎は四つ足をそろえて跳ぶので、左右に分けない。 */
const GAIT: Record<Feet, { stride: number; spread: number }> = {
  boot: { stride: 7, spread: 1.6 },
  hoof: { stride: 5, spread: 1.5 },
  paw: { stride: 5, spread: 1.6 },
  hop: { stride: 8, spread: 0 },
  bird: { stride: 3, spread: 0.8 },
  bug: { stride: 2, spread: 1.5 },
  drag: { stride: 5, spread: 1.6 },
};

/**
 * 跡の形：歩いた向きに沿った位置（前が正）・横の位置・濃さ（0 は深い所、1 はふつう、2 は掘った雪が盛り上がった明るい縁）。
 * 単位は地面のドットで、一つの跡を数ドットの塊にする（人の背丈に比べて小さすぎると、形がつぶれてどれも同じ点になる）。
 * 引きずった筋は形ではなく、一歩ぶんの長さの溝として描く。
 */
const SHAPE: Record<Exclude<Feet, 'drag'>, readonly (readonly [number, number, number])[]> = {
  // 靴：歩く向きに細長く、体重の乗るかかとが深い。細いつま先の先に、蹴り出した雪の縁。
  boot: [[-1.5, -0.5, 0], [-1.5, 0.5, 0], [-0.5, -0.5, 1], [-0.5, 0.5, 1], [0.5, -0.5, 1], [0.5, 0.5, 1], [1.5, 0, 1], [2.5, 0, 2]],
  // 蹄：二つに割れた細長い跡が、間を空けて並ぶ。
  hoof: [[0, -1, 0], [1, -1, 1], [0, 1, 0], [1, 1, 1]],
  // 肉球：大きな掌の跡と、その前に間を空けて並ぶ三つの指の跡。
  paw: [[-0.5, -0.5, 0], [-0.5, 0.5, 0], [0.5, -0.5, 1], [0.5, 0.5, 1], [2, -1.5, 1], [2.5, 0, 1], [2, 1.5, 1]],
  // 兎：大きな後ろ足が前に二つ並び、小さな前足が後ろに縦に並ぶ。
  hop: [[0, -1, 0], [1, -1, 1], [0, 1, 0], [1, 1, 1], [-2.5, 0, 1], [-4, 0.3, 1]],
  // 鳥：後ろの一点から、前へ開いた三本の指。
  bird: [[0, 0, 0], [1, -1, 1], [1.5, 0, 1], [1, 1, 1]],
  // 虫：細かい点が、狭い歩幅で左右二列に並ぶ。
  bug: [[0, 0, 1]],
};
/** 濃さごとの色と、不透明さ。 */
const TONE: readonly (readonly [string, number])[] = [['84,96,124', 0.85], ['104,116,142', 0.7], ['230,236,244', 0.4]];
/** 引きずった筋は浅いので、足跡より淡い。 */
const DRAG_ALPHA = 0.55;
/**
 * 足跡を残す雪の厚さの下限と、残す点の割合の下限（ごく薄い雪やまだらな雪には残さない。地面の見える所に、跡の点だけが散らばって見える）。
 * 雪のない点だけを落とすので、雪の縁では跡の一部が欠ける。
 */
const MIN_DEPTH = 0.2, MIN_SHARE = 0.5;
const NO_DOTS: number[] = [];

/** 足跡：置いた所と時刻・形・向き・引きずった筋の長さと、描く点（地面のドットの x, y, 濃さ, 不透明さの倍率を並べたもの。雪のある点だけ）。 */
type Print = { x: number; y: number; t: number; feet: Feet; ux: number; uy: number; len: number; dots: number[] };
/**
 * 歩く者ごとの記録：最後に足を置いた所・次の足の左右・前のフレームの位置と時刻・ならした速さ・
 * 見え始めた（または遠くへ移った）所と、そこから筋が二歩ぶん届くまで離れていないか・最後に見えた更新の番号。
 */
type Step = { x: number; y: number; side: number; lx: number; ly: number; t: number; pace: number; ox: number; oy: number; fresh: boolean; seen: number };

/** 足跡を残す者：位置と、跡の種類。 */
export type Walker = { key: object; x: number; y: number; feet: Feet };

export class SnowPrints {
  private prints: Print[] = [];
  private steps = new WeakMap<object, Step>();
  private frame = 0;

  /** 復元した人物に同じ順で歩幅の履歴を対応付ける。 */
  motion(walkers: object[]) {
    return structuredClone({ prints: this.prints, frame: this.frame, steps: walkers.map(w => this.steps.get(w)) });
  }

  resume(state: ReturnType<SnowPrints['motion']>, walkers: object[]): void {
    const { prints, frame, steps } = structuredClone(state);
    this.prints = prints;
    this.frame = frame;
    this.steps = new WeakMap();
    steps.forEach((s, i) => { if (s && walkers[i]) this.steps.set(walkers[i], s); });
  }

  /**
   * 今フレームの歩く者から足跡を足し、古い足跡を捨てる。snowAt は地面のドット（整数の座標）の雪の厚さ（0 なら雪がない）。
   * jitter は 0..1 の乱数（歩幅と開きと向きの小さな揺れ。描くだけの揺れなので、ゲームの Rng は使わない）。gameDt は前の描画からゲームが進んだ秒数（分からなければ省く）。
   */
  update(now: number, walkers: Iterable<Walker>, snowAt: (dotX: number, dotY: number) => number, jitter: () => number = Math.random, gameDt = 0): void {
    // 早送りの間は、その前に残した足跡も消す（歩いた者はとうに離れていて、誰もいない所に跡だけが残って見える）。
    if (gameDt > RUSH_SEC) { this.prints.length = 0; this.skip(); return; }
    const ps = this.prints;
    let drop = 0;
    while (drop < ps.length && now - ps[drop].t > LIFE) drop++;
    if (drop) ps.splice(0, drop);
    const frame = ++this.frame;
    for (const w of walkers) {
      const s = this.steps.get(w.key);
      // 前の更新で見えていなかった者（起き上がった・門から出た・画面に入った）は、ここで初めて現れたとみる
      // （見えない間の記録のままだと、まだ歩いていない所から足跡がつながる）。
      if (!s || s.seen !== frame - 1) { this.steps.set(w.key, { x: w.x, y: w.y, side: 1, lx: w.x, ly: w.y, t: now, pace: 0, ox: w.x, oy: w.y, fresh: true, seen: frame }); continue; }
      s.seen = frame;
      const moved = Math.hypot(w.x - s.lx, w.y - s.ly), dt = now - s.t;
      s.lx = w.x; s.ly = w.y; s.t = now;
      if (moved > JUMP) { s.x = w.x; s.y = w.y; s.pace = 0; s.ox = w.x; s.oy = w.y; s.fresh = true; continue; }
      // 歩く速さはならして見る（フレームごとの揺れで歩幅が跳ねないように）。
      if (dt > 0) s.pace += (moved / dt - s.pace) * Math.min(1, dt * 4);
      const dx = w.x - s.x, dy = w.y - s.y, d = Math.hypot(dx, dy);
      const g = GAIT[w.feet];
      const run = Math.min(1, Math.max(0, (s.pace - WALK_PACE) / (RUN_PACE - WALK_PACE)));
      const stride = g.stride * (1 + (RUN_STRIDE - 1) * run);
      // 一歩ずつの揺れ（同じ間隔・同じ開きで並ぶと、ミシン目のように見える）。
      if (d < stride * 0.88) continue;
      // 一フレームに何歩も進んだ時（重い画面）も、歩いた分だけ一歩ずつ置く。
      const ux = dx / d, uy = dy / d;
      let gone = 0;
      for (;;) {
        const step = stride * (0.88 + jitter() * 0.24);
        if (gone + step > d) break;
        gone += step;
        const fx = s.x + ux * gone, fy = s.y + uy * gone;
        const sp = g.spread * (0.8 + jitter() * 0.4) * s.side;
        const px = fx - uy * sp, py = fy + ux * sp;
        // 向きは歩いた向きから少し揺らし、人の靴はつま先を外へ開く。
        const turn = (jitter() - 0.5) * 0.2 + (w.feet === 'boot' ? 0.12 * s.side : 0);
        const c = Math.cos(turn), sn = Math.sin(turn);
        const vx = ux * c - uy * sn, vy = ux * sn + uy * c;
        if (g.spread) s.side = -s.side;
        // 引きずった筋は、同じ足の前の一歩からつなぐ（左右交互に置くので、一本の筋は二歩ぶん）。
        // 現れた所からまだそれだけ離れていない時は、そこまでにする（まだ通っていない後ろの雪に筋を引かない。
        // 筋はまっすぐ後ろへ引くので、歩いた道のりではなく、現れた所からのまっすぐな距離で抑える）。
        // 一度二歩ぶん離れたら、もう抑えない（戻ってきて現れた所を通る時に、筋が途切れないように）。
        let len = step * 2;
        if (s.fresh) {
          const far = Math.hypot(fx - s.ox, fy - s.oy);
          if (far < len) len = far; else s.fresh = false;
        }
        const dots = shapeDots(px, py, w.feet, vx, vy, len, snowAt);
        if (dots.length) ps.push({ x: px, y: py, t: now, feet: w.feet, ux: vx, uy: vy, len, dots });
      }
      s.x += ux * gone; s.y += uy * gone;
    }
    if (ps.length > MAX) ps.splice(0, ps.length - MAX);
  }

  /** 足跡を残さないフレーム（雪のない日・時の流れる間・景色だけを描く間・早送りしたフレーム）。その間に動いた者は、次に残す時に初めて現れたとみる。 */
  skip(): void { this.frame++; }

  /** 描く（地面の上、人物より下）。足跡は地面のドットを単位にした点で描く。 */
  draw(ctx: Scene, cam: Camera, now: number, view: { x0: number; y0: number; x1: number; y1: number }): void {
    const ps = this.prints;
    if (!ps.length) return;
    // 地面は斜めから見下ろすので、ドットは縦が縮んで映る。足跡の点も地面のドットと同じ縦横の大きさにする
    // （正方形の点で描くと、横に並んだ点が縦に重なり、蹄や指の形がつぶれる）。
    const o = cam.toScreen(0, 0, 0), ex = cam.toScreen(1, 0, 0), ey = cam.toScreen(0, 1, 0);
    const pw = Math.max(1, Math.round(Math.max(Math.abs(ex.x - o.x), Math.abs(ey.x - o.x))));
    const ph = Math.max(1, Math.round(Math.max(Math.abs(ex.y - o.y), Math.abs(ey.y - o.y))));
    // 点は世界の地面のドット（1 単位）に合わせて置く（画面のピクセルに合わせると、カメラを少し動かした時に地面の上を這って見える）。
    const dot = (wx: number, wy: number, tone: number, a: number) => {
      const s = cam.toScreen(wx + 0.5, wy + 0.5, 0);
      const [rgb, k] = TONE[tone];
      ctx.fillStyle = `rgba(${rgb},${k * a})`;
      ctx.fillRect(Math.round(s.x - pw / 2), Math.round(s.y - ph / 2), pw, ph);
    };
    for (const p of ps) {
      if (p.x < view.x0 || p.x > view.x1 || p.y < view.y0 || p.y > view.y1) continue;
      const age = now - p.t, a = age < LIFE - FADE ? 1 : Math.max(0, (LIFE - age) / FADE);
      if (a <= 0) continue;
      if (cam.buried(p.x, p.y) > 0.5) continue; // 手前の持ち上がった台に隠れた足跡は、台の上に描かない
      const d = p.dots;
      for (let i = 0; i < d.length; i += 4) dot(d[i], d[i + 1], d[i + 2], a * d[i + 3]);
    }
  }
}

/**
 * 一つの足跡の点を、雪のある点だけ並べる（x, y, 濃さ, 不透明さの倍率）。点は地面のドットに丸め、雪の有無もそのドットで見る
 * （跡の中心だけで見ると、形の端や筋の尾が氷や橋、地面の見える所にはみ出す）。置く時に一度だけ見て記録し、描く時は見ない。
 */
function shapeDots(x: number, y: number, feet: Feet, ux: number, uy: number, len: number, snowAt: (x: number, y: number) => number): number[] {
  const out: number[] = [], seen: number[] = [];
  const put = (wx: number, wy: number, tone: number, k: number) => {
    const dx = Math.floor(wx), dy = Math.floor(wy);
    // 同じドットに二つの点が落ちたら、二度見ずに深い方（濃さの番号の小さい方）を残す（雪のないドットも一度だけ数える）。
    for (let i = 0; i < seen.length; i += 2) if (seen[i] === dx && seen[i + 1] === dy) {
      for (let j = 0; j < out.length; j += 4) if (out[j] === dx && out[j + 1] === dy && tone < out[j + 2]) out[j + 2] = tone;
      return;
    }
    seen.push(dx, dy);
    if (snowAt(dx, dy) > MIN_DEPTH) out.push(dx, dy, tone, k);
  };
  if (feet === 'drag') {
    // 足を引きずった筋：一歩前の所から、いまの所までつながった浅い溝。前の端ほど深い。
    const n = Math.max(1, Math.round(len));
    for (let i = 0; i <= n; i++) {
      const b = -len * (i / n);
      put(x + ux * b, y + uy * b, i < 2 ? 0 : 1, DRAG_ALPHA);
    }
    return out.length * 2 >= seen.length * MIN_SHARE * 4 ? out : NO_DOTS;
  }
  // 横の向き（歩いた向きの左）。
  const sx = -uy, sy = ux;
  for (const [f, sd, tone] of SHAPE[feet]) put(x + ux * f + sx * sd, y + uy * f + sy * sd, tone, 1);
  return out.length * 2 >= seen.length * MIN_SHARE * 4 ? out : NO_DOTS;
}
