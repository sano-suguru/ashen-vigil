// 建てている建物の脇に積む資材の山（art/buildpile.ts）を置く所（設計書 §33 普請の見た目）。
import { SCAFFOLD_REACH as SCAFFOLD_REACH_ } from '../art/scaffold';
import { PILE_DEPTH as PILE_DEPTH_, PILE_LENGTH as PILE_LENGTH_ } from '../art/buildpile';
import { bodyRect as bodyRect_, isWall as isWall_ } from '../game/buildings';
import { CELL as CELL_ } from '../game/constants';
import type { Building } from '../game/types';
import { G_ROAD as G_ROAD_, type World } from '../world/world';

// 置き場所の確かめは毎フレーム全部の建物を回るので、読み込んだ値を手元に写す（テストでは読むたびに問い合わせになり重い）。
const SCAFFOLD_REACH = SCAFFOLD_REACH_, PILE_DEPTH = PILE_DEPTH_, PILE_LENGTH = PILE_LENGTH_, bodyRect = bodyRect_, isWall = isWall_, CELL = CELL_, G_ROAD = G_ROAD_;

/** 山とほかの物の間に空ける長さ。 */
export const PILE_GAP = 3;
const GAP = PILE_GAP;

export type Spot = { x: number; y: number };

/** 山を避けさせる周りの物（描画側が渡す）。 */
export interface PileSurround {
  world: World;
  buildings: readonly Building[];
  /** いま足場を組んでいる建物か（足場の分も避ける）。 */
  scaffolding: (o: Building) => boolean;
  /** ほかの建物の山を置いた所（山どうしを重ねない）。 */
  pileOf?: (o: Building) => Spot | undefined;
  /** 地面（水・木や岩・道）も見るか。省くと見る。 */
  ground?: boolean;
}

/** 置き場所を決めるのに描画側から渡す物。 */
export interface PileWorld {
  world: World;
  buildings: readonly Building[];
  building: (id: number) => Building | undefined;
  /** 足場を組む種類の建物か（家ははしごだけなので入れない）。 */
  scaffolded: (o: Building) => boolean;
}

/** 資材の山を積んでいる間か。 */
const piled = (o: Building) => o.supplied && o.progress < 1 && !isWall(o.type);

/**
 * 建物ごとの資材の山の置き場所を覚えておく（描画側が一つ持つ）。
 * 一度置いた山は、建て終えるまで動かさない。誰も運んでいないのに山が別の所へ跳ぶと、不具合に見えるため。
 * 後から隣が足場を組み始めて足場の端が山にかぶっても、普請場が混んでいるように読めるので、そのままにする。
 * 動かすのは、山の上に建物の体が建った時だけ（屋根の上に丸太が出る）。戸口の脇に戻した山も同じ。
 * 新しく置く山は、隣の足場と、隣の山（家の山・戸口の脇に置いた山も）を避ける。
 */
export class PileSpots {
  private kept = new Map<number, Spot & { fallback: boolean }>();

  clear(): void {
    this.kept.clear();
  }

  at(b: Building, w: PileWorld): Spot {
    if (!w.scaffolded(b)) return pileSpot(b, false, { world: w.world, buildings: w.buildings, scaffolding: () => false });
    const kept = this.kept.get(b.id);
    // 置いた後の確かめは、建物の体だけ（隣の足場や山、増水した水にも動かされない）。
    if (kept && pileFree(b, kept, { world: w.world, buildings: w.buildings, scaffolding: () => false, ground: false })) return kept;
    return this.place(b, w);
  }

  /** 山を新しく置いて覚える。 */
  private place(b: Building, w: PileWorld): Spot {
    if (this.kept.size > 64)
      for (const id of this.kept.keys()) { const o = w.building(id); if (!o || !piled(o)) this.kept.delete(id); }
    const p = pileSpot(b, true, {
      world: w.world, buildings: w.buildings,
      scaffolding: (o) => w.scaffolded(o) && (piled(o) || !!o.upgrade),
      pileOf: (o) => {
        if (!piled(o)) return undefined;
        if (!w.scaffolded(o)) return pileSpot(o, false, { world: w.world, buildings: w.buildings, scaffolding: () => false });
        return this.kept.get(o.id);
      },
    });
    this.kept.set(b.id, p);
    return p;
  }
}

/**
 * 資材の山を置く所。山は建物の向きに回して描くので、建物の手元の座標（模型の南が正面）で決めて回す。
 *
 * 足場のない建物（家ははしごだけ）は、戸口（建物の向きに回した正面の外）の少し先の脇に置く。
 *
 * 足場を組む建物では、足場が壁の外へ張り出して戸口の前まで来るので、山を足場の外まで離す（柱と板の間に埋もれて見えないように）。
 * どの面に足場を組むかはカメラの向きで替わるが、山はカメラを回しても動かないよう、どの面の足場からも離す。
 * 離すと隣の建物や柵・水・木・道に掛かりやすいので、正面の右・左、右の脇・左の脇の順に、空いている所（pileFree）を選ぶ。
 * どこも塞がっていれば、足場のない建物と同じ戸口の脇に置き、fallback で知らせる（足場に埋もれても、隣の屋根や水の上に積むよりよい）。
 * 足場を組むかは建物の種類で決め、建て始める前（足場をまだ組んでいない間）から離しておく（足場を組み始めた時に山が動かないように）。
 */
