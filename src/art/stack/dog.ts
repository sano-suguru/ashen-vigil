// 屍犬を積み重ねで作り込む。見本は前のドット絵（消した）。色と腐れの斑は屍馬と同じ（horse.ts）。
//   飢えた犬の形：肩が盛り上がって胸は深く、腹は骨と皮だけに細く巻き上がる。頭を低く下げ、肩を怒らせる。
//   肋が皮を突き上げ、脇腹の裂け目から肉がのぞく。背骨の節と骨盤のかど。尾は骨だけ。近い後脚の管は骨。
//   細長い鼻面は唇が腐れ落ちて、歯茎と牙がむき出し。片目だけ白く光り、片耳は千切れて短い。首の後ろの毛が逆立つ。
// 姿：歩き 4・攻撃 7（飛び出す直前に腰を落とす → 前脚を伸ばす → 噛みつく）・着地 4・構え・よろめき 2（悲鳴で頭が上がる）・倒れ（横倒し）。
import { Model, Part, hsh, add, lerp3, type V3 } from './kit';
import { MATS, HIDE, BONE, FLESH, EYE, SLIT, HOOF, GUM, HOLE, rot, onSide } from './horse';

export type DgPose = 'walk' | 'attack' | 'land' | 'guard' | 'stagger' | 'down';
export const DG_POSES: [DgPose, number][] = [['walk', 4], ['attack', 7], ['land', 4], ['guard', 1], ['stagger', 2], ['down', 1]];

interface Rig { by: number; feet: [V3, V3, V3, V3]; head: V3; snout: V3; mouth: number; tail: number }

const FX = 1.3, FY = 4.2, HX = 1.4, HY = -5.8; // 胴は低く長い（ドット絵の横向きは長さ 13）
function rigOf(pose: DgPose, f: number): Rig {
  const st = (o: [number, number, number, number], up: [number, number, number, number] = [0, 0, 0, 0]): [V3, V3, V3, V3] => [
    [-FX, FY + o[0], 0.8 + up[0]], [FX, FY + o[1], 0.8 + up[1]], [-HX, HY + o[2], 0.8 + up[2]], [HX, HY + o[3], 0.8 + up[3]],
  ];
  const head: V3 = [0, 7.6, 9.2], snout: V3 = [0, 0.9, -0.42];
  switch (pose) {
    case 'walk': {
      const k = (i: number) => (f + i) % 4, sw = (i: number) => [-2, 0, 2, 0][k(i)] * 1.1, up = (i: number) => (k(i) === 1 ? 1 : 0);
      return { by: 0, feet: st([sw(0), sw(1), sw(2), sw(3)], [up(0), up(1), up(2), up(3)]), head, snout, mouth: 0, tail: f % 2 };
    }
    case 'attack':
      // 頭を引き、後脚を腹の下へ寄せる。踏み切りは地面を蹴る後脚が最後に残る。
      if (f === 0) return { by: -0.7, feet: st([0.7, -0.1, 0.8, 0.4]), head: [0, 7.9, 10.2], snout, mouth: 0.6, tail: -1 };
      if (f === 1) return { by: -1.8, feet: st([1.9, 1.2, 1.8, 0.9]), head: [0, 7, 9.3], snout: [0, 1, -0.1], mouth: 1.2, tail: -2 };
      if (f === 2) return { by: -2.9, feet: st([3.4, 2.8, 3, 2.1]), head: [0, 6.4, 10.4], snout: [0, 0.97, 0.2], mouth: 1.7, tail: 1 };
      if (f === 3) return { by: 0.8, feet: st([1.9, 3.4, -3, -2.7], [3.6, 4, 0, 0.2]), head: [0, 8.5, 12.7], snout: [0, 0.96, 0.22], mouth: 2.2, tail: 1 };
      if (f === 4) return { by: 1.6, feet: st([4.9, 4.3, -5.4, -4.1], [5.8, 5.4, 3.4, 3.6]), head: [0, 9.7, 11.4], snout: [0, 0.94, -0.26], mouth: 2.6, tail: 0 };
      if (f === 5) return { by: 1, feet: st([5.6, 4.2, -4.9, -3.7], [3.7, 2.7, 4.7, 5.4]), head: [0, 10, 9.6], snout: [0, 0.94, -0.5], mouth: 1.9, tail: -1 };
      return { by: 0, feet: st([4.7, 3.4, -1.8, -2.5], [0.7, 1.2, 4.2, 3.1]), head: [0, 9.6, 8.4], snout: [0, 0.91, -0.56], mouth: 0.5, tail: 0 };
    case 'land':
      if (f === 0) return { by: -1.6, feet: st([3.5, 2.5, 0.9, -0.2], [0, 0, 2.1, 1.4]), head: [0, 9.4, 8], snout, mouth: 0, tail: -1 };
      if (f === 1) return { by: -2.1, feet: st([2.9, 2, 2.1, 1.4]), head: [0.6, 8.8, 7.9], snout: [0.15, 0.98, -0.13], mouth: 0, tail: -1 };
      if (f === 2) return { by: -1.2, feet: st([2.9, 2, 2, 1.4]), head: [-0.7, 7.8, 10.4], snout: [-0.12, 0.93, 0.22], mouth: 0.9, tail: 1 };
      return { by: 0, feet: st([1.6, 0.7, 0.6, -0.2]), head, snout, mouth: 0.4, tail: 0 };
    case 'stagger': return { by: -1, feet: st([0.6, -0.8, 0.8, -0.6]), head: [0, 6.8, 11.2 + f * 0.6], snout: [0, 0.75, 0.66], mouth: 1, tail: 0 };
    default: return { by: 0, feet: st([0, 0, 0, 0]), head, snout, mouth: 0, tail: 0 };
  }
}

