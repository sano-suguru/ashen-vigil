// 野生動物。シカ・ウサギ・イノシシ。人を襲わない狩りの獲物。設計書 §6。
import type { Game } from './game';
import type { Animal } from './types';
import type { AnimalKind } from '../art/kinds';
import { dist as dist_ } from '../core/math';
import { G_WATER as G_WATER_, G_ROAD as G_ROAD_, G_VILLAGE as G_VILLAGE_, G_FOREST as G_FOREST_, N_FREE as N_FREE_ } from '../world/world';
import { B_FARM, B_FOREST, B_SWAMP, B_HIGH, B_ASH, B_BATTLE } from '../world/terrain';
// world.ts から import した値もローカル変数にコピーする（テストでは world.ts が vi.mock で差し替えられ、参照のたびに Proxy を通るため。AGENTS.md）。
const G_WATER = G_WATER_, G_ROAD = G_ROAD_, G_VILLAGE = G_VILLAGE_, G_FOREST = G_FOREST_, N_FREE = N_FREE_;
import { animalMul } from './character';
import { landR as landR_ } from './ring';
import { WORLD_W, WORLD_H, DETAIL_FAR, AREA_K } from './constants';
import { detailFocus } from './life';
import { standCell as standCell_, cellCenter as cellCenter_ } from '../world/nav';
// 毎フレーム獣の数だけ回る所で使うので、ローカル変数にコピーする（AGENTS.md）。
const dist = dist_, landR = landR_, standCell = standCell_, cellCenter = cellCenter_;

const HP: Record<AnimalKind, number> = { deer: 40, rabbit: 10, boar: 60 };
const SPEED: Record<AnimalKind, number> = { deer: 22, rabbit: 26, boar: 18 };
const RUN: Record<AnimalKind, number> = { deer: 70, rabbit: 64, boar: 55 };
/** 狩人が獲物を選ぶ、集落からの遠さ（residents.ts の pickAnimal）。 */
export const HUNT_PICK = 700;
/**
 * 一人ずつ動かす集落を選ぶ中心（detailFocus）からこれより遠い獣は（縦か横に）、動かさずに置いておく。画面にも狩りにも出ず、
 * 動かしても家のまわりをうろつくだけなので、止めておいても近づいた時の様子は変わらない。世界が広く獣が多いので、動かすと重い。
 * 一人ずつ動かす集落（中心から DETAIL_FAR まで）の狩人が選ぶ獲物（集落から HUNT_PICK まで）より外に置く。追われて逃げた獲物がこれを越えても、追われている間は止めない。
 */
const FAR = DETAIL_FAR + HUNT_PICK + 300;
/** 世界全体の獲物の数（第2段階と同じ濃さ）。 */
const TARGET = Math.round(26 * (WORLD_W * WORLD_H) / (3072 * 1536));

function nearSettlement(g: Game, x: number, y: number, m: number): boolean {
  return g.settlements.some((s) => !s.fallen && Math.abs(x - s.x) < landR(s) + m && dist(x, y, s.x, s.y) < landR(s) + m);
}

/**
 * 獣の種類の重み（鹿・兎・猪）を土地から（§15）：深い森は猪がどんぐりを漁り、鹿も多い。畑の跡と草地は兎。
 * 沼は泥浴びの猪と、葦の兎。高地の岩場は鹿。灰の荒野と古戦場は、しぶとい兎と猪がわずかに。
 * 狩りの実り（猪 10・鹿 8・兎 3）の確率は、多くの集落が建つ畑の跡で前（どこでも同じ割合だった頃）とほぼ同じにする。森は少し多い。
 */
const KIND_W: Record<number, [number, number, number]> = {
  [B_FOREST]: [0.45, 0.15, 0.4],
  [B_FARM]: [0.4, 0.4, 0.2],
  [B_SWAMP]: [0.15, 0.4, 0.45],
  [B_HIGH]: [0.65, 0.25, 0.1],
  [B_ASH]: [0.1, 0.6, 0.3],
  [B_BATTLE]: [0.2, 0.5, 0.3],
};
const KINDS: AnimalKind[] = ['deer', 'rabbit', 'boar'];

/** (x, y) に湧く獣の種類。森の中（木の茂る地面）なら、土地にかかわらず森の重みに寄せる。 */
export function kindAt(g: Game, x: number, y: number): AnimalKind {
  const b = g.world.biomeAt(x, y), base = KIND_W[b] ?? KIND_W[B_FARM];
  const w = g.world.groundAt(x, y) === G_FOREST && b !== B_FOREST ? KIND_W[B_FOREST].map((v, i) => (v + base[i]) / 2) : base;
  let r = g.rng.next() * (w[0] + w[1] + w[2]);
  for (let i = 0; i < 3; i++) { r -= w[i]; if (r < 0) return KINDS[i]; }
  return KINDS[2];
}

