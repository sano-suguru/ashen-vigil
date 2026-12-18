import { describe, expect, test } from 'vitest';
import { Camera } from '../../src/render/camera';
import { EX_FENCE, onRing } from '../../src/world/execution';
import { Renderer } from '../../src/render/renderer';
import { applyCamera, cameraLag, mergeCamera, validateCamera, type CameraSpec, type CameraState } from '../../src/capture/camera';
import { inspect, measure, subjectView } from '../../src/capture/inspect';
import { PLACE_KINDS, place, survey } from '../../src/capture/survey';
import { BUILD_DEFS } from '../../src/game/buildings';
import { hedgeSpot } from '../../src/game/hedge';
import { chapelOf } from '../../src/game/settlement';
import { campOf, fencedOf, newGame } from '../helpers/game';

function camera(height = 360) {
  const cam = new Camera();
  cam.h = height; cam.w = height * 16 / 9;
  cam.ground = (x, y) => 20 + 15 * Math.sin((x + y) / 40);
  return cam;
}

function scene() {
  const g = newGame();
  g.body.x = 6000; g.body.y = 3000; g.body.inside = null;
  g.undead.length = 0;
  return g;
}

describe('撮影カメラの設定', () => {
  test('不明な項目、座標の片方だけの指定、範囲外の値、キーフレームの順序の誤りを検出する', () => {
    for (const spec of [null, 1, { target: [] }, { fps: 30 }, { x: 20 }, { x: 200, y: 300, target: 'hero' },
      { angle: NaN }, { frame: Infinity }, { lag: -1 }, { frame: 0 }, { anchor: [1, 2] }, { keys: [{ time: 1 }, { time: 1 }] },
      { keys: [{ time: 2 }, { time: 1 }] }, { keys: [{ target: 'home' }] }, { keys: [{ time: 1, lag: 2 }] }, { target: 'foo:0' }]) {
      expect(() => validateCamera(spec)).toThrow(/camera/);
    }
    validateCamera({ target: ['hero', 'enemy:23'], fit: true, angle: 90, keys: [{ time: 2, x: 100, y: 200 }] });
  });

  test('カメラ設定を上書きすると対応する項目だけがキーフレームから外れ、元の設定は変わらない', () => {
    const base = { x: 200, y: 300, angle: 12, frame: 0.1, keys: [{ time: 4, x: 300, y: 500, angle: 20, frame: 0.2 }] };
    const override = mergeCamera(base, { target: 'hero', angle: 30 });
    expect(override).toEqual({ target: 'hero', angle: 30, frame: 0.1, keys: [{ time: 4, frame: 0.2 }] });
    expect(mergeCamera(override, { x: 2, y: 3, keys: [] })).toEqual({ x: 2, y: 3, angle: 30, frame: 0.1, keys: [] });
    expect(base.keys[0].angle).toBe(20);
  });

  test('途中から再撮影するときも、後半のキーフレームや複数の追従対象に集団が含まれれば追従遅延が適用される', () => {
    expect(cameraLag({ target: 'hero' })).toBe(0);
    expect(cameraLag({ keys: [{ time: 1, target: ['gate', 'enemies'] }] })).toBeGreaterThan(0);
    expect(cameraLag({ target: 'battle', lag: 0 })).toBe(0);
  });
});

