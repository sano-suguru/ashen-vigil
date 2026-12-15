// 場面の設計図（設計書 §15「置き場所の決まり」の 2）：倒れた騎士・逃げ遅れた者・最後の守り・倒れた荷車・手向けの跡・花の咲いた草むら。
// アンカーのそばに組ごと置き、場所の歴史と土地から選び、通り道には置かない。
import { hasSourceThing } from '../../src/world/source';
import { describe, expect, test } from 'vitest';
import { World, G_ROAD } from '../../src/world/world';
import { SCENES, placeScenes, type SceneCtx, type SceneItem, type PlacedScene } from '../../src/world/scenes';
import { Rng } from '../../src/core/rng';
import { WeightedBag } from '../../src/world/place';
import { CELL, GRID_W } from '../../src/game/constants';
import { worldsWithCause } from '../helpers/worlds';

const worlds = [12345, 7, 99].map((sd) => new World(sd));
const fit = (id: string, c: SceneCtx) => SCENES.find((b) => b.id === id)!.fit!(c);

describe('場面の選び方', () => {
  test('場所に合わない場面は選ばない（墓所に荷車、道ばたに手向け、町の外に逃げ遅れた者を置かない）', () => {
    expect(fit('cart', { where: 'grave' })).toBe(0);
    expect(fit('offering', { where: 'road' })).toBe(0);
    expect(fit('fled', { where: 'battle' })).toBe(0);
    expect(fit('lastStand', { where: 'road' })).toBe(0);
  });

  test('町の歴史で選びやすさが変わる（守った騎士が倒れた町に倒れた騎士、死者の群れの町に最後の守り）', () => {
    expect(fit('fallenKnight', { where: 'town', knightFell: true })).toBeGreaterThan(fit('fallenKnight', { where: 'town', knightFell: false }));
    expect(fit('lastStand', { where: 'town', cause: 'horde' })).toBeGreaterThan(fit('lastStand', { where: 'town', cause: 'famine' }));
    expect(fit('cart', { where: 'town', cause: 'famine' })).toBeGreaterThan(fit('cart', { where: 'town', cause: 'horde' }));
  });

  test('花の咲いた草むらはまれな物', () => {
    expect(SCENES.find((b) => b.id === 'flowers')!.rarity).toBe('rare');
  });
});

describe('場面の置き場所', () => {
  test('同じシードなら同じ場面が同じ所に出る', () => {
    expect(new World(7).sceneItems).toEqual(worlds[1].sceneItems);
  });

  test('どの町の跡にも場面があり、通りと広場（道の地面）と家の中には置かない', () => {
    for (const w of worlds) {
      for (const t of w.towns) expect(w.scenes.some((s) => s.site === t.siteId)).toBe(true);
      for (const it of w.sceneItems) {
        expect(w.ground[Math.floor(it.x / CELL) + Math.floor(it.y / CELL) * GRID_W]).not.toBe(G_ROAD);
        for (const p of w.props) if (p.kind === 'ruin' && !p.hidden) expect(Math.hypot(p.x - it.x, p.y - it.y)).toBeGreaterThanOrEqual(20);
      }
    }
  });

  test('手向けの跡は墓石の前に、逃げ遅れた者と最後の守りは戸口の前に', () => {
    for (const w of worlds) {
      for (const it of w.sceneItems.filter((o) => o.scene === 'offering')) {
        expect(w.props.some((p) => p.kind === 'gravestone' && Math.hypot(p.x - it.x, p.y - it.y) < 14)).toBe(true);
      }
      for (const it of w.sceneItems.filter((o) => o.scene === 'fled' || o.scene === 'lastStand')) {
        expect(w.anchors.some((a) => a.kind === 'door' && Math.hypot(a.x - it.x, a.y - it.y) < 36)).toBe(true);
      }
    }
  });

  test('場面どうしは重ならず、浄めた後だけ見える花は祭壇か穢れの元のまわりにある', () => {
    let flowers = 0; // 花は場所の四割ほどにしか咲かず、穢れの元の前の跡とも重ねないので、世界によっては一つもない
    for (const w of worlds) {
      const sc = w.scenes;
      for (let i = 0; i < sc.length; i++) for (let j = i + 1; j < sc.length; j++) expect(Math.hypot(sc[i].x - sc[j].x, sc[i].y - sc[j].y)).toBeGreaterThan(Math.min(sc[i].clear, sc[j].clear) * 0.5);
      const pf = w.sceneItems.filter((o) => o.purified);
      flowers += pf.length;
      for (const it of pf) {
        expect(it.thing).toBe('flowers');
        const s = w.sites[it.site];
        expect(Math.hypot(s.sourceX - it.x, s.sourceY - it.y)).toBeLessThan(w.markReach(s) > 0 ? w.markReach(s) + 60 : hasSourceThing(s) ? 90 : 40); // 穢れの元は大きいので、花はその縁に咲く
      }
    }
    expect(flowers).toBeGreaterThan(0);
  });

  test('どの場面も、いくつもの世界のどこかに出る', () => {
    // 飢えで落ちた廃村はまれで、12345・7・99 にはないので、ある世界を探して足す。
    const ids = new Set([...worlds, ...worldsWithCause('famine', 1)].flatMap((w) => w.scenes.map((s) => s.id)));
    for (const b of SCENES) expect(ids.has(b.id)).toBe(true);
  });
  test('何も置けなかった設計図は、置いたと数えず場所も取らない（ほかのアンカーで試し直す）', () => {
    const rng = new Rng(1), out: SceneItem[] = [], placed: PlacedScene[] = [];
    const anchors = [{ kind: 'source' as const, x: 500, y: 500, dir: 0, r: 10, site: 0 }];
    // 見捨てられた穢れの元の設計図は、どの部分も省ける。どこにも置けなければ空になる。
    const made = placeScenes(rng, new WeightedBag(rng), anchors, { where: 'source', cause: 'abandoned' }, 1, () => false, out, placed);
    expect(made).toBe(0);
    expect(placed.length).toBe(0);
  });
});
