// 経路探索。住民と NPC の騎士は A*、アンデッドはフローフィールド（Dijkstra）で村へ向かう。
import { Heap } from '../core/heap';
import { hypot as hypot_ } from '../core/math';
import { CELL as CELL_, GRID_W as GRID_W_, GRID_H as GRID_H_ } from '../game/constants';
import { World, N_FREE as N_FREE_, N_BLOCK as N_BLOCK_, N_BUILDING as N_BUILDING_, N_WALL as N_WALL_, N_GATE as N_GATE_ } from './world';
const hypot = hypot_; // Vitest では import した関数の呼び出しが遅くなるので、ローカル変数にコピーする
// world.ts から import した値もローカル変数にコピーする（テストでは world.ts が vi.mock で差し替えられ、参照のたびに Proxy を通るため。AGENTS.md）。
const N_FREE = N_FREE_, N_BLOCK = N_BLOCK_, N_BUILDING = N_BUILDING_, N_WALL = N_WALL_, N_GATE = N_GATE_;
// Vitest は import した値を使うたびにモジュールオブジェクトのプロパティ参照に変換し、ループの中で何倍も遅くなるので、
// 何も import しないファイル（constants・math・rng）の値と関数はローカル変数にコピーして使う（tools/README.md「負荷に気をつける」）。
const CELL = CELL_, GRID_W = GRID_W_, GRID_H = GRID_H_;

/** 経路探索とフローフィールドで使い回すヒープ（どちらも途中で互いを呼ばない）。 */
const pathHeap = new Heap();

const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DY = [0, 0, 1, -1, 1, -1, 1, -1];
const DC = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414];
// A* の隣のマスまでの番号差。フローフィールドは幅が違うので使わない。
const STEP = Int32Array.from(DX, (dx, i) => dx + DY[i] * GRID_W);

/** 味方（住民・主人公）が通れるか。開いている門（N_FREE）は通れ、閉じた門（N_GATE）は通れない。 */
export function friendlyPassable(v: number): boolean {
  return v === N_FREE;
}

// ---- 陸のつながり ----
// 水・崖・世界の端・物（木・岩・廃墟など）で切られた陸の連結成分に番号を振る（建物は数えない。建物は通れない所を
// 増やすだけなので、連結成分が違えば、建物がどうであっても行けない）。届かない所への経路探索が地図全体をなめて重くならないように。
// 川の様子ごとに結果をキャッシュすることはしない（木が毎日切られて育つので、キャッシュした結果がほとんど使えない）。
// 物も、住民・主人公・獣・アンデッドの誰もすり抜けないので、連結成分を切る（設計書「見た目とマス」）。
let landOf: Int32Array | null = null;
/** 連結成分ごとのマスの数。 */
let landSize: number[] = [];
let landWorld: World | null = null, landVer = -1;
/** これより小さな連結成分は「木の幹の間の小さな隙間」とみなし、立つ所に選ばない（入っても出られない）。 */
const POCKET = 16;
/** 塞がったマスのまわりが、まだつながっているかを確かめる時に、一回の直し全体でたどるマスの上限（地図全体は約30万マス）。越えたら初めから数え直す。 */
const SPLIT_LIMIT = 20000;

function landLabels(world: World): Int32Array {
  if (landOf && landWorld === world) {
    if (landVer === world.baseVersion) return landOf;
    // 数えた後の変わりがすべてマスで書いてあれば、そのまわりだけを直す（world.ts の landNoted）。
    if (world.landNoted === world.baseVersion && patchLand(world, landOf)) { landVer = world.baseVersion; return landOf; }
  }
  countLand(world);
  return landOf!;
}

/**
 * 陸の連結成分を数える時の、行ごとの空いたマスの続き（run）のバッファ（使い回す）。始まり・終わり（含まない）・つながりの親。
 * 続きの数は、どの行もマスの半分を越えない。
 */
const runStart = new Int32Array(Math.ceil(GRID_W / 2) * GRID_H);
const runEnd = new Int32Array(runStart.length);
const runParent = new Int32Array(runStart.length);

function runRoot(i: number): number {
  const p = runParent;
  while (p[i] !== i) {
    p[i] = p[p[i]];
    i = p[i];
  }
  return i;
}

/** 空いたマスの続きがこの行のどこで途切れるか。k は空きと分かった最初のマスの次。 */
function freeEnd(view: DataView, base: Uint8Array, k: number, rowEnd: number): number {
  // N_FREE は 0。先のマスを上位にして4マスずつ読み、先頭の 0 ビットの数を 8 で割ると、
  // 先頭から何マスが空きか分かる。行末の4マスに満たない分は一つずつ見る。
  while (k + 4 <= rowEnd) {
    const bits = view.getUint32(k);
    if (bits !== 0) return k + (Math.clz32(bits) >>> 3);
    k += 4;
  }
  while (k < rowEnd && base[k] === N_FREE) k++;
  return k;
}

/**
 * 陸の連結成分を初めから数える。マスを一つずつたどらず、行ごとの空いたマスの続きを、上の行の重なる続きとつなぐ
 * （季節や嵐で川の様子が変わるたびに数え直すので、軽く。たどるマスの数ではなく続きの数で済む）。
 * 連結成分の番号は、マスを左上から順に見て、初めて出会った順（一つずつたどる数え方と同じ番号）。
 */