const cache = new Map<string, Model>();
export function dog(pose: DgPose, f: number, r = 1): Model {
  const key = `${pose}:${f}:${r}`;
  let m = cache.get(key);
  if (!m) {
    if (pose === 'down') {
      const lie: Rig = { by: 0, feet: [[-FX - 0.4, FY + 2.2, 1.4], [FX, FY + 1.0, 1.8], [-HX - 0.4, HY - 2.2, 1.4], [HX, HY - 1.0, 1.8]], head: [0, 9.2, 8.2], snout: [0, 0.96, -0.28], mouth: 1, tail: 0 };
      m = onSide(build(lie, r));
    } else m = build(rigOf(pose, f), r);
    cache.set(key, m);
  }
  return m;
}

function build(g: Rig, r: number): Model {
  const m = new Model(r, MATS, 17, 22);
  const by = g.by;
  // 胴：肩が盛り上がり（き甲の高まり）、胸は深く、腹は細く巻き上がる、尻は低い。
  const topAt = (y: number) => 9.6 + Math.max(0, 1 - ((y - 3.0) / 3.0) ** 2) * 1.8 - Math.max(0, -y - 4) * 0.25 + by;
  const botAt = (y: number) => (y > 1.5 ? 5.6 + Math.max(0, y - 4.5) * 0.6 : y > -3.5 ? 5.6 + (1.5 - y) * 0.36 : 7.4 + (-3.5 - y) * 0.1) + by;
  const half = (y: number) => (y > 1.5 ? 2.2 : y > -3.5 ? 1.5 : 1.8);
  m.fill(Part.Body, [-4, -8, 3 + by], [4, 7, 14 + by], (x, y, z) => {
    if (y > 6.6 || y < -7.4) return 0;
    const t = topAt(y), b = botAt(y);
    if (z > t || z < b) return 0;
    const ez = ((z - (t + b) / 2) / ((t - b) / 2)) ** 2, ey = y > 5.2 ? ((y - 5.2) / 1.4) ** 2 : y < -6.2 ? ((y + 6.2) / 1.2) ** 2 : 0;
    if ((x / half(y)) ** 2 + ez + ey > 1.1) return 0;
    // 肋が皮を突き上げる：脇腹に斜めの暗い筋、上の端に骨。
    if (Math.abs(x) > half(y) * 0.6 && y > -3 && y < 2.5 && ((y + 8) % 1.6) < 0.4) return z > t - 1.4 ? BONE : HOLE; // 肋の間の暗い筋
    return HIDE;
  });
  rot(m, Part.Body);
  for (const sd of [-1, 1]) m.ell(Part.Body, [sd * 1.5, -1.2, botAt(-1.2) + 0.9], 0.7, 0.9, 0.6, FLESH); // 脇腹の裂け目
  for (const y of [-5, 0, 4]) m.ell(Part.Body, [0, y, topAt(y) + 0.3], 0.5, 0.5, 0.5, BONE); // 背骨の節
  m.ell(Part.Body, [1.2, -6.0, topAt(-6.0)], 0.5, 0.5, 0.5, BONE); // 骨盤のかど
  // 尾：骨だけ。後ろへ下がる（歩くと振れる）。
  for (let i = 1; i <= 4; i++) m.ell(Part.Extra, [g.tail * (i > 2 ? 0.4 : 0), -7.2 - i * 0.9, topAt(-7.2) - i * 0.7], 0.45, 0.5, 0.45, BONE);
  // 脚。前脚はまっすぐ、後脚は腿から飛節で後ろへ折れ、管が前へ戻る（近い後脚の管は骨）。
  const tops: V3[] = [[-FX, FY, botAt(FY) + 1.2], [FX, FY, botAt(FY) + 1.2], [-HX, HY, botAt(HY) + 1.6], [HX, HY, botAt(HY) + 1.6]];
  g.feet.forEach((foot, i) => {
    const part = [Part.LegR, Part.LegL, Part.ItemR, Part.ItemL][i];
    const top = tops[i];
    if (i < 2) {
      m.cap(part, top, foot, 0.8, HIDE);
    } else {
      const hock: V3 = [lerp3(top, foot, 0.5)[0], Math.min(top[1], foot[1]) - 1.4, (top[2] + foot[2]) * 0.42];
      m.cap(part, top, hock, 1.05, HIDE);
      m.cap(part, hock, foot, 0.72, i === 3 ? BONE : HIDE);
    }
    m.box(part, foot[0] - 0.75, foot[1] - 0.6, foot[2] - 0.8, foot[0] + 0.75, foot[1] + 1.0, foot[2] + 0.2, HOOF);
    rot(m, part);
  });
  // 首：肩から前下へ、太く。首の後ろの逆立った毛（ひと房）。
  const sh: V3 = [0, 4.6, topAt(4.6) - 0.6], hc = add(g.head, [0, 1.2, by]);
  m.cap(Part.Head, sh, hc, 1.45, HIDE);
  m.cap(Part.Head, add(sh, [0, -0.4, 0.8]), add(sh, [0, -1.0, 2.2]), 0.55, HIDE);
  m.cap(Part.Head, add(sh, [0.5, 0.4, 0.9]), add(sh, [0.7, -0.2, 2.0]), 0.5, HIDE);
  // 頭：額と、細長い鼻面。唇が腐れ落ちて歯茎と牙。噛む時は下顎が開く。
  const sd = norm(g.snout);
  m.ell(Part.Head, hc, 1.55, 1.6, 1.45, HIDE);
  const tip = add(hc, scale(sd, 4.0));
  m.cap(Part.Head, add(hc, scale(sd, 0.8)), tip, 0.95, (_x, _y, z, t) => (t > 0.15 && z < hc[2] + (tip[2] - hc[2]) * t - 0.25 ? GUM : HIDE));
  const down: V3 = norm(cross(sd, [1, 0, 0])).map((v) => -v) as V3; // 鼻面の下向き
  const jawOpen = g.mouth * 0.9;
  m.cap(Part.Head, add(add(hc, scale(sd, 0.9)), scale(down, 1.0)), add(add(tip, scale(sd, -0.4)), scale(down, 1.1 + jawOpen)), 0.65, HIDE); // 下顎
  for (const k of [-1, 1]) {
    m.cap(Part.Head, add(add(tip, scale(sd, -0.4)), [k * 0.5, 0, 0]), add(add(tip, scale(sd, -0.4)), add([k * 0.5, 0, 0], scale(down, 1.0))), 0.4, BONE, true); // 上の牙
    m.cap(Part.Head, add(add(tip, scale(sd, -1.6)), add([k * 0.45, 0, 0], scale(down, 1.2 + jawOpen))), add(add(tip, scale(sd, -1.6)), add([k * 0.45, 0, 0], scale(down, 0.5 + jawOpen))), 0.35, BONE, true); // 下の牙
  }
  m.feature(add(tip, scale(sd, 0.3)), sd, SLIT); // 鼻先
  m.feature(add(hc, [-1.2, 1.0, 0.5]), [-0.6, 0.8, 0], EYE); // 片目だけ白く光る
  m.feature(add(hc, [1.2, 1.0, 0.5]), [0.6, 0.8, 0], SLIT);
  m.cap(Part.Head, add(hc, [-0.8, -0.4, 1.0]), add(hc, [-1.0, -0.8, 2.6]), 0.5, HIDE); // 立った耳
  m.ell(Part.Head, add(hc, [0.9, -0.4, 1.3]), 0.45, 0.45, 0.4, HIDE); // 千切れた耳
  rot(m, Part.Head);
  void hsh;
  return m;
}

function cross(a: V3, b: V3): V3 { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(v: V3): V3 { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function scale(v: V3, k: number): V3 { return [v[0] * k, v[1] * k, v[2] * k]; }
