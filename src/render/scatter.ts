// 地面に散らす飾りの小物（草むら・石・骨。設計書 §10・§15 の置き場所の決まり 3〜5）。当たらず、調べられず、保存もしない。
// 置き場所は世界のシードと座標だけで決まり、一様には散らさない：
//   原因の層（水辺・木の根元・壁ぎわ・崖や岩の足元・戦いと死のあった所）から密度を作り、大きなうねりで濃い所と何もない所を分け、
//   シード点から群れで広げる（真ん中が濃く、縁がまばら）。道・広場・祭壇・瓦礫・壺・場面のまわりは空ける。
// チャンク（CHUNK 四方）ごとに、初めて要った時に一度だけ作って持っておく（世界を作る負荷に響かないように）。
// 何を見せるか（見せないか）は、その時の地面・建物・穢れ・焦げ跡で毎回決める。集落が建てば消え、焦げ跡では草が消え、穢れれば枯れる。
// 生きている集落の中は、建物・柵の際の空いた所だけに置く（人の通る所は踏み固められている）。
import { World, REGROW_DAYS, SCORCH_REACH as SCORCH_REACH__, scorchEdge as scorchEdge__, G_GRASS, G_ROAD, G_FOREST, G_WATER, G_FORD, G_BRIDGE, G_GRAVE, G_RUIN, G_VILLAGE, G_SWAMP, G_WASTE, G_ROCK, G_BATTLE, G_FIELD, G_OLDROAD, N_FREE, N_BUILDING, N_WALL, N_GATE, SOLID_SCENE as SOLID_SCENE__, solidClear as solidClear__, POOL_HALF as POOL_HALF__ } from '../world/world';
import { CELL, GRID_W, GRID_H, RING_R, WORLD_W, WORLD_H } from '../game/constants';
import { Rng, hash2 as hash2__, valueNoise as valueNoise__ } from '../core/rng';
import { growCluster, density, near, Clearing, type Growth, type Layer, type Swell } from '../world/place';
import { bendOf, riverLooks } from './shore';
import { bridgePieces } from './bridges';
import { B_FOREST, B_HIGH } from '../world/terrain';
import { markSource } from '../world/source';
// 描くたびに通る判断で使うので、import した値はローカル変数にコピーしておく（Vitest では import した値を使うたびにプロパティ参照に変換されて遅くなるため）。
const SCORCH_REACH_ = SCORCH_REACH__, scorchEdge_ = scorchEdge__, SOLID_SCENE_ = SOLID_SCENE__, solidClear_ = solidClear__, POOL_HALF_ = POOL_HALF__;
const near_ = near, hash2 = hash2__, valueNoise = valueNoise__;

export type DecorName = 'tuft' | 'stones' | 'bonebits' | 'reeds' | 'wetrock' | 'driftwood' | 'snag' | 'boulder';

export interface Decor {
  name: DecorName;
  variant: number;
  x: number;
  y: number;
  /** モデルの向き（カメラの角度に足す）。 */
  rot: number;
}

/** 飾りを引くマスの大きさ（描く時はこのマスごとに引く）。 */
export const DECOR_CELL = 48;
/** 飾りを作る区画の大きさ。 */
const CHUNK = 256;
/** 群れがシード点から広がる遠さの上限（区画の縁をまたぐ分）。 */
const REACH = 48;

/**
 * 濃さ（設計書 §15 の置き場所の決まり。前の置き方のおよそ 1/2。三つの案を見比べてユーザーが選んだ）。
 * seeds：区画ごとのシード点の数、grow：群れの大きさの倍率。
 */
export const DECOR_DENSITY = { seeds: 44, grow: 1.1 } as const;

