// 地面の見た目の高さ（world/cliffs.ts の CliffMap.lift）を、描くたびに測り直さないよう、粗いマスごとに測ってキャッシュする。
// 描くだけに使う（歩く・当たるは平らなまま）。崖を片付けると高さが変わるので、チャンクを焼き直す時にキャッシュした所を捨てる（forget）。
// 坂に物を建てた・取り払った時（土台。下）も高さが変わるので、setPads がキャッシュした所を捨てる（地面のメッシュだけを作り直す）。
import { CLIFF_WALL as CLIFF_WALL_, type CliffMap, type CliffWall } from '../world/cliffs';
import { valueNoise as valueNoise_ } from '../core/rng';
import { pieceBase as pieceBase_ } from './pieces';
import { isGate as isGate_ } from '../game/buildings';
import type { Building } from '../game/types';
import type { Terrace } from '../world/world';

/** キャッシュする一枚の広さ（ワールドの単位）と、その中で測る間隔。崖の壁（幅 6）が段々に見えないよう、細かく測る。 */
const TILE = 64, STEP = 2, N = TILE / STEP + 1;
/** キャッシュする壁の一点あたりの数の個数（CliffWall の d, a, v, nx, ny, hard）。 */
const WS = 6;
// 地面のメッシュを作るループで使うので、ローカル変数にコピーする（Vitest が import した値をプロパティ参照に変換して遅くならないように）。
const valueNoise = valueNoise_, CLIFF_WALL = CLIFF_WALL_, pieceBase = pieceBase_, isGate = isGate_;
/**
 * 坂に建てた物の土台（畑なら段畑）。物の下とまわりの PAD_MARGIN（戸口まで）を、その中のいちばん高い所の高さにならし、低い側へ下ろす。
 * 高い所に合わせるので、物の下より高い地面が物の手前に来ることはなく、物が一直線に切り落とされない
 * （高い所と低い所の真ん中に合わせて高い側を削ると、削った側がカメラの手前に来た時、その縁で物の手前が隠れた）。
 * 下ろす所は、段の高い所ほど石積み、低い所ほど草の土手にする（高い段は土では支えられない）。土手と石積みの替わり目は場所ごとになだらかに揺らす。
 * 畑と墓地は、長く耕すうちに土がずれてできる段（リンチェット）なので、よほど高い段のほかは土手にする（PAD_STONE_FIELD）。
 * 石積みは幅 PAD_BANK の切り立った壁で、崖の壁と同じメッシュで塗る（groundgl.ts。崖の岩の硬さ 0〜1 の外の PAD_HARD〜PAD_HARD + 1 を、土台を示す値にする）ため、
 * 幅は崖の壁の厚み（CLIFF_WALL）に合わせる。土手はそれより PAD_EARTH 倍まで広いなだらかな坂にする。
 * 定規で引いた四角に見えないよう、角を PAD_ROUND で丸め、縁を PAD_WOBBLE だけ場所ごとになだらかに出入りさせる。PAD_STEP より低い段は石を積まない。
 */
const PAD_MARGIN = 9, PAD_BANK = CLIFF_WALL, PAD_EARTH = 3, PAD_STEP = 2, PAD_ROUND = 7, PAD_WOBBLE = 3.5, PAD_WOBBLE_SIZE = 11;
/** 土台の四角（物と PAD_MARGIN）から、下ろす所が届くいちばん外まで。 */
const PAD_REACH = PAD_BANK * PAD_EARTH + PAD_WOBBLE;
/** 石積みか土手かの揺れの大きさ（ワールドの単位）と、石積みになりきる段の高さ。 */
const PAD_STONE_SIZE = 17, PAD_STONE_TALL = 22, PAD_STONE_FIELD = 44;
/**
 * 門の土台の、通り抜ける向き（門の内と外）の縁は、石積みや土手の段にせず、道のなだらかな坂で下ろす（段にすると、門をくぐる道を段が横切り、
 * 毎日通る人が段を上り下りして見えた）。坂の傾きは GATE_RAMP_SLOPE までにし、長さは GATE_RAMP までにする（それより高い段は急な坂になる）。
 * 柵の続く向きの縁は、ほかの土台と同じく下ろす。
 */
const GATE_RAMP_SLOPE = 0.3, GATE_RAMP = 90;
export const PAD_HARD = 2;

/**
 * 台（World.terraces）の縁に地面から立つ物。土台を据えない：据えると台より低い土台になり、台の縁をその高さへ押さえて削る（padLift）。
 * 擁壁と大階段は地面から台の上まで積んだモデルで、台の縁の石積みを隠す。
 */
const AT_DECK_EDGE = new Set<Building['type']>(['sanctumwall', 'grandstair', 'colossus']);

