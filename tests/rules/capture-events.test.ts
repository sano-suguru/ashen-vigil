// 操作入力と結果確定のタイミングを区別して撮影イベントを記録する。
import { describe, expect, test } from 'vitest';
import { addAdults, campOf, fencedOf, idle, jumpToDusk, knightOf, newGame, noRaids, run, teleport } from '../helpers/game';
import type { Game } from '../../src/game/game';
import type { CaptureEvent } from '../../src/game/capture-event';
import * as Body from '../../src/game/body';
import * as Downed from '../../src/game/downed';
import * as Funeral from '../../src/game/funeral';
import * as Life from '../../src/game/life';
import * as Npc from '../../src/game/npc';
import * as Residents from '../../src/game/residents';
import * as Review from '../../src/game/review';
import * as Places from '../../src/game/settlement';
import * as Travel from '../../src/game/travel';
import * as Undead from '../../src/game/undead';
import * as Watch from '../../src/game/watch';
import { isGate } from '../../src/game/buildings';
import { damageBuilding, tier } from '../../src/game/village';
import { rimPoint } from '../../src/game/ring';
import { N_BLOCK, N_FREE } from '../../src/world/world';

const STEP = 1 / 60;

function observe(g: Game): CaptureEvent[] {
  const events: CaptureEvent[] = [];
  g.onCapture = (event) => events.push(event);
  return events;
}