const NAMES: DecorName[] = ['tuft', 'stones', 'bonebits'];
const GROW: Growth[] = [
  { step: 7, p0: 0.85, decay: 0.6, gens: 4, branch: 3, max: 16 }, // 草むら
  { step: 6, p0: 0.7, decay: 0.5, gens: 3, branch: 2, max: 6 }, // 石
  { step: 7, p0: 0.6, decay: 0.5, gens: 2, branch: 2, max: 4 }, // 骨
];
/** 地面ごとの、どこにでもある薄さ（草むら・石・骨）。 */
const BASE: Record<number, [number, number, number]> = {
  [G_GRASS]: [0.18, 0.06, 0],
  [G_FOREST]: [0.22, 0.05, 0],
  [G_SWAMP]: [0.35, 0.01, 0],
  [G_FIELD]: [0.14, 0.03, 0], // 捨てられて十年あまりの畑は、草むらに戻りかけている
  [G_GRAVE]: [0.1, 0.05, 0.08],
  [G_BATTLE]: [0.05, 0.06, 0.1],
  [G_RUIN]: [0, 0.08, 0.04],
  [G_WASTE]: [0, 0.15, 0.04],
  [G_ROCK]: [0.04, 0.3, 0],
};
/** 草むらが生える地面。 */
const GRASSY = new Set([G_GRASS, G_FOREST, G_SWAMP, G_FIELD, G_GRAVE, G_BATTLE, G_ROCK]);

interface Item extends Decor {
  /** 0 草むら・1 石・2 骨・3 水辺の物（水の上にも置く）。 */
  cls: number;
}
const WATERSIDE = 3;

/** 世界ごとの飾りの畑（作った区画と、マスごとの飾り）。 */
class Field {
  readonly done = new Set<number>();
  readonly cells = new Map<number, Item[]>();
  private propBins: Map<number, number[]> | null = null;
  private clear: Clearing | null = null;
  constructor(readonly world: World) {}

  /** 物を粗いマス（64）に入れる（原因の層を引くため）。 */
  private props(): Map<number, number[]> {
    if (this.propBins) return this.propBins;
    const bins = new Map<number, number[]>();
    this.world.props.forEach((p, i) => {
      const k = Math.floor(p.x / 64) * 4096 + Math.floor(p.y / 64);
      let b = bins.get(k);
      if (!b) bins.set(k, (b = []));
      b.push(i);
    });
    return (this.propBins = bins);
  }

  /** (x, y) のまわり r 以内の物の番号。 */
  private around(x: number, y: number, r: number, f: (i: number) => void): void {
    const bins = this.props();
    for (let by = Math.floor((y - r) / 64); by <= Math.floor((y + r) / 64); by++)
      for (let bx = Math.floor((x - r) / 64); bx <= Math.floor((x + r) / 64); bx++) {
        const b = bins.get(bx * 4096 + by);
        if (b) for (const i of b) f(i);
      }
  }

  /** 見るべき所（祭壇・瓦礫・壺・木箱・場面・目印）のまわりと崩れた家の中の、細かい物を置かない範囲。 */
  private focus(): Clearing {
    if (this.clear) return this.clear;
    const w = this.world, c = new Clearing();
    // 穢れの元は目印・聖堂の跡で、それぞれが空ける。祭壇と、崩れた大橋の岸辺の鎮める所（目印から離れている）は、ここで空ける。
    for (const s of w.sites) if (!s.source && (!markSource(s) || s.sourceX !== s.x || s.sourceY !== s.y)) c.add(s.sourceX, s.sourceY, 40);
    for (const p of w.piles) c.add(p.x, p.y, 20);
    for (const k of w.caches) c.add(k.x, k.y, 14);
    for (const s of w.scenes) c.add(s.x, s.y, s.clear);
    for (const it of w.sceneItems) if (SOLID_SCENE_[it.thing] && !it.cleared) c.add(it.x, it.y, solidClear_(it.thing)); // 建物の場面の物は場面の空ける丸の外まで広がる
    for (const it of w.sceneItems) if (it.thing === 'forsaken' && !it.cleared) c.add(it.x, it.y, 14); // 鐘の台の外に倒れた骸も、場面の空ける丸の外に出る
    for (const it of w.sceneItems) if (it.thing === 'blackwater') c.add(it.x, it.y, POOL_HALF_); // 黒い水の溜まりも（平たい溜まりの上に草や石が生えて、汚れた塊に見える）
    for (const p of w.props) {
      if (p.kind === 'townmark' || p.kind === 'landmark' || p.kind === 'landing') c.add(p.x, p.y, p.r + 16);
      // 崩れた家は、壁の内側だけ（壁の足元は石の濃い所なので空けない）。
      else if (p.kind === 'ruin') c.add(p.x, p.y, 18);
    }
    return (this.clear = c);
  }