/** 土台を据える物か（padSpots の選び方）。 */
export function padded(b: Building): boolean {
  return b.progress > 0 && !pieceBase(b.type) && !AT_DECK_EDGE.has(b.type);
}

/**
 * 土台を据える物のキー（かき混ぜた番号の和と、数）。建物は足す・除く・建て始める（進み具合が 0 から上がる）ほかには、
 * 位置も大きさも変わらないので、これが変わらなければ padSpots の答えも変わらない（renderer.ts が毎フレーム見る）。
 */
export function padsKey(list: readonly Building[]): number {
  // 番号をかき混ぜてから足す（番号をそのまま足すと、除いた物と建て始めた物の番号の和が同じ時に見落とす）。
  let sum = 0, n = 0;
  for (const b of list) if (padded(b)) { sum = (sum + Math.imul(b.id ^ 0x5bd1e995, 0x9e3779b1)) | 0; n++; }
  return sum * 4099 + n;
}

/**
 * 建物の一覧から、土台を据える物を選ぶ。柵・石壁と柵の踏み台は輪に沿って長く並ぶので据えず、坂では切って立てる（render/pieces.ts）。
 * 建て始める前の予定地にも据えない（何もない坂に、ならした段が先に現れないように）。
 */
export function padSpots(list: readonly Building[], terraces: readonly Terrace[] = []): PadSpot[] {
  const out: PadSpot[] = [];
  // 台は建物と番号が重ならないよう、負の番号にする。
  // 台の w・d は台の上の面の広さ（土台は物のまわりに PAD_MARGIN を足すので、その分を引いて渡す）。
  terraces.forEach((t, i) => out.push({ id: -1 - i, x: t.x, y: t.y, rot: t.rot, w: t.w - PAD_MARGIN * 2, d: t.d - PAD_MARGIN * 2, field: false, deck: true, raise: t.raise }));
  for (const b of list) {
    if (!padded(b)) continue;
    out.push({ id: b.id, x: b.x, y: b.y, rot: b.rot, w: b.w, d: b.d, field: b.type === 'farm' || b.type === 'graveplot', ramp: isGate(b.type) });
  }
  return out;
}

/** 土台を据える物（中心・向き・幅と奥行き）。ramp は門（通り抜ける向きの縁を坂で下ろす：GATE_RAMP）。 */
export interface PadSpot { id: number; x: number; y: number; rot: number; w: number; d: number; field: boolean; ramp?: boolean; deck?: boolean; raise?: number }
/**
 * deck は台（World.terraces）。raise は、台が載る所（下の台か地面）より持ち上げる高さ。
 * on は、中心がその上に載るいちばん内の台（載る物は台の高さより下げない。台の上の台は、下の台の高さに raise を足す）。
 * level はならす高さ（初めて使う時に levelOf で測る。それまでは NaN）。off は崖の壁にかかって土台を据えない物（levelOf が決める）。
 * tiles はかかる一枚の番号（padTiles から外す時に使う）。ramp は門の土台（GATE_RAMP）。rPos・rNeg は v の正・負の側の坂の長さ、
 * ePos・eNeg はその側の縁の線の上の地面の高さを、門柱の外の土手の届く所まで等しい間で測った物（どれも levelOf が決める）。
 */
interface Pad { map: CliffMap; deck: boolean; raise: number; on: Pad | null; tall: number; x: number; y: number; c: number; s: number; hw: number; hd: number; ramp: boolean; rPos: number; rNeg: number; ePos: Float64Array; eNeg: Float64Array; level: number; off: boolean; x0: number; y0: number; x1: number; y1: number; key: string; tiles: number[] }

export class LiftField {
  private readonly tiles = new Map<number, Float32Array>();
  /** 壁（CliffWall の d, a, v, nx, ny, hard を並べる）。描くメッシュを作る時だけ使うので、別に保持する。 */
  private readonly walls = new Map<number, Float32Array>();
  /** 一枚ごとの、キャッシュした点のいちばん高い所（at は点の間を直線でつなぐので、一枚の中の at はこれを超えない）。 */
  private readonly tops = new Map<number, number>();
  private readonly cols: number;
  /** 土台（物の番号ごと）と、一枚ごとにかかる土台。 */
  private readonly pads = new Map<number, Pad>();
  private readonly padTiles = new Map<number, Pad[]>();

  constructor(private map: CliffMap, readonly w: number, readonly h: number) {
    this.cols = Math.ceil(w / TILE) + 1;
  }

  /** 同じ地形へ撮り直しで戻った時。次に崖を片付けた時の測り直しには、新しい世界の崖を使う。 */
  rebind(map: CliffMap): void {
    this.map = map;
    for (const p of this.pads.values()) p.map = map;
  }

