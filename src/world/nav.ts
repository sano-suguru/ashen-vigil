// 経路探索。住民と NPC の騎士は A*、アンデッドは流れ場（Dijkstra）で村へ向かう。
import { CELL as CELL_, GRID_W as GRID_W_, GRID_H as GRID_H_ } from '../game/constants';
import { World, N_FREE as N_FREE_, N_BLOCK as N_BLOCK_, N_BUILDING as N_BUILDING_, N_WALL as N_WALL_, N_GATE as N_GATE_ } from './world';
// world.ts から読み込んだ値も手元に写す（テストでは world.ts が vi.mock で差し替えられ、読むたびに Proxy を通るため。CLAUDE.md）。
const N_FREE = N_FREE_, N_BLOCK = N_BLOCK_, N_BUILDING = N_BUILDING_, N_WALL = N_WALL_, N_GATE = N_GATE_;
// 確かめ（Vitest）は読み込んだ値を使うたびに問い合わせる形に書き換え、繰り返しの中で何倍も遅くなるので、
// 何も読み込まないファイル（constants・math・rng）の値と関数は手元に写して使う（tools/README.md「重さに気をつける」）。
const CELL = CELL_, GRID_W = GRID_W_, GRID_H = GRID_H_;

/**
 * 最小ヒープ。比べ方と入れ替えの順は素直な入れ替え式と同じで（同じ優先度の取り出し順も同じ）、
 * 入れ替えの代わりに穴をずらし、型付き配列を使い回して、ごみを出さない。
 */
class Heap {
  private k = new Int32Array(1024);
  private p = new Float64Array(1024);
  size = 0;
  /** 直前に pop した要素の優先度。 */
  topPri = 0;
  clear(): void {
    this.size = 0;
  }
  push(key: number, pri: number): void {
    if (this.size === this.k.length) {
      const k = new Int32Array(this.size * 2), p = new Float64Array(this.size * 2);
      k.set(this.k); p.set(this.p);
      this.k = k; this.p = p;
    }
    const k = this.k, p = this.p;
    let i = this.size++;
    while (i > 0) {
      const j = (i - 1) >> 1;
      if (p[j] <= pri) break;
      k[i] = k[j]; p[i] = p[j];
      i = j;
    }
    k[i] = key; p[i] = pri;
  }
  pop(): number {
    const k = this.k, p = this.p;
    const top = k[0];
    this.topPri = p[0];
    const n = --this.size;
    if (n > 0) {
      const lk = k[n], lp = p[n];
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = -1, mp = lp;
        if (l < n && p[l] < mp) { m = l; mp = p[l]; }
        if (r < n && p[r] < mp) { m = r; mp = p[r]; }
        if (m < 0) break;
        k[i] = k[m]; p[i] = p[m];
        i = m;
      }
      k[i] = lk; p[i] = lp;
    }
    return top;
  }
}
/** 経路探索と流れ場で使い回すヒープ（どちらも途中で互いを呼ばない）。 */
const pathHeap = new Heap();
const flowHeap = new Heap();

const DX = [1, -1, 0, 0, 1, 1, -1, -1];
const DY = [0, 0, 1, -1, 1, -1, 1, -1];
const DC = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414];

/** 味方（住民・主人公）が通れるか。開いている門（N_FREE）は通れ、閉じた門（N_GATE）は通れない（設計書 §31）。 */
export function friendlyPassable(v: number): boolean {
  return v === N_FREE;
}

// ---- 陸のつながり ----
// 水・崖・世界の端・物（木・岩・廃墟など）で切られた陸の塊に番号を振る（建物は数えない。建物は通れない所を
// 増やすだけなので、塊が違えば、建物がどうであっても行けない）。届かない所への道探しが地図全体をなめて重くならないように。
// 物も、住民・主人公・獣・アンデッドの誰もすり抜けないので、塊を切る（設計書 §31「絵と升目」）。
let landOf: Int32Array | null = null;
/** 塊ごとの升目の数。 */
let landSize: number[] = [];
let landWorld: World | null = null, landVer = -1;
/** これより小さな塊は「木の幹の間の小さな隙間」とみなし、立つ所に選ばない（入っても出られない）。 */
const POCKET = 16;
/** 塞がった升目のまわりが、まだつながっているかを確かめる時に、一回の直し全体でたどる升目の上限（地図全体は約30万升）。越えたら初めから数え直す。 */
const SPLIT_LIMIT = 20000;

function landLabels(world: World): Int32Array {
  if (landOf && landWorld === world) {
    if (landVer === world.baseVersion) return landOf;
    // 数えた後の変わりがすべて升目で書いてあれば、そのまわりだけを直す（world.ts の landNoted）。
    if (world.landNoted === world.baseVersion && patchLand(world, landOf)) { landVer = world.baseVersion; return landOf; }
  }
  countLand(world);
  return landOf!;
}

