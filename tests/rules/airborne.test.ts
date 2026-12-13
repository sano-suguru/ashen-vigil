// 宙を舞う塵と降る灰の濃さ（設計書 §15「置き場所の決まり」の 3）：一様に散らさず、原因のある所に濃く出す。
import { describe, expect, test } from 'vitest';
import { ashAt, dustAt } from '../../src/render/airborne';
import { B_ASH } from '../../src/world/terrain';
import { G_ROAD, G_GRASS, G_FOREST, G_WATER, G_FIELD, G_SWAMP } from '../../src/world/world';
import { WORLD_W, WORLD_H } from '../../src/game/constants';
import { newGame } from '../helpers/game';

// 重い繰り返しの中で読み込んだ値を読まないよう、手元に写す（CLAUDE.md）。
const ROAD = G_ROAD, GRASS = G_GRASS, FOREST = G_FOREST, WATER = G_WATER, FIELD = G_FIELD, SWAMP = G_SWAMP, ASH = B_ASH;
const WW = WORLD_W, WH = WORLD_H;

/** 世界を決まった間隔で歩いた点（くじは引かない）。 */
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
    for (const [x, y] of grid(40)) {
      // 荒野が風上へ運ぶ遠さ（320）より十分遠くまで、まわりに荒野がない点を「遠い」とする。
      let near = false;
      for (let r = 0; r <= 480 && !near; r += 20) for (let k = 0; k < 24 && !near; k++) near = w.biomeAt(x + Math.cos(k * 0.2618) * r, y + Math.sin(k * 0.2618) * r) === ASH;
      if (w.biomeAt(x, y) === ASH) { inside += ashAt(w, x, y, 0.4, 0.4, false); insideN++; }
      else if (!near) {
        far += ashAt(w, x, y, 0.4, 0.4, false);
        farAlways += ashAt(w, x, y, 0.4, 0.4, true);
        farN++;
      }
    }
    expect(insideN).toBeGreaterThan(50);
    expect(inside / insideN).toBeGreaterThan(0.2);
    expect(far).toBe(0);
    expect(farAlways / farN).toBeGreaterThan(0.03);
    expect(farAlways / farN).toBeLessThan(inside / insideN);
  });

  test('荒野の外では、風下の側に降り、風上の側には降らない', () => {
    const w = newGame().world;
    let down = 0, downN = 0, up = 0, upN = 0;
    for (const wind of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const cx = Math.cos(wind), cy = Math.sin(wind);
      for (const [x, y] of grid(24)) {
        if (w.biomeAt(x, y) === ASH) continue;
        const upwindAsh = w.biomeAt(x - cx * 150, y - cy * 150) === ASH;
        const downwindAsh = w.biomeAt(x + cx * 150, y + cy * 150) === ASH;
        // 荒野の縁の、片側にだけ荒野がある点で比べる。
        if (upwindAsh && !downwindAsh) { down += ashAt(w, x, y, wind, wind, false); downN++; }
        else if (downwindAsh && !upwindAsh && w.biomeAt(x - cx * 320, y - cy * 320) !== ASH) { up += ashAt(w, x, y, wind, wind, false); upN++; }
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
      const here = ashAt(w, x, y, wind, wind, true);
      across += Math.abs(ashAt(w, a[0], a[1], wind, wind, true) - here);
      along += Math.abs(ashAt(w, b[0], b[1], wind, wind, true) - here);
      n++;
    }
    expect(n).toBeGreaterThan(30);
    expect(across).toBeGreaterThan(along * 2.5);
  });

  test('筋はその日の風の向きで決まり、いまの風が移り変わる間も動かない（荒野の奥では、いまの風で濃さが変わらない）', () => {
    const w = newGame().world;
    let n = 0;
    for (const [x, y] of grid(50)) {
      let deep = true;
      for (let k = 0; k < 16 && deep; k++) deep = w.biomeAt(x + Math.cos(k * 0.39) * 340, y + Math.sin(k * 0.39) * 340) === ASH;
      if (!deep) continue;
      const a = ashAt(w, x, y, 0.2, 1.1, false);
      for (const wind of [0.5, 1.4, 2.9]) expect(ashAt(w, x, y, wind, 1.1, false)).toBe(a);
      n++;
    }
    expect(n).toBeGreaterThan(10);
  });
});