  /** (x, y) の地面の高さ（キャッシュした点の間は直線でつなぐ）。 */
  at(x: number, y: number): number {
    if (x < 0) x = 0; else if (x > this.w) x = this.w;
    if (y < 0) y = 0; else if (y > this.h) y = this.h;
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    const t = this.tile(tx, ty);
    const fx = (x - tx * TILE) / STEP, fy = (y - ty * TILE) / STEP;
    let i = Math.floor(fx), j = Math.floor(fy);
    if (i >= N - 1) i = N - 2;
    if (j >= N - 1) j = N - 2;
    const u = fx - i, v = fy - j, k = i + j * N;
    const a = t[k] + (t[k + 1] - t[k]) * u, b = t[k + N] + (t[k + N + 1] - t[k + N]) * u;
    return a + (b - a) * v;
  }

  /** 矩形 (x0, y0)〜(x1, y1) の中の at のいちばん高い所（一枚ごとの上限をまとめた、それ以上にはならない値）。 */
  maxIn(x0: number, y0: number, x1: number, y1: number): number {
    const tx0 = Math.floor(clampTo(x0, this.w) / TILE), tx1 = Math.floor(clampTo(x1, this.w) / TILE);
    const ty0 = Math.floor(clampTo(y0, this.h) / TILE), ty1 = Math.floor(clampTo(y1, this.h) / TILE);
    let top = -Infinity;
    for (let ty = ty0; ty <= ty1; ty++)
      for (let tx = tx0; tx <= tx1; tx++) {
        const key = tx + ty * this.cols;
        let m = this.tops.get(key);
        if (m === undefined) { this.tile(tx, ty); m = this.tops.get(key)!; }
        if (m > top) top = m;
      }
    return top;
  }

  /** 測る間隔の点の上の高さ（x, y は STEP の倍数）。チャンクのメッシュの頂点に使う。 */
  atGrid(x: number, y: number): number {
    if (x < 0) x = 0; else if (x > this.w) x = this.w;
    if (y < 0) y = 0; else if (y > this.h) y = this.h;
    const tx = Math.min(Math.floor(x / TILE), Math.floor(this.w / TILE)), ty = Math.min(Math.floor(y / TILE), Math.floor(this.h / TILE));
    const t = this.tile(tx, ty);
    const i = Math.round((x - tx * TILE) / STEP), j = Math.round((y - ty * TILE) / STEP);
    return t[Math.min(N - 1, i) + Math.min(N - 1, j) * N];
  }

