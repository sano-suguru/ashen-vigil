import { describe, expect, test } from 'vitest';
import { campOf, fencedOf, newGame } from '../helpers/game';
import { sceneChoices, validateScene, type Scene } from '../../src/capture/scene';
import { MissingSubject } from '../../src/capture/survey';
import { Timeline } from '../../src/capture/timeline';
import { bodyRect } from '../../src/game/buildings';
import { hedgeOf, hedgeSpot } from '../../src/game/hedge';
import { canStand } from '../../src/game/residents';
import { N_WALL } from '../../src/world/world';

describe('撮影中の家ごとの垣', () => {
  test('家の北に立て、垣と家の間を通れる。柵を立てた時点で垣が片づく', () => {
    const g = newGame(), s = campOf(g);
    const house = g.bOf(s).find(b => b.type === 'house')!;
    const scene: Scene = {
      name: '菜園', duration: 1, settlement: s.id, place: { x: s.x, y: s.y },
      buildings: [{ build: 'hedge', op: 'complete' }],
      actions: [{ at: 0, building: { build: 'palisade', op: 'complete' } }],
    };
    expect(sceneChoices.buildings).toContain('hedge');
    validateScene(scene);
    const t = new Timeline(g, scene);
    const b = hedgeOf(g, house)!;
    expect(b).toMatchObject({ ...hedgeSpot(house), progress: 1, supplied: true });
    const cell = g.world.cellOf(b.x, b.y);
    expect(g.world.nav[cell]).toBe(N_WALL);
    expect(g.world.navOwner[cell]).toBe(b.id);
    expect(canStand(g, b.x, (b.y + bodyRect(house).y0) / 2)).toBe(true);
    expect(t.state.events.find(e => e.target === b.id)).toMatchObject({ type: 'built', kind: 'hedge', setup: true });
    t.step();
    expect(g.building(b.id)).toBeUndefined();
    expect(g.world.navOwner[cell]).not.toBe(b.id);
  });

  test('大工が作業する建設途中の垣を、保存した名前で参照して完成させる', () => {
    const g = newGame(), s = campOf(g);
    const scene: Scene = {
      name: '菜園', duration: 1, settlement: s.id, place: { x: s.x, y: s.y },
      buildings: [{ build: 'hedge', as: '菜園', op: 'plan' }],
      residents: [{ job: 'carpenter', work: 'build', targetId: 'built:菜園' }],
      actions: [{ at: 0, building: { id: 'built:菜園', op: 'complete' } }],
    };
    validateScene(scene);
    const t = new Timeline(g, scene);
    const b = g.bOf(s).find(b => b.type === 'hedge')!;
    expect(b.progress).toBe(0);
    expect(g.rOf(s).some(r => r.task?.kind === 'build' && r.task.targetId === b.id)).toBe(true);
    const again = Timeline.resume(t.save());
    again.step();
    expect(again.game.building(b.id)?.progress).toBe(1);
    expect(b.progress).toBe(0);
  });

  test('計画した垣を ID で完成・破壊・修理すると、その都度歩行グリッドが更新される', () => {
    const g = newGame(), s = campOf(g);
    const house = g.bOf(s).find(b => b.type === 'house')!;
    const t = new Timeline(g, {
      name: '垣の修理', duration: 1, settlement: s.id, place: { x: s.x, y: s.y },
      buildings: [{ build: 'hedge', op: 'plan' }],
    });
    const b = hedgeOf(g, house)!, cell = g.world.cellOf(b.x, b.y);
    expect(b.progress).toBe(0);
    expect(g.world.nav[cell]).not.toBe(N_WALL);
    t.state.stage.actions.push(
      { at: 0, building: { id: b.id, op: 'complete' } },
      { at: 2 / 60, building: { id: b.id, op: 'break' } },
      { at: 3 / 60, building: { id: b.id, op: 'repair' } },
    );
    t.step();
    expect(g.world.navOwner[cell]).toBe(b.id);
    t.step();
    expect(g.world.nav[cell]).not.toBe(N_WALL);
    expect(t.state.events.find(e => e.type === 'buildingBroken')).toMatchObject({ kind: 'hedge', target: b.id, tick: 2 });
    t.step();
    expect(b.hp).toBe(b.maxHp);
    expect(g.world.navOwner[cell]).toBe(b.id);
    expect(hedgeOf(g, house)).toBe(b);
  });

  test('柵で囲う村や菜園の側に空きがない家には、ほかの場所に垣を立てず候補から外す', () => {
    const g = newGame(), s = campOf(g);
    const { x, y } = hedgeSpot(g.bOf(s).find(b => b.type === 'house')!);
    g.addBuilding(s, 'brazier', x, y, 0, true);
    for (const village of [fencedOf(g), s]) {
      expect(() => new Timeline(g, { name: '垣', duration: 1, settlement: village.id,
        buildings: [{ build: 'hedge', op: 'complete' }] })).toThrow(MissingSubject);
      expect(g.bOf(village).some(b => b.type === 'hedge')).toBe(false);
    }
  });
});