describe('撮影中の戦い', () => {
  test('荷車を引く二体は、轅の先で左右に並んだ位置で一度だけ出現を記録する', () => {
    const g = newGame(), log = observe(g);
    g.undead.length = 0;
    const cart = Undead.spawnCart(g, g.home, g.home, Math.PI / 3);
    expect(g.undead.filter(u => u.hitch === cart.id)).toHaveLength(2);
    expect(log).toMatchObject(g.undead.map(u => ({ type: 'spawn', actor: u.id, kind: u.kind, x: u.x, y: u.y })));
    Undead.update(g, STEP);
    expect(log.filter(e => e.type === 'spawn')).toHaveLength(3);
  });

  test.each(['bell', 'cart'])('%s の周囲に立てないとき、足もとに現れた位置で出現を記録する', kind => {
    const g = newGame(), s = g.home, w = g.world;
    const u = kind === 'bell' ? Undead.spawnBellAt(g, s, s.x, s.y, -1) : Undead.spawnCart(g, s, s);
    g.undead = [u];
    if (kind === 'bell') u.tollT = Undead.BELL.every;
    else u.unloadT = Undead.CART.drop;
    w.nav.fill(N_BLOCK);
    w.nav[w.cellOf(u.x, u.y)] = N_FREE;
    const log = observe(g);
    Undead.update(g, STEP);
    const born = g.undead.filter(z => z.kind === 'zombie');
    expect(born).toHaveLength(kind === 'bell' ? Undead.BELL.call : 1);
    expect(log).toMatchObject(born.map(z => ({ type: 'spawn', actor: z.id, x: u.x, y: u.y })));
  });

  test('盾を構えた時点ではパリィイベントは発生せず、攻撃を弾いた時点で一度だけ発生する', () => {
    const g = newGame(), k = g.body;
    k.offhand = 'shield';
    const u = g.spawnUndead('skeleton', k.x + 12, k.y, -1);
    const log = observe(g);
    Body.update(g, STEP, { ...idle(g), block: true, aimX: u.x, aimY: u.y });
    expect(k.parryT).toBeGreaterThan(0);
    expect(log).toHaveLength(0);
    Body.hurtBody(g, 10, u.x, u.y, 1, u.kind);
    expect(log).toMatchObject([{ type: 'parry', actor: g.heroRid, target: u.id, kind: u.kind }]);
    Body.hurtBody(g, 10, u.x, u.y, 1, u.kind);
    expect(log.map((e) => e.type)).toEqual(['parry', 'hurt']);
  });

  test.each([
    { result: '一段目だけ空振り', miss: 1, steps: [2, 3] },
    { result: '三段目だけ空振り', miss: 3, steps: [1, 2] },
    { result: '三段目を盾で防がれた', guard: true, steps: [1, 2] },
    { result: 'すべて命中', steps: [1, 2, 3] },
  ])('剣の三連撃は全段でダメージを与えた場合だけ記録される（$result）', ({ miss, guard, steps }) => {
    const g = newGame(), k = g.body;
    g.undead.length = 0;
    const foes = [-2, 2].map((dy) => g.spawnUndead('skeleton', k.x + 14, k.y + dy, -1));
    const log = observe(g);
    for (let i = 0; i < 240; i++) {
      k.stamina = k.maxStamina;
      for (const u of foes) {
        u.x = k.x + ((k.combo ?? 0) + 1 === miss ? 100 : 14);
        u.heading = Math.PI;
        u.guard = k.combo === 2 && guard ? 1000 : 0;
        u.hp = k.combo === 2 ? 1 : 500;
      }
      Body.update(g, STEP, { ...idle(g), attack: true, aimX: k.x + 30, aimY: k.y });
      if (k.combo === 2 && k.hitDone) break;
    }
    expect(k.combo).toBe(2);
    expect(k.hitDone).toBe(true);
    expect(log.filter((e) => e.type === 'hit').map((e) => e.step)).toEqual(steps.flatMap((step) => [step, step]));
    expect(log.filter((e) => e.type === 'multiHit').map((e) => e.step)).toEqual(steps);
    expect(log.filter((e) => e.type === 'combo3')).toMatchObject(steps.length === 3 ? [{ count: 2, kills: 2 }] : []);
    expect(log.filter((e) => e.type === 'kill').map((e) => e.target)).toEqual(steps.includes(3) ? foes.map((u) => u.id) : []);
    expect('captureComboHits' in g.save()).toBe(false);
  });

  test.each([false, true])('弓を引いた時点では発射イベントは発生せず、発射後に矢が当たると命中が記録される（命中 %s）', (connect) => {
    const g = newGame(), s = fencedOf(g);
    noRaids(g);
    teleport(g, s.x, s.y);
    const tower = g.bOf(s).find((b) => b.type === 'watchtower')!;
    g.body.x = tower.doorX; g.body.y = tower.doorY;
    expect(Watch.heroClimb(g)).toBe(true);
    run(g, Watch.LADDER_TIME + 0.2);
    const p = Watch.heroPerchOf(g)!;
    s.arrows = 5;
    g.undead.length = 0;
    const log = observe(g);
    const u = g.spawnUndead('zombie', p.x + 50, p.y, -1);
    const shot = { ...idle(g), aimX: u.x, aimY: u.y };
    for (let i = 0; i < 120; i++) Body.update(g, STEP, { ...shot, attack: true, draw: true });
    expect(log.map((e) => e.type)).toEqual(['spawn']);
    Body.update(g, STEP, shot);
    expect(log.map((e) => e.type)).toEqual(['spawn', 'arrow']);
    if (!connect) u.x += 100;
    for (let i = 0; i < 60; i++) Body.update(g, STEP, shot);
    expect(log.filter((e) => e.type === 'arrowHit')).toMatchObject(connect ? [{ actor: g.heroRid, target: u.id }] : []);
  });

  test.each([false, true])('主人公の射撃は同じ更新での撃破より先に命中を記録する（石 %s）', (stone) => {
    const g = newGame(), k = g.body;
    const u = g.spawnUndead('zombie', k.x + 40, k.y, -1);
    u.hp = 1;
    g.heroShots.push({ x: u.x, y: u.y, uid: u.id, rid: g.heroRid, t: STEP, dmg: 50, stone });
    const log = observe(g);
    Body.update(g, STEP, idle(g));
    expect(log).toMatchObject([
      { type: stone ? 'stoneHit' : 'arrowHit', target: u.id, actor: g.heroRid, damage: 1 },
      { type: 'kill', target: u.id },
    ]);
  });

  test('見張りの一突きも、同じ敵への命中・撃破の順で記録する', () => {
    const g = newGame(), s = g.home;
    noRaids(g);
    jumpToDusk(g);
    g.undead.length = 0;
    const r = g.makeResident(s.id, 'm', 30, 'watchman', 'founder', s.x, s.y);
    Object.assign(r, Residents.postOf(g, s, r));
    r.attackT = 1;
    const u = g.spawnUndead('zombie', r.x + 1, r.y, -1);
    u.hp = 1;
    const log = observe(g);
    Residents.update(g, STEP);
    expect(log.filter(e => e.target === u.id)).toMatchObject([
      { type: 'residentHit', target: u.id, actor: r.id, damage: 1 },
      { type: 'kill', target: u.id },
    ]);
  });

  test('盾で受けた矢のダメージは 0 で、次の打撃を矢の命中に含めない', () => {
    const g = newGame(), k = g.body;
    const u = g.spawnUndead('skeleton', k.x + 40, k.y, -1);
    u.heading = Math.PI;
    u.guard = 100;
    g.heroShots.push({ x: u.x, y: u.y, fx: k.x, fy: k.y, uid: u.id, rid: g.heroRid, t: STEP, dmg: 10, stone: false });
    const log = observe(g);
    Body.update(g, STEP, idle(g));
    Undead.damageUndead(g, u, 1, 0, 0);
    expect(log).toMatchObject([{ type: 'arrowHit', target: u.id, actor: g.heroRid, damage: 0 }]);
  });

  test.each([true, false])('門の破壊と敵の柵内への侵入は別々のイベントとして記録される（夜 %s）', (night) => {
    const g = newGame(), s = fencedOf(g);
    noRaids(g);
    teleport(g, s.x, s.y);
    if (night) jumpToDusk(g);
    const gate = g.bOf(s).find((b) => isGate(b.type) && !b.broken && b.progress >= 1)!;
    const log = observe(g);
    expect(damageBuilding(g, gate, gate.maxHp)).toBe(true);
    expect(damageBuilding(g, gate, gate.maxHp)).toBe(false);
    expect(log).toMatchObject([{ type: 'gateBroken', target: gate.id, sid: s.id, abstract: false }]);
    g.update(STEP, null);
    g.undead.length = 0;
    const angle = Math.atan2(gate.y - s.y, gate.x - s.x);
    const at = rimPoint(s, angle, 11.99);
    const u = g.spawnUndead('zombie', at.x, at.y, -1);
    u.kbX = -Math.cos(angle) * 10; u.kbY = -Math.sin(angle) * 10;
    u.staggerT = 1;
    Undead.update(g, STEP);
    Undead.update(g, STEP);
    expect(log.filter((e) => e.type === 'invasion')).toMatchObject([{ actor: u.id, sid: s.id }]);
  });

  test('夜襲の数値処理による門の破壊は abstract フラグで区別される', () => {
    const g = newGame(), s = fencedOf(g);
    const gate = g.bOf(s).find((b) => isGate(b.type) && !b.broken && b.progress >= 1)!;
    const log = observe(g);
    Life.resolveRaid(g, s, 10000, 'horde', 0);
    expect(gate.broken).toBe(true);
    expect(log.find((e) => e.target === gate.id)).toMatchObject({ type: 'gateBroken', sid: s.id, abstract: true });
    expect(log.some((e) => e.type === 'buildingBroken' && e.abstract)).toBe(true);
    expect(log.some((e) => e.type === 'invasion')).toBe(false);
  });

  test.each(['zombie', 'skeleton'] as const)('同じフレームで倒れた %s に住民が当てても、次の主人公の一撃は主人公の命中として記録される', (kind) => {
    const g = newGame(), k = g.body;
    g.undead.length = 0;
    const dead = g.spawnUndead(kind, k.x + 14, k.y, -1), live = g.spawnUndead('zombie', k.x - 14, k.y, -1);
    dead.heading = Math.PI;
    dead.deadT = 1;
    const log = observe(g);
    g.captureImpact = { type: 'residentHit', actor: 1 };
    Residents.strikeFoe(g, dead, 10, 0, 'blunt');
    Undead.strikeByHero(g, true, false, true);
    Undead.damageUndead(g, live, 5, 0, 0);
    Undead.strikeByHero(g, false);
    expect(log).toMatchObject([{ type: 'hit', actor: g.heroRid, target: live.id }]);
  });
});