  /** 測る間隔の点の上の壁（x, y は STEP の倍数）。out に入れて返す。 */
  wallGrid(x: number, y: number, out: CliffWall): CliffWall {
    if (x < 0) x = 0; else if (x > this.w) x = this.w;
    if (y < 0) y = 0; else if (y > this.h) y = this.h;
    const tx = Math.min(Math.floor(x / TILE), Math.floor(this.w / TILE)), ty = Math.min(Math.floor(y / TILE), Math.floor(this.h / TILE));
    const key = tx + ty * this.cols;
    let t = this.walls.get(key);
    if (!t) {
      t = new Float32Array(N * N * WS);
      const m = this.map, x0 = tx * TILE, y0 = ty * TILE, w: CliffWall = { d: 0, a: 0, v: 0, nx: 0, ny: 0, hard: 0.5 }, pads = this.padTiles.get(key);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = x0 + i * STEP, y = y0 + j * STEP, base = m.lift(x, y, w);
        if (pads) padWall(pads, x, y, base, w);
        const o = (i + j * N) * WS;
        t[o] = w.d; t[o + 1] = w.a; t[o + 2] = w.v; t[o + 3] = w.nx; t[o + 4] = w.ny; t[o + 5] = w.hard;
      }
      this.walls.set(key, t);
    }
    const k = Math.min(N - 1, Math.round((x - tx * TILE) / STEP)) + Math.min(N - 1, Math.round((y - ty * TILE) / STEP)) * N;
    const o = k * WS;
    out.d = t[o]; out.a = t[o + 1]; out.v = t[o + 2]; out.nx = t[o + 3]; out.ny = t[o + 4]; out.hard = t[o + 5];
    return out;
  }

  /** キャッシュせずに測る（メッシュの点を壁の折れ目へ寄せた所の高さ）。 */
  exact(x: number, y: number, wall?: CliffWall): number {
    const base = this.map.lift(x, y, wall);
    const list = this.padTiles.get(this.keyOf(x, y));
    if (!list) return base;
    if (wall) padWall(list, x, y, base, wall);
    return padLift(list, x, y, base);
  }

  /**
   * 土台を据える物の一覧に合わせる。増えた・消えた・動いた物の土台を直し、高さの変わる範囲を返す（呼ぶ側が地面を焼き直す）。
   */
  setPads(spots: readonly PadSpot[]): { x0: number; y0: number; x1: number; y1: number }[] {
    const out: { x0: number; y0: number; x1: number; y1: number }[] = [];
    const seen = new Set<number>();
    for (const sp of spots) {
      seen.add(sp.id);
      const key = `${sp.x},${sp.y},${sp.rot},${sp.w},${sp.d},${sp.field},${!!sp.ramp},${!!sp.deck},${sp.raise ?? 0}`;
      const had = this.pads.get(sp.id);
      if (had && had.key === key) continue;
      if (had) { this.unindex(had); out.push(had); }
      const p = this.makePad(sp, key);
      this.pads.set(sp.id, p);
      this.index(p);
      out.push(p);
    }
    for (const [id, p] of this.pads) if (!seen.has(id)) { this.pads.delete(id); this.unindex(p); out.push(p); }
    // 台の上に載る物を決め直す（台が増えた・消えた・載る物が動いた時に、載る物の高さが変わる）。
    const decks = [...this.pads.values()].filter((p) => p.deck);
    for (const p of this.pads.values()) {
      // 重なった台（台の上の台）の上では、中心を含むいちばん内（狭い）の台に載る。
      let on: Pad | null = null;
      for (const q of decks)
        if (q !== p && q.hw * q.hd > p.hw * p.hd && Math.abs((p.x - q.x) * q.c + (p.y - q.y) * q.s) < q.hw && Math.abs(-(p.x - q.x) * q.s + (p.y - q.y) * q.c) < q.hd && (!on || q.hw * q.hd < on.hw * on.hd)) on = q;
      if (on === p.on) continue;
      p.on = on; p.level = NaN;
      if (!out.includes(p)) out.push(p);
    }
    // ほかの土台のならす高さは崖だけで測るので、キャッシュした高さを捨てるだけで、測り直さない。
    for (const r of out) this.drop(r.x0, r.y0, r.x1, r.y1);
    return out.map((r) => ({ x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1 }));
  }

  private makePad(sp: PadSpot, key: string): Pad {
    const c = Math.cos(sp.rot), s = Math.sin(sp.rot), hw = sp.w / 2 + PAD_MARGIN, hd = sp.d / 2 + PAD_MARGIN, ramp = !!sp.ramp;
    const rv = ramp ? Math.max(PAD_REACH, GATE_RAMP) : PAD_REACH; // 奥行きの向き（v）に下ろす所が届く長さ
    // 囲む四角は、levelOf が崖の壁を探す四角（土台の四角を下ろす所の届くまで広げ、向きに合わせて回した物）を囲む。
    const ex = Math.abs(c) * (hw + PAD_REACH) + Math.abs(s) * (hd + rv), ey = Math.abs(s) * (hw + PAD_REACH) + Math.abs(c) * (hd + rv);
    return { map: this.map, deck: !!sp.deck, raise: sp.raise ?? 0, on: null, tall: sp.deck ? 1 : sp.field ? PAD_STONE_FIELD : PAD_STONE_TALL, x: sp.x, y: sp.y, c, s, hw, hd, ramp, rPos: 0, rNeg: 0, ePos: NO_EDGE, eNeg: NO_EDGE, level: NaN, off: false, x0: sp.x - ex, y0: sp.y - ey, x1: sp.x + ex, y1: sp.y + ey, key, tiles: [] };
  }

  private keyOf(x: number, y: number): number {
    return Math.floor(clampTo(x, this.w) / TILE) + Math.floor(clampTo(y, this.h) / TILE) * this.cols;
  }

  private index(p: Pad): void {
    for (let ty = Math.floor(clampTo(p.y0, this.h) / TILE); ty <= Math.floor(clampTo(p.y1, this.h) / TILE); ty++)
      for (let tx = Math.floor(clampTo(p.x0, this.w) / TILE); tx <= Math.floor(clampTo(p.x1, this.w) / TILE); tx++) {
        const k = tx + ty * this.cols;
        const l = this.padTiles.get(k);
        if (l) l.push(p); else this.padTiles.set(k, [p]);
        p.tiles.push(k);
      }
  }

  private unindex(p: Pad): void {
    for (const k of p.tiles) {
      const l = this.padTiles.get(k);
      const i = l ? l.indexOf(p) : -1;
      if (i < 0) continue;
      l!.splice(i, 1);
      if (!l!.length) this.padTiles.delete(k);
    }
    p.tiles.length = 0;
  }

  /**
   * 範囲にかかるキャッシュした所と、範囲にかかる土台のならす高さを捨てる（崖を片付けた時）。
   * 測り直す土台が範囲の外までかかっていれば、その所も捨て、高さの変わりうる範囲（範囲と土台を囲む四角）を返す。
   */
  forget(x0: number, y0: number, x1: number, y1: number): { x0: number; y0: number; x1: number; y1: number } {
    const r = { x0, y0, x1, y1 };
    for (const p of this.pads.values()) if (p.x1 >= x0 && p.x0 <= x1 && p.y1 >= y0 && p.y0 <= y1 && p.level === p.level) {
      p.level = NaN;
      r.x0 = Math.min(r.x0, p.x0); r.y0 = Math.min(r.y0, p.y0); r.x1 = Math.max(r.x1, p.x1); r.y1 = Math.max(r.y1, p.y1);
    }
    this.drop(r.x0, r.y0, r.x1, r.y1);
    return r;
  }

  /** 測り直せる高さと壁の覚えだけを手放す（土台を据え直さない）。 */
  drop(x0: number, y0: number, x1: number, y1: number): void {
    for (let ty = Math.floor(y0 / TILE) - 1; ty <= Math.floor(y1 / TILE) + 1; ty++)
      for (let tx = Math.floor(x0 / TILE) - 1; tx <= Math.floor(x1 / TILE) + 1; tx++) { this.tiles.delete(tx + ty * this.cols); this.walls.delete(tx + ty * this.cols); this.tops.delete(tx + ty * this.cols); }
  }

  private tile(tx: number, ty: number): Float32Array {
    const key = tx + ty * this.cols;
    let t = this.tiles.get(key);
    if (t) return t;
    t = new Float32Array(N * N);
    const m = this.map, x0 = tx * TILE, y0 = ty * TILE, pads = this.padTiles.get(key);
    let top = -Infinity;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = i + j * N, x = x0 + i * STEP, y = y0 + j * STEP;
      t[k] = m.lift(x, y);
      if (pads) t[k] = padLift(pads, x, y, t[k]);
      if (t[k] > top) top = t[k];
    }
    this.tiles.set(key, t);
    this.tops.set(key, top);
    return t;
  }
}

