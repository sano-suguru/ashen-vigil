// 聖都の試作の骨組み（見た目を確かめるため。世界の生成にはまだ組み込まない）。
// 大きい物から順に決める：市壁の輪（地形に沿って少し歪む）→ 門（街道の来る向き）→ 門から広場への通り →
// 広場と大聖堂（正面を本門へ向ける）→ 大聖堂の裏の墓地 → 通りに面した家並み → 残りの区画を埋める家（中ほど密に、壁ぎわは畑や庭に空ける）。
import { Rng } from '../core/rng';
import type { BuildingType } from '../game/types';
import { type Seg, segDistance } from './place';

export interface CityPiece {
  type: BuildingType;
  x: number;
  y: number;
  rot: number;
  variant?: number;
}

export interface CityPlan {
  cx: number;
  cy: number;
  R: number;
  /** 市壁の線（閉じた折れ線）。 */
  wall: { x: number; y: number }[];
  gates: { x: number; y: number; a: number }[];
  streets: Seg[];
  plaza: { x: number; y: number; r: number };
  pieces: CityPiece[];
}

export interface CityEnv {
  /** 建ててよい所か（水・崖でない）。 */
  ok(x: number, y: number): boolean;
  /** 型ごとの敷地（ワールドの単位）。 */
  lot(type: BuildingType, variant?: number): { w: number; d: number };
}

const TAU = Math.PI * 2;
/** 市壁の一区画の長さ（模型 32 × 建物の倍率 2.5）。少し重ねて継ぎ目を見せない。 */
const SEG_LEN = 78;
const STREET_HALF = 14;

/** 向き φ へ戸口（模型の南面）を向ける回転。 */
const doorRot = (phi: number): number => phi - Math.PI / 2;

interface Box { x: number; y: number; rot: number; hw: number; hd: number }

/** 回した長方形どうしが重なるか（分離軸）。 */
function overlap(a: Box, b: Box, margin: number): boolean {
  const axes = [a.rot, a.rot + Math.PI / 2, b.rot, b.rot + Math.PI / 2];
  const dx = b.x - a.x, dy = b.y - a.y;
  for (const ang of axes) {
    const ux = Math.cos(ang), uy = Math.sin(ang);
    const proj = (o: Box) => {
      const c = Math.cos(o.rot), s = Math.sin(o.rot);
      return Math.abs((c * ux + s * uy) * o.hw) + Math.abs((-s * ux + c * uy) * o.hd);
    };
    if (Math.abs(dx * ux + dy * uy) > proj(a) + proj(b) + margin) return false;
  }
  return true;
}

function corners(b: Box): { x: number; y: number }[] {
  const c = Math.cos(b.rot), s = Math.sin(b.rot);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([i, j]) => ({ x: b.x + c * i * b.hw - s * j * b.hd, y: b.y + s * i * b.hw + c * j * b.hd }));
}

/**
 * 聖都の骨組みを作る。main は本門の向き（いちばん大事な街道が来る向き）。
 */
