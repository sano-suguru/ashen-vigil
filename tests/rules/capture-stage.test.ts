import { describe, expect, test } from 'vitest';
import { jumpToDusk, newGame, teleport } from '../helpers/game';
import { placeResidents } from '../../src/capture/actors';
import { beforeTick, validateScene, type Scene } from '../../src/capture/stage';
import { Timeline } from '../../src/capture/timeline';
import { sceneChoices } from '../../src/capture/scene';
import { seasonOf } from '../../src/game/time';
import { isGate } from '../../src/game/buildings';
import { passableNow, setOpen } from '../../src/game/gate';
import * as Holy from '../../src/game/holy';
import { heroAloft } from '../../src/game/watch';
import { standPoint } from '../../src/game/residents';
import type { Building } from '../../src/game/types';
import { plan } from '../../src/game/village';
import { turn } from '../../src/game/werewolf';

const files = import.meta.glob('../../tools/capture/scenes/*.json', { eager: true, import: 'default' });
function scene(name: string): Scene {
  const data = files[`../../tools/capture/scenes/${name}.json`];
  validateScene(data);
  return data;
}
function advance(t: Timeline, tick: number) {
  while (t.state.tick < tick) t.step();
}

describe('撮影用シーン', () => {
  test('HUD の通知と体力の残像は描画を省いても更新され、保存したフレームから復元しても同じ速さで消える', () => {
    const t = new Timeline(newGame(), { name: '通知', duration: 5, clearEnemies: true });
    const g = t.game;
    g.body.hp = g.body.maxHp / 2;
    g.toasts.push('最初', 'あと');
    for (let i = 1; i <= 6; i++) g.newLog.push({ day: 1, time: '朝', text: String(i), kind: 'info' });
    t.step();
    expect(g.toasts).toHaveLength(0);
    expect(g.newLog).toHaveLength(0);
    expect(t.state.hud.lines.map(e => e.text)).toEqual(['3', '4', '5', '6']);
    expect(t.state.hud.toast).toBe('あと');
    const saved = t.save();
    advance(t, 60);
    expect(t.state.hud.ghostHp).toBeCloseTo(0.6);
    const again = Timeline.resume(saved);
    advance(again, 60);
    expect(again.state.hud).toEqual(t.state.hud);
    advance(again, 240);
    expect(again.state.hud.toastT).toBe(0);
    expect(again.state.hud.ghostHp).toBeCloseTo(0.5);
  });

  test('シーン名だけで保存済みの撮影条件を取得でき、未知のキーや不正な入力はエラーになる', () => {
    for (const name of ['parry', 'combo', 'winter-raid', 'emerge', 'horde', 'holy', 'gallows', 'village', 'funeral',
      'siege', 'clash', 'archer', 'death', 'choose', 'grave', 'lapse', 'title']) expect(scene(name).name).toBe(name);
    const base = { name: '村', duration: 2 };
    validateScene(base);
    for (const extra of [
      { fps: 60 }, { duration: 601 }, { duration: NaN }, { place: { x: 3 } }, { gate: -1 }, { time: 600 }, { grow: 1.5 },
      { weather: 'lightning' }, { season: 'winter', day: 1 }, { hero: { gear: { sword: 100 } } },
      { enemies: { kinds: ['undead'] } }, { enemies: { count: 501 } }, { actions: [{ mode: 'fight' }] },
      { enemies: { attackDelay: -1 } },
      { enemies: { kinds: ['cart'], rise: true } }, { actions: [{ at: 0, spawn: { kinds: ['bell'], rise: true } }] },
      { enemies: { wave: -1 } }, { enemies: { offsets: [] } }, { enemies: { offsets: [[1]] } },
      { actions: [{ at: 1, spawn: { columns: 0 } }] }, { actions: [{ at: 1, attack: 1 }] },
      { residents: [{ id: 12, job: 'priest' }] }, { buildings: [{ id: 'gate', op: 'damage' }] },
    ]) expect(() => validateScene({ ...base, ...extra })).toThrow(/scene/);
    for (const extra of [
      { preset: 'siege', place: 'holy' }, { preset: 'lapse', hero: { hp: 5 } },
      { preset: 'archer', hero: { dx: 10 } }, { hero: { mode: 'archer' } },
    ]) expect(() => validateScene({ ...base, ...extra })).toThrow();
  });

  test('一覧には配置できる人物と敵だけを載せ、武具の名前と同じ順で番号を指定できる', () => {
    expect(sceneChoices.jobs).not.toContain('knight');
    expect(sceneChoices.enemies).not.toContain('werewolf');
    const base = { name: '一覧', duration: 1 };
    validateScene({ ...base, enemies: { kinds: sceneChoices.enemies, wave: 4 },
      residents: sceneChoices.jobs.map(job => ({ job })) });
    for (const [slot, items] of Object.entries(sceneChoices.gear)) {
      const shot = (id: number) => validateScene({ ...base, hero: { gear: { [slot]: id } } });
      shot(items.length - 1);
      expect(() => shot(items.length)).toThrow(/gear/);
    }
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
    expect(gates.map(b => b.ring)).toEqual([s.gates[t.state.stage.gate].ring]);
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

  test('隊列に前後と左右のずれを加える。繰り返す並びを出現時刻や向きに依存せず使える', () => {
    const g = newGame();
    const t = new Timeline(g, {
      name: '斜めの隊列', duration: 2, clearEnemies: true,
      enemies: { x: 5000, y: 3000, angle: 90, distance: 12, count: 5, columns: 2, step: 20, spread: 10,
        offsets: [[1, 3], [4, -1], [0, 5]], interval: 0.25 },
    });
    expect(t.state.stage.pending.map(p => [p.tick, p.x, p.y])).toEqual([
      [15, 4996, 3016], [30, 5000, 3032], [45, 4992, 3033], [60, 5001, 3056],
    ]);
  });

  test('半フレームを切り上げ、入力と増援の時刻を撮影予定に合わせる', () => {
    // 1.025 秒は 61.5 フレームだが、浮動小数点演算では 61.49999999999999 になる。
    const g = newGame();
    const t = new Timeline(g, {
      name: '時刻', duration: 2, time: 'morning', clearEnemies: true,
      hero: { offhand: 'shield', invincible: true },
      enemies: { count: 2, interval: 1.025, distance: 90 },
      actions: [{ at: 1.025, swap: true }],
    });
    advance(t, 61);
    expect(g.body.offhand).toBe('shield');
    expect(t.state.events.some(e => e.type === 'spawn' && !e.setup)).toBe(false);
    t.step();
    expect(g.body.offhand).toBe('torch');
    expect(t.state.events.find(e => e.type === 'spawn' && !e.setup)?.tick).toBe(62);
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
    expect(g.body.hp).toBe(0);
  });

  test('弓は実際に登れる見張り台から射る', () => {
    const t = new Timeline(newGame(), { ...scene('archer'), grow: 0 });
    expect(heroAloft(t.game)?.h).toBe(1);
    advance(t, 90);
    expect(t.state.events.some(e => e.type === 'arrow' && e.actor === t.game.heroRid)).toBe(true);
  });

  test('家を完成させ、門を破損・修理するたびに歩行グリッドと門の登録が更新される', () => {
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
    const b = g.bOf(s).find(b => isGate(b.type) && b.ring === s.gates[t.state.stage.gate].ring)!;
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

  test('柵の修理で継ぎはぎが残るのは、破れた所と急ごしらえで塞いだ所だけ', () => {
    const g = newGame(), s = g.settlement(1)!;
    const [scratched, broken, plugged] = g.bOf(s).filter(b => b.type === 'palisade');
    plugged.plug = true;
    plugged.hp = 1;
    new Timeline(g, {
      name: '柵の修理', duration: 1, preset: 'siege', settlement: s.id, time: 'noon',
      buildings: [
        { id: scratched.id, op: 'damage', amount: 1 }, { id: scratched.id, op: 'repair' },
        { id: broken.id, op: 'break' }, { id: broken.id, op: 'repair' }, { id: plugged.id, op: 'repair' },
      ],
    });
    expect(scratched.hp).toBe(scratched.maxHp);
    expect(scratched.patchedDay).toBeUndefined();
    expect(broken.broken).toBe(false);
    expect(plugged.plug).toBeUndefined();
    for (const b of [broken, plugged]) expect(b.patchedDay).toBe(g.clock.day);
  });

  test('壊れていない篝火を修理しても薪は補充されず、歩行グリッドも再生成されない', () => {
    const g = newGame(), s = g.settlement(1)!;
    const fire = g.addBuilding(s, 'brazier', s.x, s.y, 0, true);
    const t = new Timeline(g, {
      name: '火の修理', duration: 1, preset: 'siege', settlement: s.id, time: 'night',
      actions: [{ at: 0.1, building: { id: fire.id, op: 'repair' } }],
    });
    fire.unlit = true;
    fire.hp--;
    s.stock.wood = 100;
    const version = g.world.navVersion;
    beforeTick(g, t.state.stage, t.scene, 6);
    expect(fire.hp).toBe(fire.maxHp);
    expect(fire.unlit).toBe(true);
    expect(s.stock.wood).toBe(100);
    expect(g.world.navVersion).toBe(version);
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

  test('直前のシーンでの主人公の死亡に依存せず、弔い・選択画面・墓参りを個別に準備できる', () => {
    const f = new Timeline(newGame(), { ...scene('funeral'), grow: 0 });
    advance(f, 130);
    const victim = f.state.events.find(e => e.setup && e.type === 'residentDeath')?.actor;
    expect(victim).toBeDefined();
    expect(f.state.events.some(e => e.type === 'funeral' && !e.setup && e.kind === 'burial' && e.target === victim)).toBe(true);
    const g = newGame(), old = g.heroRid;
    const grave = new Timeline(g, { ...scene('grave'), grow: 0 });
    expect(grave.state.events.some(e => e.type === 'successor' && e.setup)).toBe(true);
    expect(g.heroRid).not.toBe(old);
    expect(g.resident(old)?.rest).toBe('buried');
    expect(g.buildings.some(b => b.graves?.includes(old))).toBe(true);
    const chooser = new Timeline(newGame(), { ...scene('choose'), grow: 0 });
    expect(chooser.game.lifeOver?.rid).toBe(old);
    expect(chooser.game.body.hp).toBe(0);
  });

  test('季節や日付を指定しても、今の日付より前には戻さない', () => {
    const g = newGame();
    g.clock.day = g.cal.plan[0] + 3;
    const before = g.clock.day;
    new Timeline(g, { name: '春', duration: 1, season: 'spring', time: 'noon' });
    expect(seasonOf(g.cal, g.clock.day)).toBe(0);
    expect(g.clock.day).toBeGreaterThan(before);
    expect(() => new Timeline(g, { name: '前の日', duration: 1, day: 1 })).toThrow(/日付/);
  });

  test('今の時刻より前の時間帯を指定すると、次の日のその時刻にする', () => {
    const g = newGame();
    g.clock.t = 120;
    const before = g.clock.day;
    new Timeline(g, { name: '夜明け', duration: 1, time: 'dawn' });
    expect(g.clock).toMatchObject({ day: before + 1, t: 8 });
    g.clock.t = 120;
    expect(() => new Timeline(g, { name: '同じ日の夜明け', duration: 1, day: g.clock.day, time: 'dawn' })).toThrow(/時刻/);
  });

  test.each(['night', 'spring'])('夜の間に日付が進む指定（%s）では、夜明けまで進めてから日付を変える', (when) => {
    const g = newGame();
    jumpToDusk(g);
    g.clock.t += 100;
    const day = g.clock.day, u = g.spawnUndead('zombie', g.body.x + 200, g.body.y, -1);
    const scene = when === 'night' ? { time: 'night' as const } : { season: 'spring' as const, time: 'noon' as const };
    new Timeline(g, { name: '夜', duration: 1, ...scene });
    expect(g.clock.day).toBeGreaterThan(day);
    expect(g.night).toBe(when === 'night');
    expect(u.burnT > 0 || u.deadT > 0 || !g.undead.includes(u)).toBe(true);
    expect(g.lifeOver).toBeFalsy();
  });

  test('弓のシーンで建物を変えた時は、その集落の見張り台から射る', () => {
    const g = newGame();
    expect(() => new Timeline(g, { name: '弓', duration: 1, preset: 'archer', buildings: [{ build: 'house', op: 'complete' }] }))
      .toThrow(/見張り台/);
    const t = new Timeline(newGame(), { name: '弓', duration: 1, preset: 'archer', settlement: 1, buildings: [{ build: 'house', op: 'complete' }] });
    expect(t.state.stage.sid).toBe(1);
  });
});

describe('撮影時の配置と所属', () => {
  test('荷車を集落と逆に向けると、最初のフレームから引き手がその前に並ぶ', () => {
    const g = newGame();
    new Timeline(g, {
      name: '荷車', duration: 1, clearEnemies: true,
      enemies: { kinds: ['cart'], x: g.home.x + 100, y: g.home.y, facing: 0 },
    });
    const cart = g.undead.find(u => u.kind === 'cart')!;
    expect(cart).toMatchObject({ cartA: 0, heading: 0 });
    const pullers = g.undead.filter(u => u.hitch === cart.id);
    expect(pullers).toHaveLength(2);
    expect(pullers.every(u => u.x > cart.x && u.heading === 0)).toBe(true);
  });

  test('所属集落から離れていても、弔い鐘と護衛が指定した地点に現れる', () => {
    const g = newGame(), gate = g.settlement(1)!.gates[0];
    new Timeline(g, {
      name: '遠方の鐘', duration: 1, place: { x: gate.x, y: gate.y }, clearEnemies: true,
      enemies: { kinds: ['bell'], distance: 0 },
    });
    const { x, y } = g.body;
    expect(g.undead.find(u => u.kind === 'bell')).toMatchObject({ x, y, sid: g.homeSid });
    const guards = g.undead.filter(u => u.kind === 'zombie');
    expect(guards).toHaveLength(3);
    for (const u of guards) expect(u).toMatchObject({ sid: g.homeSid, anchor: { x, y } });
  });

  test('撮影中の操作で家が完成した時刻を、遠方の集落の数値処理と区別して探せる', () => {
    const t = new Timeline(newGame(), {
      name: '家の完成', duration: 1, preset: 'siege', settlement: 1,
      actions: [{ at: 0.1, building: { build: 'house', op: 'complete' } }],
    });
    advance(t, 6);
    const built = t.state.events.find(e => e.type === 'built' && !e.setup && !e.abstract);
    expect(built).toMatchObject({ tick: 6, kind: 'house', sid: 1 });
  });

  test('離れた集落の司祭も配置直後から弔いを続けて埋葬する', () => {
    const g = newGame(), s = g.settlement(1)!;
    expect(g.detailed.has(s.id)).toBe(false);
    const t = new Timeline(g, { ...scene('funeral'), grow: 0, settlement: s.id,
      buildings: g.bOf(s).some(b => b.type === 'graveplot' && b.progress === 1) ? [] : [{ build: 'graveplot', op: 'complete' }] });
    expect(g.rOf(s).find(r => r.task?.kind === 'rite')?.task?.phase).toBe(1);
    advance(t, 130);
    expect(t.state.events.some(e => !e.setup && e.type === 'funeral' && e.sid === s.id)).toBe(true);
    expect(() => new Timeline(newGame(), { ...scene('funeral'), grow: 0, hero: { x: s.x, y: s.y } })).toThrow(/弔い/);
  });

  test('遠方の門を壊して警鐘を鳴らす。波に属する敵を見つけると見張りが前線を作る', () => {
    const g = newGame(), base = scene('winter-raid');
    const t = new Timeline(g, { ...base, enemies: { ...base.enemies, wave: 4 } });
    const sid = t.state.stage.sid;
    expect(g.watchAlarm.has(sid)).toBe(true);
    expect(g.undead.every(u => u.wave === 4)).toBe(true);
    advance(t, 35);
    expect(g.watchFront.get(sid)?.wave).toBe(4);
  });

  test('石門が完成したら木門に代わって敵の標的になり、次の操作で損傷する', () => {
    const g = newGame(), s = g.settlement(1)!;
    const wood = g.bOf(s).find(b => b.type === 'palisade_gate' && b.ring === s.gates[0].ring)!;
    const stone = g.addBuilding(s, 'stonewall_gate', wood.x, wood.y, wood.rot, false, wood.ring);
    const t = new Timeline(g, {
      name: '石門', duration: 1, preset: 'siege', settlement: s.id, time: 'noon', clearEnemies: true,
      actions: [{ at: 0.1, building: { id: stone.id, op: 'complete' }, spawn: { target: 'gate' } },
        { at: 0.2, building: { id: 'gate', op: 'damage', amount: 10 } }],
    });
    advance(t, 5);
    g.flowDirty = false;
    beforeTick(g, t.state.stage, t.scene, 6);
    expect(g.undead[0].targetId).toBe(stone.id);
    expect(g.flowDirty).toBe(true);
    advance(t, 12);
    expect(stone.hp).toBe(stone.maxHp - 10);
  });

  test('リプレイで門の開閉と聖堂の建て替えの進み具合を区別する', () => {
    const g = newGame(), t = new Timeline(g, { name: '建て替え中の村', duration: 1 });
    const gate = g.buildings.find(b => isGate(b.type) && !b.broken && b.progress >= 1)!;
    const chapel = g.buildings.find(b => b.type === 'chapel' && b.tier === 2)!;
    const initial = t.fingerprint();
    setOpen(g, gate, !gate.open);
    expect(t.fingerprint()).not.toEqual(initial);
    chapel.upgrade = { to: 3, progress: 0.25, supplied: true };
    const saved = t.save(), before = t.fingerprint();
    chapel.upgrade.progress += 0.1;
    expect(t.fingerprint()).not.toEqual(before);
    expect(Timeline.resume(saved).fingerprint()).toEqual(before);
  });

  test('準備の途中で建てた門を続けて壊せる', () => {
    const g = newGame(), s = g.home;
    expect(g.bOf(s).some(b => isGate(b.type))).toBe(false);
    const index = s.gates.length - 1;
    const scene: Scene = { name: '築城', gate: index, duration: 1, buildings: [
      { build: 'palisade', op: 'complete', untilGate: true, as: 'entrance' },
      { id: 'gate', op: 'break' },
    ] };
    const t = new Timeline(g, scene);
    const gate = g.building(g.captureBuildings!.get('built:entrance')!)!;
    expect(gate).toMatchObject({ type: 'palisade_gate', ring: s.gates[index].ring, broken: true });
    expect(Timeline.resume(t.save()).fingerprint()).toEqual(t.fingerprint());
  });

  test('門まで建てる指定では、既に立っている門を使い、ほかの区画を埋めない', () => {
    const g = newGame(), s = g.settlement(1)!;
    const gate = g.bOf(s).find(b => isGate(b.type) && b.ring === s.gates[0].ring)!;
    const total = g.bOf(s).length;
    const build = { build: 'palisade', op: 'complete', untilGate: true } as const;
    new Timeline(g, { name: '既存の門', settlement: s.id, duration: 1, buildings: [
      { ...build, as: 'east' }, { id: 'built:east', op: 'damage', amount: 10 },
    ] });
    expect(g.bOf(s)).toHaveLength(total);
    expect(gate.hp).toBe(gate.maxHp - 10);
    for (const wrong of [{ op: 'plan' }, { build: 'house' }]) {
      expect(() => validateScene({ name: '誤り', duration: 1, buildings: [{ ...build, ...wrong }] })).toThrow(/untilGate/);
    }
    expect(() => new Timeline(g, { name: '範囲外', duration: 1, gate: 999, buildings: [build] })).toThrow(/gate/);
  });

  test('屍犬は同じ時刻に続けて現れる仲間とだけ群れる。地中から現れた屍者にも向きを指定できる', () => {
    const g = newGame();
    new Timeline(g, { name: '群れ', duration: 1, clearEnemies: true,
      enemies: { kinds: ['zombie', 'dog', 'dog', 'dog'], rise: true, facing: 90 } });
    expect(g.undead[0].heading).toBeCloseTo(Math.PI / 2);
    const dogs = g.undead.filter(u => u.kind === 'dog');
    expect(dogs).toHaveLength(3);
    expect(dogs[0].pack).toBeDefined();
    expect(dogs.every(u => u.pack === dogs[0].pack && u.packN === 3)).toBe(true);
    expect(new Set(dogs.map(u => u.slot)).size).toBe(3);
  });

  test('聖都で歩かせる人は動いている区画から選び、遠い区画の人は家から出さない', () => {
    const g = newGame(), s = Holy.holyOf(g)!;
    new Timeline(g, { ...scene('holy'), settlement: s.id });
    const residents = g.rOf(s).filter(r => r.role != null && r.job !== 'knight');
    const near = residents.find(r => Holy.live(g, r))!;
    const far = residents.find(r => !Holy.live(g, r))!;
    const walk = (id: number) => placeResidents(g, s, [{ id, walkTo: [g.body.x + 30, g.body.y] }]);
    expect(() => walk(far.id)).toThrow(/区画/);
    expect(far.inside).not.toBeNull();
    walk(near.id);
    expect(near.task?.kind).toBe('wander');
    expect(near.inside).toBeNull();
  });

  test('聖都には村の見張りを追加せず、夜番を始める前に既存の住民の選び方を知らせる', () => {
    const g = newGame(), s = Holy.holyOf(g)!;
    const count = g.rOf(s).length;
    expect(() => new Timeline(g, { ...scene('holy'), settlement: s.id, time: 'night',
      residents: [{ job: 'watchman' }] })).toThrow(/聖都.*job.*id/);
    expect(g.rOf(s)).toHaveLength(count);
  });

  test('収穫を運んでいる住民は荷物を持ったまま別の仕事に移せない', () => {
    const g = newGame();
    const r = g.rOf(g.home).find(r => r.job === 'farmer' && r.id !== g.heroRid)!;
    r.carrying = { res: 'food', amt: 5 };
    expect(() => placeResidents(g, g.home, [{ id: r.id, work: 'pray' }])).toThrow(/運搬/);
  });

  test('人狼を取り除くと元の住民が戻る', () => {
    const g = newGame();
    const r = g.rOf(g.home).find(r => r.job === 'farmer' && r.id !== g.heroRid)!;
    turn(g, r);
    expect(r.beast).toBeDefined();
    expect(() => new Timeline(g, { name: '移動', duration: 1, residents: [{ id: r.id }] })).toThrow(/人狼/);
    new Timeline(g, { name: '除去', duration: 1, clearEnemies: true });
    expect(r.beast).toBeUndefined();
    expect(r.inside).toBeNull();
  });

  test('撮影で指示した大工も、柵の真ん中が深い水なら陸にかかる端の内側から建てる', () => {
    const g = newGame(2), s = g.home;
    const walls: Building[] = [];
    for (let b = plan(g, s, 'palisade'); b; b = plan(g, s, 'palisade')) walls.push(b);
    const targets = [false, true].map(wet => walls.find(b => g.world.noFenceAt(b.x, b.y) === wet)!);
    new Timeline(g, { name: '柵の普請', duration: 1,
      residents: targets.map(b => ({ job: 'carpenter', work: 'build', targetId: b.id })) });
    for (const b of targets) {
      const p = g.world.fenceWorkSpot(s.x, s.y, b.x, b.y, b.rot)!;
      const task = g.living.find(r => r.task?.kind === 'build' && r.task.targetId === b.id)?.task;
      expect(task).toMatchObject(standPoint(g, p.x, p.y));
    }
  });

  test('畑の仕事は畑の中で行い、冬と破損時には指示できない', () => {
    const farm = (winter: boolean, broken: boolean) => {
      const g = newGame(), s = g.home;
      const b = g.bOf(s).find(b => b.type === 'farm') ?? g.addBuilding(s, 'farm', s.x + 70, s.y, 0, true);
      b.broken = broken;
      new Timeline(g, { name: '畑', duration: 1, season: winter ? 'winter' : 'spring',
        residents: [{ job: 'farmer', work: 'farm', targetId: b.id }] });
      return { b, task: g.living.at(-1)!.task! };
    };
    const { b, task } = farm(false, false);
    expect(task.y).toBe(b.y);
    expect(Math.abs(task.x - b.x)).toBeLessThanOrEqual(8);
    expect(() => farm(true, false)).toThrow(/冬/);
    expect(() => farm(false, true)).toThrow(/畑/);
  });

  test.each(['主人公の村', '別の村'])('%sを冬に移すと、畑への移動と作業をやめ、収穫済みの荷は運び続ける', village => {
    const g = newGame(), s = village === '主人公の村' ? g.home : g.settlement(1)!;
    if (s !== g.home) teleport(g, s.x, s.y);
    const b = g.bOf(s).find(b => b.type === 'farm' && b.progress === 1 && !b.broken) ?? g.addBuilding(s, 'farm', s.x + 70, s.y, 0, true);
    placeResidents(g, s, [{ job: 'farmer', count: 3, work: 'farm', targetId: b.id }]);
    const [walking, working, carrying] = g.rOf(s).slice(-3);
    walking.state = 'walk';
    walking.moving = true;
    working.task!.phase = 1;
    working.state = 'work';
    carrying.task!.phase = 2;
    carrying.carrying = { res: 'food', amt: 9 };
    new Timeline(g, { name: '秋の村', duration: 1, season: 'autumn', time: 'noon' });
    expect(working.task?.kind).toBe('farm');
    const t = new Timeline(g, { name: '冬の村', duration: 1, weather: 'snow', time: 'noon' });
    for (const r of [walking, working]) expect(r).toMatchObject({ task: null, state: 'idle', moving: false });
    expect(carrying.task).toMatchObject({ kind: 'farm', phase: 2 });
    expect(carrying.carrying).toEqual({ res: 'food', amt: 9 });
    t.step();
    expect(working.task?.kind).not.toBe('farm');
  });

  test('呼び出し元・保存時・復元後でシーン設定やアクション配列の参照を共有しない', () => {
    const s: Scene = { name: '保存', duration: 1, hero: { hp: 70 }, actions: [{ at: 0.25, die: true }] };
    const t = new Timeline(newGame(), s);
    s.actions![0].die = false;
    expect(t.state.stage.actions[0].die).toBe(true);
    const point = t.save();
    t.scene.hero!.hp = 60;
    expect(point.scene.hero!.hp).toBe(70);
    const resumed = Timeline.resume(point);
    point.scene.hero!.hp = 50;
    expect(resumed.scene.hero!.hp).toBe(70);
  });

  test('敵を指定した処刑場では待たずに始め、準備だけでは日付が変わらない', () => {
    const g = newGame(), day = g.clock.day;
    const t = new Timeline(g, { ...scene('gallows'), time: 599, enemies: { count: 2, attackDelay: 3, interval: 0.5 } });
    expect(g.clock.day).toBe(day);
    expect(g.clock.t).toBe(599);
    expect(g.undead.at(-1)?.cooldown).toBe(3);
    expect(t.state.stage.pending[0].tick).toBe(30);
    expect(() => new Timeline(newGame(), { ...scene('gallows'), time: 599 })).toThrow(/日付/);
  });
});
