import { describe, expect, test } from 'vitest';
import { buildModel, WATCHTOWER_PARAPET_TOP } from '../../src/art/models';
import { MAT, matOf } from '../../src/render/voxel';

describe('見張り台のモデル', () => {
  test('見張り台の床は板の印を持ち、火籠の下は煤けて、人の歩く真ん中より暗い', () => {
    const m = buildModel('watchtower', 0);
    // 床の高さは、上に何もない真ん中で求める（火籠の下は柱が立っている）。
    let dz = m.h - 1;
    while (dz > 0 && !m.get(7, 7, dz)) dz--;
    const lum = (v: number): number => ((v >> 16) & 255) + ((v >> 8) & 255) + (v & 255);
    expect(matOf(m.get(7, 7, dz))).toBe(MAT.board);
    expect(matOf(m.get(4, 4, dz))).toBe(MAT.board);
    // 歩く所の明るい方は、継ぎ目でない板の数枚の平均で比べる（継ぎ目は暗い）。
    const walk = [6, 7, 8, 9].map((y) => lum(m.get(7, y, dz))).sort((a, b) => b - a).slice(0, 3);
    expect(lum(m.get(4, 4, dz))).toBeLessThan((walk.reduce((a, b) => a + b) / 3) * 0.7);
  });

  test('見張り台の北の胸壁は、雨の集まる角の近くで手すりの下の板が朽ちて欠けている', () => {
    const m = buildModel('watchtower', 0);
    // 手すり（胸壁のいちばん上）の一つ下の段で、北の面（y 1）の角寄り（x 3..5・10..12）に欠けがある。
    const gap = (x: number): boolean => !m.get(x, 1, WATCHTOWER_PARAPET_TOP - 1);
    // 角にいちばん近い板はいつも欠け、見張り口の脇（x 6・9）は残る。
    expect(gap(3) && gap(12)).toBe(true);
    expect(gap(6) || gap(9)).toBe(false);
  });
});
