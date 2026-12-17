import { describe, expect, test } from 'vitest';
import { newGame } from '../helpers/game';
import { validateScene, type Scene } from '../../src/capture/stage';
import { Timeline } from '../../src/capture/timeline';
import { seasonOf } from '../../src/game/time';
import { isGate } from '../../src/game/buildings';
import { passableNow } from '../../src/game/gate';
import { heroAloft } from '../../src/game/watch';

const files = import.meta.glob('../../tools/capture/scenes/*.json', { eager: true, import: 'default' });
function scene(name: string): Scene {
  const data = files[`../../tools/capture/scenes/${name}.json`];
  validateScene(data);
  return data;
}
function advance(t: Timeline, tick: number) {
  while (t.state.tick < tick) t.step();
}

describe('撮影用の場面', () => {
  test('保存した条件は場面名だけで見つかり、未知のキーや不正な入力を読み飛ばさない', () => {
    for (const name of ['parry', 'combo', 'winter-raid', 'emerge', 'horde', 'holy', 'gallows', 'village', 'funeral',
      'siege', 'clash', 'archer', 'death', 'choose', 'grave', 'lapse', 'title']) expect(scene(name).name).toBe(name);
    const base = { name: '村', duration: 2 };
    validateScene(base);
    for (const extra of [
      { fps: 60 }, { duration: 601 }, { duration: NaN }, { place: { x: 3 } }, { gate: -1 }, { time: 600 }, { grow: 1.5 },
      { weather: 'lightning' }, { season: 'winter', day: 1 }, { hero: { gear: { sword: 100 } } },
      { enemies: { kinds: ['undead'] } }, { enemies: { count: 501 } }, { actions: [{ mode: 'fight' }] },
      { enemies: { attackDelay: -1 } },
      { actions: [{ at: 1, spawn: { columns: 0 } }] }, { actions: [{ at: 1, attack: 1 }] },
      { residents: [{ id: 12, job: 'priest' }] }, { buildings: [{ id: 'gate', op: 'damage' }] },
    ]) expect(() => validateScene({ ...base, ...extra })).toThrow(/scene/);
    for (const extra of [
      { preset: 'siege', place: 'holy' }, { preset: 'lapse', hero: { hp: 5 } },
      { preset: 'archer', hero: { dx: 10 } }, { hero: { mode: 'archer' } },
    ]) expect(() => validateScene({ ...base, ...extra })).toThrow();
  });

  test('敵の振りかぶりを見て盾で弾いてから反撃する。途中からカメラを変えても同じ時刻に当たる', () => {
    const t = new Timeline(newGame(), scene('parry'));
    advance(t, 50);
    expect(t.state.stage.mode).toBe('counter');
    const p = t.save();
    advance(t, 150);
    const a = t.state.events.find(e => e.type === 'parry');
    const b = t.state.events.find(e => e.type === 'hit');
    expect(a?.tick).toBeLessThan(b!.tick);
    expect(t.state.stage.mode).toBe('fight');
    const second = Timeline.resume(p);
    second.state.stage.camera = { target: 'hero', angle: 180 };
    advance(second, 150);
    expect(second.fingerprint()).toEqual(t.fingerprint());
    const without = new Timeline(newGame(), { ...scene('parry'), hero: { ...scene('parry').hero, parryLead: 0 } });
    advance(without, 90);
    expect(without.state.events.some(e => e.type === 'parry')).toBe(false);
  });

  test('冬の夜の集落の指定した門だけを破り、通行と氷を更新してから五十体を置く', () => {
    const g = newGame();
    const t = new Timeline(g, scene('winter-raid'));
    const s = g.settlement(t.state.stage.sid)!;
    expect(seasonOf(g.cal, g.clock.day)).toBe(3);
    expect(g.weather).toBe('snow');
    expect(g.night).toBe(true);
    expect(g.world.riverMode).toBe('frozen');
    expect(g.detailed.has(s.id)).toBe(true);
    const gates = g.bOf(s).filter(b => isGate(b.type) && b.broken);
    expect(gates.map(b => b.id)).toEqual([t.state.stage.gateId]);
    expect(g.gateCells.has(gates[0].id)).toBe(false);
    expect(g.undead).toHaveLength(50);
    expect(g.undead.every(u => u.sid === s.id && u.siteId === -1)).toBe(true);
    expect(t.state.events.find(e => e.type === 'gateBroken')).toMatchObject({ setup: true, tick: 0, sid: s.id });
  });

  test('盾で一撃を弾いてから、寄ってきた二体に三段を当てる', () => {
    const t = new Timeline(newGame(), scene('combo'));
    advance(t, 190);
    expect(t.state.events.filter(e => e.type === 'parry' || e.type === 'combo3').map(e => e.type)).toEqual(['parry', 'combo3']);
    expect(t.state.events.some(e => e.type === 'kill')).toBe(true);
  });

  test('住民を配置し、入力と出現を指定した時点だけに適用する。無敵でも明示した死亡を反映する', () => {
    const g = newGame(), before = g.living.length;
    const t = new Timeline(g, {
      name: '入力', duration: 2, time: 'morning', clearEnemies: true,
      hero: { offhand: 'shield', invincible: true, hp: 30 },
      residents: [{ job: 'farmer', dx: -40, count: 2, work: 'pray' }],
      enemies: { count: 2, interval: 0.25, distance: 45, attackDelay: 1 },
      actions: [{ at: 0.8, die: true }, { at: 0.5, spawn: { kinds: ['zombie'] } }, { at: 0.1, swap: true }],
    });
    expect(g.living).toHaveLength(before + 2);
    expect(g.undead[0].cooldown).toBe(1);
    expect(g.living.slice(-2).every(r => r.task?.kind === 'pray' && r.sid === g.homeSid)).toBe(true);
    advance(t, 6);
    expect(g.body.offhand).toBe('torch');
    advance(t, 47);
    expect(g.body.hp).toBe(30);
    expect(g.body.dead).toBe(false);
    expect(t.state.events.filter(e => e.type === 'spawn' && !e.setup).map(e => e.tick)).toEqual([15, 30]);
    t.step();
    expect(g.lifeOver).toBeTruthy();
    expect(t.state.events.find(e => e.type === 'death')).toMatchObject({ tick: 48, time: 0.8 });
  });

  test('弓は実際に登れる見張り台から射る', () => {
    const t = new Timeline(newGame(), { ...scene('archer'), grow: 0 });
    expect(heroAloft(t.game)?.h).toBe(1);
    advance(t, 90);
    expect(t.state.events.some(e => e.type === 'arrow' && e.actor === t.game.heroRid)).toBe(true);
  });

  test('家が完成する。門の破損と修理の都度、歩行用の格子と門の登録が変わる', () => {
    const g = newGame();
    const s = g.settlement(1)!;
    const before = g.bOf(s).filter(b => b.type === 'house').length;
    const t = new Timeline(g, {
      name: '修繕', duration: 3, preset: 'siege', settlement: s.id, time: 'noon',
      buildings: [{ build: 'house', op: 'complete' }],
      actions: [
        { at: 0.1, building: { id: 'gate', op: 'break' } },
        { at: 0.2, building: { id: 'gate', op: 'repair' } },
        { at: 0.3, building: { id: 'gate', op: 'close' } },
      ],
    });
    expect(g.bOf(s).filter(b => b.type === 'house' && b.progress === 1)).toHaveLength(before + 1);
    const b = g.building(t.state.stage.gateId!)!;
    expect(g.gateCells.has(b.id)).toBe(true);
    advance(t, 6);
    expect(b.broken).toBe(true);
    expect(g.gateCells.has(b.id)).toBe(false);
    expect(t.state.events.find(e => e.type === 'gateBroken')).toMatchObject({ tick: 6, target: b.id });
    advance(t, 12);
    expect(b.hp).toBe(b.maxHp);
    expect(g.gateCells.has(b.id)).toBe(true);
    advance(t, 108);
    expect(passableNow(g, b)).toBe(false);
  });

  test('早送りは季節の変わり目を通り、指定した秒数の端数を次の更新に持ち越す', () => {
    const g = newGame();
    const t = new Timeline(g, {
      name: '夏の初日', duration: 2, preset: 'lapse', daysPerSecond: 0.25,
      day: g.cal.plan[0], time: 599, light: 'noon',
    });
    advance(t, 8);
    expect(g.clock.day).toBe(g.cal.plan[0] + 1);
    expect(g.clock.t + t.state.stage.credit).toBeCloseTo(19);
    expect(t.state.events.some(e => !e.setup && e.type === 'season')).toBe(true);
  });

  test('弔い・選択画面・墓参りは、直前の場面で主人公を死なせずに用意できる', () => {
    const f = new Timeline(newGame(), { ...scene('funeral'), grow: 0 });
    advance(f, 130);
    expect(f.state.events.some(e => e.type === 'funeral' && !e.setup && e.kind === 'burial')).toBe(true);
    const g = newGame(), old = g.heroRid;
    const grave = new Timeline(g, { ...scene('grave'), grow: 0 });
    expect(grave.state.events.some(e => e.type === 'successor' && e.setup)).toBe(true);
    expect(g.heroRid).not.toBe(old);
    expect(g.resident(old)?.rest).toBe('buried');
    expect(g.buildings.some(b => b.graves?.includes(old))).toBe(true);
    const chooser = new Timeline(newGame(), { ...scene('choose'), grow: 0 });
    expect(chooser.game.lifeOver?.rid).toBe(old);
  });
});