function countLand(world: World): void {
  const n = GRID_W * GRID_H;
  const lab = landOf && landOf.length === n ? landOf : new Int32Array(n);
  // import した値はローカル変数にコピーする（全マスを回るループのため。AGENTS.md）。
  const base = world.baseNav, FREE = N_FREE, W = GRID_W, H = GRID_H;
  const view = new DataView(base.buffer, base.byteOffset, base.byteLength);
  // 続きの始まりと終わりは、マスの番号で持つ。
  const rs = runStart, re = runEnd, parent = runParent;
  let nr = 0, prev0 = 0;
  for (let y = 0; y < H; y++) {
    const row = y * W, rowEnd = row + W, cur0 = nr;
    let i = prev0;
    for (let k = row; k < rowEnd; ) {
      if (base[k] !== FREE) { lab[k++] = -1; continue; }
      rs[nr] = k;
      k = freeEnd(view, base, k + 1, rowEnd);
      re[nr] = k;
      parent[nr] = nr;
      // この続きの真上 [start, end) と重なる続きにつなぐ。左で終わった分だけ読み飛ばす。
      // 上の長い一本にこの行の何本もが重なることがあるので、重なる間は i を進めない。
      const start = rs[nr] - W, end = k - W;
      while (i < cur0 && re[i] <= start) i++;
      let root = nr;
      for (let j = i; j < cur0 && rs[j] < end; j++) {
        const p = runRoot(j);
        // 先に出会った小さい番号を親にし、この続きの根は次の重なりでも使う。
        if (p < root) { parent[root] = p; root = p; }
        else if (p > root) parent[p] = root;
      }
      nr++;
    }
    prev0 = cur0;
  }
  // 親は必ず自分より若い番号か、自分自身。若い順に親の表を連結成分の番号で上書きすると、
  // 根以外では、親の所にすでに最終的な番号が入っている。番号は左上から根に出会った順。
  const sizes: number[] = [];
  for (let r = 0; r < nr; r++) {
    const p = parent[r];
    const id = p === r ? sizes.length : parent[p];
    if (p === r) sizes.push(0);
    parent[r] = id;
    const start = rs[r], end = re[r];
    sizes[id] += end - start;
    // 塞がったマスは行を調べた時に -1 にした。短い続きが多いので、区間ごとの fill を避ける。
    for (let k = start; k < end; k++) lab[k] = id;
  }
  landOf = lab; landSize = sizes; landWorld = world; landVer = world.baseVersion;
  world.landOpened.length = 0;
  world.landBlocked.length = 0;
  world.landNoted = world.baseVersion;
}

/** マス k の上下左右（地図の内だけ）。 */
function eachSide(k: number, f: (j: number) => void): void {
  const x = k % GRID_W;
  if (x > 0) f(k - 1);
  if (x < GRID_W - 1) f(k + 1);
  if (k >= GRID_W) f(k - GRID_W);
  if (k + GRID_W < GRID_W * GRID_H) f(k + GRID_W);
}

/**
 * 数えた後に開いた・塞がったマスのまわりだけ、連結成分のラベル付けを直す。直しきれない時（開いた所が二つの連結成分をつないだ・
 * 塞がった所が連結成分を切ったかもしれない）は false を返し、初めから数え直させる。
 */
const seenAt = new Int32Array(GRID_W * GRID_H);
let seenStamp = 0;
const queue: number[] = [];

function patchLand(world: World, lab: Int32Array): boolean {
  const base = world.baseNav, FREE = N_FREE, W = GRID_W, n = GRID_W * GRID_H;
  let budget = 0;
  const opened = world.landOpened, blocked = world.landBlocked;
  // 開いたマス：つながった開いたマスごとに、触れている連結成分を見る。一つなら加え、二つ以上なら数え直す。何にも触れなければ新しい連結成分。
  const seen = new Set<number>();
  for (const k0 of opened) {
    if (seen.has(k0) || base[k0] !== FREE || lab[k0] >= 0) continue;
    const group: number[] = [k0];
    seen.add(k0);
    let touch = -1;
    for (let gi = 0; gi < group.length; gi++) {
      let bad = false;
      eachSide(group[gi], (j) => {
        if (base[j] !== FREE) return;
        const l = lab[j];
        if (l >= 0) {
          if (touch < 0) touch = l;
          else if (touch !== l) bad = true;
        } else if (!seen.has(j)) { seen.add(j); group.push(j); }
      });
      if (bad) return false;
    }
    if (touch < 0) { touch = landSize.length; landSize.push(0); }
    for (const k of group) lab[k] = touch;
    landSize[touch] += group.length;
  }
  // 塞がったマス：連結成分から外し、その連結成分のマスが塞がった所のまわりでまだつながっているかを、近くだけたどって確かめる。
  for (const k of blocked) {
    const l = lab[k];
    if (base[k] === FREE || l < 0) continue;
    lab[k] = -1;
    landSize[l]--;
  }
  // 隣り合う塞がったマス（斜めも）のまとまりごとに確かめる（離れた二本の木のまわりを、つながりのチェックで結ばない）。
  const todo = new Set<number>();
  for (const k of blocked) if (base[k] !== FREE) todo.add(k);
  for (const k0 of todo) {
    todo.delete(k0);
    const lump = [k0];
    for (let li = 0; li < lump.length; li++) {
      const k = lump[li], x = k % GRID_W;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if ((x === 0 && dx < 0) || (x === GRID_W - 1 && dx > 0)) continue;
        const j = k + dx + dy * GRID_W;
        if (todo.has(j)) { todo.delete(j); lump.push(j); }
      }
    }
    // まとまりのまわりの空いたマスを連結成分ごとに集め、同じ連結成分のマスどうしが、まだつながっているかをたどる。
    const sides = new Map<number, Set<number>>();
    for (const k of lump) eachSide(k, (j) => {
      const l = lab[j];
      if (l < 0 || base[j] !== FREE) return;
      let set = sides.get(l);
      if (!set) sides.set(l, (set = new Set()));
      set.add(j);
    });
    for (const [l, want] of sides) {
      if (want.size <= 1) continue;
      // たどったマスは、スタンプで記録する（Set より速い）。たどるマスの数は、一回の直し全体で SPLIT_LIMIT まで。
      if (++seenStamp > 2e9) { seenAt.fill(0); seenStamp = 1; }
      const first = want.values().next().value as number;
      seenAt[first] = seenStamp;
      queue.length = 0;
      queue.push(first);
      let left = want.size - 1;
      for (let qi = 0; qi < queue.length && left > 0; qi++) {
        if (++budget > SPLIT_LIMIT) return false;
        const k = queue[qi], x = k % W;
        for (let d = 0; d < 4; d++) {
          if ((d === 0 && x === 0) || (d === 1 && x === W - 1)) continue;
          const j = k + (d === 0 ? -1 : d === 1 ? 1 : d === 2 ? -W : W);
          if (j < 0 || j >= n || seenAt[j] === seenStamp || lab[j] !== l || base[j] !== FREE) continue;
          seenAt[j] = seenStamp;
          queue.push(j);
          if (want.has(j)) left--;
        }
      }
      if (left > 0) return false;
    }
  }
  opened.length = 0;
  blocked.length = 0;
  return true;
}

/** 陸の連結成分の番号（マスごと。連結成分の外は -1）と、連結成分ごとのマスの数（テスト用）。 */
export function landParts(world: World): { lab: Int32Array; sizes: readonly number[] } {
  const lab = landLabels(world);
  return { lab, sizes: landSize };
}