export function planHolyCity(rng: Rng, cx: number, cy: number, R: number, main: number, env: CityEnv): CityPlan {
  const p1 = rng.range(0, TAU), p2 = rng.range(0, TAU);
  const rAt = (a: number) => R * (1 + 0.05 * Math.sin(2 * a + p1) + 0.035 * Math.sin(3 * a + p2));
  const at = (a: number, k = 1) => ({ x: cx + Math.cos(a) * rAt(a) * k, y: cy + Math.sin(a) * rAt(a) * k });
  const inside = (x: number, y: number, pad: number) => Math.hypot(x - cx, y - cy) < rAt(Math.atan2(y - cy, x - cx)) - pad;

  // 市壁の線を細かく取り、長さに沿って区画を並べる。
  const N = 720;
  const wall = Array.from({ length: N }, (_, i) => at((i / N) * TAU));
  const cum = [0];
  for (let i = 1; i <= N; i++) {
    const a = wall[i - 1], b = wall[i % N];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const perim = cum[N];
  const along = (s: number) => {
    s = ((s % perim) + perim) % perim;
    let i = 1;
    while (cum[i] < s) i++;
    const a = wall[i - 1], b = wall[i % N], t = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
    let rot = Math.atan2(b.y - a.y, b.x - a.x);
    // 模型の外の面（+y）を都の外へ向ける。
    if (-Math.sin(rot) * (x - cx) + Math.cos(rot) * (y - cy) < 0) rot += Math.PI;
    return { x, y, rot };
  };

  // 門：本門と、おおよそ反対の二方へ（街道の分かれ）。
  const gateAngles = [main, main + 2.1 + rng.range(-0.25, 0.25), main - 2.1 + rng.range(-0.25, 0.25)];
  const gateS = gateAngles.map((a) => {
    let best = 0, bd = 1e9;
    const g = at(a);
    for (let i = 0; i < N; i++) {
      const d = Math.hypot(wall[i].x - g.x, wall[i].y - g.y);
      if (d < bd) { bd = d; best = i; }
    }
    return cum[best];
  });
  const pieces: CityPiece[] = [];
  const boxes: Box[] = [];
  const put = (type: BuildingType, x: number, y: number, rot: number, variant?: number, solid = true) => {
    pieces.push({ type, x, y, rot, variant });
    if (solid) {
      const { w, d } = env.lot(type, variant);
      boxes.push({ x, y, rot, hw: w / 2, hd: d / 2 });
    }
  };
  const gates = gateS.map((s, i) => {
    const g = along(s);
    put('citygate', g.x, g.y, g.rot);
    return { x: g.x, y: g.y, a: gateAngles[i] };
  });
  const nearGate = (s: number, d: number) => gateS.some((gs) => Math.abs(((s - gs + perim * 1.5) % perim) - perim / 2) < d);
  const n = Math.ceil(perim / SEG_LEN), step = perim / n;
  for (let k = 0; k < n; k++) {
    const s = (k + 0.5) * step;
    if (nearGate(s, 92)) continue;
    const w = along(s);
    put('citywall', w.x, w.y, w.rot);
  }
  // 壁の塔：三区画ごとの継ぎ目に。門のすぐ脇には置かない（門の館に塔がある）。
  for (let k = 0; k < n; k += 3) {
    const s = k * step;
    if (nearGate(s, 150)) continue;
    const w = along(s);
    put('walltower', w.x, w.y, w.rot, rng.chance(0.55) ? 0 : 1);
  }

  // 広場（中ほど、本門の側に少し寄る）と大聖堂（広場の奥。正面を本門へ向ける）。
  const P = { x: cx + Math.cos(main) * R * 0.1, y: cy + Math.sin(main) * R * 0.1 };
  const plazaR = R * 0.2;
  const cat = env.lot('cathedral');
  const back = main + Math.PI;
  const C = { x: P.x + Math.cos(back) * (plazaR + cat.d / 2 - 10), y: P.y + Math.sin(back) * (plazaR + cat.d / 2 - 10) };
  put('cathedral', C.x, C.y, doorRot(main));
  // 大聖堂の裏の墓地。
  const gpl = env.lot('graveplot');
  for (let i = 0; i < 4; i++) {
    const side = (i % 2 ? 1 : -1) * (gpl.w / 2 + 6), dd = cat.d / 2 + gpl.d / 2 + 14 + Math.floor(i / 2) * (gpl.d + 8);
    const x = C.x + Math.cos(back) * dd - Math.sin(back) * side, y = C.y + Math.sin(back) * dd + Math.cos(back) * side;
    if (inside(x, y, 60)) put('graveplot', x, y, doorRot(main), rng.int(3, 6), true);
  }
  put('well', P.x + Math.cos(main) * plazaR * 0.3, P.y + Math.sin(main) * plazaR * 0.3, 0);

  // 通り：門から広場の縁へ、なかほどで少し曲がる。
  const streets: Seg[] = [];
  for (const g of gates) {
    const a = Math.atan2(g.y - P.y, g.x - P.x);
    const end = { x: P.x + Math.cos(a) * plazaR * 0.8, y: P.y + Math.sin(a) * plazaR * 0.8 };
    const mx = (g.x + end.x) / 2, my = (g.y + end.y) / 2, bend = rng.range(-0.08, 0.08) * R;
    const M = { x: mx - Math.sin(a) * bend, y: my + Math.cos(a) * bend };
    // 門の外へも少し延ばす（街道の続き）。
    const out = { x: g.x + Math.cos(a) * 60, y: g.y + Math.sin(a) * 60 };
    streets.push({ ax: out.x, ay: out.y, bx: M.x, by: M.y }, { ax: M.x, ay: M.y, bx: end.x, by: end.y });
  }
  // 壁の内側を回る小路（壁から少し離して）。
  const lane: Seg[] = [];
  const LN = 36;
  for (let i = 0; i < LN; i++) {
    const a0 = (i / LN) * TAU, a1 = ((i + 1) / LN) * TAU;
    const p = at(a0, 1), q = at(a1, 1);
    const k0 = 1 - 70 / Math.hypot(p.x - cx, p.y - cy), k1 = 1 - 70 / Math.hypot(q.x - cx, q.y - cy);
    lane.push({ ax: cx + (p.x - cx) * k0, ay: cy + (p.y - cy) * k0, bx: cx + (q.x - cx) * k1, by: cy + (q.y - cy) * k1 });
  }
  // 横町：本通りのなかほどから、両脇へ壁ぎわの小路まで。
  const side: Seg[] = [];
  for (let i = 0; i < streets.length; i += 2) {
    const o = streets[i], m = streets[i + 1];
    for (const [sx, sy, ex, ey] of [[o.bx, o.by, m.bx, m.by], [(o.ax + o.bx) / 2, (o.ay + o.by) / 2, o.bx, o.by]]) {
      const a = Math.atan2(ey - sy, ex - sx);
      for (const sgn of [1, -1]) {
        if (!rng.chance(0.8)) continue;
        const b = a + sgn * (Math.PI / 2 + rng.range(-0.25, 0.25));
        let L = 40;
        while (L < R * 2 && inside(sx + Math.cos(b) * L, sy + Math.sin(b) * L, 72)) L += 10;
        if (L < 120) continue;
        side.push({ ax: sx, ay: sy, bx: sx + Math.cos(b) * L, by: sy + Math.sin(b) * L });
      }
    }
  }
  streets.push(...side);
  const allStreets = [...streets, ...lane];
  const onStreet = (x: number, y: number, pad: number) => allStreets.some((s) => segDistance(x, y, s) < STREET_HALF + pad) || Math.hypot(x - P.x, y - P.y) < plazaR + pad;
  const nearestStreet = (x: number, y: number): { x: number; y: number } => {
    let best = { x: P.x, y: P.y }, bd = Math.hypot(x - P.x, y - P.y) - plazaR;
    for (const s of allStreets) {
      const vx = s.bx - s.ax, vy = s.by - s.ay, L2 = vx * vx + vy * vy || 1;
      const t = Math.max(0, Math.min(1, ((x - s.ax) * vx + (y - s.ay) * vy) / L2));
      const qx = s.ax + vx * t, qy = s.ay + vy * t, d = Math.hypot(x - qx, y - qy);
      if (d < bd) { bd = d; best = { x: qx, y: qy }; }
    }
    return best;
  };

  // 家：石造り（1・3）が中ほどに多く、木組み（0・2）は外寄りに。
  const houseVariant = (x: number, y: number) => {
    const k = Math.hypot(x - cx, y - cy) / R;
    return rng.chance(0.85 - k * 0.6) ? rng.pick([1, 3, 3]) : rng.pick([0, 2]);
  };
  const tryHouse = (x: number, y: number, door: number, v: number): boolean => {
    const { w, d } = env.lot('house', v);
    const b: Box = { x, y, rot: doorRot(door), hw: w / 2, hd: d / 2 };
    if (!inside(x, y, 64)) return false;
    if (corners(b).some((c) => !env.ok(c.x, c.y) || onStreet(c.x, c.y, 2) || !inside(c.x, c.y, 34))) return false;
    if (boxes.some((o) => overlap(o, b, 3))) return false;
    put('house', x, y, b.rot, v);
    return true;
  };
  // 通りに面した家並み（戸口は通りへ）。
  for (const s of allStreets) {
    const len = Math.hypot(s.bx - s.ax, s.by - s.ay);
    const ux = (s.bx - s.ax) / len, uy = (s.by - s.ay) / len;
    for (const side of [1, -1]) {
      for (let t = 20; t < len; t += rng.range(70, 82)) {
        const v = houseVariant(s.ax + ux * t, s.ay + uy * t);
        const { d } = env.lot('house', v);
        const off = STREET_HALF + d / 2 + 3;
        const x = s.ax + ux * t - uy * off * side, y = s.ay + uy * t + ux * off * side;
        tryHouse(x, y, Math.atan2(uy * side, -ux * side), v);
      }
    }
  }
  // 門の内側の倉と鍛冶場、通りの交わりの井戸。
  gates.forEach((g, i) => {
    const a = Math.atan2(g.y - cy, g.x - cx);
    const type: BuildingType = i === 1 ? 'smithy' : 'storehouse';
    const { w, d } = env.lot(type);
    for (const sideA of [0.32, -0.32, 0.45, -0.45]) {
      const x = cx + Math.cos(a + sideA) * (rAt(a) - 150), y = cy + Math.sin(a + sideA) * (rAt(a) - 150);
      const q = nearestStreet(x, y);
      const b: Box = { x, y, rot: doorRot(Math.atan2(q.y - y, q.x - x)), hw: w / 2, hd: d / 2 };
      if (boxes.some((o) => overlap(o, b, 6)) || corners(b).some((c) => !env.ok(c.x, c.y) || onStreet(c.x, c.y, 2))) continue;
      put(type, x, y, b.rot);
      break;
    }
  });
  // 残りの区画：投げては置く。通りの近くは通りへ寄せて向け、中ほどほど密に、壁ぎわは庭や畑に空ける。
  for (let t = 0; t < 16000; t++) {
    const a = rng.range(0, TAU), k = Math.sqrt(rng.range(0, 1)) * 0.97;
    const x = cx + Math.cos(a) * rAt(a) * k, y = cy + Math.sin(a) * rAt(a) * k;
    if (!rng.chance(1.5 - k * 0.8)) {
      if (k > 0.5 && rng.chance(0.06) && inside(x, y, 90) && !onStreet(x, y, 40)) {
        const f = env.lot('farm');
        const rot = rng.range(-0.3, 0.3) + a;
        const b: Box = { x, y, rot, hw: f.w / 2, hd: f.d / 2 };
        if (!boxes.some((o) => overlap(o, b, 8)) && corners(b).every((q) => env.ok(q.x, q.y) && !onStreet(q.x, q.y, 4) && inside(q.x, q.y, 40))) put('farm', x, y, rot);
      }
      continue;
    }
    const v = houseVariant(x, y);
    const { d } = env.lot('house', v);
    const q = nearestStreet(x, y);
    const sd = Math.hypot(q.x - x, q.y - y);
    const face = Math.atan2(q.y - y, q.x - x);
    if (sd < STREET_HALF + d / 2 + 40) {
      // 通りに面させる（通りの縁から少し離した所へ寄せる）。
      const off = STREET_HALF + d / 2 + 3;
      tryHouse(q.x - Math.cos(face) * off, q.y - Math.sin(face) * off, face, v);
    } else {
      // 裏の区画：家どうしの間の小路に面して、通りへおおよそ向ける。
      tryHouse(x, y, face + rng.pick([0, 0, Math.PI / 2, -Math.PI / 2]), v);
    }
  }
  return { cx, cy, R, wall, gates, streets: allStreets, plaza: { x: P.x, y: P.y, r: plazaR }, pieces };
}