export function populate(g: Game): void {
  let tries = 0;
  let alive = g.animals.filter((a) => a.state !== 'down').length;
  const target = Math.round(TARGET * g.world.mods.animalMul);
  const maxTries = 1200 * AREA_K;
  while (alive < target && tries++ < maxTries) {
    const x = g.rng.range(40, WORLD_W - 40), y = g.rng.range(40, WORLD_H - 40);
    const gr = g.world.groundAt(x, y);
    if (gr === G_WATER || gr === G_ROAD || gr === G_VILLAGE) continue;
    // 森に多く、灰の荒野と古戦場には少ない（設計書 §17）。
    if (!g.rng.chance(Math.min(1, animalMul(g, x, y) / (2.6 * g.world.mods.animalMul)))) continue;
    if (g.world.nav[g.world.cellOf(x, y)] !== N_FREE) continue;
    if (nearSettlement(g, x, y, 120)) continue;
    if (g.world.sites.some((s) => dist(x, y, s.x, s.y) < s.r + 80)) continue;
    const kind = kindAt(g, x, y);
    const n = kind === 'rabbit' ? 1 : g.rng.int(1, 3);
    for (let i = 0; i < n; i++) {
      const a: Animal = {
        id: g.id(), kind, x: x + g.rng.range(-20, 20), y: y + g.rng.range(-20, 20), heading: Math.PI / 2, hp: HP[kind],
        vx: 0, vy: 0, state: 'idle', t: g.rng.range(1, 4), anim: 0, homeX: x, homeY: y,
      };
      // 水の中には生まない（浅い所は歩けるが、増水で塞がると閉じ込められる）。
      const k = g.world.cellOf(a.x, a.y);
      if (g.world.nav[k] === N_FREE && g.world.water.edge[k] >= 0) { g.animals.push(a); alive++; }
    }
  }
}

// 範囲外で止まっている獣は、中心が近づくか狩人に追われるまで、動かす範囲に入らない。
// 取り除く時と読み込みでは配列が替わり、追加では長さが変わる。倒れた時は仕留めた側で一覧を捨てる。
const candidates = new WeakMap<Animal[], { x: number; y: number; count: number; hunted: number[]; list: Animal[] }>();
const MARGIN = 128;

function nearbyAnimals(animals: Animal[], x: number, y: number, hunted: number[]): Animal[] {
  const last = candidates.get(animals);
  if (last && last.count === animals.length && Math.abs(x - last.x) <= MARGIN && Math.abs(y - last.y) <= MARGIN
    && last.hunted.length === hunted.length && hunted.every((id, i) => id === last.hunted[i])) return last.list;
  // 中心が動く分と丸めの分まで広く拾い、実際に動かすかは毎歩、元の順で調べる。
  const reach = FAR + MARGIN + 1;
  const list = animals.filter((a) => a.state === 'down' || (Math.abs(a.x - x) <= reach && Math.abs(a.y - y) <= reach) || hunted.includes(a.id));
  candidates.set(animals, { x, y, count: animals.length, hunted, list });
  return list;
}

/** 遠くの獲物に矢が届いた時も、倒れた時から朽ちるまでの時間を数える。 */
export function downAnimal(g: Game, a: Animal): void {
  a.state = 'down';
  a.t = 0;
  candidates.delete(g.animals);
}

/** 獣が敵から逃げ始める距離と、まとめて近さを調べる敵の数。 */
const FLEE_RANGE = 100, GROUP = 32;

// 今回の更新の間だけ使う座標。前の歩や別の世界の値を読まないよう、毎回先頭から詰めて数を取り直す。
let ux = new Float64Array(0), uy = new Float64Array(0), boxes = new Float64Array(0);

function collectThreats(g: Game): number {
  // 立っているアンデッドの位置（順番はそのまま。逃げる向きの足し合わせの順を変えないため）。
  if (ux.length < g.undead.length) {
    const size = Math.max(ux.length * 2, g.undead.length, GROUP);
    ux = new Float64Array(size);
    uy = new Float64Array(size);
    boxes = new Float64Array(Math.ceil(size / GROUP) * 4);
  }
  let count = 0;
  for (let i = 0; i < g.undead.length; i++) {
    const u = g.undead[i];
    if (u.deadT <= 0) {
      ux[count] = u.x;
      uy[count] = u.y;
      count++;
    }
  }
  // 配列順にまとめ、各組を囲む長方形の左・右・上・下を順に記す。遠い組は獣ごとにまとめて飛ばせる。
  if (count >= GROUP) {
    for (let i = 0, b = 0; i < count; i += GROUP, b += 4) {
      let x0 = ux[i], x1 = x0, y0 = uy[i], y1 = y0;
      const end = Math.min(i + GROUP, count);
      for (let j = i + 1; j < end; j++) {
        x0 = Math.min(x0, ux[j]); x1 = Math.max(x1, ux[j]);
        y0 = Math.min(y0, uy[j]); y1 = Math.max(y1, uy[j]);
      }
      boxes[b] = x0; boxes[b + 1] = x1; boxes[b + 2] = y0; boxes[b + 3] = y1;
    }
  }
  return count;
}