/** マスが、物の間の小さな隙間（入れば出られない）か。 */
function inPocket(world: World, k: number): boolean {
  const l = landLabels(world)[k];
  return l >= 0 && landSize[l] < POCKET;
}

/** 二つの地点が同じ陸の連結成分にあるか（どちらかが連結成分の外、たとえば水の上なら、近くの陸で見る）。 */
export function sameLand(world: World, x0: number, y0: number, x1: number, y1: number): boolean {
  const lab = landLabels(world);
  const at = (x: number, y: number): number => {
    const k = world.cellOf(x, y);
    if (lab[k] >= 0) return lab[k];
    // 近くの陸で見る。物の間の小さな隙間は、その近くの広い陸の代わりにしない。
    const gx = k % GRID_W, gy = (k / GRID_W) | 0;
    for (let r = 1; r < 8; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const xx = gx + dx, yy = gy + dy;
          if (xx < 0 || yy < 0 || xx >= GRID_W || yy >= GRID_H) continue;
          const v = lab[xx + yy * GRID_W];
          if (v >= 0 && landSize[v] >= POCKET) return v;
        }
    return -1;
  };
  const a = at(x0, y0), b = at(x1, y1);
  return a < 0 || b < 0 || a === b;
}

/**
 * 二点の間に柵・石壁・閉じた門があるか（攻撃は柵や壁を越えて当たらない）。開いた門・壊れた柵は遮らない。
 * 地上で射る矢は、建物や木・岩にも遮られる。
 * 両端のマスそのものは見ない（柵に取りついている者の足元が柵のマスに掛かっていても、手前側は当たる）。
 */
export function wallBetween(world: World, x0: number, y0: number, x1: number, y1: number, groundArrow = false): boolean {
  const k0 = world.cellOf(x0, y0), k1 = world.cellOf(x1, y1);
  if (k0 === k1) return false;
  const n = Math.ceil(hypot(x1 - x0, y1 - y0) / (CELL / 3));
  const nav = world.nav;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const k = world.cellOf(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
    if (k === k0 || k === k1) continue;
    const v = nav[k];
    if (v === N_WALL || v === N_GATE || (groundArrow && (v === N_BUILDING || v === N_BLOCK))) return true;
  }
  return false;
}

/**
 * 住民がいま立てる・踏み込めるか。主人公と同じく、建物・柵・閉じた門・木・岩・廃墟などの物は通れない
 * （閉じた門は突き当たれば開けてもらえる。game/gate.ts）。
 */
export function residentPassable(world: World, k: number): boolean {
  return world.nav[k] === N_FREE;
}

// 道のりは倍精度（Float64）で持つ。以前は単精度（Float32）で、丸めで値がわずかに上がると、同じマスを
// 「もっと近い経路が見つかった」と何度も入れ直し、遠い経路探索が上限まで回って失敗していた。
/** A* の途中の値（マスごとの道のり・来たマス・調べたかのスタンプ）と候補のヒープ。 */
interface SearchBuf {
  heap: Heap;
  g: Float64Array;
  came: Int32Array;
  stamp: Uint32Array;
  cur: number;
}
function newBuf(heap = new Heap()): SearchBuf {
  return { heap, g: new Float64Array(GRID_W * GRID_H), came: new Int32Array(GRID_W * GRID_H), stamp: new Uint32Array(GRID_W * GRID_H), cur: 1 };
}
/** その場で終える経路探索（findPath）の途中の値。 */
const mainBuf = newBuf(pathHeap);
/** 何フレームかに分ける経路探索（PathJob）の途中の値。一度に一つの経路探索だけが使う（ほかの経路探索が間に走っても壊れないよう、別に持つ）。 */
let jobBuf: SearchBuf | null = null;
/** いま jobBuf を使っている経路探索。 */
let jobOn: PathJob | null = null;

/**
 * 経路探索が目指すマス。(tx, ty) のマスが通れればそのマス、塞がっていれば（建物の中など）近くの最も近い通れるマス。
 * 近くに通れるマスがなければ -1。歩く側は、ここに着いたら着いたとみなす。
 */
export function standCell(world: World, tx: number, ty: number, allowOwner = -1): number {
  // 木の幹の間の小さな隙間は、立てても出入りできないので選ばない。
  return nearestCell(world, tx, ty, (k) => (residentPassable(world, k) && !inPocket(world, k)) || (allowOwner >= 0 && world.navOwner[k] === allowOwner));
}

/**
 * standCell と同じく近くの立てるマスを選ぶが、建物・柵・木などに縦横を囲まれた小さな隙間（shutIn）も選ばない。
 * 立てても歩いて入れないので、そこを行き先にすると、すぐそばで足踏みし続ける。(tx, ty) から柵・石壁・閉じた門を挟んだ
 * グリッドへもずらさない（柵の内の立つ所を、柵の外にしない）。ただし (tx, ty) が柵のマスの上にある時と、開いた門の向こうは
 * 見分けられない。どこにもなければ standCell と同じ。
 */
export function openCell(world: World, tx: number, ty: number): number {
  const near = (c: number): boolean => {
    if (!residentPassable(world, c) || inPocket(world, c)) return false;
    const p = cellCenter(c);
    return !wallBetween(world, tx, ty, p.x, p.y);
  };
  const k = nearestCell(world, tx, ty, near, (c) => !shutIn(world, c));
  if (k >= 0) return k;
  // 同じ側に入れる所がなければ、同じ側の隙間（歩いて着けなければ、その手前で立つ）。それもなければ standCell。
  const k2 = nearestCell(world, tx, ty, near);
  return k2 >= 0 ? k2 : standCell(world, tx, ty);
}

/**
 * 足元が塞がって閉じ込められた者の一歩 (dx, dy) を、同じ長さのまま、いちばん近い立てるマス（openCell）へ向け直す。
 * 行き先へ向かったままだと、塞がったマスを歩き続ける。柵・門のマスの上では、どちらが内か見分けられないので向け直さない
 * （建った柵の上にいた人が、行き先と逆の側へ出されないように）。近くに立てるマスがなければ null。
 */
