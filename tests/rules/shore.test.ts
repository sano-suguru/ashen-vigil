// 水の見た目の値：速さと色の寄り（設計書 §48「見た目」。render/shore.ts）。
import { describe, expect, test } from 'vitest';
import { riverLooks, shoreAt, newShore, waterColor, OUT } from '../../src/render/shore';
import { CELL, GRID_W } from '../../src/game/constants';
import { newGame } from '../helpers/game';

describe('水の見た目の値', () => {
  const w = newGame(7).world;
  const L = riverLooks(w);

  test('速さは川に沿って変わり、速い所（白波）も遅い所（澱み）もある', () => {
    const all = L.rivers.flatMap((r) => Array.from(r.speed));
    expect(all.filter((v) => v > 0.6).length).toBeGreaterThan(0);
    expect(all.filter((v) => v < 0.2).length).toBeGreaterThan(0);
  });

  test('湖の中を抜ける所は流れがない', () => {
    let seen = 0;
    w.rivers.forEach((r, ri) =>
      r.pts.forEach((p, i) => {
        if (w.water.nearLake(p.x, p.y) < 0) return;
        seen++;
        expect(L.rivers[ri].speed[i]).toBe(0);
      }),
    );
    expect(seen).toBeGreaterThan(0);
  });

  test('支流の色は合流のすぐ下流で、支流の来た側にだけ残る', () => {
    const ri = L.rivers.findIndex((r) => r.plume.some((k, i) => i % 4 === 0 && k > 0.9));
    expect(ri).toBeGreaterThanOrEqual(0);
    const lk = L.rivers[ri], pts = w.rivers[ri].pts;
    const i = Array.from({ length: pts.length }, (_, k) => k).find((k) => lk.plume[k * 4] > 0.9)! + 1;
    const p = pts[i], a = pts[i - 1], b = pts[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y);
    // 流れに直角な向きの、支流の来た側（外積が正の側が (-fy, fx)）。
    const nx = (-(b.y - a.y) / l) * lk.side[i], ny = ((b.x - a.x) / l) * lk.side[i];
    const tint = (sgn: number) => { const s = shoreAt(w, p.x + nx * sgn * p.w * 0.6, p.y + ny * sgn * p.w * 0.6, newShore()); return [s.tr, s.tg, s.tb]; };
    const own = [lk.tint[i * 3], lk.tint[i * 3 + 1], lk.tint[i * 3 + 2]], trib = [lk.plume[i * 4 + 1], lk.plume[i * 4 + 2], lk.plume[i * 4 + 3]];
    const dist = (u: number[], v: number[]) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]);
    if (dist(own, trib) < 1) return; // 同じ色の水どうしなら違いは出ない
    expect(dist(tint(1), trib)).toBeLessThan(dist(tint(-1), trib));
  });

  test('湖の中を抜ける川は、湖の中では水の深さに筋を残さない（湖の岸からの深さだけで決まる）', () => {
    const s = newShore();
    let seen = 0;
    for (const r of w.rivers)
      for (const p of r.pts) {
        const k = Math.floor(p.x / CELL) + Math.floor(p.y / CELL) * GRID_W;
        if (w.water.lake[k] < 0 || w.water.lakeAt(p.x, p.y) > -12) continue; // 岸から離れた湖の中だけ
        seen++;
        shoreAt(w, p.x, p.y, s);
        expect(s.lake).toBe(true);
        expect(Math.abs(s.e - w.water.lakeAt(p.x, p.y))).toBeLessThan(0.5);
      }
    expect(seen).toBeGreaterThan(0);
  });

  test('睡蓮の葉は流れのない所（湖の岸寄り）に群れて出て、流れの速い所には出ない', () => {
    const s = newShore(), seed = w.seed;
    // 葉の色は暗い緑（緑が赤と青より強い）。
    const leafy = (x: number, y: number) => {
      shoreAt(w, x, y, s);
      if (s.e >= 0) return false;
      waterColor(s, false, x, y, 0.5, seed);
      return OUT[1] > OUT[0] + 15 && OUT[1] > OUT[2] + 15;
    };
    let lakeLeaf = 0, fastLeaf = 0, fastSeen = 0;
    for (const l of w.lakes)
      for (let a = 0; a < 6.28; a += 0.02)
        for (let d = 0.6; d < 1; d += 0.05) if (leafy(l.x + Math.cos(a) * l.r * d, l.y + Math.sin(a) * l.r * d)) lakeLeaf++;
    L.rivers.forEach((lk, ri) =>
      w.rivers[ri].pts.forEach((p, i) => {
        if (lk.speed[i] < 0.6) return;
        fastSeen++;
        for (let o = -0.5; o <= 0.5; o += 0.25) if (leafy(p.x + o * p.w, p.y)) fastLeaf++;
      }),
    );
    expect(lakeLeaf).toBeGreaterThan(0);
    expect(fastSeen).toBeGreaterThan(0);
    expect(fastLeaf).toBe(0);
  });
});
