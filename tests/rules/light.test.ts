// 灯りの色：色は光る物ごとに選び、死霊を弱らせるかも光る物ごとに決める。設計書 §10。
import { describe, expect, test } from 'vitest';
import { lightSources, lightAt, behindWall, nextLightFrame, SMITHY_FORGE_X, SMITHY_FORGE_Y, towerFire, TOWER_FIRE_X, TOWER_FIRE_Y, TOWER_FIRE_Z } from '../../src/game/light';
import { findSpot } from '../../src/game/village';
import { buildModel, MODEL_VARIANTS, WATCHTOWER_PARAPET_TOP, C } from '../../src/art/models';
import { MAT, matOf, LIT_PANE_HI } from '../../src/render/voxel';
import { homeWindowLight } from '../../src/render/windows';
import { bakePixels, ANGLE_STEPS } from '../../src/render/stack';
import { MODEL_DATA } from '../../src/game/footprint-data';
import { Rng } from '../../src/core/rng';
import { newGame, run, toDay, jumpToDusk, emptyWorld } from '../helpers/game';
import { wraithDim } from '../../src/game/undead';
import { CHAPEL_WINDOWS, BUILDING_SCALE, LAMP_CHAPEL, PROP_SCALE, CATHEDRAL_LANCETS } from '../../src/game/constants';
import { SPECIAL_IDS } from '../../src/world/specials';
import { LAMP_GLASS } from '../../src/art/landmarks';
import { FOOT_MIN_H } from '../../src/game/footprint';

const fresh = (g: Parameters<typeof lightSources>[0]) => { nextLightFrame(g, true); return lightSources(g); };

test('届かない灯りを省いても、範囲の端と重なる所の明るさは全ての灯りを調べた値に等しい', () => {
  const g = newGame();
  jumpToDusk(g);
  nextLightFrame(g, true);
  const lights = lightSources(g, true);
  expect(lights.some((l) => l.power > 0 && l.person)).toBe(true);
  expect(lights.some((l) => l.power > 0 && !l.person)).toBe(true);
  for (const l of lights.slice(0, 20)) {
    for (const [x, y] of [[l.x, l.y], [l.x + l.r, l.y], [l.x, l.y - l.r + 0.01], [l.x + l.r * 0.8, l.y + l.r * 0.8]]) {
      for (const fixed of [false, true]) {
        let best = 0;
        for (const a of lights) {
          if (fixed && a.person) continue;
          const d = Math.hypot(a.x - x, a.y - y);
          if (d < a.r && !behindWall(g, a.x, a.y, x, y)) best = Math.max(best, (1 - d / a.r) * a.power);
        }
        expect(lightAt(g, x, y, fixed)).toBe(Math.min(1, best));
      }
    }
  }
});

test('灯りを探す順と壁の遮りは、建物の追加・破損・撤去と昔の景色への切り替えに従う', () => {
  const g = newGame(), { x, y } = g.body;
  jumpToDusk(g);
  const a = g.addBuilding(g.home, 'brazier', x, y, 0, true);
  const b = g.addBuilding(g.home, 'brazier', x + 10, y, 0, true);
  const wall = g.addBuilding(g.home, 'wallstub', x + 5, y, Math.PI / 2, true);
  const fires = () => fresh(g).filter((l) => l.fire && !l.person && l.y === y && (l.x === x || l.x === x + 10)).map((l) => l.x);
  const shaded = () => behindWall(g, x, y, x + 10, y);
  expect(fires()).toEqual([x, x + 10]);
  expect(shaded()).toBe(true);
  wall.broken = a.broken = true;
  expect(fires()).toEqual([x + 10]);
  expect(shaded()).toBe(false);
  const current = g.swapBuildings([{ ...a, broken: false }]);
  expect(fires()).toEqual([x]);
  g.swapBuildings(current);
  expect(fires()).toEqual([x + 10]);
  g.removeBuilding(b);
  expect(fires()).toEqual([]);
});