export function outward(world: World, x: number, y: number, dx: number, dy: number): [number, number] | null {
  const v = world.nav[world.cellOf(x, y)];
  if (v === N_WALL || v === N_GATE) return [dx, dy];
  const out = openCell(world, x, y);
  if (out < 0) return null;
  const len = Math.hypot(dx, dy);
  if (len === 0) return [dx, dy];
  const c = cellCenter(out), d = Math.hypot(c.x - x, c.y - y) || 1;
  return [((c.x - x) / d) * len, ((c.y - y) / d) * len];
}

/** 隙間とみなす広さを数える時のバッファ（使い回す）。 */
const shutQ = new Int32Array(POCKET);

/**
 * グリッド k が、建物・柵・木など（地面の陸の連結成分には数えない物）に囲まれた小さな隙間か：縦横にたどれる通れるマスが POCKET に
 * 満たない。経路探索は斜めに角を切らないので、縦横だけでたどる。門は開いていても閉じていても通れるとする（門の開け閉めで
 * 持ち場や登り口が変わらないように。門の開け閉めでは地面のバージョンが上がらない）。
 */
export function shutIn(world: World, k: number): boolean {
  const nav = world.nav;
  let n = 0;
  shutQ[n++] = k;
  for (let i = 0; i < n; i++) {
    const c = shutQ[i], gx = c % GRID_W;
    for (let d = 0; d < 4; d++) {
      if ((d === 0 && gx === GRID_W - 1) || (d === 1 && gx === 0)) continue;
      const nk = c + (d === 0 ? 1 : d === 1 ? -1 : d === 2 ? GRID_W : -GRID_W);
      if (nk < 0 || nk >= nav.length || (nav[nk] !== N_FREE && nav[nk] !== N_GATE)) continue;
      let seen = false;
      for (let j = 0; j < n; j++) if (shutQ[j] === nk) { seen = true; break; }
      if (seen) continue;
      if (n === POCKET) return false;
      shutQ[n++] = nk;
    }
  }
  return n < POCKET;
}

/** nearestCell が探すのは、元のマスの周りを縦横にここまで。 */
const SEARCH_RADIUS = 5;

/** openCell が返すマスの中心が (x, y) の近くに来る可能性があるか。立てるマスがない時の元の点も含める。 */
export function mayStandNear(world: World, tx: number, ty: number, x: number, y: number, range: number): boolean {
  if (Math.abs(tx - x) < range && Math.abs(ty - y) < range) return true;
  // 地図の端では cellOf が座標を内側に丸めるので、そのマスの中心から測る。
  const c = cellCenter(world.cellOf(tx, ty)), reach = SEARCH_RADIUS * CELL + range;
  return Math.abs(c.x - x) <= reach && Math.abs(c.y - y) <= reach;
}

/**
 * (tx, ty) のマスが ok ならそのマス、でなければ近くの ok なグリッドのうち最も近いもの。なければ -1。
 * last は重いチェックで、ok なグリッドのうち、それまでの一番より近い物にだけ掛ける。
 */
function nearestCell(world: World, tx: number, ty: number, ok: (k: number) => boolean, last?: (k: number) => boolean): number {
  const goal = world.cellOf(tx, ty);
  if (ok(goal) && (!last || last(goal))) return goal;
  let best = -1, bd = 1e9;
  const gx0 = goal % GRID_W, gy0 = (goal / GRID_W) | 0;
  for (let r = 1; r <= SEARCH_RADIUS && best < 0; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx += Math.abs(dy) === r ? 1 : 2 * r) { // 輪の縁だけ（内は前の輪で見た）
        const gx = gx0 + dx, gy = gy0 + dy;
        if (gx < 0 || gy < 0 || gx >= GRID_W || gy >= GRID_H) continue;
        const k = gx + gy * GRID_W;
        const d = dx * dx + dy * dy;
        if (d >= bd || !ok(k) || (last && !last(k))) continue;
        bd = d; best = k;
      }
  return best;
}

/**
 * 何フレームかに分けて進める A*（遠い旅の経路。一本で数十万マスをなめることがあり、1 フレームで探し終えると重い）。
 * step で、調べるマスの数（budget）ずつ進める。通常は findPath と同じ道を選ぶ。旅では同じ長さの道の選び方が変わる（forTrip）。
 * 途中の値は一つしか持たないので、ほかの PathJob が間に進めると、次の step で初めから探し直す（結果は同じ）。
 * 探す間に地面が変わったら、何回かまでは初めから探し直す（古い地面の経路にしない）。
 */
export class PathJob {
  readonly start: number;
  goal = -1;
  readonly allowOwner: number;
  readonly maxNodes: number;
  /** 調べたマスの数（初めから探し直すと 0 に戻る）。 */
  nodes = 0;
  /** 直前の step で調べたマスの数（すぐに答えが出た経路探索は 0）。 */
  spent = 0;
  /** 途中の値を作った時の地面のバージョン。 */
  private ver = -1;
  /** 地面が変わって初めから探し直した数。 */
  private redo = 0;
  done = false;
  /** 見つけた経路（始点を含まない）。経路がなければ null。 */
  result: number[] | null = null;
  constructor(readonly world: World, sx: number, sy: number, private readonly tx: number, private readonly ty: number, allowOwner = -1, maxNodes = 30000) {
    this.start = world.cellOf(sx, sy);
    this.allowOwner = allowOwner;
    this.maxNodes = maxNodes;
    this.aim();
  }
  // 旅では、縦横と斜めを同じ歩数ずつ違う順で足した時の丸め誤差で、同じマスを何度も調べ直さない。
  // 1 と 1.414 の組み合わせで道のりが本当に違えば、差は少なくとも 0.002 マス。
  // 戦闘などの短い探索は、同じ長さの道を選ぶ順が変わると行動も変わるので従来の比較を保つ。
  private tolerance = 0;
  static forTrip(world: World, sx: number, sy: number, tx: number, ty: number, maxNodes: number): PathJob {
    const job = new PathJob(world, sx, sy, tx, ty, -1, maxNodes);
    job.tolerance = 1e-6;
    return job;
  }
  /** 目指すマスと、同じ陸の上かを決める（すぐに答えが出れば終える）。 */
  private aim(): void {
    this.goal = standCell(this.world, this.tx, this.ty, this.allowOwner);
    if (this.goal < 0) this.finish(null);
    else if (this.start === this.goal) this.finish([]);
    else {
      // 別の陸の連結成分なら、経路はない（地図全体をなめる前に分かる）。
      const lab = landLabels(this.world);
      if (lab[this.start] >= 0 && lab[this.goal] >= 0 && lab[this.start] !== lab[this.goal]) this.finish(null);
    }
  }
  private finish(r: number[] | null): void {
    this.done = true;
    this.result = r;
    if (jobOn === this) jobOn = null;
  }
  /** マスを budget まで調べて進める。探し終えたら true（結果は result）。 */
  step(budget: number): boolean {
    this.spent = 0;
    if (this.done) return true;
    // 探す間に地面が変わった（建物が建った・木が切られた・川の様子が変わった）：目指すマスから決め直して、初めから探し直す。
    // 木が切られるたびにバージョンは上がるので、探し直すのは REDO_MAX 回まで。それを越えたら古い地面のまま探し終える
    // （歩き出してから塞がっていれば、歩く側が探し直す）。
    // 途中の値をほかの経路探索に取られていれば、どのみち初めから探すので、探し直しの数には数えない。
    const changed = this.ver >= 0 && this.ver !== this.world.navVersion && (jobOn !== this || this.redo < REDO_MAX);
    if (changed) {
      if (jobOn === this) this.redo++;
      this.aim();
      if (this.done) return true;
    }
    if (jobOn !== this || changed) {
      this.ver = this.world.navVersion;
      jobBuf ??= newBuf();
      begin(jobBuf, this.start, this.goal);
      jobOn = this;
      this.nodes = 0;
    }
    const before = this.nodes;
    const r = expand(jobBuf!, this.world, this.start, this.goal, this.allowOwner, this.maxNodes, this.nodes, budget, this.tolerance);
    this.spent = r.nodes - before;
    this.nodes = r.nodes;
    if (r.done) this.finish(r.path);
    return this.done;
  }
}
/** 地面が変わって経路探索を初めからやり直す回数の上限。 */
const REDO_MAX = 2;