/** 陸の塊を初めから数える。 */
function countLand(world: World): void {
  const n = GRID_W * GRID_H;
  const lab = landOf && landOf.length === n ? landOf : new Int32Array(n);
  lab.fill(-1);
  // 読み込んだ値は手元に写す（全升目を回る繰り返しのため。CLAUDE.md）。
  const base = world.baseNav, FREE = N_FREE, W = GRID_W;
  const stack = new Int32Array(n);
  const sizes: number[] = [];
  let id = 0;
  for (let k0 = 0; k0 < n; k0++) {
    if (lab[k0] >= 0 || base[k0] !== FREE) continue;
    let sp = 0, size = 0;
    stack[sp++] = k0;
    lab[k0] = id;
    while (sp) {
      const k = stack[--sp], x = k % W;
      size++;
      if (x > 0 && lab[k - 1] < 0 && base[k - 1] === FREE) { lab[k - 1] = id; stack[sp++] = k - 1; }
      if (x < W - 1 && lab[k + 1] < 0 && base[k + 1] === FREE) { lab[k + 1] = id; stack[sp++] = k + 1; }
      if (k >= W && lab[k - W] < 0 && base[k - W] === FREE) { lab[k - W] = id; stack[sp++] = k - W; }
      if (k + W < n && lab[k + W] < 0 && base[k + W] === FREE) { lab[k + W] = id; stack[sp++] = k + W; }
    }
    sizes.push(size);
    id++;
  }
  landOf = lab; landSize = sizes; landWorld = world; landVer = world.baseVersion;
  world.landOpened.length = 0;
  world.landBlocked.length = 0;
  world.landNoted = world.baseVersion;
}

/** 升目 k の上下左右（地図の内だけ）。 */
function eachSide(k: number, f: (j: number) => void): void {
  const x = k % GRID_W;
  if (x > 0) f(k - 1);
  if (x < GRID_W - 1) f(k + 1);
  if (k >= GRID_W) f(k - GRID_W);
  if (k + GRID_W < GRID_W * GRID_H) f(k + GRID_W);
}

/**
 * 数えた後に開いた・塞がった升目のまわりだけ、塊分けを直す。直しきれない時（開いた所が二つの塊をつないだ・
 * 塞がった所が塊を切ったかもしれない）は false を返し、初めから数え直させる。
 */
const seenAt = new Int32Array(GRID_W * GRID_H);
let seenStamp = 0;
const queue: number[] = [];

function patchLand(world: World, lab: Int32Array): boolean {
  const base = world.baseNav, FREE = N_FREE, W = GRID_W, n = GRID_W * GRID_H;
  let budget = 0;
  const opened = world.landOpened, blocked = world.landBlocked;
  // 開いた升目：つながった開いた升目ごとに、触れている塊を見る。一つなら加え、二つ以上なら数え直す。何にも触れなければ新しい塊。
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
  // 塞がった升目：塊から外し、その塊の升目が塞がった所のまわりでまだつながっているかを、近くだけたどって確かめる。
  for (const k of blocked) {
    const l = lab[k];
    if (base[k] === FREE || l < 0) continue;
    lab[k] = -1;
    landSize[l]--;
  }
  // 隣り合う塞がった升目（斜めも）のまとまりごとに確かめる（離れた二本の木のまわりを、つながりの確かめで結ばない）。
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
    // まとまりのまわりの空いた升目を塊ごとに集め、同じ塊の升目どうしが、まだつながっているかをたどる。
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
      // たどった升目は、版の印で覚える（Set より速い）。たどる升目の数は、一回の直し全体で SPLIT_LIMIT まで。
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

/** 升目が、物の間の小さな隙間（入れば出られない）か。 */
function inPocket(world: World, k: number): boolean {
  const l = landLabels(world)[k];
  return l >= 0 && landSize[l] < POCKET;
}

/** 二つの地点が同じ陸の塊にあるか（どちらかが塊の外、たとえば水の上なら、近くの陸で見る）。 */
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
 * 二点の間に柵・石壁・閉じた門があるか（設計書 §31：攻撃は柵や壁を越えて当たらない）。開いた門・壊れた柵は遮らない。
 * 両端の升目そのものは見ない（柵に取りついている者の足元が柵の升目に掛かっていても、手前側は当たる）。
 */
export function wallBetween(world: World, x0: number, y0: number, x1: number, y1: number): boolean {
  const k0 = world.cellOf(x0, y0), k1 = world.cellOf(x1, y1);
  if (k0 === k1) return false;
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (CELL / 3));
  const nav = world.nav;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const k = world.cellOf(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
    if (k === k0 || k === k1) continue;
    const v = nav[k];
    if (v === N_WALL || v === N_GATE) return true;
  }
  return false;
}