export function pileSpot(b: Building, scaffolded: boolean, around: PileSurround): Spot & { fallback: boolean } {
  const near = turn(b, b.w * 0.32, localY(b, b.doorX, b.doorY) + 5);
  if (!scaffolded) return { ...near, fallback: false };
  const body = bodyRect(b);
  const x0 = body.x0 - b.x, x1 = body.x1 - b.x, y1 = body.y1 - b.y;
  const front = y1 + SCAFFOLD_REACH + PILE_DEPTH / 2 + 1;
  const side = SCAFFOLD_REACH + PILE_LENGTH / 2 + 1;
  const beside = y1 - PILE_DEPTH / 2;
  const tries: [number, number][] = [[b.w * 0.32, front], [-b.w * 0.32, front], [x1 + side, beside], [x0 - side, beside]];
  for (const [lx, ly] of tries) {
    const p = turn(b, lx, ly);
    if (pileFree(b, p, around)) return { ...p, fallback: false };
  }
  return { ...near, fallback: true };
}

/** 建物 b の山を p に置いて、ほかの建物の体（足場を組んでいればその分も）とその山・水・木や岩・道に掛からないか。 */
export function pileFree(b: Building, p: Spot, around: PileSurround): boolean {
  const pile = { x: p.x, y: p.y, hw: PILE_LENGTH / 2 + GAP, hd: PILE_DEPTH / 2 + GAP, rot: b.rot };
  const c = Math.cos(b.rot), s = Math.sin(b.rot), w = around.world;
  if (around.ground !== false) {
    // 地面は、山と空ける分の上を、マスを飛ばさない間隔の点で見る。
    const nx = Math.ceil((2 * pile.hw) / CELL), ny = Math.ceil((2 * pile.hd) / CELL);
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j <= ny; j++) {
        const lx = -pile.hw + (2 * pile.hw * i) / nx, ly = -pile.hd + (2 * pile.hd * j) / ny;
        const x = p.x + lx * c - ly * s, y = p.y + lx * s + ly * c, k = w.cellOf(x, y);
        if (w.baseNav[k] !== 0 || w.water.edge[k] < 0 || w.groundAt(x, y) === G_ROAD) return false;
      }
  }
  for (const o of around.buildings) {
    // 遠い建物は飛ばす（大きな建物の体の半分と、その山を足場の外に離す長さを足しても届かない所）。
    if (o === b || Math.abs(o.x - p.x) > 320 || Math.abs(o.y - p.y) > 320) continue;
    if (isWall(o.type) && o.progress <= 0) continue; // 建て始める前の壁は描かない
    const r = bodyRect(o), grow = around.scaffolding(o) ? SCAFFOLD_REACH : 0;
    const oc = Math.cos(o.rot), os = Math.sin(o.rot), ox = (r.x0 + r.x1) / 2 - o.x, oy = (r.y0 + r.y1) / 2 - o.y;
    const box = { x: o.x + oc * ox - os * oy, y: o.y + os * ox + oc * oy, hw: (r.x1 - r.x0) / 2 + grow, hd: (r.y1 - r.y0) / 2 + grow, rot: o.rot };
    if (overlap(pile, box)) return false;
    const q = around.pileOf?.(o);
    // 隣の山にも同じだけ空けて比べる（どちらの側から確かめても同じ答えにし、置いた山が隣の確かめで跳ばないように）。
    if (q && overlap(pile, { x: q.x, y: q.y, hw: PILE_LENGTH / 2 + GAP, hd: PILE_DEPTH / 2 + GAP, rot: o.rot })) return false;
  }
  return true;
}

function turn(b: Building, lx: number, ly: number): Spot {
  const c = Math.cos(b.rot), s = Math.sin(b.rot);
  return { x: b.x + lx * c - ly * s, y: b.y + lx * s + ly * c };
}

/** 世界の (x, y) の、建物 b の手元の座標での y（正面へ向かう向き）。 */
function localY(b: Building, x: number, y: number): number {
  return (y - b.y) * Math.cos(b.rot) - (x - b.x) * Math.sin(b.rot);
}

type Box = { x: number; y: number; hw: number; hd: number; rot: number };

/** 回した二つの四角が重なるか（それぞれの辺の向きに影を落として、どれかで離れていれば重ならない）。 */
function overlap(a: Box, b: Box): boolean {
  const dx = b.x - a.x, dy = b.y - a.y;
  for (const r of [a.rot, b.rot])
    for (const [ux, uy] of [[Math.cos(r), Math.sin(r)], [-Math.sin(r), Math.cos(r)]]) {
      const reach = (q: Box) => { const c = Math.cos(q.rot), s = Math.sin(q.rot); return q.hw * Math.abs(c * ux + s * uy) + q.hd * Math.abs(-s * ux + c * uy); };
      if (Math.abs(dx * ux + dy * uy) > reach(a) + reach(b)) return false;
    }
  return true;
}
