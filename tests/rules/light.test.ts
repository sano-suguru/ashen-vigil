// 灯りの色：色は光る物ごとに選び、死霊を弱らせるかも光る物ごとに決める。設計書 §10。
import { describe, expect, test } from 'vitest';
import { lightSources, lightAt, nextLightFrame, SMITHY_FORGE_X, SMITHY_FORGE_Y, towerFire, TOWER_FIRE_X, TOWER_FIRE_Y, TOWER_FIRE_Z } from '../../src/game/light';
import { findSpot } from '../../src/game/village';
import { buildModel, MODEL_VARIANTS } from '../../src/art/models';
import { MODEL_DATA } from '../../src/game/footprint-data';
import { newGame, run, toDay, toDusk, emptyWorld } from '../helpers/game';
import { wraithDim } from '../../src/game/undead';
import { CHAPEL_WINDOWS, BUILDING_SCALE } from '../../src/game/constants';
import { FOOT_MIN_H } from '../../src/game/footprint';

const fresh = (g: Parameters<typeof lightSources>[0]) => { nextLightFrame(g, true); return lightSources(g); };

describe('死者は光の源にならない', () => {
  test('夜の死霊は灯りを出さない（ユーザーと決めた：光らせない方が自然だった）', () => {
    const g = newGame();
    emptyWorld(g, true);
    toDusk(g);
    run(g, 120, { until: () => g.night });
    const x = g.home.x + 900, y = g.home.y;
    const w = g.spawnUndead('wraith', x, y, 0);
    g.body.x = x + 300; g.body.y = y;
    expect(fresh(g).some((o) => Math.hypot(o.x - w.x, o.y - w.y) < 1)).toBe(false);
    expect(lightAt(g, w.x, w.y)).toBe(0);
  });
});

