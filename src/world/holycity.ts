// 聖都の試作の骨組み（見た目を確かめるため。世界の生成にはまだ組み込まない）。落ちた都として作る。
// 大きい物から順に決める：市壁の輪（地形に沿って少し歪む）→ 門（街道の来る向き）→ 破られた壁 → 聖域（大聖堂と墓所）→
// 大聖堂前の広場 → 参道と通り → 市の広場 → 塞がれた通り → 通りに面した家並み → 残りの区画を埋める家。
// 焼け・崩れは、破れ目と市の広場から広がった火の跡で決める（§15 の 5）。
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
  /** 石畳の通り（参道を含む）。 */
  streets: Seg[];
  /** 本門から大聖堂前の広場への参道（ほかの通りより広い）。 */
  avenue: Seg[];
  /** 壁の内側を回る土の小路。 */
  lanes: Seg[];
  /** 石畳の広場（大聖堂の前と、市の広場）。 */
  squares: { x: number; y: number; r: number }[];
  plaza: { x: number; y: number; r: number };
  /** 聖域（壁で囲った大聖堂と墓所）。 */
  precinct: { x: number; y: number; r: number };
  /** 死霊が市壁を破った所（壁の少し内）。 */
  breach: { x: number; y: number };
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
/** 本門から大聖堂への参道（広く、両脇に像が並ぶ）。 */
const AVENUE_HALF = 26;
const LANE_HALF = 10;
/** 町家の形の数（art/holycity.ts の TOWNHOUSE_SHAPES と同じ。焼け・崩れはその上に重ねる）。 */
const TOWNHOUSE_SHAPES = 8;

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
  const arcDist = (a: number, b: number) => Math.abs(((a - b + perim * 1.5) % perim) - perim / 2);
  // 落ちた日の筋書き（§15 の 5）：死霊は本門から遠い側の壁を破って入った。火はそこから町へ広がり、
  // 守り手は聖域へ下がりながら通りを塞ぎ、聖域の門で最後に守った。大聖堂には、わずかな生き残りが籠もっている。
  const breachA = main + Math.PI + rng.range(-0.45, 0.45);
  const breachS = (() => {
    const b = at(breachA);
    let best = 0, bd = 1e9;
    for (let i = 0; i < N; i++) {
      const d = Math.hypot(wall[i].x - b.x, wall[i].y - b.y);
      if (d < bd) { bd = d; best = i; }
    }
    return cum[best];
  })();
  const n = Math.ceil(perim / SEG_LEN), step = perim / n;
  for (let k = 0; k < n; k++) {
    const s = (k + 0.5) * step;
    if (nearGate(s, 92)) continue;
    const w = along(s);
    const d = arcDist(s, breachS);
    put('citywall', w.x, w.y, w.rot, d < step * 0.6 || (d < step * 1.6 && rng.chance(0.5)) ? 1 : 0);
  }
  // 壁の塔：三区画ごとの継ぎ目に。門のすぐ脇と、破れ目のそば（崩れた）には置かない。
  for (let k = 0; k < n; k += 3) {
    const s = k * step;
    if (nearGate(s, 150) || arcDist(s, breachS) < step * 1.3) continue;
    const w = along(s);
    put('walltower', w.x, w.y, w.rot, rng.chance(0.55) ? 0 : 1);
  }
  const breach = at(breachA, 0.86);

  // 聖域：都の真ん中を壁で囲い、大聖堂を正面を本門へ向けて置く。裏と脇は墓所。
  const Q = { x: cx - Math.cos(main) * R * 0.04, y: cy - Math.sin(main) * R * 0.04 };
  const Rp = R * 0.5;
  /** 環状の通りの半径（市壁の線に対する割合）。 */
  const RING = 0.75;
  const cat = env.lot('cathedral');
  const C = { x: Q.x + Math.cos(main) * (Rp - cat.d / 2 - 30), y: Q.y + Math.sin(main) * (Rp - cat.d / 2 - 30) };
  put('cathedral', C.x, C.y, doorRot(main));
  const inPrecinct = (x: number, y: number, pad: number) => Math.hypot(x - Q.x, y - Q.y) < Rp - pad;
  const free = (type: BuildingType, x: number, y: number, rot: number, variant = 0, gap = 6): boolean => {
    const { w, d } = env.lot(type, variant);
    const b: Box = { x, y, rot, hw: w / 2, hd: d / 2 };
    if (boxes.some((o) => overlap(o, b, gap)) || corners(b).some((c) => !env.ok(c.x, c.y))) return false;
    put(type, x, y, rot, variant);
    return true;
  };
  const polar = (a: number, r: number) => ({ x: Q.x + Math.cos(a) * r, y: Q.y + Math.sin(a) * r });
  const gateHalf = 46 / Rp; // 聖域の門の開き（角度）
  {
    const sw = env.lot('sanctumwall', 0);
    const ns = Math.ceil((TAU * Rp) / (sw.w - 2));
    const towardBreach = Math.atan2(breach.y - Q.y, breach.x - Q.x);
    for (let k = 0; k < ns; k++) {
      const a = main + ((k + 0.5) / ns) * TAU;
      const off = Math.abs(Math.atan2(Math.sin(a - main), Math.cos(a - main)));
      if (off < gateHalf + (sw.w / 2) / Rp) continue;
      const p = polar(a, Rp);
      // 破れ目の側から押し寄せた所は、壁が崩れて途切れる。
      const hit = Math.abs(Math.atan2(Math.sin(a - towardBreach), Math.cos(a - towardBreach))) < 0.35;
      put('sanctumwall', p.x, p.y, doorRot(a), hit && rng.chance(0.6) ? 1 : 0);
    }
  }
  // 門の脇に剣を立てた聖人、内に篝火（生き残りが絶やさない）。門の外に最後の守りの柵。
  for (const sd of [-1, 1]) {
    const a = main + sd * (gateHalf + 0.06);
    const p = polar(a, Rp + 22);
    put('saint', p.x, p.y, doorRot(main), 1);
    const f = polar(main + sd * gateHalf * 0.75, Rp - 34);
    put('brazier', f.x, f.y, 0);
  }
  {
    const p = polar(main, Rp + 34), side = rng.chance(0.5) ? 1 : -1;
    const q = { x: p.x - Math.sin(main) * 26 * side, y: p.y + Math.cos(main) * 26 * side };
    put('barricade', q.x, q.y, doorRot(main), 0);
  }
  // 聖域の中：前の角に鐘楼と小礼拝堂、裏の脇に納骨堂と地下墓所の入口、裏と脇に墓。
  const bs = rng.chance(0.5) ? 1 : -1;
  for (const [type, a, r, face] of [
    ['belltower', main + bs * 0.72, Rp - 42, main],
    ['oratory', main - bs * 0.95, Rp - 58, main],
    ['ossuary', main + Math.PI + bs * 1.05, Rp - 52, NaN],
    ['cryptgate', main + Math.PI + bs * 0.55, Rp - 46, NaN],
  ] as const) {
    // 決めた所に置けなければ、同じ側で少しずつ角度と半径をずらして探す（壁と大聖堂の間の隙間）。
    search: for (let k = 0; k < 12; k++)
      for (const dr of [0, -12, 8, -24, -36]) {
        const p = polar(a + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.09 * bs, r + dr);
        const phi = Number.isNaN(face) ? Math.atan2(Q.y - p.y, Q.x - p.x) : face;
        if (free(type, p.x, p.y, doorRot(phi))) break search;
      }
  }
  // 墓所：大聖堂の後陣の裏から脇へ、大聖堂の軸にそろえた列で並べる。裏の真ん中は後陣から聖域の裏へ抜ける小道に空け、
  // 前庭（大聖堂の正面より前）には置かない。
  // 聖域の裏の壁の外、破れ目の側の焼けた区画は、生き残りが落ちた日の死者を葬った墓所になった（家を建て直さず、墓が並ぶ）。
  const towardBreach = Math.atan2(breach.y - Q.y, breach.x - Q.x);
  /** 死者の野：破れ目から聖域の裏までの焼けた区画（都の真ん中から見て破れ目の向きの扇）。通りも家も戻らなかった。 */
  const DEAD_HALF = 0.6;
  const deadField = (x: number, y: number, pad: number) => {
    const a = Math.atan2(y - cy, x - cx), r = Math.hypot(x - cx, y - cy);
    const off = Math.abs(Math.atan2(Math.sin(a - breachA), Math.cos(a - breachA)));
    return off < DEAD_HALF - pad / Math.max(r, 1) && !inPrecinct(x, y, -(12 + pad)) && inside(x, y, 40 + pad);
  };
  {
    const tl = env.lot('tomb', 0), step = Math.max(tl.w, tl.d) + 6, half = step * 0.72;
    const ux = Math.cos(main), uy = Math.sin(main), vx = -uy, vy = ux;
    const front = Rp - 30 - cat.d + 40; // 大聖堂の正面より少し奥まで
    for (let u = front; u > -R; u -= step)
      for (let v = -R; v <= R; v += step) {
        const x = Q.x + ux * u + vx * v, y = Q.y + uy * u + vy * v;
        if (!inPrecinct(x, y, half + 4)) continue;
        if (Math.abs(v) < step * 0.6 && u < Rp - 30 - cat.d) continue; // 裏の小道
        free('tomb', x, y, doorRot(main), rng.int(0, 3), 3);
      }
    // 外の墓所：聖域の壁に沿う弧の列で、壁ぎわから外へ。ところどころ空ける（掘りかけ・崩れた所）。
    for (let r = Rp + 14 + tl.d / 2; r < R * 1.2; r += tl.d + 5) {
      for (let a = towardBreach - 1.2; a <= towardBreach + 1.2; a += (tl.w + 5) / r) {
        const p = polar(a, r);
        if (!deadField(p.x, p.y, tl.d / 2)) continue;
        if (rng.chance(0.9)) free('tomb', p.x, p.y, doorRot(Math.atan2(Q.y - p.y, Q.x - p.x)), rng.int(0, 3), 3);
      }
    }
  }

  // 大聖堂前の広場（聖域の門の外）と、真ん中の噴水。
  const plazaR = R * 0.13;
  const P = polar(main, Rp + plazaR - 10);
  put('fountain', P.x, P.y, 0);

  // 通り：本門から広場へは参道（広く、聖人の像が並ぶ）。脇の門からは環状の通りへ。
  const streets: Seg[] = [];
  const avenue: Seg[] = [];
  const paths: { pts: { x: number; y: number }[]; lane?: boolean; half: number }[] = [];
  gates.forEach((g, gi) => {
    const a = Math.atan2(g.y - cy, g.x - cx);
    const end = gi === 0
      ? { x: P.x + Math.cos(main) * plazaR * 0.8, y: P.y + Math.sin(main) * plazaR * 0.8 }
      : at(a, RING);
    const mx = (g.x + end.x) / 2, my = (g.y + end.y) / 2, bend = rng.range(-0.06, 0.06) * R;
    const M = { x: mx - Math.sin(a) * bend, y: my + Math.cos(a) * bend };
    const out = { x: g.x + Math.cos(a) * 60, y: g.y + Math.sin(a) * 60 };
    (gi === 0 ? avenue : streets).push({ ax: out.x, ay: out.y, bx: M.x, by: M.y }, { ax: M.x, ay: M.y, bx: end.x, by: end.y });
    paths.push({ pts: [out, M, end], half: gi === 0 ? AVENUE_HALF : STREET_HALF });
  });
  const lane: Seg[] = []; // 壁の内側の小路は通さない（家並みの幅が足りない）。家は壁に背を付ける。
  // 環状の通り：聖域の外を一周し、参道と脇の門からの通りを受ける。
  {
    // 死者の野では途切れる（破れ目の向きを除いた弧）。
    const RN = 44, a0 = breachA + DEAD_HALF + 0.05, span = TAU - 2 * (DEAD_HALF + 0.05);
    const ring: { x: number; y: number }[] = [];
    for (let i = 0; i <= RN; i++) ring.push(at(a0 + (i / RN) * span, RING));
    for (let i = 0; i < RN; i++) streets.push({ ax: ring[i].x, ay: ring[i].y, bx: ring[i + 1].x, by: ring[i + 1].y });
    paths.push({ pts: ring, half: STREET_HALF });
  }
  const allStreets = [...streets, ...avenue, ...lane];
  // 参道の像：二体ずつ向かい合って並ぶ。焼けた所に近い像は首と腕が落ちている。
  const fire = (x: number, y: number) => Math.max(
    Math.exp(-((x - breach.x) ** 2 + (y - breach.y) ** 2) / (2 * (R * 0.42) ** 2)),
    0.6 * Math.exp(-((x - Mk.x) ** 2 + (y - Mk.y) ** 2) / (2 * (R * 0.14) ** 2)),
  );
  // 市の広場：一の脇の門からの通りが環状の通りに着く所。真ん中に吊り檻（都の裁き）、片側に市の館、縁に捨てられた露店。
  const Mk = (() => {
    const a = Math.atan2(gates[1].y - cy, gates[1].x - cx);
    const p = at(a, RING);
    return { x: p.x, y: p.y, r: R * 0.15 };
  })();
  {
    const pts = paths[0].pts, cumP = [0];
    for (let i = 1; i < pts.length; i++) cumP.push(cumP[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const len = cumP[cumP.length - 1];
    let pair = 0;
    for (let t = 80; t < len - plazaR * 0.2 - 30; t += 54, pair++) {
      let i = 1;
      while (i < pts.length - 1 && cumP[i] < t) i++;
      const a = pts[i - 1], b = pts[i], L = cumP[i] - cumP[i - 1] || 1, f = (t - cumP[i - 1]) / L;
      const x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f, ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
      const kind = pair % 2 === 0 ? 0 : 1;
      for (const sd of [1, -1]) {
        const px = x - uy * 16 * sd, py = y + ux * 16 * sd;
        put('saint', px, py, doorRot(Math.atan2(y - py, x - px)), rng.chance(fire(px, py) * 1.4 + 0.1) ? 2 : kind, false);
      }
    }
  }
  const squares = [{ x: P.x, y: P.y, r: plazaR }, Mk];
  const onStreet = (x: number, y: number, pad: number) =>
    streets.some((st) => segDistance(x, y, st) < STREET_HALF + pad) || avenue.some((st) => segDistance(x, y, st) < AVENUE_HALF + pad) ||
    lane.some((st) => segDistance(x, y, st) < LANE_HALF + pad) || squares.some((q) => Math.hypot(x - q.x, y - q.y) < q.r + pad) || inPrecinct(x, y, -pad - 6);
  {
    const sa = Math.atan2(gates[1].y - Mk.y, gates[1].x - Mk.x);
    const hl = env.lot('markethall');
    const edge = (b: Box) => { const c = corners(b); return [...c, ...c.map((q, i) => ({ x: (q.x + c[(i + 1) % 4].x) / 2, y: (q.y + c[(i + 1) % 4].y) / 2 })), { x: b.x, y: b.y }]; };
    const clear = (b: Box, pad: number) => edge(b).every((c) => !allStreets.some((st) => segDistance(c.x, c.y, st) < STREET_HALF + pad) && !inPrecinct(c.x, c.y, -12) && Math.hypot(c.x - P.x, c.y - P.y) > plazaR) && !boxes.some((o) => overlap(o, b, 6));
    const first = rng.chance(0.5) ? 1 : -1;
    let na = sa + (Math.PI / 2) * first;
    hall: for (const back of [-6, 10, 26, 42, -30, -45, -60])
      for (const da of [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2, Math.PI / 2].flatMap((d) => [d * first, Math.PI + d * first])) {
        const a = sa + (Math.PI / 2) * first + da, r = Mk.r + hl.d / 2 + back;
        const hx = Mk.x + Math.cos(a) * r, hy = Mk.y + Math.sin(a) * r;
        if (!clear({ x: hx, y: hy, rot: doorRot(a + Math.PI), hw: hl.w / 2, hd: hl.d / 2 }, 2)) continue;
        put('markethall', hx, hy, doorRot(a + Math.PI));
        na = a;
        break hall;
      }
    // 広場のまわりに入らなければ、広場の脇の環状の通りに面して建てる（市の館は通りに顔を向ける）。
    if (!pieces.some((q) => q.type === 'markethall')) {
      const aM = Math.atan2(Mk.y - cy, Mk.x - cx);
      hall2: for (const k of [1, -1, 1.4, -1.4])
        for (const side of [-1, 1]) {
          const a = aM + k * (Mk.r + hl.w / 2 + 6) / (RING * R);
          const p = at(a, RING), q = at(a + 0.001, RING);
          const L = Math.hypot(q.x - p.x, q.y - p.y) || 1, tx = (q.x - p.x) / L, ty = (q.y - p.y) / L;
          // 通りの法線を都の外向きにそろえる。side=-1 は内側（聖域の側）、1 は外側（市壁の側）。
          let nx = -ty, ny = tx;
          if ((p.x - cx) * nx + (p.y - cy) * ny < 0) { nx = -nx; ny = -ny; }
          const off = STREET_HALF + hl.d / 2 + 4;
          const hx = p.x + nx * off * side, hy = p.y + ny * off * side;
          const door = Math.atan2(p.y - hy, p.x - hx);
          const b: Box = { x: hx, y: hy, rot: doorRot(door), hw: hl.w / 2, hd: hl.d / 2 };
          if (!clear(b, 0) || !inside(hx, hy, 60)) continue;
          put('markethall', hx, hy, b.rot);
          na = Math.atan2(hy - Mk.y, hx - Mk.x);
          break hall2;
        }
    }
    // 吊り檻は広場の真ん中から少し館の反対へ（通りの真ん中を塞がない）。
    let gx = Mk.x - Math.cos(na) * Mk.r * 0.5, gy = Mk.y - Math.sin(na) * Mk.r * 0.5;
    if (allStreets.some((st) => segDistance(gx, gy, st) < STREET_HALF + 8)) { gx = Mk.x + Math.cos(na + 0.8) * Mk.r * 0.6; gy = Mk.y + Math.sin(na + 0.8) * Mk.r * 0.6; }
    put('gibbet', gx, gy, doorRot(Math.atan2(Mk.y - gy, Mk.x - gx)));
    const sl = env.lot('stall');
    let ns = 0;
    for (let i = 0; i < 24 && ns < 6; i++) {
      const a = na + Math.PI / 4 + (i / 24) * TAU;
      const d = Mk.r - sl.d / 2 - 4;
      const x = Mk.x + Math.cos(a) * d, y = Mk.y + Math.sin(a) * d;
      const b: Box = { x, y, rot: doorRot(a + Math.PI), hw: sl.w / 2, hd: sl.d / 2 };
      if (edge(b).some((c) => allStreets.some((st) => segDistance(c.x, c.y, st) < STREET_HALF + 4)) || boxes.some((o) => overlap(o, b, 4))) continue;
      put('stall', x, y, b.rot, ns % 4);
      ns++;
    }
  }
  // 守り手が下がりながら塞いだ通り：破れ目の両脇の環状の通り、脇の門からの通りのなかほど、参道の広場の口。
  // 杭は破れ目の側へ向ける。
  const barricadeAt = (x: number, y: number, ux: number, uy: number) => {
    let rot = Math.atan2(uy, ux) + Math.PI / 2;
    if (-Math.sin(rot) * (breach.x - x) + Math.cos(rot) * (breach.y - y) < 0) rot += Math.PI;
    put('barricade', x, y, rot, rng.int(0, 1));
  };
  for (const da of [-0.85, 0.85]) {
    const a = breachA + da, p = at(a, RING), q = at(a + 0.01, RING);
    const L = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    if (!squares.some((s) => Math.hypot(p.x - s.x, p.y - s.y) < s.r + 40)) barricadeAt(p.x, p.y, (q.x - p.x) / L, (q.y - p.y) / L);
  }
  for (const path of paths.slice(1, gates.length)) {
    const [a, b] = path.pts;
    const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const x = (a.x + b.x) / 2 + (b.x - a.x) * 0.3, y = (a.y + b.y) / 2 + (b.y - a.y) * 0.3;
    if (!squares.some((s) => Math.hypot(x - s.x, y - s.y) < s.r + 40)) barricadeAt(x, y, (b.x - a.x) / L, (b.y - a.y) / L);
  }
  for (const q of squares) {
    const rr = q.r - STREET_HALF + 2;
    paths.push({ pts: Array.from({ length: 33 }, (_, i) => ({ x: q.x + Math.cos((i / 32) * TAU) * rr, y: q.y + Math.sin((i / 32) * TAU) * rr })), half: STREET_HALF });
  }
  const nearestStreet = (x: number, y: number): { x: number; y: number } => {
    let best = { x: P.x, y: P.y }, bd = 1e9;
    for (const q of squares) {
      const d = Math.hypot(x - q.x, y - q.y) - q.r;
      if (d < bd) { bd = d; const k = q.r / (d + q.r); best = { x: q.x + (x - q.x) * k, y: q.y + (y - q.y) * k }; }
    }
    for (const s of allStreets) {
      const vx = s.bx - s.ax, vy = s.by - s.ay, L2 = vx * vx + vy * vy || 1;
      const t = Math.max(0, Math.min(1, ((x - s.ax) * vx + (y - s.ay) * vy) / L2));
      const qx = s.ax + vx * t, qy = s.ay + vy * t, d = Math.hypot(x - qx, y - qy);
      if (d < bd) { bd = d; best = { x: qx, y: qy }; }
    }
    return best;
  };

  // 家：都の家はすべて町家（狭い間口を通りへ向けて隙間なく）。焼けた所に近いほど焼け、ほかも九年の間にところどころ屋根が抜けた。
  type Home = { type: 'townhouse'; v: number };
  const homeFor = (x: number, y: number): Home => {
    const shape = rng.int(0, TOWNHOUSE_SHAPES - 1), f = fire(x, y);
    const harm = rng.chance(f * 0.95) ? 2 : rng.chance(0.32 + f * 0.3) ? 1 : 0;
    return { type: 'townhouse', v: shape + harm * TOWNHOUSE_SHAPES };
  };
  const tryHome = (x: number, y: number, door: number, h: Home, gap = 3): boolean => {
    const { w, d } = env.lot(h.type, h.v);
    const b: Box = { x, y, rot: doorRot(door), hw: w / 2, hd: d / 2 };
    if (!inside(x, y, 64) || deadField(x, y, -20)) return false;
    if (corners(b).some((c) => !env.ok(c.x, c.y) || onStreet(c.x, c.y, 0) || !inside(c.x, c.y, 34))) return false;
    if (boxes.some((o) => overlap(o, b, gap))) return false;
    put(h.type, x, y, b.rot, h.v);
    return true;
  };
  // 通りに面した家並み（戸口は通りへ）。町家は軒を接して並ぶ。
  const fronts: { x: number; y: number; door: number; d: number }[] = [];
  for (const path of paths) {
    const pts = path.pts, cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const len = cum[cum.length - 1];
    const walk = (t: number) => {
      let i = 1;
      while (i < pts.length - 1 && cum[i] < t) i++;
      const a = pts[i - 1], b = pts[i], L = cum[i] - cum[i - 1] || 1, f = (t - cum[i - 1]) / L;
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, ux: (b.x - a.x) / L, uy: (b.y - a.y) / L };
    };
    for (const side of [1, -1]) {
      let t = 10;
      while (t < len - 10) {
        const p0 = walk(t);
        const h = homeFor(p0.x, p0.y);
        const { w, d } = env.lot(h.type, h.v);
        const c = walk(Math.min(len, t + w / 2));
        const off = path.half + d / 2 + 4;
        const x = c.x - c.uy * off * side, y = c.y + c.ux * off * side;
        const door = Math.atan2(-c.ux * side, c.uy * side);
        const ok = tryHome(x, y, door, h, path.lane ? 2 : 0.5);
        if (ok) fronts.push({ x, y, door, d });
        t += ok ? w + (path.lane ? rng.range(2, 8) : 1) : 8;
      }
    }
  }
  // 表の家の裏に背中合わせの家（裏の小路に戸口を向ける）。区画が奥まで詰まって見える。
  for (const f of rng.shuffle(fronts.slice())) {
    for (let k = 1; k <= 2; k++) {
      const h = homeFor(f.x, f.y);
      const { d } = env.lot(h.type, h.v);
      const back = f.door + Math.PI, dist = f.d / 2 + d / 2 + 6 + (k - 1) * (d + 16);
      if (!tryHome(f.x + Math.cos(back) * dist, f.y + Math.sin(back) * dist, k === 1 ? back : f.door, h, 2)) break;
    }
  }
  // 残りの区画：投げては置く。通りの近くは通りへ寄せて向ける。中ほどほど密に。
  for (let t = 0; t < 16000; t++) {
    const a = rng.range(0, TAU), k = Math.sqrt(rng.range(0, 1)) * 0.97;
    const x = cx + Math.cos(a) * rAt(a) * k, y = cy + Math.sin(a) * rAt(a) * k;
    if (!rng.chance(1.7 - k * 0.8)) continue;
    const h = homeFor(x, y);
    const { d } = env.lot(h.type, h.v);
    const q = nearestStreet(x, y);
    const sd = Math.hypot(q.x - x, q.y - y);
    const face = Math.atan2(q.y - y, q.x - x);
    if (sd < STREET_HALF + d / 2 + 40) {
      const off = STREET_HALF + d / 2 + 3;
      tryHome(q.x - Math.cos(face) * off, q.y - Math.sin(face) * off, face, h);
    } else {
      tryHome(x, y, face + rng.pick([0, 0, Math.PI / 2, -Math.PI / 2]), h);
    }
  }
  return { cx, cy, R, wall, gates, streets: [...streets, ...avenue], avenue, lanes: lane, squares, plaza: { x: P.x, y: P.y, r: plazaR }, precinct: { x: Q.x, y: Q.y, r: Rp }, breach, pieces };
}