/**
 * 住民がいま立てる・踏み込めるか。主人公と同じく、建物・柵・閉じた門・木・岩・廃墟などの物は通れない
 * （閉じた門は突き当たれば開けてもらえる。game/gate.ts。設計書 §31「絵と升目」）。
 */
export function residentPassable(world: World, k: number): boolean {
  return world.nav[k] === N_FREE;
}

/** 住民の道を引く時に通れるとみなすか。閉じた門も通れるとみなす（着けば見張りが開けて通すので、道は開け閉めに関わらない）。 */
function residentPlannable(world: World, k: number): boolean {
  return world.nav[k] === N_GATE || residentPassable(world, k);
}

// 道のりは桁の多い数でしまう。以前は桁の少ない数（Float32）で、丸めで値がわずかに上がると、同じ升目を
// 「もっと近い道が見つかった」と何度も入れ直し、遠い道探しが上限まで回って失敗していた。
const gScore = new Float64Array(GRID_W * GRID_H);
const came = new Int32Array(GRID_W * GRID_H);
const stamp = new Uint32Array(GRID_W * GRID_H);
let curStamp = 1;

/**
 * 道探しが目指す格子。(tx, ty) の格子が通れればその格子、塞がっていれば（建物の中など）近くの最も近い通れる格子。
 * 近くに通れる格子がなければ -1。歩く側は、ここに着いたら着いたとみなす（設計書 §31）。
 */
export function standCell(world: World, tx: number, ty: number, allowOwner = -1): number {
  const goal = world.cellOf(tx, ty);
  // 木の幹の間の小さな隙間は、立てても出入りできないので選ばない。
  const ok = (k: number) => (residentPassable(world, k) && !inPocket(world, k)) || (allowOwner >= 0 && world.navOwner[k] === allowOwner);
  if (ok(goal)) return goal;
  let best = -1, bd = 1e9;
  const gx0 = goal % GRID_W, gy0 = (goal / GRID_W) | 0;
  for (let r = 1; r < 6 && best < 0; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const gx = gx0 + dx, gy = gy0 + dy;
        if (gx < 0 || gy < 0 || gx >= GRID_W || gy >= GRID_H) continue;
        const k = gx + gy * GRID_W;
        if (!ok(k)) continue;
        const d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = k; }
      }
  return best;
}

/**
 * A*。始点から終点までの格子番号の列を返す（始点を含まない）。
 * 終点が塞がっていれば、その手前の最も近い通れる格子まで。
 * allowCell: 目的の建物の格子は通れるとみなす（扉に入るため）。
 */
export function findPath(world: World, sx: number, sy: number, tx: number, ty: number, allowOwner = -1, maxNodes = 30000): number[] | null {
  const start = world.cellOf(sx, sy);
  const goal = standCell(world, tx, ty, allowOwner);
  if (goal < 0) return null;
  if (start === goal) return [];
  const ok = (k: number) => residentPlannable(world, k) || (allowOwner >= 0 && world.navOwner[k] === allowOwner);
  // 別の陸の塊なら、道はない（地図全体をなめる前に分かる）。
  {
    const lab = landLabels(world);
    if (lab[start] >= 0 && lab[goal] >= 0 && lab[start] !== lab[goal]) return null;
  }
  curStamp++;
  if (curStamp > 4e9) { stamp.fill(0); curStamp = 1; }
  const gx1 = goal % GRID_W, gy1 = (goal / GRID_W) | 0;
  const h = (k: number) => {
    const dx = Math.abs((k % GRID_W) - gx1), dy = Math.abs(((k / GRID_W) | 0) - gy1);
    return Math.max(dx, dy) + 0.414 * Math.min(dx, dy);
  };
  const open = pathHeap;
  open.clear();
  stamp[start] = curStamp;
  gScore[start] = 0;
  came[start] = -1;
  open.push(start, h(start));
  let nodes = 0;
  while (open.size) {
    const cur = open.pop();
    // もっと近い道で入れ直された古い候補は飛ばす（その升目の周りは、近い方でもう調べてある）。
    if (open.topPri > gScore[cur] + h(cur) * 1.001 + 1e-6) continue;
    if (cur === goal) {
      const out: number[] = [];
      let c = cur;
      while (c !== start && c >= 0) {
        out.push(c);
        c = came[c];
      }
      return out.reverse();
    }
    if (++nodes > maxNodes) return null;
    const cx = cur % GRID_W, cy = (cur / GRID_W) | 0;
    for (let d = 0; d < 8; d++) {
      const nx = cx + DX[d], ny = cy + DY[d];
      if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) continue;
      const nk = nx + ny * GRID_W;
      if (!ok(nk)) continue;
      // 斜めは角を切らない。
      if (d >= 4 && (!ok(cx + DX[d] + cy * GRID_W) || !ok(cx + (cy + DY[d]) * GRID_W))) continue;
      const g = gScore[cur] + DC[d];
      if (stamp[nk] === curStamp && g >= gScore[nk]) continue;
      stamp[nk] = curStamp;
      gScore[nk] = g;
      came[nk] = cur;
      open.push(nk, g + h(nk) * 1.001);
    }
  }
  return null;
}