describe('祈りと浄めの灯り', () => {
  test('聖堂・浄めた祭壇・鍛冶場の色の灯りは、夜だけ光る（昼は光らない）', () => {
    const g = newGame();
    run(g, 0.1);
    const ch = g.bOf(g.home).find((b) => b.type === 'chapel')!;
    expect(fresh(g).find((o) => o.x === ch.doorX && o.y === ch.doorY - 6)!.night).toBe(true);
    const sm = g.bOf(g.home).find((b) => b.type === 'smithy');
    if (sm) for (const o of fresh(g)) if (Math.hypot(o.x - sm.x, o.y - sm.y) < sm.w) expect(o.night).toBe(true);
  });

  test('聖堂の灯りは金色で、夜は灯る色ガラスの窓ごとに赤と青が窓の外へ落ちる（死霊は弱らない）', () => {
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
    expect(glass).toHaveLength(CHAPEL_WINDOWS.length);
    for (const o of glass) {
      // 窓の外向きの側の地面に落ち、隣の家まで届くほど大きくない。
      expect((o.x - o.pane!.x) * o.pane!.nx + (o.y - o.pane!.y) * o.pane!.ny).toBeGreaterThan(0);
      expect(o.r).toBeLessThan(40);
    }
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

describe('灯りと死霊（§19・§36）', () => {
  test('灯りの中では、死霊の啜る力が弱まる', () => {
    expect(wraithDim(0)).toBe(1);
    expect(wraithDim(1)).toBeLessThan(0.3);
    expect(wraithDim(0.5)).toBeLessThan(wraithDim(0.2));
  });
});

describe('見張り台の火籠', () => {
  test('薪をくべた夜だけ灯る（木材がなく灯らない夜と、昼は光らない）', () => {
    const g = newGame();
    const sp = findSpot(g, g.home, 'watchtower')!;
    const t = g.addBuilding(g.home, 'watchtower', sp.x, sp.y, 0, true);
    g.body.x = t.x; g.body.y = t.y + 40;
    const f = towerFire(t);
    const lit = () => fresh(g).some((o) => o.x === f.x && o.y === f.y && o.fire);
    toDay(g);
    run(g, 15); // 朝の薄暗がり（火がまだ燃えている頃）を過ぎるまで
    t.unlit = false;
    expect(lit()).toBe(false);
    toDusk(g);
    t.unlit = false;
    expect(lit()).toBe(true);
    t.unlit = true;
    expect(lit()).toBe(false);
  });

  test('火は台の床ではなく、角の柱の先の火籠から上がる（模型の一つ目の灯りと表が同じ）', () => {
    const m = buildModel('watchtower', 0);
    expect([m.lights[0].x, m.lights[0].y, m.lights[0].z]).toEqual([...MODEL_DATA.watchtower.light!]);
    // 台の真ん中から外れ、胸壁より高い。
    expect(Math.hypot(TOWER_FIRE_X, TOWER_FIRE_Y)).toBeGreaterThan(5);
    expect(TOWER_FIRE_Z).toBeGreaterThan((29 + 4) * BUILDING_SCALE); // 床（29）と胸壁（+4）の高さは models.ts の watchtower
  });

  test('火籠は台の敷地の縁にはみ出さない（台の下の地面の升目を新しく塞がない）', () => {
    const m = buildModel('watchtower', 0);
    // 膝より低い物（脚の根元の石）は升目を塞がないので、膝より上だけを見る。
    for (let z = FOOT_MIN_H; z < m.h; z++)
      for (let i = 0; i < m.w; i++) {
        expect(m.get(i, 0, z), `x${i} z${z}`).toBe(0);
        expect(m.get(0, i, z), `y${i} z${z}`).toBe(0);
      }
  });
});

describe('鍛冶場の炉の灯り', () => {
  test('どの段の模型も、炉の火（一つ目の灯り）と大きさが表と同じ（表は一つ目の型から作る）', () => {
    for (let v = 0; v < MODEL_VARIANTS.smithy; v++) {
      const m = buildModel('smithy', v);
      expect([m.w, m.d], `${v}`).toEqual([...MODEL_DATA.smithy.size]);
      expect([m.lights[0].x, m.lights[0].y, m.lights[0].z], `${v}`).toEqual([...MODEL_DATA.smithy.light!]);
    }
  });

  test('炉の火は、鍛冶屋がいれば灯り、いなければ消える（打っている間は灯る）', () => {
    const g = newGame();
    run(g, 0.1);
    let sm = g.bOf(g.home).find((b) => b.type === 'smithy');
    if (!sm) { const sp = findSpot(g, g.home, 'smithy')!; sm = g.addBuilding(g.home, 'smithy', sp.x, sp.y, 0, true); }
    g.body.x = sm.doorX; g.body.y = sm.doorY + 10;
    const fx = sm.x + Math.cos(sm.rot) * SMITHY_FORGE_X - Math.sin(sm.rot) * SMITHY_FORGE_Y;
    const fy = sm.y + Math.sin(sm.rot) * SMITHY_FORGE_X + Math.cos(sm.rot) * SMITHY_FORGE_Y;
    const forgeLit = () => fresh(g).some((o) => Math.hypot(o.x - fx, o.y - fy) < 1);
    const adults = g.rOf(g.home).filter((r) => r.age >= 15);
    for (const r of adults) if (r.job === 'blacksmith') r.job = 'gatherer';
    g.home.forge = null;
    expect(forgeLit()).toBe(false);
    adults.find((r) => r.job !== 'priest')!.job = 'blacksmith';
    expect(forgeLit()).toBe(true);
    for (const r of adults) if (r.job === 'blacksmith') r.job = 'gatherer';
    g.home.forge = { slot: 'sword', level: 1, t: 0, total: 180 };
    expect(forgeLit()).toBe(true);
    // 鍛冶屋がいなくても、主人公が自分で打っている間は灯る。
    g.home.forge = null;
    g.body.channel = { kind: 'forge', id: g.home.id, t: 0, total: 60 };
    expect(forgeLit()).toBe(true);
    g.body.channel = null;
    expect(forgeLit()).toBe(false);
  });
});

describe('灯りの一覧の作り置き', () => {
  test('作り置きはゲームごと：ほかのゲームが進んでも、自分の一覧は作り直さない（一つで進めた時と同じ道筋になる）', () => {
    // 以前は作り置きと作り直す刻みをモジュールが一つだけ持ち、二つのゲームを交互に進めると互いの一覧を捨て合っていた。
    const a = newGame(), b = newGame();
    const mine = lightSources(a, true);
    nextLightFrame(b, true);
    lightSources(b, true);
    expect(lightSources(a, true), 'ほかのゲームの刻みでは作り直さない').toBe(mine);
    nextLightFrame(a, true);
    expect(lightSources(a, true), '自分の刻みでは作り直す').not.toBe(mine);
  });
});
