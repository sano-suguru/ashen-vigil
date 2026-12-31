// 複数の道のどれを選んでも進めるか。メッセージと実際の戦いが対応しているか。
import { expect, test } from 'vitest';
import { Game, FOE_CAP } from '../../src/game/game';
import { FOES } from '../../src/game/foes';
import { call } from '../../src/game/bosses';
import { circle } from '../../src/game/combat';
import { mechOf } from '../../src/game/mechanisms';
import { onBossDead, useSpot, spotShown } from '../../src/game/spots';
import { spot } from '../../src/game/paths/wayside';
import { arena, foe } from '../helpers/game';

function start(id: string) {
  const g = new Game({ seed: 42 }); g.enter('home'); g.enter(id); return g;
}
function step(g: Game, d: number) {
  const m = mechOf(g.zone.id)!;
  for (let i = 0; i < d * 60; i++) m.tick!(g, 1 / 60);
}
const press = (g: Game, id: string) => useSpot(g, spot(g, id));
const boss = (g: Game) => g.foes.find(f => f.boss)!;
const move = (g: Game, id: string) => FOES[boss(g).kind].moves.find(q => q.id === id)!;
const can = (g: Game, id: string) => move(g, id).when!(g, boss(g));
function back(g: Game) { const id = g.zone.id; g.enter('home'); g.enter(id); }

test('縄を射ると道が開く。残る二台だけが招集に応じる。空の台も残る', () => {
  const g = start('gallows'), p = spot(g, 'hang1');
  g.landHit(circle(p.x, p.y - 32, 3), { type: 'pierce', dmg: 12 });
  expect(g.flags['gallows/open']).toBe(1); expect(spotShown(g, p)).toBe(false);
  back(g);
  expect(g.zone.props.find(q => q.tag === 'hang1')?.variant).toBe(12);
  const i = g.foes.length;
  expect(can(g, 'heads')).toBe(true);
  for (const _ of move(g, 'heads').run(g, boss(g))) { /* 招集の終わりまで */ }
  expect(g.foes.slice(i).filter(f => f.noLoot)).toHaveLength(2);
  press(g, 'hang0'); press(g, 'hang2');
  expect(can(g, 'heads')).toBe(false);
  expect(g.drops.some(d => d.item)).toBe(true);
});

test.each([0, 1, 2])('狼煙 %i の後は遠くの二塔から返事がある。守備長の援軍が変わる', i => {
  const g = start('fort'), p = spot(g, 'fire' + i);
  expect(p.look).toEqual(['pyre', 1, 0]);
  expect(g.zone.lights.some(l => l.smoke === 'signal')).toBe(false);
  if (i === 1) g.landHit(circle(p.x, p.y, 12), { type: 'fire', dmg: 11 });
  else press(g, p.id);
  expect(g.flags['fort/open']).toBeUndefined();
  expect(g.zone.lights.filter(l => l.smoke === 'signal')).toHaveLength(1);
  step(g, 6); back(g); step(g, 6);
  expect(g.flags['fort/open']).toBe(1);
  expect(g.flags['fort/signal']).toBe(i + 1);
  expect(g.zone.lights.filter(l => l.smoke === 'signal')).toHaveLength(3);
  expect(can(g, 'horn')).toBe(i !== 2);
  if (i === 2) return;
  const n = g.foes.length;
  for (const _ of move(g, 'horn').run(g, boss(g))) { /* 笛 */ }
  expect(g.foes.slice(n).map(f => f.kind)).toEqual(i ? ['skeleton', 'pavise'] : ['archer', 'archer']);
});

test.each([0, 1, 2])('塚の剣 %i を選ぶと、選んだ一手だけを封じる。討伐後に骸が戻らない', i => {
  const g = start('swords');
  press(g, 'sword' + i); press(g, 'sword' + (i + 1) % 3); back(g);
  expect(g.flags['swords/sword']).toBe(i + 1);
  expect(boss(g).state).toBe('sleep');
  for (const [j, id] of ['thicket', 'rain', 'soldiers'].entries()) expect(can(g, id)).toBe(i !== j);
  onBossDead(g, boss(g)); back(g); expect(boss(g)).toBeUndefined();
});

test('巻上機は離れると戻る。敵を何度も呼んでも二度目の戦利品を出さない', () => {
  const g = start('bridge'), p = spot(g, 'crank0');
  g.hero.x = p.x; g.hero.y = p.y;
  press(g, 'crank0'); step(g, 1);
  expect(g.mechState.on).toBe(1);
  g.hero.x += 260; step(g, 1);
  expect(g.mechState.on).toBeUndefined();
  back(g); const n = g.foes.length;
  const q = spot(g, 'crank0'); g.hero.x = q.x; g.hero.y = q.y;
  press(g, q.id); step(g, 1);
  expect(g.foes.slice(n).map(f => f.noLoot)).toEqual([true, true]);
  step(g, 22); expect(g.flags['bridge/open']).toBe(1);
  expect(spotShown(g, spot(g, 'crank1'))).toBe(false);
});

test('留め金を割ると振り鎖が橋を渡る者を狙う', () => {
  const g = start('bridge'); press(g, 'crank1'); back(g);
  expect(g.flags['bridge/open']).toBe(1);
  const p = g.zone.mark('pier');
  g.hero.x = p.x; g.hero.y = p.y;
  step(g, 0.5);
  expect(g.tells.some(t => t.omen === 'chain')).toBe(true);
});

test('区画の他の場所の休眠中の群れが召集を止めない。すでに近くにいる者が上限に含まれる', () => {
  const g = arena(), f = foe(g, 'deadknight', 88);
  for (let i = 0; i < FOE_CAP; i++) foe(g, 'rat', 640).state = 'sleep';
  const n = g.foes.length;
  for (let i = 0; i < 4; i++) {
    for (const _ of call(g, f, ['rat', 'rat', 'rat'], { cap: 5 })) { /* 連続召集 */ }
  }
  expect(g.foes.slice(n)).toHaveLength(4);
  expect(g.inBattle(f)).toBe(5);
});