/** 何フレームかに分ける経路探索の途中の値を、どの経路探索のものでもなくする（新しいゲームを始める時。前のゲームの経路探索を続けない）。 */
export function resetPathJobs(): void {
  jobOn = null;
}

/** 経路探索を始める：始点だけを候補に入れる。 */
function begin(buf: SearchBuf, start: number, goal: number): void {
  buf.cur++;
  if (buf.cur > 4e9) { buf.stamp.fill(0); buf.cur = 1; }
  const W = GRID_W, gx1 = goal % W, gy1 = (goal / W) | 0;
  buf.heap.clear();
  buf.stamp[start] = buf.cur;
  buf.g[start] = 0;
  buf.came[start] = -1;
  const dx = Math.abs((start % W) - gx1), dy = Math.abs(((start / W) | 0) - gy1);
  buf.heap.push(start, Math.max(dx, dy) + 0.414 * Math.min(dx, dy));
}

/** expand の答え。done なら path が答え（経路がなければ null）、まだなら nodes がそこまでに調べたマスの数。 */
const expanded: { done: boolean; path: number[] | null; nodes: number } = { done: false, path: null, nodes: 0 };

/**
 * 候補を広げる。調べたマスが nodes から数えて maxNodes を越えたら経路なし、この呼び出しで budget マスを調べたら、そこで止める
 * （止めても候補のヒープと途中の値はそのままなので、続きから同じ順で調べる）。
 */
function expand(buf: SearchBuf, world: World, start: number, goal: number, allowOwner: number, maxNodes: number, nodes: number, budget: number, tolerance = 0): typeof expanded {
  // 通れるとみなすのは、空いたマス・閉じた門（着けば見張りが開けて通すので、経路は開け閉めに関わらない）・目的の建物のマス。
  // ループの中は、関数を呼ばずに型付き配列を直に読む（遠い旅の経路は数十万マスをなめるので）。
  const nav = world.nav, owner = world.navOwner, FREE = N_FREE, GATE = N_GATE, W = GRID_W, H = GRID_H;
  const st = buf.stamp, gs = buf.g, cm = buf.came, cs = buf.cur, open = buf.heap;
  const gx1 = goal % W, gy1 = (goal / W) | 0;
  const out = expanded;
  out.done = true;
  out.path = null;
  out.nodes = nodes;
  let spent = 0;
  while (open.size) {
    if (spent >= budget) { out.done = false; out.nodes = nodes; return out; }
    const cur = open.pop();
    const cx = cur % W, cy = (cur / W) | 0;
    const g0 = gs[cur];
    {
      const dx = Math.abs(cx - gx1), dy = Math.abs(cy - gy1);
      // もっと近い経路で入れ直された古い候補は飛ばす（そのマスの周りは、近い方でもう調べてある）。
      if (open.topPri > g0 + (Math.max(dx, dy) + 0.414 * Math.min(dx, dy)) * 1.001 + 1e-6) continue;
    }
    if (cur === goal) {
      const path: number[] = [];
      let c = cur;
      while (c !== start && c >= 0) {
        path.push(c);
        c = cm[c];
      }
      out.path = path.reverse();
      out.nodes = nodes;
      return out;
    }
    if (++nodes > maxNodes) { out.nodes = nodes; return out; }
    spent++;
    const straight = g0 + DC[0], diagonal = g0 + DC[4];
    // 世界の端以外はどの向きも範囲内。短くならない経路のために隣の座標を求めずに済む。
    const edge = cx === 0 || cy === 0 || cx === W - 1 || cy === H - 1;
    for (let d = 0; d < 8; d++) {
      if (edge) {
        const nx = cx + DX[d], ny = cy + DY[d];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      }
      const nk = cur + STEP[d];
      // 短くならない経路なら、斜めの両脇も含めて通行の判定を省ける。
      const g = d < 4 ? straight : diagonal;
      if (st[nk] === cs && g + tolerance >= gs[nk]) continue;
      let v = nav[nk];
      if (v !== GATE && v !== FREE && !(allowOwner >= 0 && owner[nk] === allowOwner)) continue;
      // 斜めは角を切らない。
      if (d >= 4) {
        const a = cur + DX[d], b = cur + DY[d] * W;
        v = nav[a];
        if (v !== GATE && v !== FREE && !(allowOwner >= 0 && owner[a] === allowOwner)) continue;
        v = nav[b];
        if (v !== GATE && v !== FREE && !(allowOwner >= 0 && owner[b] === allowOwner)) continue;
      }
      st[nk] = cs;
      gs[nk] = g;
      cm[nk] = cur;
      const dx = Math.abs(cx + DX[d] - gx1), dy = Math.abs(cy + DY[d] - gy1);
      open.push(nk, g + (Math.max(dx, dy) + 0.414 * Math.min(dx, dy)) * 1.001);
    }
  }
  out.nodes = nodes;
  return out;
}

