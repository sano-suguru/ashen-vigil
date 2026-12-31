// 聖都の小物のモデル（src/art/holycity.ts）：揺らぎを、でたらめに散らさず原因から付ける。
import { describe, expect, test } from 'vitest';
import { CITYSET, LINEN_FRAMES, LINEN_START } from '../../src/world/land/cityset';
import { REMNANT } from '../../src/world/land/remnantset';
import { buildModel } from '../../src/art/models';

describe('聖都の小物', () => {
  test('地下墓所の碑は肩と頭が向こうまで抜ける。黒く塗られた人影ではない', () => {
    const m = buildModel('remnantset', REMNANT.hollowStone);
    const opening = (z: number) => {
      let width = 0;
      for (let x = m.w >> 1; x < m.w; x++) {
        let through = true;
        for (let y = 0; y < m.d; y++) if (m.get(x, y, z)) through = false;
        if (!through) break;
        width++;
      }
      return width;
    };
    expect(opening(14)).toBe(0);
    expect(opening(22)).toBeGreaterThan(opening(35));
    expect(opening(35)).toBeGreaterThan(opening(29));
    expect(opening(29)).toBeGreaterThan(0);
    expect(opening(41)).toBe(0);
  });

  test('捨てられた露店の布は、風を受ける前と両脇の縁ほど裂け、奥の中ほどは裂けない', () => {
    for (let v = 0; v < 4; v++) {
      const m = buildModel('stall', v);
      // 布の屋根は z 9..12（y 11 は垂れた布と重なるので、前は y 10 で見る）。柱 (x, y) に布が一枚でも残っているか。
      const cloth = (x: number, y: number): boolean => { for (let z = 9; z <= 12; z++) if (m.get(x, y, z)) return true; return false; };
      let front = 0, back = 0;
      for (let x = 2; x <= 13; x++) { if (!cloth(x, 10)) front++; if (!cloth(x, 3)) back++; }
      expect(front, `${v}`).toBeGreaterThan(back);
    }
  });

  test('風で十二通りに裾が揺れても支柱と竿は動かず、めくると下が開く', () => {
    const fixed = buildModel('cityset', CITYSET.sheets);
    const hems = new Set<string>();
    for (let i = 0; i < LINEN_FRAMES; i++) {
      const m = buildModel('cityset', LINEN_START + i);
      for (const x of [2, 43]) for (let z = 0; z <= 31; z++) expect(m.get(x, 9, z)).toBe(fixed.get(x, 9, z));
      for (const y of [3, 10, 16]) for (let x = 3; x < 44; x++) {
        const z = 29 - Math.round(Math.sin(((x - 3) / 40) * 3.14) * 2);
        expect(m.get(x, y, z)).toBe(fixed.get(x, y, z));
      }
      const hem: number[] = [];
      for (let x = 10; x <= 34; x++) for (let y = 0; y < 20; y++) if (m.get(x, y, 8)) hem.push(x * 20 + y);
      expect(hem.length).toBeGreaterThan(10);
      hems.add(hem.join(','));
    }
    expect(hems.size).toBe(LINEN_FRAMES);
    const m = buildModel('cityset', CITYSET.gathered);
    for (let x = 10; x <= 34; x++) for (let y = 0; y < 20; y++) expect(m.get(x, y, 8)).toBe(0);
  });

  test('柱廊の円柱の鼓石の継ぎ目は、柱ごとに違う高さにある', () => {
    const m = buildModel('colonnade', 0);
    // 円柱の芯（x 4・12・20、y 4）を縦に辿り、暗い継ぎ目の高さを集める。
    const lum = (c: number): number => ((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255);
    const joints = (x: number): string => {
      const zs: number[] = [];
      for (let z = 5; z < 28; z++) if (lum(m.get(x, 4, z)) < lum(m.get(x, 4, z - 1)) * 0.92 && lum(m.get(x, 4, z)) < lum(m.get(x, 4, z + 1)) * 0.92) zs.push(z);
      return zs.join(',');
    };
    expect(new Set([joints(4), joints(12), joints(20)]).size).toBeGreaterThan(1);
  });
});
