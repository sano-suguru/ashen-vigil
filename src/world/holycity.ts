// 聖都のレイアウト（世界の生成と、開発用の置き場 src/dev/holycity.ts が使う）。
// 二つの姿を持つ（設計書 §13 の聖都）：持ちこたえている都（大きな襲撃を押し返し、破れ目を塞いで今も人が住む）と、落ちた都。
// どちらも同じ襲撃の跡（破れ目の向き・焼けた区画・死者の野）から決め、落ちた都はその上に落ちた日の跡を重ねる。
// 大きい物から順に決める：市壁の輪（地形に沿って少し歪む）→ 門（街道の来る向き）→ 破られた壁 → 聖域（大聖堂と墓所）→
// 大聖堂前の広場 → 参道と通り → 市の広場 → 塞がれた通り → 通りに面した家並み → 残りの区画を埋める家。
// 焼け・崩れは、破れ目と市の広場から広がった火の跡で決める（§15 の 5）。
import { hypot as hypot_ } from '../core/math';
import { Rng } from '../core/rng';
import type { BuildingType } from '../game/types';
import { type Seg, segDistance as segDistance_ } from './place';
import { HOLY_DECK } from '../game/constants';
const hypot = hypot_, segDistance = segDistance_; // Vitest では import した関数の呼び出しが遅くなるので、ローカル変数にコピーする

export interface CityPiece {
  type: BuildingType;
  x: number;
  y: number;
  rot: number;
  variant?: number;
  /** 夜に灯るか（人の住む町家・見張りの立つ門と塔・祠の蝋燭）。灯りの数と場所は、誰がそこにいるかで決める。 */
  lit?: boolean;
}

/** 持ちこたえている都か、落ちた都か。 */
export type CityState = 'holding' | 'fallen';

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
  /** 聖域（持ち上げた台の上の大聖堂と墓所）。r は台の正面の縁までの長さ。 */
  precinct: { x: number; y: number; r: number };
  /** 持ち上げた台（外の台・大聖堂の台・まわりの床の順）。World.terraces に入れる。 */
  decks: { x: number; y: number; rot: number; w: number; d: number; raise: number }[];
  state: CityState;
  /** 死霊が市壁を破った所（壁の少し内）。持ちこたえている都では、塞いだ所。 */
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
/** 市壁の一区画の長さ（モデル 32 × 建物の倍率 2.5）。少し重ねて継ぎ目を見せない。 */
const SEG_LEN = 78;
const STREET_HALF = 14;
/** 本門から大聖堂への参道（広く、両脇に像が並ぶ）。 */
const AVENUE_HALF = 26;
const LANE_HALF = 10;
/** 町家の形の数（art/holycity.ts の TOWNHOUSE_SHAPES と同じ。焼け・崩れはその上に重ねる）。 */
const TOWNHOUSE_SHAPES = 8;

/** 向き φ へ戸口（モデルの南面）を向ける回転。 */
const doorRot = (phi: number): number => phi - Math.PI / 2;

interface Box { x: number; y: number; rot: number; hw: number; hd: number }

