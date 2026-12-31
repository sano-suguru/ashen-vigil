// 付着した物だけを描き、敵の外周や攻撃の予兆には色をかぶせない。
import { cel, Sheet, type Cel } from './cels';

/** 出血。裾から筋を引いて落ちる。走り出すと傷が開き、滴る間隔も縮む。 */
export function bloodDrop(time: number, moving: boolean): Cel | null {
  const k = Math.floor(time * (moving ? 18 : 11)) % 9;
  return cel('wound|' + k, () => {
    const s = new Sheet(0, 4, 4, 9);
    const y = [0, 0, 0, 1, 2, 3, 5, 7, 8][k];
    s.dot(0, -2, 0x481320); s.dot(-1, -1, 0x9e1919);
    s.dot(-1, 0, 0x69121a); s.dot(0, -1, 0xe93820);
    if (k < 5) for (let j = 0; j <= y; j++) s.dot(0, j, 0xb3251a);
    if (k === 8) {
      s.dot(-1, 8, 0x561016); s.dot(0, 8, 0x901421);
      s.dot(1, 8, 0x450f14); s.dot(2, 7, 0xd33825);
    } else if (k > 0) {
      s.dot(-1, y, 0x56101c); s.dot(0, y, 0xff8866);
      s.dot(0, y + 1, 0xe91b17); s.dot(1, y + 1, 0x711419);
      s.dot(0, y + 2, 0x470c0c);
    }
    return s;
  });
}

/** 油は重く黒い。布に染みた所からゆっくり伝い、端に空が映る。 */
export function tar(time: number): Cel | null {
  const k = Math.floor(time * 8) % 12;
  return cel('oil-stain|' + k, () => {
    const s = new Sheet(0, 5, 4, 9);
    for (let x = -2; x <= 2; x++) {
      const len = [2, 5, 3, 4 + Math.floor(k / 3), 2][x + 2];
      for (let j = 0; j < len; j++) {
        const offset = x + (j > 3 ? 0 : 1);
        const edge = x === -2 || x === 2 || j + 1 === len;
        s.dot(offset, j - 1, edge ? 0x160f18 : 0x2c232e);
      }
    }
    s.dot(0, -2, 0x191325); s.dot(2, -2, 0x956230);
    s.dot(0, -1, 0xd49236); s.dot(-1, 0, 0x89542c);
    const y = -1 + Math.floor(k / 2);
    s.dot(1, y, 0xfff1c6);
    s.dot(y > 2 ? 0 : 2, y + 1, 0xd8922c);
    s.dot(-1, k < 6 ? 2 : 3, 0xcd8c35);
    if (k > 8) s.dot(1, k - 3, 0x34242c);
    return s;
  });
}

/** 腐った傷には蠅が寄る。片方が肌に留まる時、もう片方が背から回り込む。 */
export function carrion(time: number): Cel | null {
  const k = Math.floor(time * 14) % 16;
  return cel('carrion|' + k, () => {
    const s = new Sheet(0, 13, 6, 5);
    s.dot(-1, 0, 0x39401d); s.dot(1, -1, 0x555423);
    s.dot(0, -1, 0xb2b438); s.dot(0, 0, 0x6b7b1e); s.dot(0, 1, 0x2b2f13);
    for (let i = 0; i < 2; i++) {
      const f = (k + 8 * i) % 16;
      const x = (i ? -1 : 1) * [0, 0, 0, 2, 4, 7, 9, 8, 7, 8, 9, 10, 9, 6, 3, 1][f];
      const y = [-1, -1, -1, -3, -4, -4, -3, -1, 0, 1, -1, -2, 0, 2, 1, -1][f] + i * 2;
      s.dot(x, y, 0x171413); s.dot(x + 1, y, 0x222813); s.dot(x + 1, y + 1, 0x080a07);
      s.dot(x + (f % 2), y - 1, 0xe9e7ae);
      if (f > 2) s.dot(x + (f % 2 ? -1 : 2), y, 0x99ac60);
    }
    return s;
  });
}

/** 弾を受けられる間だけ胸に掛かる盾形の小さな聖印。受けた後も頭上の追撃の印は残る。 */
const seal = [
  '..kkekk..',
  'kkeeweekk',
  'keaaweaek',
  'kdaeweadk',
  'kdwwwwwdk',
  'kdaeweadk',
  '.kdawaek.',
  '.kdawaek.',
  '..kdwdk..',
  '...kek...',
  '....k....',
];
const dyes: Record<string, number> = { k: 0x241523, e: 0xe1ab50, a: 0x742628, d: 0x9c662e, w: 0xfff2c8 };
function shield(s: Sheet, k: number): void {
  seal.forEach((line, y) => [...line].forEach((key, x) => {
    if (key === '.' || k > 1 && Math.abs(x - 4) + y % 3 < k - 1) return;
    const side = x < 4 || x === 4 && y < 4 ? -1 : 1;
    s.dot(x - 4 + k * side, y - 5 + Math.floor(k * (k - 3) * 0.65 + k * side * 0.25), dyes[key]);
  }));
}
export function sealCel(): Cel | null {
  return cel('intercession', () => {
    const s = new Sheet(0, 6, 9, 6);
    shield(s, 0);
    return s;
  });
}

export function breakSeal(s: Sheet, frame: number): void {
  if (frame < 6) shield(s, frame);
  for (let i = 0; i < 6; i++) {
    const d = i % 2 ? 1 : -1;
    const x = d * (4 + Math.round(frame * (1 + i % 3) * 0.85));
    const y = Math.round((i % 3 - 1.6) * frame * 1.7 + frame * frame * 0.24);
    s.dot(x, y, 0xefba5f);
    if (frame < 4) s.dot(x - d, y, 0xfff5ce, 0.35);
  }
}
