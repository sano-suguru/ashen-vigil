// 援軍なき角笛の歩兵。進む方向は +x。盾は列の外へ、短い破城槌は内へ。
import { Model, Part, type Mat, type V3 } from './kit';

const mail = 1, rim = 2, cloth = 3, ash = 4, inside = 5, bronze = 6;
const mats: Mat[] = [];
mats[mail] = { r: [0x98aa9d, 0x6c8177, 0x3d4f4a, 0x27322d] };
mats[rim] = { r: [0xc0d8bd, 0x96ac95, 0x67726c, 0x364338] };
mats[cloth] = { r: [0x627467, 0x456055, 0x2b433d, 0x1a2a23] };
mats[ash] = { r: [0xa9a38f, 0x646453, 0x3f4339, 0x2a322c] };
mats[inside] = { r: [0x121915, 0x111512, 0x0c100e, 0x0b0c0b] };
mats[bronze] = { r: [0xd5be84, 0x8e8156, 0x605a47, 0x33392e] };

const models: Model[] = [];
export function vanguard(side: number, frame: number): Model {
  const id = (side > 0 ? 8 : 0) + frame;
  if (models[id]) return models[id];
  const m = new Model(1, mats, 23, 40);
  const t = frame * Math.PI / 4, stride = Math.cos(t), lift = Math.sin(t) ** 2;
  const z = 13 + lift * 1.5, crest = z + 13;
  for (const s of [-1, 1]) {
    const leg = s === 1 ? Part.LegR : Part.LegL;
    const fwd = s * stride, heel = Math.max(0, s * Math.sin(t));
    const hip: V3 = [0, 1.65 * s, z], knee: V3 = [2.7 + fwd * 4.6, 2.4 * s, z - 5.5 + 1.7 * Math.max(0, fwd)];
    const foot: V3 = [fwd * 7.6 - 1.3, 2.3 * s, 1 + heel * 5.4 + lift];
    m.cap(leg, hip, knee, 1.69, cloth);
    m.cap(leg, knee, foot, 1.26, mail);
    m.cap(leg, foot, [foot[0] + 2.4, foot[1], foot[2] - 0.3], 1.16, ash);
  }
  m.cap(Part.Body, [0, 0, z - 1], [3, 0, z + 8], 3.8, (_, y, h) => {
    if (Math.abs(h - z - 1) < 0.72) return ash;
    return h < z ? cloth : Math.abs(y) < 1.4 ? rim : mail;
  });
  // 兜の庇の下に、煤のような影と鼻当て。
  m.ell(Part.Head, [5.6, 0, crest], 3.5, 3.58, 4.3, (_, y, h) => h < crest - 0.4 ? inside : Math.abs(y) < 0.8 ? bronze : mail);
  m.disk(Part.Head, [5.8, 0, crest + 0.2], [0.28, 0, 1], side > 0 ? 4.72 : 3.72, 1, () => rim);
  if (side < 0) m.cap(Part.Head, [5, 0, crest + 2], [1, 0, crest + 6], 1.65, cloth);
  m.cap(Part.Head, [9, 0, crest], [8, 0, crest - 3.8], 0.68, rim);
  for (let j = 0; j < 3; j++) {
    const y = j * 2 - 2, h = z + 7 - j;
    const edge: V3 = [-8, y * 1.3, h - 1 + side * stride];
    m.cap(Part.Extra, [2, y, z + 9], edge, 1.5, cloth);
    m.cap(Part.Extra, edge, [-12 - j * 3, y * 2, h - 2 + 1.5 * Math.sin(t + j)], 1, j ? cloth : rim, true);
  }
  const shoulder = (s: number): V3 => [3, s * 4.6, z + 8];
  m.cap(Part.ArmL, shoulder(side), [8, 5 * side, z + 3], 1.63, mail);
  m.disk(Part.ItemL, [10.5, 5.4 * side, z + 4], [1, 0.32 * side, 0.08], 6.65, 2,
    (_, y, h, r) => r > 0.86 ? rim : r < 0.31 ? bronze : Math.abs(h - z - 4) < 0.94 || Math.abs(y - 5 * side) < 0.94 ? mail : cloth);
  const elbow: V3 = [1 + side * stride, -5 * side, z + 3], hand: V3 = [6, -5 * side, z + 4.4];
  m.cap(Part.ArmR, shoulder(-side), elbow, 1.73, mail);
  m.cap(Part.ArmR, elbow, hand, 1.32, rim);
  m.cap(Part.ItemR, [-6, -5 * side, z + 3], [16, -5 * side, z + 6], 0.97, ash);
  m.cap(Part.ItemR, [15, -5 * side, z + 6], [19, -5 * side, z + 6.5], 2.16, (x) => x > 19 ? rim : mail);
  return models[id] = m;
}