  /** 区画 (qx, qy) の飾りを作る。 */
  build(qx: number, qy: number): void {
    const key = qx * 4096 + qy;
    if (this.done.has(key)) return;
    this.done.add(key);
    const w = this.world, lv = DECOR_DENSITY;
    const rng = new Rng(((w.seed * 7919) ^ (qx * 92821 + qy * 68917) ^ 0x5ca7) >>> 0);
    const focus = this.focus();
    const battle = w.history.battle;
    const graves = w.sites.filter((s) => s.kind === 'graveyard' || s.kind === 'knightgrave');
    const deathSpots = w.anchors.filter((a) => a.kind === 'door' || a.kind === 'source' || a.kind === 'square');
    // 原因の層。
    const water: Layer = { w: 0.7, at: (x, y) => near(w.waterEdge(x, y), 0, 70) };
    const nearKind = (x: number, y: number, kinds: string[], d0: number, d1: number): number => {
      let best = 0;
      this.around(x, y, d1 + 30, (i) => {
        const p = w.props[i];
        if (p.hidden || !kinds.includes(p.kind)) return;
        best = Math.max(best, near(Math.hypot(p.x - x, p.y - y) - p.r, d0, d1));
      });
      return best;
    };
    const tree: Layer = { w: 0.5, at: (x, y) => nearKind(x, y, ['tree'], 2, 22) };
    const shade: Layer = { w: 0.4, at: (x, y) => nearKind(x, y, ['ruin', 'cliff', 'rock'], 0, 30) };
    const rocky: Layer = { w: 0.8, at: (x, y) => nearKind(x, y, ['cliff', 'rock'], 0, 22) };
    const rubble: Layer = { w: 0.7, at: (x, y) => Math.max(nearKind(x, y, ['ruin'], -10, 22), w.piles.some((p) => Math.abs(p.x - x) < 40 && Math.hypot(p.x - x, p.y - y) < 40) ? 1 : 0) };
    const death: Layer = {
      w: 0.9,
      at: (x, y) => {
        let v = near(Math.hypot(x - battle.x, y - battle.y), battle.r * 0.15, battle.r * 0.9);
        for (const s of graves) if (Math.abs(s.x - x) < s.r && Math.hypot(s.x - x, s.y - y) < s.r) v = Math.max(v, 0.6);
        for (const a of deathSpots) if (Math.abs(a.x - x) < 50 && Math.hypot(a.x - x, a.y - y) < 50) v = Math.max(v, 1);
        return v;
      },
    };
    const layers: Layer[][] = [[water, tree, shade], [rocky, rubble], [death]];
    const swells: Swell[] = [0, 1, 2].map((k) => ({ scale: 120, seed: w.seed + 6100 + k * 17, lo: 0.36, hi: 0.56 }));
    const groundOf = (x: number, y: number) => w.ground[Math.floor(x / CELL) + Math.floor(y / CELL) * GRID_W];
    const ok = (cls: number) => (x: number, y: number): boolean => {
      if (x < 16 || y < 16 || x > WORLD_W - 16 || y > WORLD_H - 16) return false;
      const gi = Math.floor(x / CELL) + Math.floor(y / CELL) * GRID_W;
      if (w.baseNav[gi] !== N_FREE) return false;
      const g = w.ground[gi];
      // 古い街道の筋の上にも置かない（藪や岩で筋が途切れて読めなくならないように。草の房と小石は地面のテクスチャが足す）。
      if (g === G_ROAD || g === G_OLDROAD || g === G_WATER || g === G_FORD || g === G_BRIDGE || g === G_VILLAGE) return false;
      if (cls === 0 && !GRASSY.has(g)) return false;
      if (focus.has(x, y)) return false;
      for (const s of w.starts) if (Math.abs(s.x - x) < RING_R + 30 && Math.hypot(s.x - x, s.y - y) < RING_R + 30) return false;
      let hit = false;
      this.around(x, y, 12, (i) => {
        const p = w.props[i];
        if (!p.hidden && p.r > 0 && p.kind !== 'ruin' && Math.hypot(p.x - x, p.y - y) < p.r + 3) hit = true;
      });
      return !hit;
    };
    for (let k = 0; k < lv.seeds; k++) {
      const x = (qx + rng.range(0, 1)) * CHUNK, y = (qy + rng.range(0, 1)) * CHUNK;
      const roll = rng.range(0, 1);
      if (x < 16 || y < 16 || x > WORLD_W - 16 || y > WORLD_H - 16) continue;
      const g = groundOf(x, y);
      const base = BASE[g];
      if (!base) continue;
      const clear = (px: number, py: number) => focus.has(px, py);
      const d = [0, 1, 2].map((c) => density(x, y, base[c], layers[c], swells[c], clear));
      const sum = d[0] + d[1] + d[2];
      if (roll >= Math.min(1, sum)) continue;
      let r = rng.range(0, sum), cls = 0;
      for (; cls < 2; cls++) { r -= d[cls]; if (r <= 0) break; }
      const gr = GROW[cls];
      const pts = growCluster(rng, x, y, { ...gr, max: Math.max(1, Math.round(gr.max * lv.grow)) }, ok(cls));
      for (const p of pts) {
        const h = hash2(Math.round(p.x * 3), Math.round(p.y * 3), w.seed + 7003);
        const item: Item = { cls, name: NAMES[cls], variant: (h * 12) | 0, x: p.x, y: p.y, rot: hash2(Math.round(p.y), Math.round(p.x), w.seed + 7004) * Math.PI * 2 };
        const ck = Math.floor(p.x / DECOR_CELL) * 4096 + Math.floor(p.y / DECOR_CELL);
        let list = this.cells.get(ck);
        if (!list) this.cells.set(ck, (list = []));
        list.push(item);
      }
    }
    this.waterside(qx, qy, rng, focus);
  }