/** 土台からの外への距離（土台の上は 0 以下）と、土台へ向かう向き。角は丸め、縁は場所ごとに出入りさせる。 */
function padDist(p: Pad, x: number, y: number, n?: { x: number; y: number }): number {
  const dx = x - p.x, dy = y - p.y, u = dx * p.c + dy * p.s, v = -dx * p.s + dy * p.c;
  const ou = Math.abs(u) - (p.hw - PAD_ROUND), ov = Math.abs(v) - (p.hd - PAD_ROUND);
  const out = Math.hypot(Math.max(0, ou), Math.max(0, ov));
  const e = (out > 0 ? out : Math.max(ou, ov)) - PAD_ROUND - wobble(x, y);
  if (n) {
    // 土台へ向かう向き（外の点から、丸めた土台のいちばん近い点へ。中の点は、近い縁の向き）。
    let gu: number, gv: number;
    if (out > 0) { gu = -Math.sign(u) * Math.max(0, ou); gv = -Math.sign(v) * Math.max(0, ov); }
    else if (ou > ov) { gu = -Math.sign(u); gv = 0; } else { gu = 0; gv = -Math.sign(v); }
    const l = Math.hypot(gu, gv) || 1;
    n.x = (gu * p.c - gv * p.s) / l; n.y = (gu * p.s + gv * p.c) / l;
  }
  return e;
}

/** 土台の縁の出入り（padDist から引く）。 */
function wobble(x: number, y: number): number {
  return (valueNoise(x / PAD_WOBBLE_SIZE, y / PAD_WOBBLE_SIZE, 917) - 0.5) * 2 * PAD_WOBBLE;
}

/**
 * 土台をならす高さ：土台の上のいちばん高い所（崖の高さだけで測る。ほかの土台には重ねない。崖の壁の中は測らない）。
 * 世界の建物すべての土台を一度に測ると重いので、その土台にかかる所を初めて描く時に測る。
 * 土台か下ろす所が崖の壁にかかる物は、土台を据えない（off。土台は崖のない坂のためのもので、崖の際では
 * 崖の上の物の土台が崖の壁を越えて下へ広がったり、崖の下の物が崖の高さまで上がったりする）。
 * それでも高さは測っておき、近くの高い土台の土手をその高さで押さえる（padLift）。
 */
