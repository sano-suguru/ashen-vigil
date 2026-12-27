// 主人公の背を隠さないよう、肋骨の籠は手前と奥に分ける。欠けた数は骨の数と一致する。
import { cel, Sheet, type P3 } from './cels';
import { BONE, HOLY, STEEL } from './strikes';

const ink = 0x1c1617;
export function ribsCel(n: number, near: boolean, f: number) {
  return cel(`ribs|${n}|${+near}|${f % 12}`, () => {
    const s = new Sheet(0, 28, 36);
    for (let i = 0; i < n; i++) {
      const a = [0, 3, 1, 4, 2, 5][i] * Math.PI / 3 + f % 12 * Math.PI / 36;
      if ((Math.sin(a) >= 0) !== near) continue;
      const pts = Array.from({ length: 8 }, (_, j) => {
        const r = 18 + 4 * Math.sin(j * Math.PI / 7), u = a + j * 0.057 - 0.18;
        return [Math.cos(u) * r, Math.sin(u) * r, 26 - j * 3.18] as P3;
      });
      s.stroke(pts.map((p, j) => ({ p, w: 4.5 - j * 0.43 })), ink);
      s.stroke(pts.map((p, j) => ({ p, w: 3 - j * 0.38 })), BONE[2]);
      s.put(pts[0], ink, 0, 5, 5);
      s.put(pts[0], BONE[1], 0.14, 3, 3);
      s.line(pts[2], pts[4], BONE[0]);
    }
    return s;
  });
}

type Mark = 'diadem' | 'veil' | 'winding' | 'wing' | 'key';
export function funeralCel(kind: Mark, f: number) {
  const frame = f % 8;
  return cel(`funeral|${kind}|${frame}`, () => {
    const s = new Sheet(0, 19, 28);
    if (kind === 'diadem') {
      for (let i = -2; i <= 2; i++) {
        const x = i * 3, y = Math.abs(i) % 2 === 0 ? 6 : 4;
        s.line([x, 0, 0], [x * 1.25, 0, y], ink, 6, 2);
        s.line([x, 0, 0], [x * 1.25, 0, y], HOLY[3], 4, 1);
        s.put([x * 1.25, 0, y], HOLY[1], 0.24);
      }
      s.put([0, 0, 0], ink, 0, 15, 4);
      s.put([0, 0, 0], HOLY[2], 0.1, 13, 2);
      s.put([0, 0, 1], 0x942e1b, 0, 3, 4);
      s.put([-1, 0, 2], frame < 3 ? 0xff9b61 : 0xcf452a, 0.26, 1);
    } else if (kind === 'veil' || kind === 'wing') {
      const wing = kind === 'wing';
      for (const sign of [-1, 1]) {
        for (let j = 0; j <= 6; j++) {
          const x = 14 - j + Math.sin((frame + j) * Math.PI / 4) * 1.8;
          s.line([sign * x, 0, j * 3], [sign * (x + 3), 0, j * 3 + (wing ? 4 : 7)], wing ? STEEL[3] : 0x25192a, 4, 1);
          s.put([sign * (x + 2), 0, j * 3 + 1], wing ? STEEL[1] : 0xb59bbc, 0.19);
        }
      }
    } else if (kind === 'winding') {
      for (let i = -15; i <= 15; i++) {
        const j = Math.abs(i), h = Math.round(3.8 + Math.sin((i + frame) * Math.PI / 4) + Math.cos((i - frame) * Math.PI / 2));
        const z = 2 + 0.02 * j * j + Math.sin(i / 4 - frame * Math.PI / 4) * 1.6;
        s.put([i, 0, z], j % 5 ? 0x665443 : 0x3f3027, 0, 1, h + j % 4);
        s.put([i, 0, z + 0.6], j % 3 === 1 ? 0x92816b : 0xaca08b, 0, 1, h);
        if (j % 5 < 3) s.put([i, 0, z + 2], BONE[1]);
      }
    } else {
      s.line([-4, 0, -3], [4, 0, 4], ink, 4);
      s.line([-4, 0, -3], [4, 0, 4], HOLY[2], 2);
      s.put([4, 0, 4], HOLY[3], 0, 5);
      s.put([4, 0, 4], ink, 0, 3);
      s.put([-2, 0, -4], HOLY[1], 0.2, 2);
    }
    return s;
  });
}