// 遠い仕事場に向かう住民が、同じ道を何度も上限まで探すことがある。
// 上限に達した探索だけを世界ごとに少数覚える。経路そのものや分割して進める旅の途中の値は持たない。
interface PathArea { start: number; width: number; cells: Uint8Array }
const limitedPaths = new WeakMap<World, {
  start: number; goal: number; limit: number; nodes: number;
  nav: number; base: number; area: PathArea | null;
}[]>();

/** 上限に達した時だけ、候補に入れたマスを始点の行から上下にたどる。
 * 候補は隣のマスからしか増えないので、印のない行を越えてはいない。
 * 通れずに候補に入らなかった隣のマスと、斜めの両脇の分も1マス広げて写す。 */
function copyArea(nav: Uint8Array, from: number): PathArea | null {
  const { stamp, cur } = mainBuf;
  const row = Math.floor(from / GRID_W);
  let x0 = GRID_W, x1 = 0, y0 = row, y1 = row;
  for (const step of [-1, 1]) {
    for (let y = step < 0 ? row : row + 1; y >= 0 && y < GRID_H; y += step) {
      const line = stamp.subarray(y * GRID_W, (y + 1) * GRID_W);
      const first = line.indexOf(cur);
      if (first < 0) break;
      x0 = Math.min(x0, first);
      x1 = Math.max(x1, line.lastIndexOf(cur));
      if (step < 0) y0 = y; else y1 = y;
    }
  }
  x0 = Math.max(0, x0 - 1); x1 = Math.min(GRID_W - 1, x1 + 1);
  y0 = Math.max(0, y0 - 1); y1 = Math.min(GRID_H - 1, y1 + 1);
  const width = x1 - x0 + 1, size = width * (y1 - y0 + 1);
  // 16件で最大1MiB。広すぎる場合は歩行格子が変わるまでだけ使う。
  if (size > 65536) return null;
  const start = y0 * GRID_W + x0, cells = new Uint8Array(size);
  for (let k = start, i = 0; i < size; k += GRID_W, i += width) cells.set(nav.subarray(k, k + width), i);
  return { start, width, cells };
}

function unchanged(nav: Uint8Array, area: PathArea): boolean {
  const { start, width, cells } = area;
  let i = 0;
  for (let k = start; i < cells.length; k += GRID_W)
    for (let x = 0; x < width; x++) if (cells[i++] !== nav[k + x]) return false;
  return true;
}

/**
 * A*。始点から終点までのグリッド番号の列を返す（始点を含まない）。
 * 終点が塞がっていれば、その手前の最も近い通れるマスまで。
 * allowOwner: 目的の建物のグリッドは通れるとみなす（扉に入るため）。
 * stats を渡すと、調べたマスの数を nodes に入れる（1 フレームの経路探索の量を数えるため）。
 */
export function findPath(world: World, sx: number, sy: number, tx: number, ty: number, allowOwner = -1, maxNodes = 30000, stats?: { nodes: number }): number[] | null {
  if (stats) stats.nodes = 0;
  const start = world.cellOf(sx, sy);
  const goal = standCell(world, tx, ty, allowOwner);
  if (goal < 0) return null;
  if (start === goal) return [];
  // 別の陸の連結成分なら、経路はない（地図全体をなめる前に分かる）。
  {
    const lab = landLabels(world);
    if (lab[start] >= 0 && lab[goal] >= 0 && lab[start] !== lab[goal]) return null;
  }
  // 目的の建物を通れない通常の探索だけ。門は開閉どちらも通れ、行き先のマスは上で毎回選び直している。
  // 使い回しても、そのフレームでほかの住民が道を探せる量が変わらないよう、同じ探索数を返す。
  const remember = allowOwner === -1 && maxNodes >= 10000;
  let recent = remember ? limitedPaths.get(world) : undefined;
  if (recent) {
    for (let i = 0; i < recent.length; i++) {
      const e = recent[i];
      if (e.start !== start || e.goal !== goal || e.limit !== maxNodes) continue;
      // 遠くで格子が変わっても、前に読んだ範囲が同じなら上限まで同じ順に探す。
      if (e.nav !== world.navVersion || e.base !== world.baseVersion) {
        if (!e.area || !unchanged(world.nav, e.area)) {
          recent.splice(i, 1);
          break;
        }
        e.nav = world.navVersion;
        e.base = world.baseVersion;
      }
      if (stats) stats.nodes = e.nodes;
      return null;
    }
  }
  begin(mainBuf, start, goal);
  const r = expand(mainBuf, world, start, goal, allowOwner, maxNodes, 0, Infinity);
  if (remember && r.nodes > maxNodes) {
    if (!recent) {
      recent = [];
      limitedPaths.set(world, recent);
    }
    if (recent.length === 16) recent.shift();
    recent.push({ start, goal, limit: maxNodes, nodes: r.nodes,
      nav: world.navVersion, base: world.baseVersion, area: copyArea(world.nav, start) });
  }
  if (stats) stats.nodes = r.nodes;
  return r.path;
}

export function cellCenter(k: number): { x: number; y: number } {
  return { x: (k % GRID_W) * CELL + CELL / 2, y: ((k / GRID_W) | 0) * CELL + CELL / 2 };
}

/** フローフィールドの計算の、ウィンドウと途中の値。 */
interface FlowBuf {
  gx0: number;
  gy0: number;
  w: number;
  h: number;
  cost: Float32Array;
  /** 計算で届いた柵・門の、持ち主ごとの越えるコスト（初めて届いた時の値）。 */
  wallCosts: Map<number, number>;
  /** 計算で届いた柵・門のマス（ウィンドウの中の番号）を、持ち主ごとに。 */
  wallCells: Map<number, number[]>;
  /** 柵・門を越えるコストの求め方（初めて届いた時に求める）。 */
  wallCost: (owner: number) => number;
  /** 計算を始めた時の通行のグリッドのバージョン。 */
  navVersion: number;
}