describe('構図と時刻', () => {
  test('傾いた地面でも、解像度・角度によらず主人公の胴を左の三分の一に置く', () => {
    const g = scene();
    for (const h of [360, 1080]) for (let angle = 0; angle < 360; angle += 45) {
      const cam = camera(h);
      applyCamera(g, cam, { target: 'hero', frame: 0.1, angle, anchor: [1 / 3, 0.6], keys: [{ time: 2, frame: 0.3 }] }, 1);
      const { hero, heroVisible } = measure(g, cam);
      expect(heroVisible).toBe(true);
      expect(hero.screen).toMatchObject({ u: 0.333, v: 0.6, height: 0.2 });
    }
  });

  test('キーフレーム間で未指定の項目は引き継がれ、角度は最短方向に補間される。1回転も指定できる', () => {
    const g = scene(), cam = camera(), spec: CameraSpec = {
      x: 2000, y: 2200, angle: 350, frame: 0.1,
      keys: [{ time: 2, x: 2400, y: 2600, frame: 0.2, angle: 10 }, { time: 4, target: 'hero' }],
    };
    const half = applyCamera(g, cam, spec, 1);
    expect(half.x).toBeCloseTo(2200);
    expect(half.y).toBeCloseTo(2400);
    expect(half.frame).toBeCloseTo(0.15);
    expect(half.angle).toBeCloseTo(360);
    expect(applyCamera(g, cam, spec, 3).frame).toBeCloseTo(0.2);
    applyCamera(g, cam, spec, 4);
    expect(measure(g, cam).hero.screen).toMatchObject({ u: 0.5, v: 0.5 });
    expect(applyCamera(g, cam, { angle: 0, keys: [{ time: 2, angle: 360 }] }, 1).angle).toBeCloseTo(180);
  });

  test('同じ時刻に再描画しても追従位置は変わらず、途中からの復元でも同じカメラ軌道を再現できる', () => {
    const g = scene(), cam = camera();
    const spec = { target: 'hero', lag: 0.1 };
    let s = applyCamera(g, cam, spec, 0);
    const replay = (state: CameraState) => {
      for (let i = 1; i <= 60; i++) {
        g.body.x = 6000 + i * 2;
        state = applyCamera(g, cam, spec, i / 60, state);
      }
      return state;
    };
    const mark = structuredClone(s);
    s = replay(s);
    expect(s.x).toBeLessThan(applyCamera(g, cam, spec, 1).x);
    expect(applyCamera(g, cam, spec, 1, s)).toEqual(s);
    expect(replay(mark)).toEqual(s);
  });

  test('被写体間の距離に合わせて両者が収まるまでズームアウトし、追従対象が消えたら直前のカメラ位置を保つ', () => {
    const g = scene(), cam = camera();
    const u = g.spawnUndead('zombie', g.body.x + 270, g.body.y + 100, -1);
    const id = `enemy:${u.id}`;
    applyCamera(g, cam, { target: ['hero', id], angle: 25, frame: 0.4, fit: true }, 0);
    expect(cam.frame).toBeLessThan(0.4);
    expect(measure(g, cam)).toMatchObject({ heroVisible: true, visibleEnemies: 1 });
    applyCamera(g, cam, { target: 'hero', frame: 0.4, anchor: [0.5, 0.94], fit: true }, 0);
    expect(measure(g, cam).hero.screen.edge).toBeGreaterThan(0);
    const spec = { target: 'enemies', radius: 350 };
    const before = applyCamera(g, cam, spec, 0);
    g.undead.length = 0;
    const after = applyCamera(g, cam, spec, 0.5, before);
    expect(after).toMatchObject({ x: before.x, y: before.y, lost: ['enemies'] });
    expect(() => applyCamera(g, cam, { target: id }, 0)).toThrow(/camera.target/);
  });

  test('追従対象の敵が消えても、同じ時刻のチェックポイントを復元しただけでは次のキーフレームへの補間が進まない', () => {
    const g = scene(), cam = camera();
    g.spawnUndead('zombie', g.body.x + 10, g.body.y, -1);
    const spec = { target: 'enemies', angle: 0, lag: 0, keys: [{ time: 2, x: g.body.x + 110, y: g.body.y }] };
    const from = applyCamera(g, cam, spec, 0);
    g.undead.length = 0;
    const midway = applyCamera(g, cam, spec, 1, from);
    expect(midway.x).toBeCloseTo(from.x + 50);
    expect(applyCamera(g, cam, spec, 1, midway)).toEqual(midway);
  });

  test.each(['始点', '終点'])('移動の%sに指定した敵が消えても、最後にいた位置を使って同じ速さで移動を続ける', which => {
    const g = scene(), cam = camera();
    const u = g.spawnUndead('zombie', g.body.x + 10, g.body.y, -1);
    const enemy = { target: `enemy:${u.id}` }, fixed = { x: g.body.x + 110, y: g.body.y };
    const spec: CameraSpec = {
      ...(which === '始点' ? enemy : fixed), lag: 0.1, anchor: [0.33, 0.4], angle: 0,
      keys: [{ time: 2, ...(which === '終点' ? enemy : fixed), frame: 0.22, angle: 60 }],
    };
    const from = applyCamera(g, cam, spec, 0);
    u.x += 20;
    const midway = applyCamera(g, cam, spec, 1, from);
    const rest = () => {
      let at = structuredClone(midway);
      return [61, 62, 90, 120].map(tick => {
        at = applyCamera(g, cam, spec, tick / 60, at);
        return [at.x, at.y, at.gz, at.frame, at.angle];
      });
    };
    const stopped = rest();
    g.undead.length = 0;
    expect(rest()).toEqual(stopped);
  });

  test('追っていた建物が撤去されたら、ほかの対象があればそちらに寄り、なければ直前の構図を保つ', () => {
    const g = scene(), cam = camera();
    const b = g.addBuilding(g.home, 'house', g.body.x + 100, g.body.y, 0, true);
    const target = `building:${b.id}`, pair = { target: [target, 'hero'] };
    const alone = applyCamera(g, cam, { target }, 0);
    const both = applyCamera(g, cam, pair, 0);
    g.removeBuilding(b);
    expect(applyCamera(g, cam, { target }, 1, alone)).toMatchObject({ x: alone.x, y: alone.y, lost: [target] });
    const remaining = applyCamera(g, cam, pair, 1, both);
    const hero = applyCamera(g, cam, { target: 'hero' }, 1);
    expect(remaining).toMatchObject({ x: hero.x, y: hero.y, lost: [target] });
    expect(() => applyCamera(g, cam, { target }, 0)).toThrow(/camera.target/);
  });

  test('世界の端では本体と同じ制限をかけ、焦点のずれを返す', () => {
    const g = scene(), cam = camera();
    const spec = { x: 0, y: 0, lag: 0.1 };
    const edge = applyCamera(g, cam, spec, 0);
    expect(edge.clamped).toBe(true);
    expect(edge.x).toBeGreaterThan(0);
    expect(edge.y).toBeGreaterThan(0);
    expect(applyCamera(g, cam, spec, 0, edge)).toEqual(edge);
    expect(measure(g, cam).heroVisible).toBe(false);
  });
});

