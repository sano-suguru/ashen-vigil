// 野の動物（鹿・兎・猪）を積み重ねで作り込む。見本は今のドット絵（pixels.ts の drawDeer・drawRabbit・drawBoar）。
//   生きた獣なので腐れも光る目もない。目はドット絵と同じ暗い一点（倒れると、より暗い死んだ目）。
// 姿：立つ 2（二つ目は草を食む・耳を伏せる・鼻で掘る）・歩き 4・走る 4・倒れ（横倒し）。
import { Model, Part, add, lerp3, hsh, type Mat, type Ramp, type V3 } from '../../src/art/stack/kit';

const R = (a: number, b: number, c: number, d: number): Ramp => [a, b, c, d];
const PALE = 0xefe6d0, DEEP = 0x1a120e;
const mx = (a: number, b: number, t: number) => { const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t); return (ch(16) << 16) | (ch(8) << 8) | ch(0); };
const rp = (c: number, hi = 0.22, lo = 0.34): Ramp => [mx(c, PALE, hi), c, mx(c, DEEP, lo), mx(c, DEEP, 0.6)];
const flat = (c: number): Mat => ({ r: R(c, c, c, c), flat: c });

// 素材（色はドット絵の DEER・DEER_PALE・ANTLER・HOOF・HARE・HARE_TAIL・BOAR・BRISTLE・SNOUT・TUSK・EYE・DEAD_EYE）
const DEER = 1, DEER_P = 2, ANTLER = 3, HOOF = 4, EYE = 5, DEAD = 6, HARE = 7, HARE_T = 8, BOAR = 9, BRISTLE = 10, SNOUT = 11, TUSK = 12, NOSE = 13, HARE_D = 14, BOAR_D = 15, EAR_IN = 16;
const MATS: Mat[] = [];
MATS[DEER] = { r: rp(0x67523d, 0.22, 0.32) };
MATS[DEER_P] = { r: rp(0x9a8a70, 0.2, 0.3) };
MATS[ANTLER] = { r: rp(0xa39679, 0.22, 0.3) };
MATS[HOOF] = { r: rp(0x2a1e16, 0.16, 0.3) };
MATS[EYE] = flat(0x2a1a14);
MATS[DEAD] = flat(0x120c0a);
MATS[NOSE] = flat(0x1e1612);
MATS[HARE] = { r: rp(0x6f6352, 0.24, 0.3) };
MATS[HARE_D] = { r: rp(0x5a4f41, 0.2, 0.3) };
MATS[HARE_T] = { r: rp(0xd9d2c2, 0.16, 0.24) };
MATS[EAR_IN] = { r: rp(0x8a6a5a, 0.16, 0.26) };
MATS[BOAR] = { r: rp(0x433931, 0.2, 0.3) };
MATS[BOAR_D] = { r: rp(0x352d27, 0.18, 0.3) };
MATS[BRISTLE] = { r: rp(0x241d18, 0.16, 0.3) };
MATS[SNOUT] = { r: rp(0x8c7466, 0.2, 0.3) };
MATS[TUSK] = { r: rp(0xddd2b6, 0.16, 0.3) };

export type AnPose = 'idle' | 'walk' | 'run' | 'down';
export const AN_POSES: [AnPose, number][] = [['idle', 2], ['walk', 4], ['run', 4], ['down', 1]];
export type AnKind = 'deer' | 'rabbit' | 'boar';