/**
 * アンデッドのフローフィールド。集落の標的（住民のいる建物の扉、聖堂）からの距離。
 * 柵や門は壊せば通れるので、高いコストで通れるものとして扱う。
 * 世界全体ではなく、集落の周り（ウィンドウ）だけを計算する。ウィンドウの外では -1 を返すので、呼ぶ側は集落へまっすぐ向かう。
 *
 * 一から計算するのは重い（集落一つで 10〜30 ms）。ゲームの中では begin・lower で始めて step で何フレームかに分けて進め、
 * 出来上がるまでは前の答えを使う（夜に建物や住民の出入りで計算し直すたびに、フレームが落ちないように）。
 */
export class FlowField {
  /** ウィンドウの左上のグリッドと大きさ（出来上がった答え）。 */
  gx0 = 0;
  gy0 = 0;
  w = 0;
  h = 0;
  cost: Float32Array = new Float32Array(0);
  /** FlowBuf と同じ。 */
  wallCosts = new Map<number, number>();
  wallCells = new Map<number, number[]>();
  wallCost: (owner: number) => number = () => 10;
  navVersion = -1;
  /** 途中の計算（なければ null）。 */
  private job: FlowBuf | null = null;
  /** 途中の計算の候補（集落ごとに、何フレームかにまたがって持つ）。 */
  private heap = new Heap();
  /** 次の計算に使い回す、前の答えのバッファ。 */
  private spare: FlowBuf | null = null;

  /** 計算の途中か。 */
  get pending(): boolean {
    return !!this.job;
  }

  /** 答えがまだ一度も出来上がっていないか。 */
  get empty(): boolean {
    return this.w === 0;
  }

  /** ウィンドウ（中心 cx, cy・半径 half）を決めて、すぐに計算し切る。 */
  compute(world: World, cx: number, cy: number, half: number, targets: { x: number; y: number }[], wallCost: (owner: number) => number): void {
    this.begin(world, cx, cy, half, targets, wallCost);
    this.step(world, Infinity);
  }

  /** 途中の計算のバッファ（前の答えのバッファを使い回す）。 */
  private newJob(world: World, gx0: number, gy0: number, w: number, h: number, wallCost: (owner: number) => number): FlowBuf {
    const job = this.job ?? this.spare ?? { gx0, gy0, w, h, cost: new Float32Array(0), wallCosts: new Map(), wallCells: new Map(), wallCost, navVersion: -1 };
    this.spare = null;
    this.job = job;
    job.gx0 = gx0; job.gy0 = gy0; job.w = w; job.h = h; job.wallCost = wallCost; job.navVersion = world.navVersion;
    if (job.cost.length !== w * h) job.cost = new Float32Array(w * h);
    job.wallCosts.clear();
    job.wallCells.clear();
    this.heap.clear();
    return job;
  }

  /** 計算を始める（途中の計算は捨てる）。step で進める。出来上がるまでは前の答えのまま。 */
  begin(world: World, cx: number, cy: number, half: number, targets: { x: number; y: number }[], wallCost: (owner: number) => number): void {
    const gx0 = Math.max(1, Math.floor((cx - half) / CELL)), gy0 = Math.max(1, Math.floor((cy - half) / CELL));
    const gx1 = Math.min(GRID_W - 2, Math.ceil((cx + half) / CELL)), gy1 = Math.min(GRID_H - 2, Math.ceil((cy + half) / CELL));
    const w = gx1 - gx0 + 1, h = gy1 - gy0 + 1;
    const job = this.newJob(world, gx0, gy0, w, h, wallCost);
    const cost = job.cost;
    cost.fill(1e9);
    const open = this.heap;
    for (const t of targets) {
      const tx = Math.floor(t.x / CELL) - gx0, ty = Math.floor(t.y / CELL) - gy0;
      if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
      const k = tx + ty * w;
      cost[k] = 0;
      open.push(k, 0);
    }
    // 柵・門のマスは、ウィンドウを一度なめて集めず、広げる途中で初めて届いた時に持ち主ごとに記録する（spreadFlow）。
    // ウィンドウ全体をなめると、始める 1 フレームが重くなるため。届かない柵・門は、削られても答えが変わらないので記録しなくてよい。
  }

  /**
   * 途中の計算を、マスを budget 個取り出すまで進める。出来上がったら答えを入れ替える（pending が false になる）。残りの budget を返す。
   * 時間ではなく数で区切るので、同じシードなら同じフレームで出来上がる。
   */
  step(world: World, budget: number): number {
    const job = this.job;
    if (!job) return budget;
    const left = spreadFlow(world, job, this.heap, budget);
    if (this.heap.size) return left;
    this.spare = { gx0: this.gx0, gy0: this.gy0, w: this.w, h: this.h, cost: this.cost, wallCosts: this.wallCosts, wallCells: this.wallCells, wallCost: this.wallCost, navVersion: this.navVersion };
    this.gx0 = job.gx0; this.gy0 = job.gy0; this.w = job.w; this.h = job.h;
    this.cost = job.cost;
    this.wallCosts = job.wallCosts;
    this.wallCells = job.wallCells;
    this.wallCost = job.wallCost;
    this.navVersion = job.navVersion;
    this.job = null;
    return left;
  }

  /**
   * 柵・門が削られて越えるコストが下がった時に、一から計算せず、そのマスから先だけを直し始める（step で進める。一から計算した答えと同じになる）。
   * 道のりは短くなるだけなので、前の値はどれも、まだ通れる道のりの長さで、上から押さえている。
   * コストが上がった持ち主があれば何もせず false を返す（呼ぶ側が一から計算する）。途中の計算がある時も false。
   */
  lower(world: World, wallCost: (owner: number) => number): boolean {
    if (this.job || this.empty) return false;
    const changed: number[] = [];
    for (const [o, c] of this.wallCosts) {
      const nc = wallCost(o);
      if (nc > c) return false;
      if (nc < c) changed.push(o);
    }
    if (!changed.length) return true;
    // 前の答えをコピーした上で直す（出来上がるまでは前の答えのまま）。
    const job = this.newJob(world, this.gx0, this.gy0, this.w, this.h, wallCost);
    job.navVersion = this.navVersion;
    job.cost.set(this.cost);
    for (const [o, c] of this.wallCosts) job.wallCosts.set(o, c);
    // マスの並びはコピーする（直す間に初めて届いたマスを、出来上がった答えの記録に混ぜない）。
    for (const [o, cells] of this.wallCells) job.wallCells.set(o, cells.slice());
    const cost = job.cost, w = job.w, h = job.h, open = this.heap;
    for (const o of changed) {
      const wc = wallCost(o);
      job.wallCosts.set(o, wc);
      for (const k of job.wallCells.get(o) ?? []) {
        const lx = k % w, ly = (k / w) | 0;
        let best = cost[k];
        for (let d = 0; d < 8; d++) {
          const nx = lx + DX[d], ny = ly + DY[d];
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const nc = cost[nx + ny * w] + DC[d] + wc;
          if (nc < best) best = nc;
        }
        if (best < cost[k]) {
          cost[k] = best;
          open.push(k, best);
        }
      }
    }
    return true;
  }