const LW: CliffWall = { d: 0, a: 0, v: 0, nx: 0, ny: 0, hard: 0 };
function levelOf(p: Pad): number {
  if (p.level === p.level) return p.level;
  let hi = -Infinity, off = false;
  for (let v = -p.hd - PAD_REACH; v <= p.hd + PAD_REACH + 1e-6; v += STEP) for (let u = -p.hw - PAD_REACH; u <= p.hw + PAD_REACH + 1e-6; u += STEP) {
    LW.d = -1; LW.a = 0;
    const l = p.map.lift(p.x + u * p.c - v * p.s, p.y + u * p.s + v * p.c, LW);
    if (LW.d > 0 && LW.a > 0.15) { off = true; continue; }
    if (l > hi && Math.abs(u) <= p.hw + 1e-6 && Math.abs(v) <= p.hd + 1e-6) hi = l;
  }
  p.off = off;
  p.level = (hi === -Infinity ? p.map.lift(p.x, p.y) : hi) + p.raise;
  // 台に載る物は台の高さに、台の上の台は下の台の高さに raise を足した高さにそろえる
  // （地面のいちばん高い所で測ると、台の縁に地面から積んだ擁壁の上と台の高さが、坂の分だけずれた）。
  if (p.on && !p.on.off) p.level = p.deck ? levelOf(p.on) + p.raise : Math.max(p.level, levelOf(p.on));
  // 崖の際で土台を据えない門は、坂も測らない（使わない）。
  if (p.ramp && !p.off) { p.ePos = edgeOf(p, 1); p.eNeg = edgeOf(p, -1); p.rPos = rampOf(p, 1, p.ePos); p.rNeg = rampOf(p, -1, p.eNeg); }
  return p.level;
}

/**
 * 門の土台の、v の sg の側の縁の線の上の地面の高さ（坂の各点で測り直さないよう、先に測っておく）。門柱の外の土手の届く所まで、
 * u = -(hw + PAD_REACH) から等しい間で並べる（門柱の外の土手も、同じ u の縁からの段で下ろし、門の面で高さを跳ばせない）。
 */
const NO_EDGE = new Float64Array(0);
function edgeOf(p: Pad, sg: number): Float64Array {
  const a = p.hw + PAD_REACH, n = Math.ceil((2 * a) / STEP) + 1, out = new Float64Array(n), v = sg * p.hd;
  for (let i = 0; i < n; i++) { const u = -a + (2 * a * i) / (n - 1); out[i] = p.map.lift(p.x + u * p.c - v * p.s, p.y + u * p.s + v * p.c); }
  return out;
}

/** 縁の線の上の地面の高さ（edgeOf）の、u の所の値（間は直線でつなぐ。届く所の外は端の値）。 */
function edgeAt(p: Pad, e: Float64Array, u: number): number {
  const a = p.hw + PAD_REACH, f = Math.max(0, Math.min(e.length - 1, ((u + a) * (e.length - 1)) / (2 * a))), i = Math.min(e.length - 2, Math.floor(f));
  return e[i] + (e[i + 1] - e[i]) * (f - i);
}

/**
 * 門の土台の、v の sg の側の坂の長さ。門の幅のうちいちばん大きい縁の段から一度だけ決める（点ごとの地面で決めると、急な地面では
 * 坂が伸びきって地面より高い土手の道になった。真ん中の段で決めると、柵に沿って下る地面では門柱の脇の坂が急になった）。
 * 坂の届く所（坂の両脇の土手まで）に崖の壁があれば、その手前で終える（崖の壁を坂で埋めない）。
 */
function rampOf(p: Pad, sg: number, edge: Float64Array): number {
  let lo = Infinity;
  for (let u = -p.hw; u <= p.hw + 1e-6; u += STEP) lo = Math.min(lo, edgeAt(p, edge, u));
  const R = rampLen(p.level - lo), side = p.hw + PAD_REACH;
  for (let t = PAD_REACH; t < R; t += STEP)
    for (let u = -side; u <= side + 1e-6; u += STEP) {
      LW.d = -1; LW.a = 0;
      const v = sg * (p.hd + t);
      p.map.lift(p.x + u * p.c - v * p.s, p.y + u * p.s + v * p.c, LW);
      if (LW.d > 0 && LW.a > 0.15) return t - STEP;
    }
  return R;
}

/** 下ろす所の石積みらしさ 0..1（1 は石積み、0 は土手）。段が高いほど石積みに寄り、tall の高さで石積みになりきる。 */
function stoniness(x: number, y: number, step: number, tall: number): number {
  const m = (valueNoise(x / PAD_STONE_SIZE, y / PAD_STONE_SIZE, 929) - 0.5) * 0.9 + step / tall;
  return m < 0 ? 0 : m > 1 ? 1 : m;
}

/** 下ろす所の幅（石積みは PAD_BANK、土手ほど広い）。 */
function bankOf(m: number): number {
  return PAD_BANK * (1 + (PAD_EARTH - 1) * (1 - m));
}

/**
 * 土台の高さが物の敷地へ届かないよう押さえる所：低い土台の物の縁から PAD_MARGIN - PAD_GAP の外で、幅 PAD_BANK の石積みで切る。
 * 物どうしは 10 ほどまで寄って建つ（village.ts の findSpot）ので、押さえは縁の揺れを除いた形で測り、隣の物の縁より手前で終える。
 */