describe('撮影場所と人物の下見', () => {
  test('石橋を検索して ID から座標を取得できる。検索しても乱数の状態と野の濃さのグリッドは変わらない', () => {
    const g = scene(), rnd = g.rng.state;
    g.wild = null;
    const found = survey(g, { kind: 'bridge', material: 'stone', limit: 2 });
    expect(found.length).toBeGreaterThan(0);
    for (const b of found) {
      expect(b.material).toBe('stone');
      expect(place(g, b.id)).toEqual({ x: b.x, y: b.y });
    }
    expect(survey(g, { kind: 'bridge', material: 'stone', limit: 1, offset: 1 })).toEqual(found.slice(1));
    expect(g.wild).toBeNull();
    expect(g.rng.state).toBe(rnd);
    expect(() => survey(g, { kind: 'unknown' })).toThrow(/survey.kind/);
    expect(() => survey(g, { limit: -1 })).toThrow(/survey.limit/);
    expect(() => survey(g, { ...{ angle: 5 }, limit: 1 })).toThrow(/survey.angle/);
    expect(() => place(g, 'bridge:999999')).toThrow(/survey/);
  });

  test('同じ種類の聖堂でも村ごとの格と描画モデルが下見と被写体の情報に表示される', () => {
    const g = scene(), cam = camera();
    const places = survey(g, { kind: 'chapel', limit: 200 });
    for (const [village, tier, name, model] of [
      [campOf(g), 1, '祈りの場', 'shrine'],
      [fencedOf(g), 2, '木の礼拝堂', 'woodchapel'],
      [g.home, 3, '聖堂', 'chapel'],
    ] as const) {
      const id = `building:${chapelOf(g, village)!.id}`;
      const data = { id, kind: 'chapel', tier, model };
      expect(places).toContainEqual(expect.objectContaining({ ...data, name: `${village.name}の${name}` }));
      expect(inspect(g, cam, { target: id }).subject).toMatchObject({ ...data, name });
    }
  });

  test('建物の種類を指定して垣を探し、対応する家と一緒に撮れる', () => {
    const g = scene(), cam = camera(), s = campOf(g);
    const house = g.bOf(s).find(b => b.type === 'house')!;
    const { x, y } = hedgeSpot(house);
    const hedge = g.addBuilding(s, 'hedge', x, y, 0, true);
    hedge.house = house.id;
    const id = `building:${hedge.id}`, houseId = `building:${house.id}`;
    expect(survey(g, { kind: 'hedge', limit: 200 })).toContainEqual(expect.objectContaining({
      kind: 'hedge', id, sid: s.id, houseId: house.id, x, y,
    }));
    expect(survey(g, { kind: 'house', limit: 200 }).some(p => p.id === houseId)).toBe(true);
    applyCamera(g, cam, { target: [id, houseId], fit: true }, 0);
    expect(inspect(g, cam, { target: id }).subject).toMatchObject({ kind: 'hedge', houseId: house.id, screen: { inFrame: true } });
    expect(inspect(g, cam, { target: houseId }).subject).toMatchObject({ kind: 'house', screen: { inFrame: true } });
  });

  test('下見の種類を省略すると建物ごとの候補は増えず、門は材質を問わずまとめて探せる', () => {
    const g = scene();
    expect(PLACE_KINDS).toEqual(expect.arrayContaining(Object.keys(BUILD_DEFS)));
    expect(new Set(PLACE_KINDS).size).toBe(PLACE_KINDS.length);
    g.addBuilding(g.home, 'graveplot', 6000, 3000, 0, true);
    const wood = g.addBuilding(g.home, 'palisade_gate', 6000, 3100, 0, true);
    const stone = g.addBuilding(g.home, 'stonewall_gate', 6000, 3200, 0, true);
    const defaults = survey(g, { limit: 40 }).map(p => p.kind);
    expect(defaults).toEqual(expect.arrayContaining(['graveplot', 'cathedral', 'gate', 'remnant']));
    expect(defaults).not.toContain('house');
    expect(defaults).not.toContain('stonewall_gate');
    const gates = survey(g, { kind: 'gate', limit: 200 }).map(p => p.id);
    expect(gates).toEqual(expect.arrayContaining([`building:${wood.id}`, `building:${stone.id}`]));
    const stoneGates = survey(g, { kind: 'stonewall_gate', limit: 200 }).map(p => p.id);
    expect(stoneGates).toContain(`building:${stone.id}`);
    expect(stoneGates).not.toContain(`building:${wood.id}`);
    expect(() => survey(g, { kind: 'constructor' })).toThrow(/survey.kind/);
    expect(() => survey(g, { kind: 'house', material: 'wood' })).toThrow(/survey.material/);
  });

  test('下見で見つけた丘の正門と裏手の切れ目は、同じ ID で寄って撮れる', () => {
    const g = newGame(2), cam = camera();
    const places = survey(g, { kind: 'special', limit: 200 });
    const hill = places.find(p => p.special === 'gallows')!;
    const s = g.world.sites.find(site => site.special === 'gallows')!;
    const e = s.enclosure!;
    for (const part of ['gate', 'breach'] as const) {
      const id = `${hill.id}:${part}`;
      const pos = onRing(s, e[part], e.r);
      expect(hill.entrances?.[part]).toEqual({ id, ...pos });
      expect(place(g, id)).toEqual(pos);
      validateCamera({ target: id });
      expect(applyCamera(g, cam, { target: id }, 0)).toMatchObject(pos);
      expect(inspect(g, cam, { target: id }).subject).toMatchObject({ id, ...pos });
    }
    expect(() => place(g, `${places.find(p => !p.entrances)!.id}:gate`)).toThrow(/survey/);
    expect(() => validateCamera({ target: 'village:1:breach' })).toThrow(/target/);
  });

  test('丘の杭が手前で主人公に重なったときだけ遮蔽候補に含まれる', () => {
    const g = newGame(2), cam = new Camera();
    cam.w = 640; cam.h = 360;
    const renderer = Object.assign(Object.create(Renderer.prototype), { cam });
    const i = g.world.props.findIndex(p => p.kind === 'execution' && p.variant === EX_FENCE);
    const stake = g.world.props[i];
    // 杭の列の中央に正対し、周りの物は調べない。
    g.world.eachPropNear = (_x, _y, _x1, _y1, visit) => visit(i);
    stake.rot = 0;
    g.body.x = stake.x + 1; g.body.y = stake.y - 18; g.body.inside = null;
    function blocker(angle: number) {
      applyCamera(g, cam, { target: 'hero', frame: 0.24, angle }, 0);
      return inspect(g, cam, {}, renderer).hero.screen.blocker;
    }
    expect(blocker(0)).toMatchObject({ kind: 'execution', id: `execution:${i}` });
    expect(blocker(180)).toBeUndefined();
    stake.hidden = true;
    expect(blocker(0)).toBeUndefined();
  });

  test('検索結果には複数の種類の撮影場所が含まれ、各 ID をカメラの対象に指定できる', () => {
    const g = scene(), cam = camera();
    const places = survey(g, { limit: 15 });
    expect(new Set(places.map(p => p.kind)).size).toBeGreaterThanOrEqual(10);
    expect(places.find(p => p.kind === 'village')?.stage).toBeGreaterThan(0);
    for (const p of places) {
      const pose = applyCamera(g, cam, { target: p.id }, 0);
      if (!pose.clamped) expect(pose).toMatchObject({ x: p.x, y: p.y });
    }
  });

  test('主人公に重なる手前の敵を推定する。奥の敵は数えず、カメラの向きで判定を変える', () => {
    const g = scene(), cam = camera();
    cam.ground = () => 0;
    const { x, y } = g.body;
    g.spawnUndead('zombie', x, y + 11, -1);
    g.spawnUndead('skeleton', x, y - 11, -1);
    g.spawnUndead('zombie', x, y + 8, -1).hp = 0;
    for (const height of [360, 1080]) {
      cam.h = height;
      cam.w = height * 16 / 9;
      applyCamera(g, cam, { target: 'hero', angle: 0 }, 0);
      const front = inspect(g, cam, { target: 'hero' });
      expect(front).toMatchObject({ heroVisible: true, visibleEnemies: 2, enemyOverlap: 1 });
      expect(front.warnings.join()).toMatch(/手前の敵/);
      applyCamera(g, cam, { target: 'hero', angle: 90 }, 0);
      expect(measure(g, cam).enemyOverlap).toBe(0);
    }
  });

  test('画面の外・倒した敵・家の中の主人公を数えない。詳細の件数は制限できる', () => {
    const g = scene(), cam = camera();
    const u = g.spawnUndead('skeleton', g.body.x + 20, g.body.y, -1);
    g.spawnUndead('zombie', g.body.x + 35, g.body.y, -1);
    g.spawnUndead('zombie', g.body.x + 4, g.body.y, -1).hp = 0;
    g.spawnUndead('zombie', g.body.x + 3000, g.body.y, -1);
    applyCamera(g, cam, { target: 'hero' }, 0);
    expect(inspect(g, cam).actors).toBeUndefined();
    const result = inspect(g, cam, { visible: true, target: `enemy:${u.id}`, limit: 1 });
    expect(result.actors).toHaveLength(1);
    expect(result.visibleEnemies).toEqual(2);
    expect(result.subject).toMatchObject({ id: `enemy:${u.id}`, kind: 'skeleton', alive: true });
    expect(survey(g, { kind: 'horde', minEnemies: 2 })).toHaveLength(1);
    g.body.inside = 10;
    expect(inspect(g, cam, { target: 'hero' }).heroVisible).toBe(false);
    expect(() => inspect(g, cam, { target: 'resident:999999' })).toThrow(/inspect.target/);
    expect(() => inspect(g, cam, { ...{ unknown: true }, limit: 2 })).toThrow(/inspect.unknown/);
  });

  test('主人公の投影座標が画面内でも木や建物による遮蔽の可能性を取得でき、住民 ID での取得結果と一致する', () => {
    const g = scene(), cam = camera();
    applyCamera(g, cam, { target: 'hero' }, 0);
    const result = inspect(g, cam, { target: `resident:${g.heroRid}` }, { paneHidden: () => true });
    expect(result.heroVisible).toBe(true);
    expect(result.hero.screen.occlusion).toBe('possible');
    expect(result.subject).toMatchObject({ alive: true, screen: result.hero.screen });
    expect(result.warnings.join()).toMatch(/木か建物/);
  });

  test('検証する個体が出現前、撃破済み、屋内なら投影座標だけで映っていると判定しない', () => {
    const g = scene(), cam = camera();
    applyCamera(g, cam, { target: 'hero' }, 0);
    const renderer = { paneHidden: () => false };
    const read = (id: string) => subjectView(g, cam, id, renderer, 0);
    expect(read('enemy:999999')).toMatchObject({ present: false });
    const u = g.spawnUndead('skeleton', g.body.x + 20, g.body.y, -1);
    const id = `enemy:${u.id}`;
    expect(read(id)).toMatchObject({ id, present: true, screen: { inFrame: true } });
    u.hp = 0;
    expect(read(id)).toMatchObject({ present: false });
    const r = g.residents.find(r => r.alive && r.id !== g.heroRid && r.job !== 'knight')!;
    const rid = `resident:${r.id}`;
    r.inside = g.buildings[0].id;
    expect(read(rid)).toMatchObject({ present: false });
    r.inside = null;
    expect(read(rid)).toMatchObject({ present: true });
    expect(read(`resident:${g.heroRid}`).screen).toEqual(measure(g, cam, renderer, 0).hero.screen);
  });

  test('起きる前の死者は地面の近くで遮蔽を調べ、立ち上がってもカメラの中心は動かない', () => {
    const g = scene(), cam = camera();
    const u = g.spawnUndead('zombie', g.body.x + 20, g.body.y, -1);
    const target = `enemy:${u.id}`, spec = { target, frame: 0.28, angle: 22.5 };
    const renderer = { paneHidden: (_: unknown, p: { z: number }) => p.z < 10 };
    u.rising = true;
    u.emerge = undefined;
    applyCamera(g, cam, spec, 0);
    const center = [cam.x, cam.y, cam.zoom];
    const prone = subjectView(g, cam, target, renderer, 0);
    expect(prone.screen).toMatchObject({ inFrame: true, occlusion: 'possible' });
    expect(inspect(g, cam, { target }, renderer).subject?.screen).toEqual(prone.screen);
    u.rising = undefined;
    applyCamera(g, cam, spec, 1);
    expect([cam.x, cam.y, cam.zoom]).toEqual(center);
    const standing = subjectView(g, cam, target, renderer, 1);
    expect(standing.screen?.occlusion).toBe('unknown');
    expect(standing.screen!.height).toBeGreaterThan(prone.screen!.height);
    expect(standing.screen!.y).toBeLessThan(prone.screen!.y);
    // 土から這い出す途中の敵は伏せた姿とは別の演出。
    u.rising = true;
    u.emerge = 2.4;
    u.emergeT = 2.3;
    expect(subjectView(g, cam, target, renderer, 1)).toEqual(standing);
  });

  test('パリィ試写の8方向のうち、聖堂の塔が手前に来る角度だけ主人公と敵の遮蔽が検出される', () => {
    const g = scene(), cam = new Camera();
    cam.w = 640; cam.h = 360;
    // 照明の遮蔽判定と同じ関数を使う。Canvas や WebGL コンテキストは作成しない。
    const renderer = Object.assign(Object.create(Renderer.prototype), { cam });
    const chapel = g.bOf(g.home).find(b => b.type === 'chapel')!;
    g.body.x = chapel.x + 217;
    g.body.y = chapel.y + 78;
    g.spawnUndead('deadknight', g.body.x + 24, g.body.y, -1);
    for (let angle = 22.5; angle < 360; angle += 45) {
      applyCamera(g, cam, { target: 'battle', angle, frame: 0.27 }, 0);
      const result = inspect(g, cam, { visible: true }, renderer);
      expect(result).toMatchObject({ heroVisible: true, visibleEnemies: 1 });
      const enemy = result.actors![0];
      expect(subjectView(g, cam, enemy.id, renderer, 0)).toEqual({ id: enemy.id, present: true, screen: enemy.screen });
      for (const s of [result.hero.screen, enemy.screen]) {
        if (angle === 247.5) expect(s.blocker).toEqual({ id: `building:${chapel.id}`, kind: 'chapel', samples: 3 });
        else expect(s.blocker).toBeUndefined();
      }
      expect(result.warnings.length > 0).toBe(angle === 247.5);
    }
  });

  test('宙に浮く敵を追従すると、撮影時刻に応じた浮遊位置が画面中央に投影される', () => {
    const g = scene(), cam = camera();
    const enemy = g.spawnUndead('wraith', g.body.x + 20, g.body.y, -1);
    const target = `enemy:${enemy.id}`;
    for (const t of [0, 0.25, 0.5, 1]) {
      applyCamera(g, cam, { target }, t);
      expect(inspect(g, cam, { target }, undefined, t).subject?.screen).toMatchObject({ u: 0.5, v: 0.5 });
    }
  });
});