describe('撮影中の暮らし', () => {
  test('夕暮れの抽選で死亡した遠くの旅人と、攻撃で死亡した近くの旅人は abstract フラグで区別される', () => {
    const g = newGame(), s = g.home;
    const far = g.makeResident(-1, 'm', 25, 'gatherer', 'wanderer', 20, 20);
    const near = g.makeResident(-1, 'f', 25, 'gatherer', 'wanderer', g.body.x + 10, g.body.y);
    for (const r of [far, near]) Travel.startTrip(g, r, 'wanderer', s, s.x, s.y);
    const log = observe(g);
    g.rng.chance = () => true;
    Travel.onDusk(g);
    expect(far.alive).toBe(false);
    expect(near.alive).toBe(true);
    Residents.hurtResident(g, near, 9999, 'zombie');
    expect(log.filter(e => e.type === 'residentDeath')).toMatchObject([
      { actor: far.id, abstract: true },
      { actor: near.id, abstract: false, x: near.x, y: near.y },
    ]);
  });

  test('廃村で待つ旅人が夕暮れの抽選で死亡した場合も abstract フラグが付く', () => {
    const g = newGame(), s = campOf(g);
    Places.fall(g, s);
    const r = g.makeResident(-1, 'm', 25, 'gatherer', 'wanderer', s.x, s.y);
    Travel.startTrip(g, r, 'wanderer', undefined, s.x, s.y);
    Object.assign(r.trip!, { ruin: s.id, camp: true });
    const log = observe(g);
    g.rng.chance = () => true;
    Travel.onDusk(g);
    expect(log.find(e => e.type === 'residentDeath' && e.actor === r.id)).toMatchObject({ abstract: true });
  });

  test.each([true, false])('近くの集落でも未出現の群れによる陥落には abstract フラグが付く（最後の人が逃げた %s）', flee => {
    const g = newGame(), s = fencedOf(g);
    g.detailed.add(s.id);
    const last = g.rOf(s).find(r => r.age >= 15 && r.job !== 'knight')!;
    for (const r of g.rOf(s)) if (r !== last) Residents.die(g, r, '飢え');
    const log = observe(g);
    g.rng.int = (a, b) => flee ? b : a;
    Life.resolveRaid(g, s, 10000, 'horde', 0);
    expect(last.alive).toBe(flee);
    expect(log.find(e => e.type === 'fall' && e.sid === s.id)).toMatchObject({ abstract: true });
  });

  test.each([true, false])('祭壇での騎士の死は、集落の遠さより実際に斬り合ったかで区別する（斬り合い %s）', (duel) => {
    const g = newGame(), s = fencedOf(g), n = knightOf(g, s)!;
    Npc.residentOf(g, n)!.skills!.fight = 100;
    n.gear = { sword: 3, armor: 3, shield: 2 };
    const st = Npc.knightTarget(g, n, s)!;
    n.x = st.sourceX; n.y = st.sourceY;
    const log = observe(g);
    if (duel) {
      g.detailed.delete(s.id);
      g.body.x = n.x + 20; g.body.y = n.y;
      n.duel = st.id;
      Npc.hurtNpc(g, n, 9999, 'sourcelord');
    } else {
      g.detailed.add(s.id);
      g.rng.chance = () => true;
      Npc.lostAssault(g, n, s, st);
    }
    const at = duel ? n : s;
    expect(log.find(e => e.type === 'residentDeath' && e.actor === n.rid)).toMatchObject({
      sid: s.id, x: at.x, y: at.y, abstract: !duel,
    });
  });

  test('近くの集落の見張りが祭壇を襲った結果を数値処理する場合、死亡位置には集落の座標が記録される', () => {
    const g = newGame(), s = campOf(g);
    g.detailed.add(s.id);
    g.body.x = s.x; g.body.y = s.y;
    addAdults(g, s, 8);
    for (let i = 0; i < 2; i++) g.makeResident(s.id, 'm', 30, 'watchman', 'founder', s.x, s.y + 40);
    g.residentsChanged();
    for (const w of g.rOf(s).filter(r => r.job === 'watchman')) {
      w.skills = { ...w.skills, fight: 100 }; w.hp = 100;
    }
    const escort = Npc.watchPlan(g, s)!.others[0];
    const log = observe(g);
    g.rng.chance = p => p <= 0.25; // 見張りが出立して敗れ、同行者が倒れる。
    Npc.watchAssault(g);
    expect(log.find(e => e.type === 'residentDeath' && e.actor === escort.id)).toMatchObject({
      sid: s.id, x: s.x, y: s.y, abstract: true,
    });
  });

  test('遠くの住民の餓死には abstract フラグと集落の座標が記録される', () => {
    const g = newGame();
    const s = g.settlements.find(o => !o.holy && !o.fallen && !g.detailed.has(o.id) && g.rOf(o).length > 1)!;
    const r = g.rOf(s).find(o => !o.trip)!;
    r.satiety = 0;
    r.hp = 0.01;
    const log = observe(g);
    Life.abstractTick(g, s, 1);
    expect(log.find(e => e.type === 'residentDeath' && e.actor === r.id)).toMatchObject({
      sid: s.id, x: s.x, y: s.y, abstract: true,
    });
  });

  test('遠くの集落の陥落には abstract フラグが付く', () => {
    const g = newGame();
    const s = g.settlements.find(o => !o.holy && !o.fallen && !g.detailed.has(o.id))!;
    const log = observe(g);
    Places.fall(g, s);
    expect(log.find(e => e.type === 'fall' && e.sid === s.id)).toMatchObject({ abstract: true });
  });

  test('建物ごとの完成と、集落ごとに一度の段階上昇・陥落とを分ける', () => {
    const g = newGame(), s = fencedOf(g);
    const gate = g.bOf(s).find((b) => isGate(b.type) && b.progress >= 1)!;
    s.stages = [{ day: g.clock.day, i: 0 }];
    const log = observe(g);
    Residents.completed(g, gate, null);
    const b = g.addBuilding(s, 'brazier', s.x + 40, s.y + 40, 0, true);
    const builder = g.rOf(s)[0];
    Residents.completed(g, b, builder);
    const stage = tier(g, s).index + 1;
    g.detailed.add(s.id);
    Places.fall(g, s);
    Places.fall(g, s);
    expect(log).toMatchObject([
      { type: 'built', target: gate.id, abstract: true },
      { type: 'stage', sid: s.id, stage, abstract: true },
      { type: 'built', actor: builder.id, target: b.id, abstract: false },
      { type: 'fall', sid: s.id, abstract: false },
    ]);
  });

  test('主人公が倒れてから救われるまで生存し、死亡とは別に記録される', () => {
    const g = newGame(), [helper] = addAdults(g, g.home, 1);
    const log = observe(g);
    Downed.bodyFall(g, 'deadknight');
    expect(g.body.dead).toBe(false);
    expect(g.body.down).toBeDefined();
    Downed.bodyRaise(g, helper);
    expect(g.body.down).toBeUndefined();
    expect(log).toMatchObject([
      { type: 'down', actor: g.heroRid, kind: 'deadknight' },
      { type: 'rescue', actor: helper.id, target: g.heroRid },
    ]);
  });

  test('住民の救助・死亡・弔い、主人公の死亡・世代交代が順に記録される', () => {
    const g = newGame(), h = g.home, dead = g.resident(g.heroRid)!;
    const [v, next] = addAdults(g, h, 2);
    const priest = g.makeResident(h.id, 'f', 40, 'priest', 'founder', h.x, h.y);
    const log = observe(g);
    Downed.fall(g, v, 'zombie');
    expect(log).toMatchObject([{ type: 'residentDown', actor: v.id, kind: 'zombie' }]);
    Downed.raise(g, v, next.id);
    Residents.die(g, v, '夜襲');
    const c = g.corpses.find((o) => o.rid === v.id)!;
    expect(Funeral.finishRite(g, h, c, priest)).toBe(true);
    Body.heroDies(g, '夜襲');
    Review.continueAs(g, dead, next);
    expect(log).toMatchObject([
      { type: 'residentDown', actor: v.id },
      { type: 'rescue', actor: next.id, target: v.id },
      { type: 'residentDeath', actor: v.id },
      { type: 'funeral', actor: priest.id, target: v.id, kind: 'burial', abstract: false },
      { type: 'death', actor: dead.id },
      { type: 'successor', actor: next.id, target: dead.id },
    ]);
  });

  test('季節の変わり目に一度だけイベントが発生し、記録の有無でセーブデータや乱数は変わらない', () => {
    const action = (g: Game) => {
      g.clock.day = g.cal.plan[0];
      g.passNight();
      run(g, 0.2);
      return JSON.stringify(g.save());
    };
    const plain = newGame(), observed = newGame();
    const log = observe(observed);
    expect(action(observed)).toBe(action(plain));
    expect(log.filter((e) => e.type === 'season')).toMatchObject([{ kind: '夏' }]);
    expect('onCapture' in plain).toBe(false);
    expect('onCapture' in observed.save()).toBe(false);
    observed.onCapture = undefined;
    const n = log.length;
    observed.spawnUndead('skeleton', 0, 0, -1);
    expect(log).toHaveLength(n);
  });

});
