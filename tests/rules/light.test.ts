// 灯りの色：暖色は人の火（死霊を弱らせる）、寒色と異様な色は死者と穢れ（弱らせない）。設計書 §10。
import { describe, expect, test } from 'vitest';
import { lightSources, lightAt, nextLightFrame } from '../../src/game/light';
import { newGame, run, toDusk, toDay, emptyWorld } from '../helpers/game';

const fresh = (g: Parameters<typeof lightSources>[0]) => { nextLightFrame(); return lightSources(g); };

describe('死者の冷たい光', () => {
  test('死霊は夜だけ青紫に光り、その光は死霊を弱らせない', () => {
    const g = newGame();
    emptyWorld(g, true);
    toDusk(g);
    run(g, 120, { until: () => g.night });
    const x = g.home.x + 900, y = g.home.y;
    const w = g.spawnUndead('wraith', x, y, 0);
    g.body.x = x + 300; g.body.y = y;
    const l = fresh(g).find((o) => o.x === w.x && o.y === w.y);
    expect(l).toBeDefined();
    expect(l!.power).toBe(0);
    expect(l!.color![2]).toBeGreaterThan(l!.color![0]); // 青が勝つ
    expect(lightAt(g, w.x, w.y)).toBe(0);
  });

  test('昼の死霊は光らない', () => {
    const g = newGame();
    toDay(g);
    const w = g.spawnUndead('wraith', g.home.x + 900, g.home.y, 0);
    expect(fresh(g).some((o) => o.x === w.x && o.y === w.y)).toBe(false);
  });
});

describe('祈りと浄めの灯り', () => {
  test('聖堂の灯りは金色で、夜は色ガラスの赤と青が両脇に落ちる（死霊は弱らない）', () => {
    const g = newGame();
    run(g, 0.1);
    const ch = g.bOf(g.home).find((b) => b.type === 'chapel')!;
    toDusk(g);
    run(g, 120, { until: () => g.night });
    const ls = fresh(g);
    const main = ls.find((o) => o.x === ch.doorX && o.y === ch.doorY - 6)!;
    expect(main.color![0]).toBeGreaterThan(main.color![2]); // 金色（赤と緑が勝つ）
    expect(main.power).toBeGreaterThan(0);
    const glass = ls.filter((o) => o.night && o.power === 0 && Math.hypot(o.x - ch.x, o.y - ch.y) < ch.w);
    expect(glass).toHaveLength(2);
    expect(glass.some((o) => o.color![0] > o.color![2])).toBe(true);
    expect(glass.some((o) => o.color![2] > o.color![0])).toBe(true);
  });

  test('浄めた祭壇には青白い光が残り、穢れた祭壇は病んだ緑', () => {
    const g = newGame();
    const s = g.world.sites.find((o) => o.kind === 'ruin')!;
    g.body.x = s.altarX + 100; g.body.y = s.altarY;
    const sick = fresh(g).find((o) => o.x === s.altarX && o.y === s.altarY)!;
    expect(sick.color![1]).toBeGreaterThan(sick.color![2]);
    s.purified = true;
    const st = g.siteState[s.id];
    st.miasma = 0;
    const clean = fresh(g).find((o) => o.x === s.altarX && o.y === s.altarY);
    expect(clean).toBeDefined();
    expect(clean!.color![2]).toBeGreaterThan(clean!.color![0]);
    expect(clean!.power).toBe(0);
  });
});