const PAD_GAP = PAD_MARGIN - 3;
/** padLift が石積みで押さえた所（押さえた土台、押さえる前の高さ、押さえの石積みの下の縁からの距離）。 */
interface Cap { q: Pad | null; h: number; e: number }
const NO_CAP: Cap = { q: null, h: 0, e: 0 };
let ES = new Float64Array(64);

/**
 * 土台にならした高さ（base は崖だけの高さ）。土台が重なる所は、いちばん高い土台にする（どの土台の高さも途切れずにつながり、
 * 地面を上げるだけなので、土台の間で高さが跳ばない）。
 * ただ、高い土台の土手は広いので、そのままでは近くの低い物の敷地まで上げて物を沈める。低い土台の物のまわりは、物の縁の少し外から
 * 低い土台の高さへ急に下ろす（物の裏に石積みの擁壁が立つ。cap に押さえた所を返し、padWall が石積みに塗る）。
 */
function padLift(list: readonly Pad[], x: number, y: number, base: number, cap: Cap = NO_CAP): number {
  let h = base;
  const n = list.length;
  if (n > ES.length) ES = new Float64Array(n * 2);
  for (let i = 0; i < n; i++) {
    const p = list[i];
    if (x < p.x0 || x > p.x1 || y < p.y0 || y > p.y1) { ES[i] = NaN; continue; }
    const e = padDist(p, x, y), l = padHeight(p, x, y, base, e);
    ES[i] = e + wobble(x, y);
    if (l > h) h = l;
  }
  let c = Infinity, cq: Pad | null = null, ce = 0;
  for (let i = 0; i < n; i++) {
    const e = ES[i];
    if (e !== e) continue;
    const q = list[i];
    // 台は押さえない（台の上の台や、台に寄せて建つ物の土台が、低い台の高さへ下げられないように）。
    if (q.deck) continue;
    const l = levelOf(q);
    if (l >= h) continue;
    // e は縁の揺れを除いた距離。
    const ee = e + PAD_GAP, k = ee <= 0 ? l : ee >= PAD_BANK ? h : l + ((h - l) * ee) / PAD_BANK;
    if (k < c) { c = k; cq = q; ce = ee; }
  }
  const out = c < h ? (c > base ? c : base) : h;
  if (cap !== NO_CAP) { cap.q = c < h && out > base ? cq : null; cap.h = h; cap.e = ce; }
  return out;
}

/** 一つの土台だけでならした高さ（土台の外は base。e は padDist）。 */
function padHeight(p: Pad, x: number, y: number, base: number, e: number): number {
  const level = levelOf(p);
  if (p.off) return base;
  // 門の土台は、坂の高さで決める（ならした高さより地面が高い坂の上り側でも、坂の段を地面までなだらかに減らす）。
  if (p.ramp) { gateAt(p, x, y, base); e = G.e; if (G.top <= base) return base; }
  else if (level <= base) return base;
  const top = p.ramp ? G.top : level;
  if (e <= 0) return top;
  const { m, W } = bankAt(p, x, y, top - base);
  if (e >= W) return base;
  // 土手は上と下の折れ目を丸める（石積みは切り立ったまま）。
  const t = e / W, k = t + (1 - m) * (t * t * (3 - 2 * t) - t);
  return top + (base - top) * k;
}

/**
 * 門の土台の形（GATE_RAMP）。土台の上は、通り抜ける向き（v）に土台の縁から坂の長さで地面へ下りる坂にし（上と下の折れ目は丸め、
 * 縁の出入りは付けない：道を波打たせない）、柵の続く向き（u）の縁からは、ほかの土台と同じく、その所の坂の高さから段で下ろす。
 * 門の縁で坂の高さはならした高さになるので、柵の続く向きの段は、門の脇から坂の両脇まで途切れずにつながる。
 * 柵の続く向きの縁は、角を丸めない（ほかの土台は定規で引いた四角に見えないよう角を丸めるが、門の土台の角は坂と柵の段の境で、
 * 丸めると門柱の脇で段が坂へ回り込む）。
 * G に、柵の続く向きの縁からの距離 e（縁の出入りを含む。土台と坂の上は 0 以下）、その所の坂の高さ top、坂の両脇を塗らない土手へ寄せる割合 k、
 * 柵の続く向きの縁へ向かう向き（nx, ny）を入れる。
 */
