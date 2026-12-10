// 野生動物。シカ・ウサギ・イノシシ。人を襲わない狩りの獲物。設計書 §6。
import type { Game } from './game';
import type { Animal } from './types';
import type { AnimalKind } from '../art/kinds';
import { dist as dist_ } from '../core/math';
import { G_WATER as G_WATER_, G_ROAD as G_ROAD_, G_VILLAGE as G_VILLAGE_, G_FOREST as G_FOREST_, N_FREE as N_FREE_ } from '../world/world';
import { B_FARM, B_FOREST, B_SWAMP, B_HIGH, B_ASH, B_BATTLE } from '../world/terrain';
// world.ts から読み込んだ値も手元に写す（テストでは world.ts が vi.mock で差し替えられ、読むたびに Proxy を通るため。CLAUDE.md）。
const G_WATER = G_WATER_, G_ROAD = G_ROAD_, G_VILLAGE = G_VILLAGE_, G_FOREST = G_FOREST_, N_FREE = N_FREE_;
import { animalMul } from './character';
import { RING_R as RING_R_, WORLD_W, WORLD_H, DETAIL_FAR } from './constants';
// 毎フレーム獣の数だけ回る所で使うので、手元に写す（CLAUDE.md）。
const dist = dist_, RING_R = RING_R_;

const HP: Record<AnimalKind, number> = { deer: 40, rabbit: 10, boar: 60 };
const SPEED: Record<AnimalKind, number> = { deer: 22, rabbit: 26, boar: 18 };
const RUN: Record<AnimalKind, number> = { deer: 70, rabbit: 64, boar: 55 };
/**
 * 主人公からこれより遠い獣は（縦か横に）、毎フレームではなく FAR_STEP 秒ぶんずつまとめて動かす（画面にも狩りにも出ないので、
 * 細かく動かす要がない）。一人ずつ動かす集落（主人公から DETAIL_FAR まで）の狩人が選ぶ獲物（集落から HUNT_PICK まで）と、
 * 追って逃げる道のりより外。FAR_STEP は、走っても一度にマス一つぶんは進まない長さ。
 */
/** 狩人が獲物を選ぶ、集落からの遠さ（residents.ts の pickAnimal）。 */
export const HUNT_PICK = 700;
const FAR = DETAIL_FAR + HUNT_PICK + 300, FAR_STEP = 0.1;
/** 世界全体の獲物の数（第2段階と同じ濃さ）。 */
const TARGET = Math.round(26 * (WORLD_W * WORLD_H) / (3072 * 1536));

function nearSettlement(g: Game, x: number, y: number, m: number): boolean {
  return g.settlements.some((s) => !s.fallen && Math.abs(x - s.x) < RING_R + m && dist(x, y, s.x, s.y) < RING_R + m);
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
  while (alive < target && tries++ < 1200) {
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
        id: g.id(), kind, x: x + g.rng.range(-20, 20), y: y + g.rng.range(-20, 20), dir: 0, heading: Math.PI / 2, hp: HP[kind],
        vx: 0, vy: 0, state: 'idle', t: g.rng.range(1, 4), anim: 0, homeX: x, homeY: y,
      };
      // 水の中には生まない（浅い所は歩けるが、増水で塞がると閉じ込められる）。
      const k = g.world.cellOf(a.x, a.y);
      if (g.world.nav[k] === N_FREE && g.world.water.edge[k] >= 0) { g.animals.push(a); alive++; }
    }
  }
}

export function update(g: Game, dt0: number): void {
  const k = g.body;
  // 立っているアンデッドの位置（順番はそのまま。逃げる向きの足し合わせの順を変えないため）。
  const ux: number[] = [], uy: number[] = [];
  for (const u of g.undead) if (u.deadT <= 0) { ux.push(u.x); uy.push(u.y); }
  // 落ちていない集落の真ん中（獣は柵の輪に入らない）。獣ごとに集落の一覧をなめ直さない。
  const sx: number[] = [], sy: number[] = [];
  for (const s of g.settlements) if (!s.fallen) { sx.push(s.x); sy.push(s.y); }
  const R = RING_R + 20;
  const nearLiving = (x: number, y: number): boolean => {
    for (let i = 0; i < sx.length; i++) {
      // 縦か横に R 以上離れていれば、距離も R 以上（nearSettlement と同じ答え）。
      if (Math.abs(x - sx[i]) >= R || Math.abs(y - sy[i]) >= R) continue;
      if (dist(x, y, sx[i], sy[i]) < R) return true;
    }
    return false;
  };
  const nav = g.world.nav, w = g.world, FREE = N_FREE;
  let rot = false;
  for (const a of g.animals) {
    if (a.state === 'down') {
      a.t += dt0;
      if (a.t >= 240) rot = true;
      continue;
    }
    // 遠い獣は、溜めた時間でまとめて動かす。近づいたら、溜めた分を足して毎フレームに戻る。
    let dt = dt0;
    if (Math.abs(a.x - k.x) > FAR || Math.abs(a.y - k.y) > FAR) {
      a.lag = (a.lag ?? 0) + dt0;
      if (a.lag < FAR_STEP) continue;
      dt = a.lag;
      a.lag = 0;
    } else if (a.lag) { dt = dt0 + a.lag; a.lag = 0; }
    a.t -= dt;
    // 主人公・住民・アンデッドが近いと逃げる。
    // 縦か横に r 以上離れていれば、距離も r 以上なので何も変わらない（毎歩・獣ごとに関数を作らないよう、手で開いて書く）。
    let threatX = 0, threatY = 0, threat = false;
    if (!k.dead) {
      const r = a.kind === 'boar' ? 50 : 90, x = k.x, y = k.y;
      if (Math.abs(a.x - x) < r && Math.abs(a.y - y) < r) {
        const d = dist(a.x, a.y, x, y);
        if (d < r) { threatX += (a.x - x) / (d || 1); threatY += (a.y - y) / (d || 1); threat = true; }
      }
    }
    for (let i = 0; i < ux.length; i++) {
      const x = ux[i], y = uy[i];
      if (Math.abs(x - a.x) >= 100 || Math.abs(a.y - y) >= 100) continue;
      const d = dist(a.x, a.y, x, y);
      if (d < 100) { threatX += (a.x - x) / (d || 1); threatY += (a.y - y) / (d || 1); threat = true; }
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
      const sp = w.wadeSpeed(a.x, a.y), nx = a.x + a.vx * dt * sp, ny = a.y + a.vy * dt * sp;
      if (nav[w.cellOf(nx, a.y)] === FREE && w.canWade(a.x, a.y, nx, a.y) && !nearLiving(nx, a.y)) a.x = nx;
      else { a.vx = -a.vx; turned = true; }
      if (nav[w.cellOf(a.x, ny)] === FREE && w.canWade(a.x, a.y, a.x, ny) && !nearLiving(a.x, ny)) a.y = ny;
      else { a.vy = -a.vy; turned = true; }
      a.anim += dt * (a.state === 'run' ? 10 : 5);
      if (turned && (a.vx || a.vy)) a.heading = Math.atan2(a.vy, a.vx);
      if (Math.abs(a.vx) > Math.abs(a.vy)) a.dir = a.vx < 0 ? 1 : 2;
      else a.dir = a.vy < 0 ? 3 : 0;
    }
  }
  // 放っておかれた獲物は朽ちる（朽ちるものがある歩だけ、一覧を作り直す）。
  if (rot) g.animals = g.animals.filter((a) => a.state !== 'down' || a.t < 240);
}