  private put(it: Item): void {
    const ck = Math.floor(it.x / DECOR_CELL) * 4096 + Math.floor(it.y / DECOR_CELL);
    let list = this.cells.get(ck);
    if (!list) this.cells.set(ck, (list = []));
    list.push(it);
  }

  /**
   * 水辺の物を原因から置く（設計書 §48・§15）：
   *   葦は流れの緩い曲がりの内側の水際と、湖・沼の岸に群れる。早瀬（速い所）には水の中に岩が転がり、橋脚の上流側にも岩が溜まる。
   *   流木は強く曲がる所の内側の州（流れが運んで置いていく所）に、ときどき一本。
   *   大岩は山の川（速い所ほど多い）と、石の多い岸の沖（川も湖も）に、二つ三つ固まって転がる。
   *   森の中の川では、外側の曲がり（岸が削られる所）に木が根ごと倒れ込み、梢を下流へ向けて沈む。
   * 川の点ごとに見るので、川から遠い区画では何もしない。
   */
  private waterside(qx: number, qy: number, rng: Rng, focus: Clearing): void {
    const w = this.world, X0 = qx * CHUNK, Y0 = qy * CHUNK, X1 = X0 + CHUNK, Y1 = Y0 + CHUNK;
    const seed = w.seed;
    const add = (name: DecorName, x: number, y: number, n: number, rot?: number): void => {
      if (x < X0 || y < Y0 || x >= X1 || y >= Y1 || x < 16 || y < 16 || x > WORLD_W - 16 || y > WORLD_H - 16) return;
      if (focus.has(x, y)) return;
      const g = w.ground[Math.floor(x / CELL) + Math.floor(y / CELL) * GRID_W];
      if (g === G_ROAD || g === G_OLDROAD || g === G_BRIDGE || g === G_VILLAGE) return;
      // 川の幅は点ごとの値なので、置いた所が本当に水の中か州の上かを見て確かめる。
      const e = w.waterEdge(x, y);
      if (name === 'wetrock' ? e > -2 : name === 'boulder' ? e > -4 : name === 'snag' ? e > -1 : name === 'driftwood' ? e < -1 || e > 6 : false) return;
      const h = hash2(Math.round(x * 3), Math.round(y * 3), seed + 7013);
      this.put({ cls: WATERSIDE, name, variant: (h * n) | 0, x, y, rot: rot ?? hash2(Math.round(y), Math.round(x), seed + 7014) * Math.PI * 2 });
    };
    // 葦の群れ：水際（水の中の浅い所から岸の少し上まで）に沿って広げる。
    const reedOk = (x: number, y: number): boolean => {
      const e = w.waterEdge(x, y);
      return e > -5 && e < 4;
    };
    const reedClump = (x: number, y: number, max: number): void => {
      for (const p of growCluster(rng, x, y, { step: 6, p0: 0.85, decay: 0.55, gens: 3, branch: 3, max }, reedOk)) add('reeds', p.x, p.y, 6);
    };
    // 大岩の固まり：一つ置いたら、そばの水の中に二つ三つ寄せる。
    const boulderOk = (x: number, y: number): boolean => w.waterEdge(x, y) < -4;
    const boulders = (x: number, y: number, max: number): void => {
      for (const p of growCluster(rng, x, y, { step: 9, p0: 0.7, decay: 0.5, gens: 2, branch: 2, max }, boulderOk)) add('boulder', p.x, p.y, 3);
    };
    // 岸の種類（shore.ts の bankColor と同じむら）：石の多い岸の沖には大岩が転がる。
    const stony = (x: number, y: number): boolean => valueNoise(x / 70, y / 70, seed + 90) < 0.32;
    const biome = (x: number, y: number): number => w.terrain.biome[Math.max(0, Math.min(GRID_W - 1, Math.floor(x / CELL))) + Math.max(0, Math.min(GRID_H - 1, Math.floor(y / CELL))) * GRID_W];
    const looks = riverLooks(w);
    for (let ri = 0; ri < w.rivers.length; ri++) {
      const r = w.rivers[ri], pts = r.pts, bend = bendOf(r), speed = looks.rivers[ri].speed;
      for (let i = 1; i < pts.length - 1; i += 2) {
        const p = pts[i];
        if (p.x < X0 - 30 || p.y < Y0 - 30 || p.x >= X1 + 30 || p.y >= Y1 + 30) continue;
        const a = pts[i - 1], b = pts[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const fx = (b.x - a.x) / l, fy = (b.y - a.y) / l, k = bend[i];
        // 曲がりの内側への向き（外積が正の側が (-fy, fx)）。
        const sx = k > 0 ? -fy : fy, sy = k > 0 ? fx : -fx, bk = Math.abs(k), v = speed[i];
        if (v < 0.45 && bk > 0.2 && rng.chance(0.25 + bk * 0.5)) reedClump(p.x + sx * (p.w + 1), p.y + sy * (p.w + 1), 4 + Math.round(bk * 8));
        if (v > 0.62 && rng.chance((v - 0.62) * 1.8)) {
          const n = 1 + Math.floor(rng.range(0, 3));
          for (let j = 0; j < n; j++) {
            const off = rng.range(-0.7, 0.7) * p.w, along = rng.range(-6, 6);
            add('wetrock', p.x - fy * off + fx * along, p.y + fx * off + fy * along, 3);
          }
        }
        // 山の川と石の多い岸：速い所ほど大岩が多い。山の川は緩い所にもときどき転がる。
        const high = biome(p.x, p.y) === B_HIGH, stone = stony(p.x, p.y);
        if ((high || stone) && rng.chance((high ? 0.1 : 0.04) + Math.max(0, v - 0.4) * (high ? 1.2 : 0.6))) {
          const off = rng.range(-0.6, 0.6) * p.w;
          boulders(p.x - fy * off, p.y + fx * off, 2 + Math.floor(rng.range(0, 2)));
        }
        // 倒れ込んだ木：森の中の川の外側の曲がり（岸が削られる所）で、木が根ごと水へ倒れる。梢は下流へ流される。
        if (bk > 0.25 && rng.chance(0.04 + bk * 0.16)) {
          const rx = p.x - sx * (p.w + 3), ry = p.y - sy * (p.w + 3);
          const gi = Math.floor(rx / CELL) + Math.floor(ry / CELL) * GRID_W;
          if ((biome(rx, ry) === B_FOREST || w.ground[gi] === G_FOREST) && w.waterEdge(rx, ry) > 0) {
            const dx = sx * 0.75 + fx * 0.65, dy = sy * 0.75 + fy * 0.65, dl = Math.hypot(dx, dy);
            add('snag', rx + (dx / dl) * 12, ry + (dy / dl) * 12, 3, Math.atan2(dy, dx));
          }
        }
        if (bk > 0.45 && rng.chance(0.14)) {
          const d = p.w + rng.range(1, 4);
          add('driftwood', p.x + sx * d, p.y + sy * d, 3);
        }
      }
    }
    // 湖と沼の岸：水際の点を探して葦を群れさせる（岸の長さに比べて少なく、固まりで）。
    // 岸のうち葦の茂る所と茂らない所は、大きなむらで分ける。
    for (let k = 0; k < 40; k++) {
      const x = X0 + rng.range(0, CHUNK), y = Y0 + rng.range(0, CHUNK);
      const e = w.waterEdge(x, y);
      // 石の多い湖岸：岸から少し沖に大岩が寄り集まる。
      if (e < -4) {
        if (e > -16 && stony(x, y) && w.water.lake[Math.floor(x / CELL) + Math.floor(y / CELL) * GRID_W] >= 0 && rng.chance(0.3)) boulders(x, y, 3);
        continue;
      }
      if (e > 6) continue;
      const lake = w.water.nearLake(x, y) >= 0, swamp = w.ground[Math.floor(x / CELL) + Math.floor(y / CELL) * GRID_W] === G_SWAMP;
      if (!lake && !swamp) continue;
      if (valueNoise(x / 90, y / 90, seed + 7015) < 0.45) continue;
      reedClump(x, y, 10);
    }
    // 橋脚の上流側に溜まる岩（流れが当たる所）。
    for (const br of w.bridges) {
      if (br.x < X0 - 80 || br.y < Y0 - 80 || br.x >= X1 + 80 || br.y >= Y1 + 80) continue;
      const r = w.rivers[br.river], i = Math.max(1, Math.min(r.pts.length - 2, br.i));
      const a = r.pts[i - 1], b = r.pts[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, fx = (b.x - a.x) / l, fy = (b.y - a.y) / l;
      for (const pc of bridgePieces(br)) {
        if (pc.part !== 'pier' || !rng.chance(0.6)) continue;
        add('wetrock', pc.x - fx * rng.range(14, 18), pc.y - fy * rng.range(14, 18), 3);
      }
    }
  }
}

const fields = new WeakMap<World, Field>();

/** 開発中の見比べ用に、地面の飾りを描かないか（window.__decorLevel = 'off'。tools/screens/capture-place.mjs）。 */
export function decorOff(): boolean {
  return (globalThis as { __decorLevel?: string }).__decorLevel === 'off';
}

function fieldOf(world: World): Field {
  let f = fields.get(world);
  if (!f) fields.set(world, (f = new Field(world)));
  return f;
}

/**
 * マス (cx, cy) の飾りを out に足す。
 * 野では、原因の層と群れで作った飾りのうち、いまの地面・建物・焦げ跡・穢れに合う物を見せる。
 * 生きている集落の中（村の地面）では、建物・柵の際（2 マス以内）の空いた所だけに置き、門のそば・開けた真ん中・道には置かない。
 * 壺・木箱・骨は置かない（調べられる壺・木箱と紛れないように）。
 */
export function decorIn(world: World, cx: number, cy: number, out: Decor[]): void {
  const f = fieldOf(world);
  const x0 = cx * DECOR_CELL, y0 = cy * DECOR_CELL;
  for (let qy = Math.floor((y0 - REACH) / CHUNK); qy <= Math.floor((y0 + DECOR_CELL + REACH) / CHUNK); qy++)
    for (let qx = Math.floor((x0 - REACH) / CHUNK); qx <= Math.floor((x0 + DECOR_CELL + REACH) / CHUNK); qx++) f.build(qx, qy);
  for (const it of f.cells.get(cx * 4096 + cy) ?? []) {
    const gi = Math.floor(it.x / CELL) + Math.floor(it.y / CELL) * GRID_W;
    if (it.cls === WATERSIDE) {
      // 水辺の物は水の上にも置く。建物・柵が建てば消え、焦げ跡では葦が消える。
      const n = world.nav[gi];
      if (n === N_BUILDING || n === N_WALL || n === N_GATE) continue;
      if (it.name === 'reeds' && scorched(world, it.x, it.y)) continue;
      out.push({ name: it.name, variant: it.variant, x: it.x, y: it.y, rot: it.rot });
      continue;
    }
    if (world.nav[gi] !== N_FREE) continue;
    const g = world.ground[gi];
    if (g === G_VILLAGE || g === G_ROAD || g === G_OLDROAD || g === G_WATER) continue;
    if (it.cls === 0 && !GRASSY.has(g)) continue;
    if (nearLater(world, it.x, it.y)) continue;
    show(world, it.name, it.variant, it.x, it.y, it.rot, out);
  }
  villageIn(world, cx, cy, out);
}

/**
 * 遊んでいる間に増えた瓦礫（20）・壺と木箱（14）のまわりか（区画は一度作ったら持っておくので、あとから増えた物は描く時に避ける）。
 */
function nearLater(world: World, x: number, y: number): boolean {
  for (let i = world.genPileCount; i < world.piles.length; i++) {
    const p = world.piles[i];
    if (Math.abs(p.x - x) < 20 && Math.hypot(p.x - x, p.y - y) < 20) return true;
  }
  for (let i = world.genCacheCount; i < world.caches.length; i++) {
    const c = world.caches[i];
    if (Math.abs(c.x - x) < 14 && Math.hypot(c.x - x, c.y - y) < 14) return true;
  }
  return false;
}

/** 草むらは焦げ跡で消え、穢れた地面では半分ほどが枯れ落ちて残りは枯れた色。石・骨はそのまま。 */
function show(world: World, name: DecorName, v: number, x: number, y: number, rot: number, out: Decor[]): void {
  let variant = name === 'tuft' ? v % 4 : v % 3;
  if (name === 'tuft') {
    if (scorched(world, x, y)) return;
    if (world.blights.length && world.blightAt(x, y)) {
      if (v % 2) return;
      variant = 4 + ((v >> 1) % 2);
    }
  }
  out.push({ name, variant, x, y, rot });
}

/** 生きている集落の中の、建物・柵の際の草むらと石。落ちて荒れ地になった集落の跡の、まばらな石と骨。 */
const VILLAGE_PER_CELL = 6;
function villageIn(world: World, cx: number, cy: number, out: Decor[]): void {
  const seed = world.seed + 7001;
  for (let k = 0; k < VILLAGE_PER_CELL; k++) {
    const x = (cx + hash2(cx * 16 + k, cy, seed)) * DECOR_CELL, y = (cy + hash2(cx, cy * 16 + k, seed + 1)) * DECOR_CELL;
    const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL);
    if (gx < 2 || gy < 2 || gx >= GRID_W - 2 || gy >= GRID_H - 2) continue;
    const gi = gx + gy * GRID_W;
    const g = world.ground[gi];
    if (world.nav[gi] !== N_FREE) continue;
    const r = hash2(cx * 31 + k, cy * 17 - k, seed + 2);
    let name: DecorName | null = null;
    if (g === G_VILLAGE) {
      if (!byWall(world, gx, gy)) continue;
      name = r < 0.5 ? 'tuft' : r < 0.7 ? 'stones' : null;
    } else if (g === G_RUIN) {
      // 落ちて荒れ地になった集落の跡：石は崩れた家の脇（瓦礫の山のまわり）に、骨は人の倒れた所（祭壇の跡・残された壺と木箱のまわり）に寄せる
      //   （§15 の置き場所の決まり 1・3。一様に撒かない）。
      const site = fallenAt(world, x, y);
      if (!site) continue;
      let rub = 0, dead = near_(Math.hypot(x - site.sourceX, y - site.sourceY), 10, 60);
      for (const p of pilesOf(world, site.id)) rub = Math.max(rub, near_(Math.hypot(p.x - x, p.y - y), 8, 46));
      for (let i = world.genCacheCount; i < world.caches.length; i++) {
        const c = world.caches[i];
        if (Math.abs(c.x - x) < 30 && Math.abs(c.y - y) < 30) dead = Math.max(dead, 0.7 * near_(Math.hypot(c.x - x, c.y - y), 6, 30));
      }
      const ps = 0.03 + 0.55 * rub, pb = 0.02 + 0.4 * dead;
      name = r < ps ? 'stones' : r < ps + pb ? 'bonebits' : null;
    }
    if (!name) continue;
    const v = (hash2(k, cx + cy * 7, seed + 3) * 12) | 0;
    show(world, name, v, x, y, hash2(k, cx - cy, seed + 4) * Math.PI * 2, out);
  }
}

/** 落ちた集落の跡ごとの瓦礫の山（毎フレーム、世界じゅうの山をなめ直さない。山の数が変われば作り直す）。 */
const sitePiles = new WeakMap<World, { n: number; by: Map<number, World['piles']> }>();
function pilesOf(world: World, siteId: number): World['piles'] {
  let c = sitePiles.get(world);
  if (!c || c.n !== world.piles.length) {
    c = { n: world.piles.length, by: new Map() };
    for (const p of world.piles) { let a = c.by.get(p.siteId); if (!a) c.by.set(p.siteId, (a = [])); a.push(p); }
    sitePiles.set(world, c);
  }
  return c.by.get(siteId) ?? [];
}

/** 遊んでいる間に落ちた集落の跡（あとから増えた廃村）の中なら、その跡。 */
function fallenAt(world: World, x: number, y: number): World['sites'][number] | null {
  for (let i = world.genSiteCount; i < world.sites.length; i++) {
    const s = world.sites[i];
    if (Math.abs(s.x - x) < RING_R && Math.hypot(s.x - x, s.y - y) < RING_R) return s;
  }
  return null;
}

/** 建物・柵の際（2 マス以内）で、門のそばではないか。 */
function byWall(world: World, gx: number, gy: number): boolean {
  let wall = false;
  for (let dy = -2; dy <= 2; dy++)
    for (let dx = -2; dx <= 2; dx++) {
      const n = world.nav[gx + dx + (gy + dy) * GRID_W];
      if (n === N_GATE) return false;
      if (n === N_BUILDING || n === N_WALL) wall = true;
    }
  return wall;
}

/** 焦げ跡の上で、まだ草が戻っていないか。縁は地面のテクスチャ（ground.ts）と同じく揺らす（焦げた地面の上に草が残ったり、草地で草が消えたりしないように）。 */
function scorched(world: World, x: number, y: number): boolean {
  for (const s of world.scorches) {
    const R = s.r * SCORCH_REACH_;
    if (s.age >= REGROW_DAYS || Math.abs(x - s.x) > R || Math.abs(y - s.y) > R) continue;
    if (Math.hypot(x - s.x, y - s.y) < scorchEdge_(x, y, s, world.seed)) return true;
  }
  return false;
}
