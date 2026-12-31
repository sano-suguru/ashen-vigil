import { Model } from '../kit';

// 重い装束のまま仰向けに倒れる人。かかとを支点に返り、足が滑って腰から着く。
// 厚い鐘や背負い物を床に埋めないよう、回した立体の一番低い位置を測る。
export function fallBack(m: Model, angle: number): Model {
  const { r, mats, c, d, w, h } = m;
  const out = new Model(r, mats, w * 0.5 / r, h / r);
  const s = Math.sin(angle), co = Math.cos(angle);
  let floor = Infinity, top = 0;
  // 回転軸に平行な列はまとめて調べる。空の列を足元に数えない。
  for (let k = 0; k < h; k++) for (let j = 0; j < d; j++) {
    const off = m.idx(0, j, k);
    for (let i = off; i < off + w; i++) if (m.mat[i]) {
      floor = Math.min(floor, (j - c) * s + k * co);
      top = k;
      break;
    }
  }
  const slide = s * s * s * (top + 1) * 0.5;
  for (let k = 0; k < h; k++) for (let j = 0; j < d; j++) {
    const y = j - c - slide, z = k + floor;
    const from = Math.round(y * co + z * s + c), level = Math.round(z * co - y * s);
    if (from < 0 || from >= d || level < 0 || level >= h) continue;
    const a = m.idx(0, from, level), b = out.idx(0, j, k);
    for (let i = 0; i < w; i++) if (m.mat[a + i]) {
      out.mat[b + i] = m.mat[a + i];
      out.thin[b + i] = m.thin[a + i];
      out.part[b + i] = m.part[a + i];
    }
  }
  for (const { p: [x, y, z], n, mat } of m.features) out.features.push({
    p: [x, y * co - z * s + slide / r, z * co + y * s - floor / r],
    n: [n[0], n[1] * co - n[2] * s, n[2] * co + n[1] * s], mat,
  });
  return out;
}