export function cellCenter(k: number): { x: number; y: number } {
  return { x: (k % GRID_W) * CELL + CELL / 2, y: ((k / GRID_W) | 0) * CELL + CELL / 2 };
}

/**
 * アンデッドの流れ場。集落の標的（住民のいる建物の扉、聖堂）からの距離。
 * 柵や門は壊せば通れるので、高い費用で通れるものとして扱う。
 * 世界全体ではなく、集落の周り（窓）だけを計算する。窓の外では -1 を返すので、呼ぶ側は集落へまっすぐ向かう。
 */
export class FlowField {
  /** 窓の左上の格子と大きさ。 */
  gx0 = 0;
  gy0 = 0;
  w = 0;
  h = 0;
  cost = new Float32Array(0);

  /** 窓（中心 cx, cy・半径 half）を決めて計算する。 */
  compute(world: World, cx: number, cy: number, half: number, targets: { x: number; y: number }[], wallCost: (owner: number) => number): void {
    const gx0 = Math.max(1, Math.floor((cx - half) / CELL)), gy0 = Math.max(1, Math.floor((cy - half) / CELL));
    const gx1 = Math.min(GRID_W - 2, Math.ceil((cx + half) / CELL)), gy1 = Math.min(GRID_H - 2, Math.ceil((cy + half) / CELL));
    const w = gx1 - gx0 + 1, h = gy1 - gy0 + 1;
    if (this.cost.length !== w * h) this.cost = new Float32Array(w * h);
    this.gx0 = gx0; this.gy0 = gy0; this.w = w; this.h = h;
    const cost = this.cost;
    cost.fill(1e9);
    const open = flowHeap;
    open.clear();
    for (const t of targets) {
      const tx = Math.floor(t.x / CELL) - gx0, ty = Math.floor(t.y / CELL) - gy0;
      if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
      const k = tx + ty * w;
      cost[k] = 0;
      open.push(k, 0);
    }
    const nav = world.nav;
    // ほかのファイルの値は、繰り返しに入る前に手元へ写す。テスト（Vitest）はほかのファイルの値を
    // 読むたびに問い合わせる形に書き換えるので、何十万回も読むとそれだけで 10 倍ほど遅くなる。
    const GW = GRID_W, NB = N_BLOCK, NBU = N_BUILDING, NW = N_WALL, NG = N_GATE;
    while (open.size) {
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
        if (v === NW || v === NG) step += wallCost(world.navOwner[wk]);
        const nc = c0 + step;
        if (nc < cost[nk]) {
          cost[nk] = nc;
          open.push(nk, nc);
        }
      }
    }
  }

  /** その地点の距離（窓の外・届かない所は 1e9）。 */
  costAt(world: World, x: number, y: number): number {
    const k = world.cellOf(x, y);
    const lx = (k % GRID_W) - this.gx0, ly = ((k / GRID_W) | 0) - this.gy0;
    if (lx < 0 || ly < 0 || lx >= this.w || ly >= this.h) return 1e9;
    return this.cost[lx + ly * this.w];
  }

  /** 次に向かう隣の格子（世界の格子番号）。窓の外や行き止まりは -1。 */
  next(world: World, x: number, y: number): number {
    const k = world.cellOf(x, y);
    const lx = (k % GRID_W) - this.gx0, ly = ((k / GRID_W) | 0) - this.gy0;
    if (lx < 0 || ly < 0 || lx >= this.w || ly >= this.h) return -1;
    let best = -1, bc = this.cost[lx + ly * this.w];
    if (bc >= 1e9) return -1;
    for (let d = 0; d < 8; d++) {
      const nx = lx + DX[d], ny = ly + DY[d];
      if (nx < 0 || ny < 0 || nx >= this.w || ny >= this.h) continue;
      const c = this.cost[nx + ny * this.w] + (d >= 4 ? 0.01 : 0);
      if (c < bc) { bc = c; best = nx + this.gx0 + (ny + this.gy0) * GRID_W; }
    }
    return best;
  }
}

export { N_FREE, N_BLOCK, N_BUILDING, N_WALL, N_GATE };