  /** その地点の距離（ウィンドウの外・届かない所は 1e9）。 */
  costAt(world: World, x: number, y: number): number {
    const k = world.cellOf(x, y);
    const lx = (k % GRID_W) - this.gx0, ly = ((k / GRID_W) | 0) - this.gy0;
    if (lx < 0 || ly < 0 || lx >= this.w || ly >= this.h) return 1e9;
    return this.cost[lx + ly * this.w];
  }

  /** 次に向かう隣のグリッド（世界のグリッド番号）。ウィンドウの外や行き止まりは -1。 */
  next(world: World, x: number, y: number): number {
    const k = world.cellOf(x, y);
    const lx = (k % GRID_W) - this.gx0, ly = ((k / GRID_W) | 0) - this.gy0;
    if (lx < 0 || ly < 0 || lx >= this.w || ly >= this.h) return -1;
    let best = -1, bc = this.cost[lx + ly * this.w];
    if (bc >= 1e9) return -1;
    // 答えが前の通行のグリッドのもの（計算し直している間）なら、その間に建った物のマスを避けて、ほかの下りの隣へ。
    // 下りの隣がどれも塞がれていれば、そのまま（行き止まりにも、上りにもしない。上りへ向かうと行き来してしまう）。
    const stale = world.navVersion !== this.navVersion;
    let free = -1, fc = bc;
    for (let d = 0; d < 8; d++) {
      const nx = lx + DX[d], ny = ly + DY[d];
      if (nx < 0 || ny < 0 || nx >= this.w || ny >= this.h) continue;
      const c = this.cost[nx + ny * this.w] + (d >= 4 ? 0.01 : 0);
      const wk = nx + this.gx0 + (ny + this.gy0) * GRID_W;
      if (c < bc) { bc = c; best = wk; }
      if (stale && c < fc) {
        const v = world.nav[wk];
        if (v !== N_BLOCK && v !== N_BUILDING) { fc = c; free = wk; }
      }
    }
    return free >= 0 ? free : best;
  }


}

/** ヒープに入っているマスから、近い順に周りへ広げる。取り出すのは budget 個まで（ヒープが空になったら終わり）。残りの budget を返す。 */
function spreadFlow(world: World, buf: FlowBuf, open: Heap, budget: number): number {
  const cost = buf.cost, w = buf.w, h = buf.h, gx0 = buf.gx0, gy0 = buf.gy0, wallCosts = buf.wallCosts, wallCells = buf.wallCells;
  const nav = world.nav, owners = world.navOwner;
  // ほかのファイルの値は、ループに入る前にローカル変数にコピーする。Vitest は import した値を
  // 参照のたびにモジュールオブジェクトのプロパティ参照に変換するので、何十万回も参照するとそれだけで 10 倍ほど遅くなる。
  const GW = GRID_W, NB = N_BLOCK, NBU = N_BUILDING, NW = N_WALL, NG = N_GATE;
  while (open.size) {
    if (budget <= 0) return 0;
    budget--;
    const cur = open.pop();
    const c0 = cost[cur];
    // もっと近い値で入れ直された古い候補は飛ばす（その値で周りはもう調べてあり、調べ直しても何も変わらない）。
    if (Math.fround(open.topPri) > c0) continue;
    const lx = cur % w, ly = (cur / w) | 0;
    for (let d = 0; d < 8; d++) {
      const nx = lx + DX[d], ny = ly + DY[d];
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const nk = nx + ny * w;
      const wk = nx + gx0 + (ny + gy0) * GW;
      const v = nav[wk];
      if (v === NB || v === NBU) continue;
      let step = DC[d];
      let cells: number[] | undefined;
      if (v === NW || v === NG) {
        // 初めて届いた持ち主の柵・門は、その場で越えるコストを求め、マスを記録する（削られた時に、そこから先だけを直すため。lower）。
        const o = owners[wk];
        let wc = wallCosts.get(o);
        if (wc === undefined) {
          wallCosts.set(o, (wc = buf.wallCost(o)));
          wallCells.set(o, []);
        }
        step += wc;
        cells = wallCells.get(o);
      }
      const nc = c0 + step;
      const was = cost[nk];
      if (nc < was) {
        if (cells && was >= 1e9) cells.push(nk);
        cost[nk] = nc;
        open.push(nk, nc);
      }
    }
  }
  return budget;
}

export { N_FREE, N_BLOCK, N_BUILDING, N_WALL, N_GATE };

/** 旅の経路探索の中間状態。マップ全体で約 18 MiB の作業バッファのうち、この探索で訪問したセルだけを保存する。 */
export function pathJobState(job?: PathJob) {
  if (job !== jobOn || !jobBuf) return null;
  const { stamp, cur, g, came, heap } = jobBuf;
  const cells: number[] = [];
  for (let k = 0; k < stamp.length; k++) if (stamp[k] === cur) cells.push(k);
  return { heap, cells: Int32Array.from(cells), g: Float64Array.from(cells, k => g[k]), came: Int32Array.from(cells, k => came[k]) };
}

/** 探索途中の経路と候補ヒープを一緒に共有作業バッファに復元する。 */
export function resumePathJob(job: PathJob | undefined, state: ReturnType<typeof pathJobState>): void {
  if (!job || !state) { resetPathJobs(); return; }
  const b = jobBuf ??= newBuf();
  b.stamp.fill(0);
  b.cur = 1;
  b.heap = state.heap;
  for (let i = 0; i < state.cells.length; i++) {
    const k = state.cells[i];
    b.stamp[k] = b.cur;
    b.g[k] = state.g[i];
    b.came[k] = state.came[i];
  }
  jobOn = job;
}