const G = { e: 0, top: 0, k: 0, nx: 0, ny: 0 };
function gateAt(p: Pad, x: number, y: number, base: number): void {
  const dx = x - p.x, dy = y - p.y, u = dx * p.c + dy * p.s, v = -dx * p.s + dy * p.c;
  const R = v >= 0 ? p.rPos : p.rNeg, dv = Math.abs(v) - p.hd, level = p.level;
  G.e = Math.abs(u) - p.hw - wobble(x, y);
  // 坂の両脇は、門から離れるほど、塗らないなだらかな土手にする（段のままでは、地面より少し高い道の両脇に、暗い段の面が長く続いた）。
  G.k = dv <= 0 ? 0 : smooth(Math.min(1, dv / PAD_REACH));
  // 坂は、門の縁の段（同じ u の縁の地面からの高さ）を、その所の地面の上で坂の長さのうちに 0 へ減らす
  // （地面の傾きに、坂の傾きを足すだけにする。ならした高さから地面へ下ろすと、地面の下る分まで坂が急になった）。
  if (dv <= 0) G.top = level;
  else if (dv >= R) G.top = base;
  else {
    G.top = base + Math.max(0, level - edgeAt(p, v >= 0 ? p.ePos : p.eNeg, u)) * (1 - smooth(dv / R));
  }
  const su = u < 0 ? 1 : -1;
  G.nx = su * p.c; G.ny = su * p.s;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

/** 下ろす所の石積みらしさ m と幅 W（門の坂の両脇は gateAt の後に呼ぶ。G.k の分だけ、塗らない土手へ寄せる）。 */
const BK = { m: 0, W: 0 };
function bankAt(p: Pad, x: number, y: number, step: number): { m: number; W: number } {
  const m = stoniness(x, y, step, p.tall);
  if (!p.ramp || G.k <= 0) { BK.m = m; BK.W = bankOf(m); return BK; }
  BK.m = m * (1 - G.k);
  BK.W = bankOf(BK.m); // 土手の幅のいちばん広い所まで（土台の囲む四角 PAD_REACH を越えない）
  return BK;
}

/** 高さ step の段を下ろす、門の坂の長さ。 */
function rampLen(step: number): number {
  return Math.min(GATE_RAMP, Math.max(bankOf(0), step / GATE_RAMP_SLOPE));
}

const PN = { x: 0, y: 0 }, CAP: Cap = { q: null, h: 0, e: 0 };
/**
 * 土台の石積みを、崖の壁と同じ形式のキャッシュ（CliffWall）に入れる。崖の壁より石積みの内側に近ければ、石積みにする。
 * 土台が重なる所は、高さを決めた（いちばん高い）土台の石積みだけを塗り、低い物の裏で押さえた所は擁壁の石積みに塗る。
 * v は崖と同じく高い側が負。硬さには、PAD_HARD に石積みらしさを足して入れる（groundgl.ts が土手と石積みを塗り分ける）。
 */
function padWall(list: readonly Pad[], x: number, y: number, base: number, w: CliffWall): void {
  const top = padLift(list, x, y, base, CAP);
  const half = PAD_BANK / 2;
  if (CAP.q) {
    const q = CAP.q, step = CAP.h - levelOf(q);
    const v = half - CAP.e, d = half - Math.abs(v);
    if (d > w.d) {
      padDist(q, x, y, PN);
      w.d = d; w.v = v; w.a = step < PAD_STEP ? 0 : Math.min(1, (step - PAD_STEP) / 6 + 0.3);
      w.nx = -PN.x; w.ny = -PN.y; w.hard = PAD_HARD + 1;
    }
  }
  for (const p of list) {
    if (x < p.x0 || x > p.x1 || y < p.y0 || y > p.y1) continue;
    let e = padDist(p, x, y, PN);
    // 高さを決めた土台の石積みだけを塗る（ほかの土台が上に被さった所や、擁壁で押さえた所では、その土台は見えない）。
    if (Math.abs(padHeight(p, x, y, base, e) - top) > 0.01) continue;
    let step = levelOf(p) - base;
    // 門の土台は、柵の続く向きの縁から、その所の坂の高さで下ろす（坂そのものは道で、石積みも土手も塗らない）。
    if (p.ramp && !p.off) { gateAt(p, x, y, base); e = G.e; step = G.top - base; PN.x = G.nx; PN.y = G.ny; }
    if (step <= 0 || p.off) continue;
    const { m, W } = bankAt(p, x, y, step);
    if (e >= W + half) continue;
    // 土台の上の奥と、石を積まない低い段も、立ち具合 0 で v を入れておく（崖のキャッシュの既定 v = CLIFF_RAMP のままだと、
    // 石積みのそばの頂点との間で v が石積みの幅を横切って補われ、土台の上に石積みの線が出る）。
    const inner = e <= -PAD_BANK;
    const v = inner ? -2 * PAD_BANK : (e / W) * PAD_BANK - half, d = half - Math.abs(v);
    if (d <= w.d) continue;
    w.d = d; w.v = v; w.a = inner || step < PAD_STEP ? 0 : Math.min(1, (step - PAD_STEP) / 6 + 0.3) * (p.ramp ? 1 - G.k : 1);
    w.nx = PN.x; w.ny = PN.y; w.hard = PAD_HARD + m;
  }
}

function clampTo(v: number, hi: number): number {
  return v < 0 ? 0 : v > hi ? hi : v;
}