export function update(g: Game, dt: number): void {
  const k = g.body, f = detailFocus(g), fx = f.x, fy = f.y;
  // 狩人が追っている獲物は、遠くへ逃げても止めない（追われて FAR を越え、止まったまま射たれないように）。
  const hunted: number[] = [];
  // 肉を運んでいる間（phase 2）の的は倉なので、数えない。
  for (let i = 0; i < g.residents.length; i++) {
    const r = g.residents[i];
    if (r.alive && r.task?.kind === 'hunt' && r.task.phase < 2) hunted.push(r.task.targetId);
  }
  const count = collectThreats(g);
  // 落ちていない集落の中心と半径。獣を動かす範囲にかかる輪の番号も、同じ順に拾う。
  const sx: number[] = [], sy: number[] = [], sr: number[] = [], nearby: number[] = [];
  for (const s of g.settlements) if (!s.fallen) {
    const r = landR(s) + 20;
    if (Math.abs(s.x - fx) <= FAR + r && Math.abs(s.y - fy) <= FAR + r) nearby.push(sx.length);
    sx.push(s.x); sy.push(s.y); sr.push(r);
  }
  // 輪から余裕を持って離れていれば、短い一歩の先では調べ直さない。
  // 動かす範囲の端は、近くの輪の一覧にない集落に踏み込むことがあるので毎回調べる。
  const margin = 4, CLEAR = -2;
  /** 入っている輪の番号。輪の外なら -1、余白の中にも輪がなければ CLEAR。 */
  const ringOf = (x: number, y: number): number => {
    const dx = Math.abs(x - fx), dy = Math.abs(y - fy), far = dx > FAR || dy > FAR;
    const n = far ? sx.length : nearby.length;
    let clear = dx < FAR - margin && dy < FAR - margin;
    for (let j = 0; j < n; j++) {
      const i = far ? j : nearby[j], r = sr[i];
      if (Math.abs(x - sx[i]) > r + margin || Math.abs(y - sy[i]) > r + margin) continue;
      if (dist(x, y, sx[i], sy[i]) < r) return i;
      clear = false;
    }
    return clear ? CLEAR : -1;
  };
  const nav = g.world.nav, w = g.world, FREE = N_FREE;
  let rot = false;
  for (const a of nearbyAnimals(g.animals, fx, fy, hunted)) {
    if (a.state === 'down') {
      a.t += dt;
      if (a.t >= 240) rot = true;
      continue;
    }
    if ((Math.abs(a.x - fx) > FAR || Math.abs(a.y - fy) > FAR) && (!hunted.length || !hunted.includes(a.id))) continue;
    // 足元が塞がった（水が上がった・物が建った）獣は、どの向きへも一歩目が塞がれて足踏みし続けるので、いちばん近い立てるマスへまっすぐ出る。
    const foot = w.cellOf(a.x, a.y);
    if (nav[foot] !== FREE) {
      const out = standCell(w, a.x, a.y);
      if (out < 0) continue;
      const c = cellCenter(out), d = dist(a.x, a.y, c.x, c.y), step = RUN[a.kind] * dt;
      a.vx = ((c.x - a.x) / (d || 1)) * RUN[a.kind];
      a.vy = ((c.y - a.y) / (d || 1)) * RUN[a.kind];
      a.heading = Math.atan2(a.vy, a.vx);
      a.state = 'run';
      a.t = 1;
      a.anim += dt * 10;
      // 真ん中まで寄せず、立てるマスに入ればこの扱いを抜ける（群れがそろって塞がれても、一点に重ならない）。抜けた後も 1 秒ほどは同じ向きに走る。
      const m = Math.min(step, d);
      a.x += (a.vx / RUN[a.kind]) * m;
      a.y += (a.vy / RUN[a.kind]) * m;
      continue;
    }
    a.t -= dt;
    // 主人公・住民・アンデッドが近いと逃げる。
    // 縦か横に r 以上離れていれば、距離も r 以上なので何も変わらない（毎歩・獣ごとに関数を作らないよう、インライン展開して書く）。
    let threatX = 0, threatY = 0, threat = false;
    if (!k.dead) {
      const r = a.kind === 'boar' ? 50 : 90, x = k.x, y = k.y;
      if (Math.abs(a.x - x) < r && Math.abs(a.y - y) < r) {
        const d = dist(a.x, a.y, x, y);
        if (d < r) { threatX += (a.x - x) / (d || 1); threatY += (a.y - y) / (d || 1); threat = true; }
      }
    }
    for (let from = 0, j = 0; from < count; from += GROUP, j += 4) {
      if (count >= GROUP && (boxes[j] - a.x >= FLEE_RANGE || a.x - boxes[j + 1] >= FLEE_RANGE
        || boxes[j + 2] - a.y >= FLEE_RANGE || a.y - boxes[j + 3] >= FLEE_RANGE)) continue;
      const end = Math.min(from + GROUP, count);
      for (let i = from; i < end; i++) {
        const x = ux[i], y = uy[i];
        if (Math.abs(x - a.x) >= FLEE_RANGE || Math.abs(a.y - y) >= FLEE_RANGE) continue;
        const d = dist(a.x, a.y, x, y);
        if (d < FLEE_RANGE) { threatX += (a.x - x) / (d || 1); threatY += (a.y - y) / (d || 1); threat = true; }
      }
    }
    // 集落の輪の内に入ってしまった獣（輪が広がった・塞がったマスから出た先が輪の内）は、輪の内への一歩がすべて断られて足踏みし続けるので、
    // 真ん中から逃げるように輪の外へ歩かせ、出るまでは輪の内でも歩ける。
    const ring = ringOf(a.x, a.y), inside = ring >= 0;
    if (inside) {
      const d = dist(a.x, a.y, sx[ring], sy[ring]);
      threatX += (a.x - sx[ring]) / (d || 1); threatY += (a.y - sy[ring]) / (d || 1); threat = true;
    }
    // 向きは、速さを変えた時だけ求め直す（同じ速さなら同じ向き）。
    let turned = false;
    if (threat) {
      const l = Math.hypot(threatX, threatY) || 1;
      a.vx = (threatX / l) * RUN[a.kind];
      a.vy = (threatY / l) * RUN[a.kind];
      a.state = 'run';
      a.t = 1.5;
      turned = true;
    } else if (a.t <= 0) {
      if (a.state === 'idle' || a.state === 'run') {
        const ang = Math.atan2(a.homeY - a.y, a.homeX - a.x) + g.rng.range(-1.6, 1.6);
        const far = dist(a.x, a.y, a.homeX, a.homeY) > 160;
        const ang2 = far ? Math.atan2(a.homeY - a.y, a.homeX - a.x) : ang;
        a.vx = Math.cos(ang2) * SPEED[a.kind];
        a.vy = Math.sin(ang2) * SPEED[a.kind];
        a.state = 'walk';
        a.t = g.rng.range(1.5, 4);
        turned = true;
      } else {
        a.vx = 0;
        a.vy = 0;
        a.state = 'idle';
        a.t = g.rng.range(2, 6);
      }
    }
    if (a.state === 'walk' || a.state === 'run') {
      // 陸と分かるマスでは、歩けるかを調べた時のマス番号で水深の計算も済む。
      const sp = w.water.dry[foot] ? 1 : w.wadeSpeed(a.x, a.y), nx = a.x + a.vx * dt * sp, ny = a.y + a.vy * dt * sp;
      const skipRing = inside || (ring === CLEAR && Math.abs(nx - a.x) < margin && Math.abs(ny - a.y) < margin);
      const xCell = w.cellOf(nx, a.y);
      if (nav[xCell] === FREE && (w.water.dry[xCell] || w.canWade(a.x, a.y, nx, a.y)) && (skipRing || ringOf(nx, a.y) < 0)) a.x = nx;
      else { a.vx = -a.vx; turned = true; }
      const yCell = w.cellOf(a.x, ny);
      if (nav[yCell] === FREE && (w.water.dry[yCell] || w.canWade(a.x, a.y, a.x, ny)) && (skipRing || ringOf(a.x, ny) < 0)) a.y = ny;
      else { a.vy = -a.vy; turned = true; }
      a.anim += dt * (a.state === 'run' ? 10 : 5);
      if (turned && (a.vx || a.vy)) a.heading = Math.atan2(a.vy, a.vx);
    }
  }
  // 放っておかれた獲物は朽ちる（朽ちるものがある歩だけ、一覧を作り直す）。
  if (rot) g.animals = g.animals.filter((a) => a.state !== 'down' || a.t < 240);
}
