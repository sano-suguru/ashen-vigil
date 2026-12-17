// 宙を舞う塵と降る灰の濃さ（設計書 §15「置き場所の決まり」の 3）：一様に散らさず、原因のある所に濃く出す。
import { describe, expect, test } from 'vitest';
import { ashAt as ashAt_, dustAt as dustAt_ } from '../../src/render/airborne';
import { B_ASH } from '../../src/world/terrain';
import { G_ROAD, G_GRASS, G_FOREST, G_WATER, G_FIELD, G_SWAMP } from '../../src/world/world';
import { WORLD_W, WORLD_H } from '../../src/game/constants';
import { newGame } from '../helpers/game';

// 重いループの中で import した値を読まないよう、ローカル変数にコピーする（AGENTS.md）。
const ROAD = G_ROAD, GRASS = G_GRASS, FOREST = G_FOREST, WATER = G_WATER, FIELD = G_FIELD, SWAMP = G_SWAMP, ASH = B_ASH;
const WW = WORLD_W, WH = WORLD_H;
const ashAt = ashAt_, dustAt = dustAt_;

/** 世界を決まった間隔で歩いた点（乱数は引かない）。 */
function grid(step: number): [number, number][] {
  const out: [number, number][] = [];
  for (let y = step / 2; y < WH; y += step) for (let x = step / 2; x < WW; x += step) out.push([x, y]);
  return out;
}

describe('塵', () => {
  test('森・水・沼の上では舞わず、道と畑の上は草地より濃い', () => {
    const w = newGame().world;
    const sum = new Map<number, { s: number; n: number }>();
    for (const [x, y] of grid(13)) {
      const gr = w.groundAt(x, y), d = dustAt(w, x, y);
      if (gr === FOREST || gr === WATER || gr === SWAMP) expect(d).toBe(0);
      const e = sum.get(gr) ?? { s: 0, n: 0 };
      e.s += d; e.n++;
      sum.set(gr, e);
    }
    const avg = (gr: number) => { const e = sum.get(gr)!; return e.s / e.n; };
    expect(avg(ROAD)).toBeGreaterThan(avg(GRASS) * 3);
    expect(avg(FIELD)).toBeGreaterThan(avg(GRASS) * 3);
  });

  test('同じ道の上にも、濃い所と薄い所がある（大きなうねり）', () => {
    const w = newGame().world;
    let none = 0, thick = 0;
    for (const [x, y] of grid(11)) {
      if (w.groundAt(x, y) !== ROAD) continue;
      const d = dustAt(w, x, y);
      if (d < 0.2) none++;
      else if (d > 0.7) thick++;
    }
    expect(none).toBeGreaterThan(50);
    expect(thick).toBeGreaterThan(50);
  });
});