/** 回した長方形どうしが重なるか（分離軸）。 */
function overlap(a: Box, b: Box, margin: number): boolean {
  const dx = b.x - a.x, dy = b.y - a.y;
  // 遠い箱は軸を調べずに離れているとする。a の二つの軸のどちらかは中心どうしの向きと 45° 以内なので、中心の距離が
  // √2 ×（外接円の半径の和＋余白）より遠ければ、その軸で必ず離れて見える（町じゅうの箱と比べるので、ほとんどがここで済む）。
  const reach = Math.sqrt(a.hw * a.hw + a.hd * a.hd) + Math.sqrt(b.hw * b.hw + b.hd * b.hd) + margin;
  if (dx * dx + dy * dy > 2 * reach * reach) return false;
  const axes = [a.rot, a.rot + Math.PI / 2, b.rot, b.rot + Math.PI / 2];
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
 * 聖都のレイアウトを作る。main は本門の向き（いちばん大事な街道が来る向き）。
 */
export function planHolyCity(rng: Rng, cx: number, cy: number, R: number, main: number, env: CityEnv, state: CityState = 'holding'): CityPlan {
  const fallen = state === 'fallen';
  const p1 = rng.range(0, TAU), p2 = rng.range(0, TAU);
  const rAt = (a: number) => R * (1 + 0.05 * Math.sin(2 * a + p1) + 0.035 * Math.sin(3 * a + p2));
  const at = (a: number, k = 1) => ({ x: cx + Math.cos(a) * rAt(a) * k, y: cy + Math.sin(a) * rAt(a) * k });
  const inside = (x: number, y: number, pad: number) => hypot(x - cx, y - cy) < rAt(Math.atan2(y - cy, x - cx)) - pad;

  // 市壁の線を細かく取り、長さに沿って区画を並べる。
  const N = 720;
  const wall = Array.from({ length: N }, (_, i) => at((i / N) * TAU));
  const cum = [0];
  for (let i = 1; i <= N; i++) {
    const a = wall[i - 1], b = wall[i % N];
    cum.push(cum[i - 1] + hypot(b.x - a.x, b.y - a.y));
  }
  const perim = cum[N];
  const along = (s: number) => {
    s = ((s % perim) + perim) % perim;
    let i = 1;
    while (cum[i] < s) i++;
    const a = wall[i - 1], b = wall[i % N], t = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
    let rot = Math.atan2(b.y - a.y, b.x - a.x);
    // モデルの外の面（+y）を都の外へ向ける。
    if (-Math.sin(rot) * (x - cx) + Math.cos(rot) * (y - cy) < 0) rot += Math.PI;
    return { x, y, rot };
  };

  // 門：本門と、おおよそ反対の二方へ（街道の分かれ）。
  const gateAngles = [main, main + 2.1 + rng.range(-0.25, 0.25), main - 2.1 + rng.range(-0.25, 0.25)];
  const gateS = gateAngles.map((a) => {
    let best = 0, bd = 1e9;
    const g = at(a);
    for (let i = 0; i < N; i++) {
      const d = hypot(wall[i].x - g.x, wall[i].y - g.y);
      if (d < bd) { bd = d; best = i; }
    }
    return cum[best];
  });
  const pieces: CityPiece[] = [];
  const boxes: Box[] = [];
  const put = (type: BuildingType, x: number, y: number, rot: number, variant?: number, solid = true, lit?: boolean) => {
    pieces.push({ type, x, y, rot, variant, lit });
    if (solid) {
      const { w, d } = env.lot(type, variant);
      boxes.push({ x, y, rot, hw: w / 2, hd: d / 2 });
    }
  };
  const gates = gateS.map((s, i) => {
    const g = along(s);
    put('citygate', g.x, g.y, g.rot, undefined, true, !fallen); // 門番が夜通し灯を絶やさない
    return { x: g.x, y: g.y, a: gateAngles[i] };
  });
  const nearGate = (s: number, d: number) => gateS.some((gs) => Math.abs(((s - gs + perim * 1.5) % perim) - perim / 2) < d);
  const arcDist = (a: number, b: number) => Math.abs(((a - b + perim * 1.5) % perim) - perim / 2);
  // 大きな襲撃の筋書き（§15 の 5）：死霊は本門から遠い側の壁を破って入り、火はそこから町へ広がった。
  // 持ちこたえている都：守り手は押し返して破れ目を塞ぎ、焼けた区画は死者の野になった。
  // 落ちた都：守り手は聖域へ下がりながら通りを塞ぎ、聖域の門で最後に守った。大聖堂には、わずかな生き残りが籠もっている。
  const breachA = main + Math.PI + rng.range(-0.45, 0.45);
  const breachS = (() => {
    const b = at(breachA);
    let best = 0, bd = 1e9;
    for (let i = 0; i < N; i++) {
      const d = hypot(wall[i].x - b.x, wall[i].y - b.y);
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
    // 破られた区画のほかは、門の脇に教団の旗（門を守る修道騎士が掲げた）、塔と塔の間の真ん中に聖人の壁龕。
    // 持ちこたえている都では、破れ目は色の違う石と板の囲いで塞いである。
    const broken = d < step * 0.6 || (d < step * 1.6 && rng.chance(0.5));
    // 破れ目の隣の無地の区画は、破れ目から入った火に焼かれた（塞いでも煤は残る）。
    put('citywall', w.x, w.y, w.rot, broken ? (fallen ? 1 : 5) : nearGate(s, 92 + step) ? 3 : k % 3 === 1 ? 2 : d < step * 2.6 ? 4 : 0);
  }
  // 壁の塔：三区画ごとの継ぎ目に。門のすぐ脇と、破れ目のそば（崩れた）には置かない。尖り屋根に十字、門に近い塔は鐘楼。
  // 持ちこたえている都では、門に近い鐘楼と、襲撃の来た側（破れ目の向き）の塔に見張りが立って灯をともす。
  for (let k = 0; k < n; k += 3) {
    const s = k * step;
    if (nearGate(s, 150) || arcDist(s, breachS) < step * 1.3) continue;
    const w = along(s);
    const bell = nearGate(s, 150 + step * 3);
    put('walltower', w.x, w.y, w.rot, bell ? 1 : 0, true, !fallen && (bell || arcDist(s, breachS) < perim * 0.2)); // 門に近い塔は鐘楼（門の開け閉めと夜を告げる）
  }
  const breach = at(breachA, 0.86);

  // 聖域：都の真ん中を石の台に持ち上げ（上の神の都）、その上の奥にもう一段高い台を築いて大聖堂を載せる。
  // 台は大聖堂の軸にそろえた四角。正面（本門の向き）に大階段、四隅に巨像、縁に擁壁と手すり。
  // 外の台の上は、前庭（柱廊と巨像に挟まれた石畳）と、脇と裏の墓所・鐘楼・小礼拝堂・納骨堂。
  const Q = { x: cx - Math.cos(main) * R * 0.04, y: cy - Math.sin(main) * R * 0.04 };
  const ux = Math.cos(main), uy = Math.sin(main), vx = -uy, vy = ux;
  const atUV = (u: number, v: number) => ({ x: Q.x + ux * u + vx * v, y: Q.y + uy * u + vy * v });
  const toUV = (x: number, y: number) => ({ u: (x - Q.x) * ux + (y - Q.y) * uy, v: (x - Q.x) * vx + (y - Q.y) * vy });
  /** 環状の通りの半径（市壁の線に対する割合）。 */
  const RING = 0.75;
  const cat = env.lot('cathedral');
  const stairIn = env.lot('grandstair', 1), stairOut = env.lot('grandstair', 0);
  /** 大聖堂の台の、大聖堂のまわりの空き（裏・正面・脇）。 */
  const IN_BACK = 12, IN_FRONT = 10, IN_SIDE = 14;
  /** 外の台の裏の縁から大聖堂の台まで（墓所の一列）と、内の大階段の前の前庭の奥行き。 */
  const BACK_GAP = 26, FORECOURT = 70;
  // 外の台：本門の向きに半分の長さ HU、横に半分の幅 HV。大聖堂・内の大階段・前庭が収まるだけは取る。
  const HU = Math.max(R * 0.5, (BACK_GAP + cat.d + IN_BACK + IN_FRONT + stairIn.d + FORECOURT) / 2), HV = R * 0.4;
  const inU0 = -HU + BACK_GAP, inU1 = inU0 + IN_BACK + cat.d + IN_FRONT, inHV = cat.w / 2 + IN_SIDE;
  const C = atUV(inU0 + IN_BACK + cat.d / 2, 0);
  put('cathedral', C.x, C.y, doorRot(main));
  const decks: CityPlan['decks'] = [
    { ...atUV(0, 0), rot: main, w: HU * 2, d: HV * 2, raise: HOLY_DECK.outer },
    { ...atUV((inU0 + inU1) / 2, 0), rot: main, w: inU1 - inU0, d: inHV * 2, raise: HOLY_DECK.inner },
  ];
  // 床：聖域と大階段のまわりの地面を平らにならす（持ち上げない）。外の台の縁に地面から積む擁壁と大階段の根元が、坂でも同じ高さに立つ。
  {
    const FLOOR = 60, u0 = -HU - FLOOR, u1 = HU + stairOut.d + FLOOR;
    decks.push({ ...atUV((u0 + u1) / 2, 0), rot: main, w: u1 - u0, d: (HV + FLOOR) * 2, raise: 0 });
  }
  /** 外の台の上か（pad だけ内へ。負なら外へ広げる）。 */
  const inPrecinct = (x: number, y: number, pad: number) => {
    const { u, v } = toUV(x, y);
    return Math.abs(u) < HU - pad && Math.abs(v) < HV - pad;
  };
  const free = (type: BuildingType, x: number, y: number, rot: number, variant = 0, gap = 6): boolean => {
    const { w, d } = env.lot(type, variant);
    const b: Box = { x, y, rot, hw: w / 2, hd: d / 2 };
    if (boxes.some((o) => overlap(o, b, gap)) || corners(b).some((c) => !env.ok(c.x, c.y) || !inPrecinct(c.x, c.y, 8))) return false;
    put(type, x, y, rot, variant);
    return true;
  };
  const polar = (a: number, r: number) => ({ x: Q.x + Math.cos(a) * r, y: Q.y + Math.sin(a) * r });
  const towardBreach = Math.atan2(breach.y - Q.y, breach.x - Q.x);
  /** 聖域から見て、破れ目の向きにどれだけ近いか（0..1。押し寄せた群れが聖域の縁を崩した側）。 */
  const facingBreach = (x: number, y: number) => {
    const a = Math.atan2(y - Q.y, x - Q.x), off = Math.abs(Math.atan2(Math.sin(a - towardBreach), Math.cos(a - towardBreach)));
    return Math.max(0, 1 - off / 0.7);
  };
  // 大階段：地面から外の台へ（正面の縁の外）、外の台から大聖堂の台へ（内の台の正面の縁の外）。
  const outStair = atUV(HU + stairOut.d / 2, 0), inStair = atUV(inU1 + stairIn.d / 2, 0);
  put('grandstair', outStair.x, outStair.y, doorRot(main), 0);
  put('grandstair', inStair.x, inStair.y, doorRot(main), 1);
  // 擁壁：四辺の縁のすぐ外に、外の面を外へ向けて並べる。正面は大階段の幅を空け、四隅は巨像の台座に譲る。
  {
    const sw = env.lot('sanctumwall', 0), off = sw.d / 2, corner = env.lot('colossus', 0).w * 0.5 + 4;
    const sides = [
      { n: [1, 0], len: HV, skip: stairOut.w / 2 + 2 }, { n: [-1, 0], len: HV, skip: 0 },
      { n: [0, 1], len: HU, skip: 0 }, { n: [0, -1], len: HU, skip: 0 },
    ] as const;
    for (const sd of sides) {
      const [nu, nv] = sd.n, along = sd.len - corner, k = Math.ceil((2 * along) / (sw.w - 3)), step = (2 * along) / k;
      for (let i = 0; i < k; i++) {
        const t = -along + (i + 0.5) * step;
        if (sd.skip && Math.abs(t) < sd.skip + sw.w / 2 - 4) continue;
        const u = nu ? nu * (HU + off) : t, v = nv ? nv * (HV + off) : t;
        const p = atUV(u, v), phi = Math.atan2(uy * nu + vy * nv, ux * nu + vx * nv);
        put('sanctumwall', p.x, p.y, doorRot(phi), rng.chance(facingBreach(p.x, p.y) * (fallen ? 0.75 : 0.2)) ? 1 : 0);
      }
    }
  }
  // 巨像：四隅の台座と、内の大階段の両脇。正面の二体は光輪を掲げ、内の二体と裏の二体は剣を突く。破れ目の側の像は打ち壊された。
  {
    const cl = env.lot('colossus', 0), o = cl.w * 0.5 - 4;
    const spots: [number, number, number][] = [
      [HU + o * 0.3, -(HV + o * 0.3), 1], [HU + o * 0.3, HV + o * 0.3, 1],
      [-(HU + o * 0.3), -(HV + o * 0.3), 0], [-(HU + o * 0.3), HV + o * 0.3, 0],
      [inU1 + stairIn.d * 0.5, -(stairIn.w / 2 + cl.w / 2 + 6), 0], [inU1 + stairIn.d * 0.5, stairIn.w / 2 + cl.w / 2 + 6, 0],
    ];
    for (const [u, v, kind] of spots) {
      const p = atUV(u, v);
      put('colossus', p.x, p.y, doorRot(main), facingBreach(p.x, p.y) > 0.35 ? 2 : kind);
    }
  }
  // 外の台の脇と裏（柱廊より先に場所を取る）：鐘楼と小礼拝堂は前寄りの脇、納骨堂と地下墓所の入口は裏の脇。決めた所に置けなければ、同じ側で少しずつずらす。
  const bs = rng.chance(0.5) ? 1 : -1, sideV = (inHV + HV) / 2;
  for (const [type, u, v, face] of [
    ['belltower', inU1 - 40, bs * sideV, main],
    ['oratory', (inU0 + inU1) / 2, -bs * sideV, main],
    ['ossuary', -HU + 70, bs * sideV, NaN],
    ['cryptgate', -HU + 70, -bs * sideV, NaN],
  ] as const) {
    search: for (let k = 0; k < 14; k++)
      for (const dv of [0, -14, 14, -28, 28]) {
        const p = atUV(u + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 18, v + dv);
        const phi = Number.isNaN(face) ? Math.atan2(vy * -Math.sign(v), vx * -Math.sign(v)) : face;
        if (free(type, p.x, p.y, doorRot(phi))) break search;
      }
  }
  // 前庭：内の大階段の前から外の大階段まで、両脇に柱廊を並べる。篝火は外の大階段を上がった所に（聖域の者が絶やさない）。
  {
    const cn = env.lot('colonnade', 0), v0 = stairIn.w / 2 + env.lot('colossus', 0).w + 22;
    for (const sd of [-1, 1])
      for (let u = inU1 + stairIn.d + cn.w / 2 - 10; u + cn.w / 2 < HU - 12; u += cn.w + 2) {
        const p = atUV(u, sd * v0);
        put('colonnade', p.x, p.y, doorRot(Math.atan2(-vy * sd, -vx * sd)), rng.chance(facingBreach(p.x, p.y) * (fallen ? 0.8 : 0.25)) ? 1 : 0);
      }
    // 外の台の両脇と裏の縁の内側にも柱廊を回し、聖域を囲む（内へ向ける）。四隅は巨像の台座に譲る。
    const inset = cn.d / 2 + 6, corner = env.lot('colossus', 0).w + 6;
    const rows: [number, number, number, number, number][] = [
      // 辺に沿った向き（du, dv）、辺の位置（u0, v0）、長さの半分
      [1, 0, 0, -(HV - inset), HU - corner], [1, 0, 0, HV - inset, HU - corner], [0, 1, -(HU - inset), 0, HV - corner],
    ];
    for (const [du, dv, u0, v0, half] of rows) {
      const k = Math.floor((2 * half) / (cn.w + 2)), step = (2 * half) / k;
      for (let i = 0; i < k; i++) {
        const t = -half + (i + 0.5) * step, p = atUV(u0 + du * t, v0 + dv * t);
        // 内へ向く向き（辺の外の向きの反対）。
        const nu = du ? 0 : -Math.sign(u0), nv = dv ? 0 : -Math.sign(v0), phi = Math.atan2(uy * nu + vy * nv, ux * nu + vx * nv);
        const b: Box = { x: p.x, y: p.y, rot: doorRot(phi), hw: cn.w / 2, hd: cn.d / 2 };
        if (boxes.some((o) => overlap(o, b, 2))) continue;
        put('colonnade', p.x, p.y, doorRot(phi), rng.chance(facingBreach(p.x, p.y) * (fallen ? 0.8 : 0.25)) ? 1 : 0);
      }
    }
    for (const sd of [-1, 1]) {
      const f = atUV(HU - 16, sd * (stairOut.w / 2 - 6));
      put('brazier', f.x, f.y, doorRot(main), 1); // 聖都の火の鉢（白い台座の青銅の大鉢）。四角い台座なので都の筋に揃える
    }
  }
  // 大階段の下に最後の守りの柵（落ちた日に塞いだ）。
  if (fallen) {
    const p = atUV(HU + stairOut.d + 16, (rng.chance(0.5) ? 1 : -1) * stairOut.w * 0.3);
    put('barricade', p.x, p.y, doorRot(main), 0);
  }
  // 墓所：外の台の脇と裏に、聖者の棺を大聖堂の軸にそろえた列で並べる（前庭には置かない。人の墓は下の死者の野に）。
  // 聖域の裏の台の外、破れ目の側の焼けた区画は、襲撃の死者を葬った墓所になった（家を建て直さず、墓が並ぶ）。
  /** 死者の野：破れ目から聖域の裏までの焼けた区画（都の真ん中から見て破れ目の向きの扇）。通りも家も戻らなかった。 */
  const DEAD_HALF = 0.6;
  const deadField = (x: number, y: number, pad: number) => {
    const a = Math.atan2(y - cy, x - cx), r = hypot(x - cx, y - cy);
    const off = Math.abs(Math.atan2(Math.sin(a - breachA), Math.cos(a - breachA)));
    return off < DEAD_HALF - pad / Math.max(r, 1) && !inPrecinct(x, y, -(30 + pad)) && inside(x, y, 40 + pad);
  };
  {
    const tl = env.lot('tomb', 0), step = Math.max(tl.w, tl.d) + 6;
    for (let u = inU1 - step / 2; u > -HU; u -= step)
      for (let v = -HV; v <= HV; v += step) {
        const p = atUV(u, v);
        if (Math.abs(v) < inHV + tl.w / 2 + 6 && u > inU0 - tl.d / 2 - 4) continue; // 大聖堂の台
        free('tomb', p.x, p.y, doorRot(main), rng.int(4, 7), 3); // 台の上は聖者の棺（人の墓は下の町の死者の野に）
      }
    // 外の墓所：聖域の台に沿う弧の列で、台の外から都の壁へ。ところどころ空ける（掘りかけ・崩れた所）。
    const far = hypot(HU, HV);
    for (let r = HV + 30 + tl.d / 2; r < R * 1.2; r += tl.d + 5) {
      for (let a = towardBreach - 1.2; a <= towardBreach + 1.2; a += (tl.w + 5) / r) {
        const p = polar(a, r);
        if (r < far + 40 && inPrecinct(p.x, p.y, -(30 + tl.d / 2))) continue;
        if (!deadField(p.x, p.y, tl.d / 2)) continue;
        if (rng.chance(0.9)) {
          const { w, d } = env.lot('tomb', 0), rot = doorRot(Math.atan2(Q.y - p.y, Q.x - p.x));
          const b: Box = { x: p.x, y: p.y, rot, hw: w / 2, hd: d / 2 };
          if (!boxes.some((o) => overlap(o, b, 3)) && corners(b).every((c) => env.ok(c.x, c.y))) put('tomb', p.x, p.y, rot, rng.int(0, 3));
        }
      }
    }
  }

  /** 大階段の下から広場まで（大階段の幅に少し足した帯）。家を建てず、広場から大階段と大聖堂を見上げられるようにする。 */
  const belowStair = (x: number, y: number) => {
    const { u, v } = toUV(x, y);
    return u > HU && u < HU + stairOut.d + R * 0.13 * 2 && Math.abs(v) < stairOut.w / 2 + 40;
  };
  // 大聖堂前の広場（大階段の下）と、真ん中の噴水。
  const plazaR = R * 0.13;
  const Rp = HU + stairOut.d;
  const P = polar(main, Rp + plazaR - 10);
  put('fountain', P.x, P.y, doorRot(main)); // 八角の池と四角い柱を、大階段の筋に揃える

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
  // 町家の候補ごとに通りまでの距離を測る。線分を囲む長方形からも遠ければ、垂線の足を求めずに済む。
  // 端点付近での丸めを見込んで、判定用の長方形を一回り広げる。
  const bounds = (segs: Seg[], half: number) => segs.map((s) => ({
    s, half, x0: Math.min(s.ax, s.bx) - 1, x1: Math.max(s.ax, s.bx) + 1,
    y0: Math.min(s.ay, s.by) - 1, y1: Math.max(s.ay, s.by) + 1,
  }));
  const segments = [...bounds(streets, STREET_HALF), ...bounds(avenue, AVENUE_HALF), ...bounds(lane, LANE_HALF)];
  const allStreets = segments.map((b) => b.s);
  const farFromStreet = (x: number, y: number, b: typeof segments[number], r: number) =>
    x < b.x0 - r || x > b.x1 + r || y < b.y0 - r || y > b.y1 + r;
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
    for (let i = 1; i < pts.length; i++) cumP.push(cumP[i - 1] + hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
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
        const sv = rng.chance(fallen ? fire(px, py) * 1.4 + 0.1 : fire(px, py) * 0.5) ? 2 : kind;
        put('saint', px, py, doorRot(Math.atan2(y - py, x - px)), sv, false, !fallen && sv !== 2); // 巡礼が像の足もとに蝋燭を上げる
      }
    }
  }
  const squares = [{ x: P.x, y: P.y, r: plazaR }, Mk];
  const onStreet = (x: number, y: number, pad: number) => {
    for (const b of segments) {
      const r = b.half + pad;
      if (!farFromStreet(x, y, b, r) && segDistance(x, y, b.s) < r) return true;
    }
    return squares.some((q) => hypot(x - q.x, y - q.y) < q.r + pad) || inPrecinct(x, y, -pad - 6) || belowStair(x, y);
  };
  /** 広場 q の中心から r0..r1（広場の半径の割合）の所に火刑台を置く。通りの筋（広場を抜けて歩く所）からは外す。 */
  const pyreAt = (q: { x: number; y: number; r: number }, v: number, r0: number, r1: number) => {
    const pl = env.lot('pyre', v);
    for (let k = 0; k < 48; k++) {
      const a = rng.range(0, TAU), r = q.r * rng.range(r0, r1);
      const x = q.x + Math.cos(a) * r, y = q.y + Math.sin(a) * r;
      const rot = doorRot(Math.atan2(q.y - y, q.x - x)); // 広場の真ん中に向ける
      const b: Box = { x, y, rot, hw: pl.w / 2, hd: pl.d / 2 };
      if ([...streets, ...avenue].some((st) => segDistance(x, y, st) < pl.w / 2 + 4) || corners(b).some((c) => !env.ok(c.x, c.y) || inPrecinct(c.x, c.y, -10)) || boxes.some((o) => overlap(o, b, 3))) continue;
      put('pyre', x, y, rot, v);
      return;
    }
  };
  {
    const sa = Math.atan2(gates[1].y - Mk.y, gates[1].x - Mk.x);
    const hl = env.lot('markethall');
    const edge = (b: Box) => { const c = corners(b); return [...c, ...c.map((q, i) => ({ x: (q.x + c[(i + 1) % 4].x) / 2, y: (q.y + c[(i + 1) % 4].y) / 2 })), { x: b.x, y: b.y }]; };
    const clear = (b: Box, pad: number) => edge(b).every((c) => !allStreets.some((st) => segDistance(c.x, c.y, st) < STREET_HALF + pad) && !inPrecinct(c.x, c.y, -12) && !belowStair(c.x, c.y) && hypot(c.x - P.x, c.y - P.y) > plazaR) && !boxes.some((o) => overlap(o, b, 6));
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
          const L = hypot(q.x - p.x, q.y - p.y) || 1, tx = (q.x - p.x) / L, ty = (q.y - p.y) / L;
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
    pyreAt(Mk, 0, 0.3, 0.95); // 市の広場の火刑台は焼いた跡（感染した者を焼いた裁きの場）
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
  // 持ちこたえている都では、脇の門からの通りの関（入る者を確かめる）だけが残る。
  if (fallen) for (const da of [-0.85, 0.85]) {
    const a = breachA + da, p = at(a, RING), q = at(a + 0.01, RING);
    const L = hypot(q.x - p.x, q.y - p.y) || 1;
    if (!squares.some((s) => hypot(p.x - s.x, p.y - s.y) < s.r + 40)) barricadeAt(p.x, p.y, (q.x - p.x) / L, (q.y - p.y) / L);
  }
  for (const path of paths.slice(1, gates.length)) {
    const [a, b] = path.pts;
    const L = hypot(b.x - a.x, b.y - a.y) || 1;
    const x = (a.x + b.x) / 2 + (b.x - a.x) * 0.3, y = (a.y + b.y) / 2 + (b.y - a.y) * 0.3;
    if (!squares.some((s) => hypot(x - s.x, y - s.y) < s.r + 40)) barricadeAt(x, y, (b.x - a.x) / L, (b.y - a.y) / L);
  }
  for (const q of squares) {
    const rr = q.r - STREET_HALF + 2;
    paths.push({ pts: Array.from({ length: 33 }, (_, i) => ({ x: q.x + Math.cos((i / 32) * TAU) * rr, y: q.y + Math.sin((i / 32) * TAU) * rr })), half: STREET_HALF });
  }
  const nearestStreet = (x: number, y: number): { x: number; y: number } => {
    let best = { x: P.x, y: P.y }, bd = 1e9;
    for (const q of squares) {
      const d = hypot(x - q.x, y - q.y) - q.r;
      if (d < bd) { bd = d; const k = q.r / (d + q.r); best = { x: q.x + (x - q.x) * k, y: q.y + (y - q.y) * k }; }
    }
    for (const b of segments) {
      if (farFromStreet(x, y, b, bd)) continue;
      const s = b.s;
      const vx = s.bx - s.ax, vy = s.by - s.ay, L2 = vx * vx + vy * vy || 1;
      const t = Math.max(0, Math.min(1, ((x - s.ax) * vx + (y - s.ay) * vy) / L2));
      const qx = s.ax + vx * t, qy = s.ay + vy * t, d = hypot(x - qx, y - qy);
      if (d < bd) { bd = d; best = { x: qx, y: qy }; }
    }
    return best;
  };

  // 人の町の祈りと恐れの印（§15：どれも、そこで起きたことから置く）。家より先に場所を取る。
  // 辻の祠は通りの交わる所と曲がり角に人が建て、まわりに近所の死者を葬った小さな墓地を持つ（焼けた所に近いほど墓が多い）。
  // 吊り檻は脇の門を入った所（入る者への見せしめ）、火刑台は市の広場（裁きの場）と大聖堂前の広場（教会の裁き）に。
  {
    const spotClear = (b: Box, gap: number) =>
      corners(b).every((c) => env.ok(c.x, c.y) && !onStreet(c.x, c.y, 2) && inside(c.x, c.y, 24) && !deadField(c.x, c.y, 0)) && !boxes.some((o) => overlap(o, b, gap));
    /** p の近くで、通りの脇の空いた所に置く。戸口（モデルの南）を通りへ向ける。 */
    const nearStreet = (type: BuildingType, p: { x: number; y: number }, variant: number): { x: number; y: number; door: number } | null => {
      const { w, d } = env.lot(type, variant);
      for (let k = 0; k < 40; k++) {
        const a = rng.range(0, TAU), r = STREET_HALF + Math.max(w, d) / 2 + 6 + (k >> 2) * 6;
        const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
        const q = nearestStreet(x, y), door = Math.atan2(q.y - y, q.x - x);
        const b: Box = { x, y, rot: doorRot(door), hw: w / 2, hd: d / 2 };
        if (!spotClear(b, 4)) continue;
        put(type, x, y, b.rot, variant, true, type === 'wayshrine' && !fallen && variant !== 2); // 近所の者が祠に蝋燭を上げる
        return { x, y, door };
      }
      return null;
    };
    const junctions: { x: number; y: number }[] = [];
    for (const path of paths.slice(1, gates.length)) junctions.push(path.pts[path.pts.length - 1], path.pts[1]);
    junctions.push(paths[0].pts[1]);
    const tl = env.lot('tomb', 0);
    let shrineN = 0;
    for (const j of junctions) {
      const f = fire(j.x, j.y);
      const sh = nearStreet('wayshrine', j, rng.chance(f * (fallen ? 1.2 : 0.4)) ? 2 : shrineN++ % 2);
      if (!sh) continue;
      // 祠の裏に、通りから離して墓を並べる。
      const back = sh.door + Math.PI, side = sh.door + Math.PI / 2;
      const n = rng.int(1, 3) + Math.round(f * 5);
      for (let i = 0, placed = 0; i < n * 3 && placed < n; i++) {
        const row = 1 + Math.floor(i / 4), col = (i % 4) - 1.5;
        const x = sh.x + Math.cos(back) * row * (tl.d + 4) + Math.cos(side) * col * (tl.w + 4);
        const y = sh.y + Math.sin(back) * row * (tl.d + 4) + Math.sin(side) * col * (tl.w + 4);
        const b: Box = { x, y, rot: doorRot(sh.door), hw: tl.w / 2, hd: tl.d / 2 };
        if (!spotClear(b, 2) || !rng.chance(0.8)) continue;
        put('tomb', x, y, b.rot, rng.int(0, 3));
        placed++;
      }
    }
    gates.slice(1).forEach((g, i) => {
      const b = paths[i + 1].pts[1];
      const L = hypot(b.x - g.x, b.y - g.y) || 1;
      nearStreet('gibbet', { x: g.x + (b.x - g.x) * (110 / L), y: g.y + (b.y - g.y) * (110 / L) }, 0);
    });
    // 火刑台：大聖堂前の広場の縁に、組みかけの薪（落ちた日に、焼く前に町が落ちた。教会の裁き）。
    pyreAt({ x: P.x, y: P.y, r: plazaR }, 1, 0.9, 1.4);
  }

  // 家：都の家はすべて町家（狭い間口を通りへ向けて隙間なく）。
  // 落ちた都：焼けた所に近いほど焼け、ほかも九年の間にところどころ屋根が抜けた。
  // 持ちこたえている都：焼けた家の多くは建て直したが、破れ目の近くには焼け殻が残る。夜に灯るのは人の住む家で、
  // 聖域と通りの賑わう所ほど多く、襲撃の跡に近いほど空き家が多い（逃げた家・死に絶えた家）。
  type Home = { type: 'townhouse'; v: number; lit: boolean };
  const homeFor = (x: number, y: number): Home => {
    const shape = rng.int(0, TOWNHOUSE_SHAPES - 1), f = fire(x, y);
    const harm = fallen
      ? (rng.chance(f * 0.95) ? 2 : rng.chance(0.32 + f * 0.3) ? 1 : 0)
      : (rng.chance(f * 0.3) ? 2 : rng.chance(0.05 + f * 0.2) ? 1 : 0);
    const lit = !fallen && harm === 0 && rng.chance(0.85 - f * 0.7);
    return { type: 'townhouse', v: shape + harm * TOWNHOUSE_SHAPES, lit };
  };
  const tryHome = (x: number, y: number, door: number, h: Home, gap = 1.5): boolean => {
    const { w, d } = env.lot(h.type, h.v);
    const b: Box = { x, y, rot: doorRot(door), hw: w / 2, hd: d / 2 };
    if (!inside(x, y, 36) || deadField(x, y, -20)) return false;
    if (corners(b).some((c) => !env.ok(c.x, c.y) || onStreet(c.x, c.y, 0) || !inside(c.x, c.y, 14))) return false;
    if (boxes.some((o) => overlap(o, b, gap))) return false;
    put(h.type, x, y, b.rot, h.v, true, h.lit);
    return true;
  };
  // 通りに面した家並み（戸口は通りへ）。町家は軒を接して並ぶ。
  const fronts: { x: number; y: number; door: number; d: number }[] = [];
  for (const path of paths) {
    const pts = path.pts, cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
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
    const sd = hypot(q.x - x, q.y - y);
    const face = Math.atan2(q.y - y, q.x - x);
    if (sd < STREET_HALF + d / 2 + 40) {
      const off = STREET_HALF + d / 2 + 3;
      tryHome(q.x - Math.cos(face) * off, q.y - Math.sin(face) * off, face, h);
    } else {
      tryHome(x, y, face + rng.pick([0, 0, Math.PI / 2, -Math.PI / 2]), h);
    }
  }
  return { cx, cy, R, wall, gates, streets: [...streets, ...avenue], avenue, lanes: lane, squares, plaza: { x: P.x, y: P.y, r: plazaR }, precinct: { x: Q.x, y: Q.y, r: HU }, decks, state, breach, pieces };
}