describe('死者は光の源にならない', () => {
  test('夜の死霊は灯りを出さない（ユーザーと決めた：光らせない方が自然だった）', () => {
    const g = newGame();
    emptyWorld(g, true);
    jumpToDusk(g);
    expect(g.night).toBe(true);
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
    jumpToDusk(g);
    expect(g.night).toBe(true);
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

  test('聖都の大聖堂は、夜に尖頭窓ごとに色ガラスが光る（灯る所はモデルの色ガラスの上。死霊は弱らない）', () => {
    const g = newGame();
    emptyWorld(g, true);
    jumpToDusk(g);
    expect(g.night).toBe(true);
    const x = g.home.x + 900, y = g.home.y;
    const b = g.addBuilding(g.home, 'cathedral', x, y, 0, true);
    g.body.x = x; g.body.y = y + 400;
    const md = buildModel('cathedral', 0);
    const panes = fresh(g).filter((o) => o.pane && o.power === 0 && Math.hypot(o.x - b.x, o.y - b.y) < 400 && o.pane.z < 60 * BUILDING_SCALE);
    // 薔薇窓（五か所）のほかに、尖頭窓が一つずつ。
    expect(panes.length).toBe(CATHEDRAL_LANCETS.length + 5);
    for (const o of panes) {
      const p = o.pane!;
      const mx = Math.floor((p.x - b.x) / BUILDING_SCALE + md.w / 2 - p.nx * 0.5), my = Math.floor((p.y - b.y) / BUILDING_SCALE + md.d / 2 - p.ny * 0.5);
      const c = md.get(mx, my, Math.floor(p.z / BUILDING_SCALE) - 1) & 0xffffff;
      const ch = [c >> 16, (c >> 8) & 255, c & 255];
      // 色ガラス（色の偏った色）か鉛の桟。白い石（色の偏りの小さい明るい灰）の上ではない。
      expect(Math.max(...ch) - Math.min(...ch) > 10 || Math.max(...ch) < 0x40).toBe(true);
      expect(c).not.toBe(0);
    }
  });

  test('持ちこたえる聖都の小さな灯り（門・見張りの塔・祠・参道の像・町家）は、モデルの灯の上に灯り、死霊は弱らない。灯らない物には灯らない', () => {
    const g = newGame();
    emptyWorld(g, true);
    jumpToDusk(g);
    expect(g.night).toBe(true);
    const x0 = g.home.x + 900, y0 = g.home.y;
    g.body.x = x0; g.body.y = y0 + 300;
    const types = [['citygate', 0, 2], ['walltower', 0, 1], ['walltower', 1, 1], ['wayshrine', 0, 1], ['saint', 0, 1], ['townhouse', 0, 1], ['townhouse', 5, 1]] as const;
    // 辺りにもとからある灯り（場所の祭壇など）は数えない。
    const before = new Set(fresh(g).map((o) => `${o.x},${o.y}`));
    types.forEach(([type, v, n], i) => {
      // 向きを変えて、モデルの所から世界の所への変換も確かめる。
      const b = g.addBuilding(g.home, type, x0 + (i % 4) * 160, y0 + Math.floor(i / 4) * 160, i * 0.7, true, undefined, v);
      const md = buildModel(type, v);
      const mine = () => fresh(g).filter((o) => Math.hypot(o.x - b.x, o.y - b.y) < 70 && !o.hero && !before.has(`${o.x},${o.y}`));
      const ls = mine();
      expect(ls.length, `${type}:${v} ${JSON.stringify(ls.map((o) => [Math.round(o.x - b.x), Math.round(o.y - b.y), o.z, o.r]))}`).toBe(n);
      for (const o of ls) {
        expect(o.power).toBe(0);
        const c = Math.cos(-b.rot), sn = Math.sin(-b.rot), dx = o.x - b.x, dy = o.y - b.y;
        const mx = Math.floor((c * dx - sn * dy) / BUILDING_SCALE + md.w / 2), my = Math.floor((sn * dx + c * dy) / BUILDING_SCALE + md.d / 2);
        expect(md.get(mx, my, Math.floor(o.z / BUILDING_SCALE)), `${type}:${v} ${mx},${my},${Math.floor(o.z / BUILDING_SCALE)}`).not.toBe(0);
      }
      b.unlit = true;
      expect(mine().length).toBe(0);
    });
  });

  test('浄めた所には青白い光が残り、穢れた祭壇は病んだ緑。穢れの元（目印）には丸い光を置かない（§59）', () => {
    const g = newGame();
    // 祭壇は、聖堂の跡のない集落が落ちた跡にだけ立つ。
    const grave = g.world.sites.find((o) => o.kind === 'graveyard')!;
    const altar = g.world.addSite('ruin', '跡', grave.x, grave.y - 600, 150, new Rng(2));
    g.siteState[altar.id] = { ...g.siteState[grave.id], miasma: 80, calming: false };
    g.body.x = altar.sourceX + 100; g.body.y = altar.sourceY;
    const sick = fresh(g).find((o) => o.x === altar.sourceX && o.y === altar.sourceY)!;
    expect(sick.color![1]).toBeGreaterThan(sick.color![2]);
    const s = g.world.sites.find((o) => o.kind === 'ruin' && o.source)!;
    g.body.x = s.sourceX + 100; g.body.y = s.sourceY;
    expect(fresh(g).find((o) => o.x === s.sourceX && o.y === s.sourceY)).toBeUndefined();
    // 遊んでいる間に落ちた集落の聖堂の跡は建物として描き、モデルを明るく見せないので、丸い光を残す。
    const ch = g.world.addSite('ruin', '跡', altar.x, altar.y + 600, 0, new Rng(1), { x: altar.x, y: altar.y + 600, core: 'chapel', cause: 'horde' });
    g.siteState[ch.id] = { ...g.siteState[altar.id], miasma: 80, calming: false };
    g.body.x = ch.sourceX + 100; g.body.y = ch.sourceY;
    expect(fresh(g).find((o) => o.x === ch.sourceX && o.y === ch.sourceY)).toBeDefined();
    s.purified = true;
    const st = g.siteState[s.id];
    st.miasma = 0;
    const clean = fresh(g).find((o) => o.x === s.sourceX && o.y === s.sourceY);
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
    jumpToDusk(g);
    t.unlit = false;
    expect(lit()).toBe(true);
    t.unlit = true;
    expect(lit()).toBe(false);
  });

  test('火は台の床ではなく、角の柱の先の火籠から上がる（モデルの一つ目の灯りと表が同じ）', () => {
    const m = buildModel('watchtower', 0);
    expect([m.lights[0].x, m.lights[0].y, m.lights[0].z]).toEqual([...MODEL_DATA.watchtower.light!]);
    // 台の真ん中から外れ、胸壁より高い。
    expect(Math.hypot(TOWER_FIRE_X, TOWER_FIRE_Y)).toBeGreaterThan(5);
    expect(TOWER_FIRE_Z).toBeGreaterThan(WATCHTOWER_PARAPET_TOP * BUILDING_SCALE);
  });

  test('火籠は台の敷地の縁にはみ出さない（台の下の地面のマスを新しく塞がない）', () => {
    const m = buildModel('watchtower', 0);
    // 膝より低い物（脚の根元の石）はマスを塞がないので、膝より上だけを見る。
    for (let z = FOOT_MIN_H; z < m.h; z++)
      for (let i = 0; i < m.w; i++) {
        expect(m.get(i, 0, z), `x${i} z${z}`).toBe(0);
        expect(m.get(0, i, z), `y${i} z${z}`).toBe(0);
      }
  });
});

describe('鍛冶場の炉の灯り', () => {
  test('どの段のモデルも、炉の火（一つ目の灯り）と大きさが表と同じ（表は一つ目の型から作る）', () => {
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

describe('灯りの消えない礼拝堂', () => {
  test('灯塔の灯と窓はモデルの灯とガラスの所で光り、死霊を弱らせるのは礼拝堂を包む灯り一つ', () => {
    const g = newGame();
    const s = g.world.sites.find((o) => o.kind === 'special')!;
    s.special = 'lamp';
    const k = PROP_SCALE.landmark, L = LAMP_CHAPEL;
    const near = () => fresh(g).filter((o) => Math.hypot(o.x - s.x, o.y - s.y) < 120);
    g.body.x = s.x; g.body.y = s.y + 150;
    expect(near().filter((o) => o.pane), '昼は窓が灯らない').toHaveLength(0);
    jumpToDusk(g);
    g.body.x = s.x; g.body.y = s.y + 150;
    const m = buildModel('landmark', SPECIAL_IDS.indexOf('lamp'));
    expect([m.w, m.d]).toEqual([...L.size]);
    const toModel = (o: { x: number; y: number; z: number }) => [Math.floor((o.x - s.x) / k + L.size[0] / 2), Math.floor((o.y - s.y) / k + L.size[1] / 2), Math.floor(o.z / k)];
    const isGlass = (v: number) => LAMP_GLASS.some((c) => Math.abs(((v >> 8) & 255) - ((c >> 8) & 255)) < 40 && ((v >> 16) & 255) > ((v & 255) + 40));
    const ls = near().filter((o) => o.night);
    // 芯を光らせる灯塔の灯は、モデルの灯の上にあり、身廊の屋根より高い。
    const cores = ls.filter((o) => o.core);
    expect(cores).toHaveLength(1);
    const [cx, cy, cz] = toModel(cores[0]);
    expect(isGlass(m.get(cx, cy, cz)), `${cx},${cy},${cz}`).toBe(true);
    expect(cz).toBeGreaterThan(25);
    // 窓の光は、外向きの面のすぐ内（窓の真ん中のまわり。真ん中は鉛や石の桟のこともある）に琥珀のガラスがある。
    const panes = ls.filter((o) => o.pane);
    expect(panes).toHaveLength(1 + L.sideWindows.length * 2);
    for (const o of panes) {
      const p = o.pane!;
      const [x, y, z] = toModel({ x: p.x - p.nx * 0.5 * k, y: p.y - p.ny * 0.5 * k, z: p.z });
      const near = [-1, 0, 1].flatMap((a) => [-1, 0, 1].map((dz) => m.get(x + a * Math.abs(p.ny), y + a * Math.abs(p.nx), z + dz)));
      expect(near.some(isGlass), `${x},${y},${z}`).toBe(true);
    }
    // 死霊を弱らせる灯りは一つで、戸口の前まで届く。
    const strong = ls.filter((o) => o.power > 0);
    expect(strong).toHaveLength(1);
    const door = { x: s.x + (L.rose[0] + 0.5 - L.size[0] / 2) * k, y: s.y + (L.front + 2 - L.size[1] / 2) * k };
    expect(Math.hypot(strong[0].x - door.x, strong[0].y - door.y)).toBeLessThan(strong[0].r / 2);
  });
});

describe('灯りの消えない礼拝堂の灯塔', () => {
  test('礼拝堂の窓の尖頭は屋根に埋もれず、正面の十字は妻の上に載り、灯塔の灯籠は鎖で天井につながる', () => {
    const m = buildModel('landmark', SPECIAL_IDS.indexOf('lamp'));
    const L = LAMP_CHAPEL;
    const amber = (v: number) => ((v >> 16) & 255) > (v & 255) + 40;
    // 尖頭窓は、両脇の列が窓の上まで（横の桟を除いて）琥珀のガラスで、真ん中の尖頭もガラス（屋根の殻に埋もれない）。
    for (const y of L.sideWindows) for (const x of L.walls) {
      const sides = [y, y + 2].flatMap((yy) => [0, 1, 2, 4, 5].map((dz) => m.get(x, yy, L.windowZ + dz)));
      expect(sides.every(amber), `${x},${y}`).toBe(true);
      expect(amber(m.get(x, y + 1, L.windowZ + 6)), `${x},${y + 1} の尖頭`).toBe(true);
    }
    // 正面の十字は妻の上に載る（屋根は正面に張り出さないので、妻より前の宙には何もない）。
    const cx = (L.walls[0] + L.walls[1]) / 2;
    for (let z = 13; z < m.h; z++) expect(m.get(cx, L.front + 1, z), `z=${z}`).toBe(0);
    // 灯籠の笠から天井まで、鎖が途切れない。
    const [lx, ly, lz] = L.lamp;
    for (let z = lz + 2; z <= lz + 4; z++) expect(m.get(lx, ly, z), `z=${z}`).not.toBe(0);
  });

  test('蔦は身廊の内側にも、側窓の前にも生えない', () => {
    const m = buildModel('landmark', SPECIAL_IDS.indexOf('lamp'));
    const L = LAMP_CHAPEL, [x0, x1] = L.walls, leaf = new Set<number>(C.leaf);
    let outside = 0;
    for (let z = 1; z < 12; z++)
      for (let y = 0; y < m.d; y++)
        for (let x = 0; x < m.w; x++) {
          if (!leaf.has(m.get(x, y, z) & 0xffffff)) continue;
          expect(x > x0 && x < x1 && y > 8 && y < L.front, `身廊の内 ${x},${y},${z}`).toBe(false);
          const atWindow = (x === x0 - 1 || x === x1 + 1) && z >= L.windowZ && z <= L.windowZ + 6 && L.sideWindows.some((wy) => y >= wy && y <= wy + 2);
          expect(atWindow, `窓の前 ${x},${y},${z}`).toBe(false);
          outside++;
        }
    expect(outside, '外の壁には蔦がある').toBeGreaterThan(20);
  });

  test('灯室の四面のアーチは頂まで開いていて、灯はどの向きからも見通せる', () => {
    const m = buildModel('landmark', SPECIAL_IDS.indexOf('lamp'));
    const [lx, ly, lz] = LAMP_CHAPEL.lamp;
    const cap = lz + LAMP_CHAPEL.lampCap;
    // アーチの頂（各面の真ん中の、天井のすぐ下）は開いている。
    for (const [x, y] of [[lx, ly - 2], [lx, ly + 2], [lx - 2, ly], [lx + 2, ly]]) expect(m.get(x, y, cap - 1), `${x},${y}`).toBe(0);
    // 灯の高さで、灯から四方の外まで何もない。
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
      for (let t = 1; t <= 3; t++) expect(m.get(lx + dx * t, ly + dy * t, lz), `${dx},${dy},${t}`).toBe(0);
  });
});

describe('灯りの一覧のキャッシュ', () => {
  test('キャッシュはゲームごと：ほかのゲームが進んでも、自分の一覧は作り直さない（一つで進めた時と同じ道筋になる）', () => {
    // 以前はキャッシュと作り直す刻みをモジュールが一つだけ持ち、二つのゲームを交互に進めると互いの一覧を捨て合っていた。
    const a = newGame(), b = newGame();
    const mine = lightSources(a, true);
    nextLightFrame(b, true);
    lightSources(b, true);
    expect(lightSources(a, true), 'ほかのゲームの刻みでは作り直さない').toBe(mine);
    nextLightFrame(a, true);
    expect(lightSources(a, true), '自分の刻みでは作り直す').not.toBe(mine);
  });
});

test('石の小屋の煙は、平らな笠石の上の面から出る', () => {
  const m = buildModel('house', 1);
  expect(m.chimneys.length).toBe(1);
  const ch = m.chimneys[0];
  const x = Math.floor(ch.x), y = Math.floor(ch.y);
  let top = -1;
  for (let z = 0; z < m.h; z++) if (m.get(x, y, z)) top = z;
  // 煙の点はボクセルの下の面の高さで数える。笠石のボクセルの上に来れば、口から立つ。
  expect(ch.z).toBe(top + 1);
});

describe('人の住む家の窓の灯り（§10）', () => {
  test('どの家も、表の部屋に夜明けまで灯る窓を持ち、灯るのはガラスだけ（継ぎはぎの小屋は窓がない）', () => {
    for (let v = 0; v < MODEL_VARIANTS.house; v++) {
      const m = buildModel('house', v);
      if (v === 6) {
        expect(m.litPanes, `${v}`).toBeUndefined();
        continue;
      }
      const rooms = new Set<number>();
      let hi = 0;
      m.litPanes!.forEach((p, i) => {
        if (!p) return;
        rooms.add(p & 3);
        if (p & LIT_PANE_HI) hi++;
        expect([MAT.pane, MAT.sash], `${v}`).toContain(matOf(m.vox[i]));
      });
      expect(rooms.has(1), `${v}`).toBe(true);
      expect(hi, `${v}`).toBeGreaterThan(0);
    }
  });

  test('表の部屋の灯る窓は、どの家もどこかの向きから軒に隠れずに見え、灯るガラスの型は焼いた画像の下の行に並ぶ', () => {
    // node には ImageData がないので、焼く間だけ形だけの物を置く。
    const G = globalThis as { ImageData?: unknown };
    const had = G.ImageData;
    G.ImageData ??= class { constructor(public data: Uint8ClampedArray, public width: number, public height: number) {} };
    try {
      for (let v = 0; v < MODEL_VARIANTS.house; v++) {
        const m = buildModel('house', v);
        if (!m.litPanes) continue;
        let seen = 0;
        for (let i = 0; i < ANGLE_STEPS; i++) {
          // ゲームで建物を描く大きさで焼く。
          const px = bakePixels(m, (i / ANGLE_STEPS) * Math.PI * 2, BUILDING_SCALE);
          const c32 = new Uint32Array(px.color.data.buffer);
          let below = px.H;
          for (const p of px.panes ?? []) {
            // 画像の下に一行あけて、重ならずに並び、色の画像の中に収まる。
            expect(p.row, `${v}`).toBeGreaterThan(below);
            below = p.row + p.h;
            expect(below, `${v}`).toBeLessThanOrEqual(px.color.height);
            let lit = 0;
            for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) if (c32[(p.row + y) * px.W + x]) lit++;
            expect(lit, `${v}`).toBeGreaterThan(0);
            if (p.group === 0) seen += lit;
          }
        }
        expect(seen, `${v}`).toBeGreaterThan(0);
      }
    } finally {
      if (had === undefined) delete G.ImageData;
      else G.ImageData = had;
    }
  });

  test('人の住む家の戸口の灯りには家の id が付き、倉庫の灯りには付かない', () => {
    const g = newGame();
    run(g, 0.1);
    const house = g.bOf(g.home).find((b) => b.type === 'house')!;
    let store = g.bOf(g.home).find((b) => b.type === 'storehouse');
    if (!store) { const sp = findSpot(g, g.home, 'storehouse')!; store = g.addBuilding(g.home, 'storehouse', sp.x, sp.y, 0, true); }
    house.occupants.push(g.rOf(g.home)[0].id);
    store.occupants.push(g.rOf(g.home)[1].id);
    const homes = fresh(g).filter((l) => l.home);
    expect(homes.find((l) => l.homeId === house.id)).toBeDefined();
    const storeLight = homes.find((l) => Math.hypot(l.x - store.doorX, l.y - (store.doorY - 8)) < 1);
    expect(storeLight).toBeDefined();
    expect(storeLight!.homeId).toBeUndefined();
  });
});

describe('人の住む家の窓の明るさ（§10）', () => {
  test('ほかの部屋は夜半に消え、表の部屋は夜半を過ぎても灯り続けて明け方に弱まる', () => {
    const early = homeWindowLight({ night: true, at: 0.2 }, 1);
    const mid = homeWindowLight({ night: true, at: 0.6 }, 1);
    const dawn = homeWindowLight({ night: true, at: 1 }, 1);
    expect(early.side).toBe(1);
    expect(mid.side).toBe(0);
    expect(early.front).toBe(1);
    expect(mid.front).toBe(1);
    expect(dawn.front).toBeLessThan(1);
    expect(dawn.front).toBeGreaterThan(0);
    // 夜明けをまたいでも、表の部屋の明るさは跳ばない（朝は暗さと一緒に消えていく）。
    expect(homeWindowLight({ night: false, at: 0 }, 1).front).toBeCloseTo(dawn.front);
  });

  test('夜半を過ぎると戸口の光を狭め、暗さが引いた昼は狭めない', () => {
    expect(homeWindowLight({ night: true, at: 0.2 }, 1).dimDoor).toBe(0);
    expect(homeWindowLight({ night: true, at: 0.7 }, 1).dimDoor).toBe(1);
    expect(homeWindowLight({ night: false, at: 0.3 }, 0).dimDoor).toBe(0);
  });
});