describe('灰', () => {
  test('灰の荒野の中は降り、荒野から遠い所は降らない。灰の降り続く世界はどこでも降り、荒野の中ほど濃い', () => {
    const w = newGame().world;
    let inside = 0, insideN = 0, far = 0, farN = 0, farAlways = 0;
    // 荒野が風上へ運ぶ遠さ（320 と、ならした幅）より十分遠くまで、まわりに荒野がない点を「遠い」とする。
    // 8 のマスごとに荒野かを数え、縦横 R マスの四角の中に荒野があるかを、行と列の二度に分けて広げる。
    const C = 8, R = 70, cols = Math.ceil(WW / C), rows = Math.ceil(WH / C);
    const ash = new Uint8Array(cols * rows), row = new Uint8Array(cols * rows), near = new Uint8Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) ash[i + j * cols] = w.biomeAt((i + 0.5) * C, (j + 0.5) * C) === ASH ? 1 : 0;
    for (let j = 0; j < rows; j++) { let last = -1e9; for (let i = 0; i < cols; i++) { if (ash[i + j * cols]) last = i; if (i - last <= R) row[i + j * cols] = 1; } last = 1e9; for (let i = cols - 1; i >= 0; i--) { if (ash[i + j * cols]) last = i; if (last - i <= R) row[i + j * cols] = 1; } }
    for (let i = 0; i < cols; i++) { let last = -1e9; for (let j = 0; j < rows; j++) { if (row[i + j * cols]) last = j; if (j - last <= R) near[i + j * cols] = 1; } last = 1e9; for (let j = rows - 1; j >= 0; j--) { if (row[i + j * cols]) last = j; if (last - j <= R) near[i + j * cols] = 1; } }
    for (const [x, y] of grid(40)) {
      const isNear = near[Math.floor(x / C) + Math.floor(y / C) * cols] === 1;
      if (w.biomeAt(x, y) === ASH) { inside += ashAt(w, x, y, 0.4, false); insideN++; }
      else if (!isNear) {
        far += ashAt(w, x, y, 0.4, false);
        farAlways += ashAt(w, x, y, 0.4, true);
        farN++;
      }
    }
    expect(insideN).toBeGreaterThan(50);
    expect(farN).toBeGreaterThan(50);
    expect(inside / insideN).toBeGreaterThan(0.2);
    expect(far).toBe(0);
    expect(farAlways / farN).toBeGreaterThan(0.03);
    expect(farAlways / farN).toBeLessThan(inside / insideN);
  });

  test('荒野の外では、風下の側に降り、風上の側には降らない', () => {
    const w = newGame().world;
    let down = 0, downN = 0, up = 0, upN = 0;
    for (const wind of [0, Math.PI / 4, Math.PI / 2, 2.4, Math.PI, -2.3, -Math.PI / 2, -Math.PI / 4]) {
      const cx = Math.cos(wind), cy = Math.sin(wind);
      for (const [x, y] of grid(24)) {
        if (w.biomeAt(x, y) === ASH) continue;
        const upwindAsh = w.biomeAt(x - cx * 150, y - cy * 150) === ASH;
        const downwindAsh = w.biomeAt(x + cx * 150, y + cy * 150) === ASH;
        // 荒野の縁の、片側にだけ荒野がある点で比べる。
        if (upwindAsh && !downwindAsh) { down += ashAt(w, x, y, wind, false); downN++; }
        else if (downwindAsh && !upwindAsh) {
          // 風上をたどって、運ばれる遠さ（320）まで荒野がない点だけ。
          // 風上へ運ばれる遠さまでの帯（ならした幅だけ横にも広い）に、荒野がない点だけ。
          let clear = true;
          for (let d = 0; d <= 420 && clear; d += 8) for (let o = -88; o <= 88 && clear; o += 8) clear = w.biomeAt(x - cx * d - cy * o, y - cy * d + cx * o) !== ASH;
          if (clear) { up += ashAt(w, x, y, wind, false); upN++; }
        }
      }
    }
    expect(downN).toBeGreaterThan(20);
    expect(upN).toBeGreaterThan(20);
    expect(down / downN).toBeGreaterThan(0.05);
    expect(up).toBe(0);
  });

  test('灰は風に沿った筋で降る（風を横切ると濃さが大きく変わり、風に沿っては変わりにくい）', () => {
    const w = newGame().world;
    const wind = 0.6, cx = Math.cos(wind), cy = Math.sin(wind);
    let across = 0, along = 0, n = 0;
    for (const [x, y] of grid(60)) {
      if (w.biomeAt(x, y) !== ASH) continue;
      // 隣の点も荒野の中にある所だけで比べる（荒野の縁で濃さが変わる分を混ぜない）。
      const a = [x - cy * 40, y + cx * 40], b = [x + cx * 40, y + cy * 40];
      if (w.biomeAt(a[0], a[1]) !== ASH || w.biomeAt(b[0], b[1]) !== ASH) continue;
      const here = ashAt(w, x, y, wind, true);
      across += Math.abs(ashAt(w, a[0], a[1], wind, true) - here);
      along += Math.abs(ashAt(w, b[0], b[1], wind, true) - here);
      n++;
    }
    expect(n).toBeGreaterThan(30);
    expect(across).toBeGreaterThan(along * 2.5);
  });

  test('地図の外には灰も塵も出さない', () => {
    const w = newGame().world;
    for (const [x, y] of [[-5, 100], [100, -5], [WW + 5, 100], [100, WH + 5]]) {
      expect(dustAt(w, x, y)).toBe(0);
      expect(ashAt(w, x, y, 0.3, true)).toBe(0);
    }
  });

  test('荒野の外の風下では、離れるほどなめらかに薄くなる（決まった遠さで段にならない）', () => {
    const w = newGame().world;
    const wind = 0.9, cx = Math.cos(wind), cy = Math.sin(wind);
    let lines = 0, maxJump = 0;
    for (const [x, y] of grid(30)) {
      // 荒野の縁で、すぐ風下が荒野でない点から、風下へ 400 まで進む。
      if (w.biomeAt(x, y) !== ASH || w.biomeAt(x + cx * 10, y + cy * 10) === ASH) continue;
      let prev = -1, ok = true;
      for (let d = 10; d <= 400 && ok; d += 5) {
        const px = x + cx * d, py = y + cy * d;
        if (px < 0 || py < 0 || px >= WW || py >= WH || w.biomeAt(px, py) === ASH) { ok = false; break; }
        const a = ashAt(w, px, py, wind, false);
        if (prev >= 0) maxJump = Math.max(maxJump, Math.abs(a - prev));
        prev = a;
      }
      if (ok) lines++;
    }
    expect(lines).toBeGreaterThan(10);
    expect(maxJump).toBeLessThan(0.1);
  });
});