const cache = new Map<string, Model>();
export function animal(kind: AnKind, pose: AnPose, f: number, r = 1): Model {
  const key = `${kind}:${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) {
    m = kind === 'deer' ? deer(pose, f, r) : kind === 'rabbit' ? rabbit(pose, f, r) : boar(pose, f, r);
    cache.set(key, m);
  }
  return m;
}

/** 横倒し：右の脇腹（-x）を上へ、左を地に。zc は体の芯の高さ（そこが地面の近くへ来る）。 */
function onSide(src: Model, zc: number, height: number): Model {
  const out = new Model(src.r, src.mats, src.w / 2 / src.r, height);
  let xmax = -1;
  for (let k = 0; k < src.h; k++) for (let j = 0; j < src.d; j++) for (let i = 0; i < src.w; i++) if (src.mat[src.idx(i, j, k)]) xmax = Math.max(xmax, i);
  const kc = Math.round(zc * src.r);
  for (let k = 0; k < src.h; k++)
    for (let j = 0; j < src.d; j++)
      for (let i = 0; i < src.w; i++) {
        const at = src.idx(i, j, k);
        if (!src.mat[at]) continue;
        const ni = out.w / 2 + (k - kc), nk = xmax - i;
        if (ni < 0 || ni >= out.w || nk < 0 || nk >= out.h) continue;
        const to = out.idx(ni, j, nk);
        out.mat[to] = src.mat[at]; out.thin[to] = src.thin[at]; out.part[to] = src.part[at];
      }
  for (const ft of src.features) {
    const [x, y, z] = ft.p;
    out.features.push({ p: [z - zc, y, (xmax + 0.5) / src.r - src.w / 2 / src.r - x], n: [ft.n[2], ft.n[1], -ft.n[0]], mat: ft.mat });
  }
  return out;
}

// ───────────────────────── 鹿 ─────────────────────────
// 横から見て長さ 13・肩の高さ 13・角の先まで 23（ドット絵の横向き）。
//   深い胸・引き締まった腹・張った尻。白い尻と淡い腹、喉の淡い斑。短い尾。
//   前脚はまっすぐ、後ろ脚は飛節で後ろへ折れる（腿は太く二筋）。細い首を前上へ伸ばし、小さな頭と鼻面。
//   角は後ろへ反る主の枝に、前へ一本ずつの枝。左右に開いて、前から見ると Y の形。
interface DeerRig { by: number; pitch: number; feet: [V3, V3, V3, V3]; head: V3; graze: boolean }
const DFX = 1.5, DFY = 4.2, DHX = 1.5, DHY = -4.4;
function deerRig(pose: AnPose, f: number): DeerRig {
  const st = (o: number[], up: number[] = [0, 0, 0, 0]): [V3, V3, V3, V3] => [
    [-DFX, DFY + o[0], 0.6 + up[0]], [DFX, DFY + o[1], 0.6 + up[1]], [-DHX, DHY + o[2], 0.6 + up[2]], [DHX, DHY + o[3], 0.6 + up[3]],
  ];
  const head: V3 = [0, 8.2, 16.6];
  if (pose === 'idle' && f === 1) return { by: 0, pitch: 0, feet: st([0, 0, 0, 0]), head: [0, 9.6, 3.0], graze: true };
  if (pose === 'walk') {
    // 対角の脚が組になって前後へ（ドット絵：-1,0,1,0 の振りと、振り戻しで持ち上がる）。
    const k = (ph: number) => (f + ph) % 4, sw = (ph: number) => [-1.4, 0, 1.4, 0][k(ph)], up = (ph: number) => (k(ph) === 1 ? 1.2 : 0);
    return { by: 0, pitch: 0, feet: st([sw(0), sw(2), sw(2), sw(0)], [up(0), up(2), up(2), up(0)]), head: [0, 8.2 + (f % 2) * 0.3, 16.4], graze: false };
  }
  if (pose === 'run') {
    // 跳ねる駆け：集める → 伸び上がる → 宙で伸びきる → 前脚から降りる。
    const by = [0, 1.2, 2.2, 1.0][f];
    const fr = [[-2.4, -1.6], [-1.0, 0.0], [3.4, 2.6], [1.6, 2.6]][f], hd = [[2.6, 1.8], [-1.0, -2.0], [-3.6, -3.0], [-0.4, 0.6]][f];
    const fu = [[1.2, 0.4], [0.2, 2.0], [2.6, 3.0], [0.0, 1.0]][f], hu = [[0.4, 1.2], [0.0, 0.2], [2.2, 2.8], [2.6, 1.4]][f];
    const pitch = [-0.06, 0.14, 0.02, -0.12][f];
    return { by, pitch, feet: st([fr[0], fr[1], hd[0], hd[1]], [fu[0] + by * 0.5, fu[1] + by * 0.5, hu[0] + by * 0.5, hu[1] + by * 0.5]), head: [0, 9.2, 15.6 + by * 0.2], graze: false };
  }
  return { by: 0, pitch: 0, feet: st([0, 0, 0, 0]), head, graze: false };
}

function deer(pose: AnPose, f: number, r: number): Model {
  if (pose === 'down') {
    // 横倒し：脚を投げ出し、首を伸ばして頭を地に。
    const g: DeerRig = { by: 0, pitch: 0, feet: [[-DFX - 0.6, DFY + 3.0, 1.6], [DFX, DFY + 1.6, 2.2], [-DHX - 0.6, DHY - 3.0, 1.6], [DHX, DHY - 1.6, 2.2]], head: [0, 11.6, 11.0], graze: false };
    return onSide(buildDeer(g, r, true), 10, 14);
  }
  return buildDeer(deerRig(pose, f), r, false);
}

function buildDeer(g: DeerRig, r: number, dead: boolean): Model {
  const m = new Model(r, MATS, 14, 26);
  const by = g.by;
  const piv: V3 = [0, 0, 10 + by];
  const P = (p: V3): V3 => pitchAt(p, piv, g.pitch);
  // 胴：き甲が高く、胸は深く、腹は巻き上がり、尻は張る。
  const topAt = (y: number) => 12.0 + Math.max(0, 1 - ((y - 3.4) / 2.6) ** 2) * 1.1 - Math.max(0, -y - 4.5) * 0.5;
  const botAt = (y: number) => (y > 1.8 ? 7.6 - Math.max(0, 1 - ((y - 3.6) / 2.0) ** 2) * 0.9 : y > -3.2 ? 7.6 + (1.8 - y) * 0.18 : 8.3 + (-3.2 - y) * 0.1);
  const half = (y: number) => (y > 1.8 ? 2.6 : y > -3.2 ? 2.2 + (y + 3.2) * 0.08 : 2.5);
  m.fill(Part.Body, [-4, -9, 3], [4, 9, 18], (x, y0, z0) => {
    const [, y, z] = pitchAt([x, y0, z0], piv, -g.pitch);
    const zz = z - by;
    if (y > 6.6 || y < -7.0) return 0;
    const t = topAt(y), b = botAt(y);
    if (zz > t || zz < b) return 0;
    const ez = ((zz - (t + b) / 2) / ((t - b) / 2)) ** 2, ey = y > 5.0 ? ((y - 5.0) / 1.6) ** 2 : y < -5.4 ? ((y + 5.4) / 1.6) ** 2 : 0;
    if ((x / half(y)) ** 2 + ez + ey > 1.08) return 0;
    if (y < -4.6 && zz < t - 0.6 && Math.abs(x) < half(y) * 0.95) return DEER_P; // 白い尻
    if (zz < b + 0.9 && y > -2.6 && y < 4.2) return DEER_P; // 淡い腹
    return DEER;
  });
  m.cap(Part.Extra, P([0, -6.6, topAt(-6.6) + by - 0.4]), P([0, -7.6, topAt(-6.6) + by - 1.4]), 0.6, DEER); // 短い尾
  // 脚：付け根 → 膝（後ろは飛節）→ 蹄。腿は太い。
  const tops: V3[] = [[-DFX, DFY, botAt(DFY) + 1.4], [DFX, DFY, botAt(DFY) + 1.4], [-DHX, DHY, botAt(DHY) + 1.8], [DHX, DHY, botAt(DHY) + 1.8]];
  g.feet.forEach((foot, i) => {
    const part = [Part.LegR, Part.LegL, Part.ItemR, Part.ItemL][i];
    const top = P(add(tops[i], [0, 0, by]));
    if (i < 2) {
      const knee: V3 = [foot[0], lerp3(top, foot, 0.55)[1] + 0.3, Math.max(foot[2] + 2.6, 4.2 + Math.max(0, foot[2] - 0.6) * 0.6)];
      m.cap(part, top, add(top, [0, -0.2, -2.0]), 1.15, DEER); // 肩の肉
      m.cap(part, top, knee, 0.85, DEER);
      m.cap(part, knee, foot, 0.68, DEER);
    } else {
      const hock: V3 = [foot[0], Math.min(top[1], foot[1]) - 1.3, Math.max(foot[2] + 3.2, 4.6 + Math.max(0, foot[2] - 0.6) * 0.5)];
      m.cap(part, top, add(top, [0, 0.5, -2.4]), 1.5, DEER); // 太い腿
      m.cap(part, add(top, [0, 0.3, -1.6]), hock, 0.95, DEER);
      m.cap(part, hock, foot, 0.68, DEER);
    }
    m.box(part, foot[0] - 0.62, foot[1] - 0.5, foot[2] - 0.7, foot[0] + 0.62, foot[1] + 0.8, foot[2] + 0.1, HOOF);
  });
  // 首：細く長く、前上へ。喉の淡い斑。
  const sh = P([0, 4.8, topAt(4.8) + by - 1.0]);
  const hc: V3 = g.graze ? g.head : add(g.head, [0, 0, by]);
  const nk = lerp3(sh, hc, 0.78);
  m.cap(Part.Head, sh, nk, 1.15, (_x, y, z, t) => (t > 0.45 && t < 0.8 && isFrontLow(y, z, sh, nk) ? DEER_P : DEER));
  // 頭：小さく、鼻面は細く前へ（草を食む時は下へ）。暗い目と、後ろへ立つ耳。
  const sd: V3 = g.graze ? [0, 0.35, -0.94] : [0, 0.92, -0.38];
  const up: V3 = g.graze ? [0, -0.6, 0.8] : [0, -0.35, 0.94]; // 頭の上（角の根の向き）
  const back: V3 = [0, -up[2], up[1]]; // 頭の後ろ
  m.ell(Part.Head, hc, 1.3, 1.25, 1.15, DEER);
  const tip = add(hc, scale(sd, 2.5));
  m.cap(Part.Head, add(hc, scale(sd, 0.4)), tip, 0.66, DEER);
  m.feature(add(tip, scale(sd, 0.5)), sd, NOSE);
  for (const s of [-1, 1]) {
    m.feature(add(hc, [s * 0.9, 0.2 * sd[1], 0.2]), [s, 0.2, 0], dead ? DEAD : EYE);
    // 耳：頭の後ろから横へ。
    m.cap(Part.Head, add(add(hc, scale(up, 0.5)), [s * 0.7, -0.3, 0]), add(add(hc, scale(up, 0.9)), [s * 2.1, -0.9, 0]), 0.42, DEER);
    // 角：主の枝が上へ伸び、外へ開きながら後ろへ反る。前へ一本の枝。
    const a0 = add(add(hc, scale(up, 0.9)), [s * 0.45, 0.1, 0]);
    const a1 = add(a0, add(scale(up, 2.4), [s * 1.2, 0, 0]));
    const a2 = add(a1, add(scale(up, 1.8), add(scale(back, 1.6), [s * 1.4, 0, 0])));
    const a3 = add(a2, add(scale(up, 0.6), add(scale(back, 1.2), [s * 0.2, 0, 0])));
    m.cap(Part.Extra, a0, a1, 0.46, ANTLER, true);
    m.cap(Part.Extra, a1, a2, 0.44, ANTLER, true);
    m.cap(Part.Extra, a2, a3, 0.4, ANTLER, true);
    m.cap(Part.Extra, add(a0, scale(up, 1.4)), add(add(a0, scale(up, 2.4)), add(scale(sd, 1.2), [s * 0.5, 0, 0])), 0.34, ANTLER, true); // 前の枝
    m.cap(Part.Extra, a1, add(a1, add(scale(up, 1.2), [s * 1.7, 0, 0])), 0.32, ANTLER, true); // 外の枝
  }
  return m;
}

/** 首の前の下側（喉）か。 */
function isFrontLow(y: number, z: number, a: V3, b: V3): boolean {
  const dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dy, dz) || 1;
  return ((y - a[1]) * dz - (z - a[2]) * dy) / l > 0.35; // 首の軸より前下
}

function pitchAt(p: V3, c: V3, a: number): V3 {
  if (!a) return p;
  const dy = p[1] - c[1], dz = p[2] - c[2], co = Math.cos(a), si = Math.sin(a);
  return [p[0], c[1] + dy * co - dz * si, c[2] + dy * si + dz * co];
}
function scale(v: V3, k: number): V3 { return [v[0] * k, v[1] * k, v[2] * k]; }

// ───────────────────────── 兎 ─────────────────────────
// 横から見て長さ 6・耳の先まで 8 の小さな野兎。丸い胴に丸い頭、立った長い耳（奥の耳は暗い）、白い尾。
//   後ろ脚の腿は胴の脇に膨らみ、長い足を地に付ける。前脚は小さい。
//   歩き＝小さく跳ねる（2 コマ目で伸びる）、走る＝大きく跳ねて伸びきる。立つの二つ目は耳を後ろへ伏せる。
interface HareRig { hop: number; stretch: boolean; earDown: boolean }
function rabbit(pose: AnPose, f: number, r: number): Model {
  if (pose === 'down') return onSide(buildHare({ hop: 0, stretch: true, earDown: true }, r, true), 2.4, 8);
  const hop = pose === 'run' ? [0, 1, 2, 1][f] : pose === 'walk' ? [0, 1, 0, 0][f] : 0;
  const stretch = (pose === 'run' && (f === 1 || f === 2)) || (pose === 'walk' && f === 1);
  return buildHare({ hop, stretch, earDown: pose === 'idle' && f === 1 }, r, false);
}

function buildHare(g: HareRig, r: number, dead: boolean): Model {
  const m = new Model(r, MATS, 8, 11);
  const z = g.hop, st = g.stretch;
  // 胴：丸く、伸びると細長く。背は明るく、腹は暗い。
  const bc: V3 = [0, -0.4, 2.5 + z], ry = st ? 3.2 : 2.6, rz = st ? 1.65 : 2.0;
  m.ell(Part.Body, bc, 2.4, ry, rz, (_x, _y, zz) => (zz < bc[2] - rz * 0.45 ? HARE_D : HARE));
  // 後ろ脚：胴の脇の腿と、長い足。伸びる時は後ろへ蹴り出す。
  for (const s of [-1, 1]) {
    const th: V3 = [s * 1.35, -1.4 - (st ? 0.6 : 0), 1.9 + z];
    m.ell(s < 0 ? Part.LegR : Part.LegL, th, 1.0, 1.4, 1.2, HARE);
    const heel: V3 = st ? [s * 1.1, -3.4, 1.0 + z] : [s * 1.1, -2.2, 0.5 + z * 0.6];
    const toe: V3 = st ? [s * 1.1, -4.8, 0.7 + z] : [s * 1.1, 0.4, 0.4 + z * 0.6];
    m.cap(s < 0 ? Part.LegR : Part.LegL, heel, toe, 0.5, HARE_D);
    // 前脚：小さく、伸びる時は前へ。
    const sh: V3 = [s * 0.75, 1.4, 1.8 + z], paw: V3 = st ? [s * 0.75, 3.0, 0.6 + z] : [s * 0.75, 1.9, 0.4 + z * 0.6];
    m.cap(s < 0 ? Part.ArmR : Part.ArmL, sh, paw, 0.45, HARE);
  }
  // 尾：白く丸い。
  m.ell(Part.Extra, [0, bc[1] - ry - 0.3, bc[2] + 0.7], 0.9, 0.75, 0.85, HARE_T);
  // 頭：丸く、胴の前の上。暗い目は両脇。
  const hc: V3 = [0, bc[1] + ry - 0.2, 4.0 + z];
  m.ell(Part.Head, hc, 1.35, 1.5, 1.3, HARE);
  m.feature(add(hc, [0, 1.5, -0.3]), [0, 1, 0], NOSE);
  for (const s of [-1, 1]) {
    m.feature(add(hc, [s * 1.1, 0.4, 0.3]), [s, 0.3, 0], dead ? DEAD : EYE);
    // 耳：頭の上から後ろ上へ長く。奥（左）の耳は暗い。伏せると後ろへ寝る。
    const e0: V3 = add(hc, [s * 0.55, -0.3, 1.0]);
    const e1: V3 = g.earDown && s > 0 ? add(hc, [s * 0.8, -3.0, 1.7]) : add(hc, [s * 1.7, s > 0 ? -2.0 : -1.0, 3.8]);
    m.cap(Part.Head, e0, e1, 0.48, s > 0 ? HARE_D : HARE);
  }
  return m;
}

// ───────────────────────── 猪 ─────────────────────────
// 横から見て胴の長さ 12・頭を入れて 19、肩の高さ 12。肩が盛り上がり、尻へ低くなる。脚は短く太い。
//   黒に近い焦げ茶の粗い毛並み（暗い毛が混じる）、肩から背へ逆立つたてがみ。細い尾。
//   頭は肩から前下へ細る長い楔で、淡い鼻先と、反り上がる白い牙。暗い目、頭の上の小さな耳。
//   立つの二つ目は鼻で地面を掘る（頭を下げる）。走るは脚を大きく振り、体が少し浮く。
interface BoarRig { by: number; root: number; legs: [number, number, number, number]; up: [number, number, number, number] }
function boar(pose: AnPose, f: number, r: number): Model {
  if (pose === 'down') return onSide(buildBoar({ by: 0, root: 0.6, legs: [1.6, 0.6, -1.6, -0.6], up: [1.4, 1.8, 1.4, 1.8] }, r, true), 8, 12);
  if (pose === 'walk') {
    const ph = (o: number) => [-1, 0, 1, 0][(f + o) % 4] * 1.1, lift = (o: number) => ((f + o) % 4 === 1 ? 0.9 : 0);
    return buildBoar({ by: 0, root: 0, legs: [ph(0), ph(2), ph(2), ph(0)], up: [lift(0), lift(2), lift(2), lift(0)] }, r, false);
  }
  if (pose === 'run') {
    const fr = [-2, -1, 1, 1][f] * 1.2, hd = [2, 1, -1, -1][f] * 1.2, by = [0, 1, 1, 0][f];
    return buildBoar({ by, root: 0, legs: [fr, fr * 0.6, hd, hd * 0.6], up: [by + (f === 1 ? 1 : 0), by, by + (f === 3 ? 1 : 0), by] }, r, false);
  }
  return buildBoar({ by: 0, root: pose === 'idle' && f === 1 ? 1 : 0, legs: [0, 0, 0, 0], up: [0, 0, 0, 0] }, r, false);
}

function buildBoar(g: BoarRig, r: number, dead: boolean): Model {
  const m = new Model(r, MATS, 13, 16);
  const by = g.by;
  // 胴：肩の盛り上がり（y 1〜2 で高さ 12）から尻（高さ 9）へ低くなる。腹は平ら。
  const topAt = (y: number) => 9.2 + Math.max(0, 1 - ((y - 1.6) / 4.6) ** 2) * 2.9 - Math.max(0, -y - 4) * 0.15;
  const botAt = (y: number) => (y < -5 ? 5.0 + (-5 - y) * 0.5 : 4.8);
  const half = (y: number) => 3.9 - Math.max(0, -y - 2) * 0.14;
  const speck = (x: number, y: number, z: number) => (hsh(x, y, z, 71) < 0.18 ? BOAR_D : BOAR); // 粗い毛並み
  m.fill(Part.Body, [-4, -9, 3], [4, 6, 14], (x, y, z0) => {
    const z = z0 - by;
    if (y > 5.0 || y < -7.6) return 0;
    const t = topAt(y), b = botAt(y);
    if (z > t || z < b) return 0;
    const ez = ((z - (t + b) / 2) / ((t - b) / 2)) ** 2, ey = y > 3.4 ? ((y - 3.4) / 1.6) ** 2 : y < -6.0 ? ((y + 6.0) / 1.6) ** 2 : 0;
    if ((x / half(y)) ** 2 + ez * 0.7 + ey > 1) return 0;
    return speck(x, y, z);
  });
  // たてがみ：肩から背へ、背の筋に逆立つ毛の房。
  for (let y = 3.6; y >= -3.6; y -= 1.2) {
    const t = topAt(y) + by;
    m.cap(Part.Body, [0, y, t - 0.4], [0, y - 0.6, t + 1.4 - Math.max(0, -y) * 0.15], 0.6, BRISTLE);
  }
  m.cap(Part.Extra, [0, -7.2, topAt(-7.2) + by - 0.8], [0, -8.0, topAt(-7.2) + by - 2.8], 0.4, BOAR_D); // 細い尾
  // 脚：短く太い。前は y 3、後ろは y -4.6。
  const lx = 2.3;
  ([[-lx, 3.0], [lx, 3.0], [-lx, -4.6], [lx, -4.6]] as [number, number][]).forEach(([x, y], i) => {
    const part = [Part.LegR, Part.LegL, Part.ItemR, Part.ItemL][i];
    const top: V3 = [x, y, botAt(y) + 1.4 + by], foot: V3 = [x, y + g.legs[i], 0.6 + g.up[i]];
    m.cap(part, top, foot, 0.95, BOAR);
    m.box(part, foot[0] - 0.8, foot[1] - 0.6, foot[2] - 0.7, foot[0] + 0.8, foot[1] + 0.9, foot[2] + 0.1, HOOF);
  });
  // 頭：肩から前下へ細る楔。掘る時は下げる。
  const dz = -g.root * 1.4 + by;
  const hz = (y: number) => 9.0 + dz - (y - 4.4) * 0.48; // 頭の芯の高さ
  m.fill(Part.Head, [-3, 4.0, 2], [3, 11.4, 13], (x, y, z) => {
    if (y < 4.2 || y > 10.8) return 0;
    const t = (y - 4.2) / 6.6, hw = 3.0 - t * 1.75, hh = 2.6 - t * 1.6, c = hz(y);
    if ((x / hw) ** 2 + ((z - c) / hh) ** 2 > 1) return 0;
    if (y > 10.2) return SNOUT; // 淡い鼻先
    if (z < c - hh * 0.55) return BOAR_D; // 顎の下の陰
    return speck(x, y, z);
  });
  const tipZ = hz(10.8);
  for (const s of [-1, 1]) {
    m.feature([s * 0.45, 10.9, tipZ], [0, 1, 0], NOSE); // 鼻の穴
    // 牙：口の脇から外上へ反り上がる。
    m.cap(Part.Extra, [s * 0.9, 9.2, tipZ - 0.6], [s * 1.5, 9.6, tipZ + 0.6], 0.42, TUSK, true);
    m.cap(Part.Extra, [s * 1.5, 9.6, tipZ + 0.6], [s * 1.4, 9.2, tipZ + 1.6], 0.38, TUSK, true);
    m.feature([s * 1.7, 7.2, hz(7.2) + 0.9], [s, 0.3, 0.2], dead ? DEAD : EYE);
    // 耳：頭の上の後ろに小さく。
    m.cap(Part.Head, [s * 1.5, 5.0, hz(5.0) + 1.8], [s * 2.1, 4.4, hz(5.0) + 3.1], 0.5, BOAR_D);
  }
  return m;
}
void EAR_IN;
