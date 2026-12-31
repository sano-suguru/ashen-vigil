import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { Player } from '../../tools/lib/play';
import { PLANS } from '../../tools/lib/bot';
import { arena, foe, run } from '../helpers/game';
import { addStruct } from '../../src/game/base';
import { startHorde } from '../../src/game/hordes';
import { station } from '../../src/game/kindling';
import { fieldwork } from '../../src/ui/wardbook';
import { SOLID } from '../../src/world/zone';

function lane() {
  const g = arena(), { x, y } = g.hero;
  g.homeZone = g.zone;
  const f = foe(g, 'archer', 240, 0, { still: true });
  f.horde = true; f.dmgK = 1.25;
  const shoot = () => {
    g.foeShot(f, Math.PI, 440, 12, 'pierce', 'foearrow');
    run(g, 51);
    expect(g.shots).toHaveLength(0);
  };
  return { g, x, y, f, shoot, hp: g.hero.hp };
}

for (const kind of ['palisade','wall','gate'] as const) {
  test(`${kind} は敵矢を端まで止める。横を通る矢は壁の実際の厚みを外れれば通す`, () => {
    for (const [angle, offset, hit] of [
      [Math.PI/2, 39, true], [Math.PI/2, 41, false], [0, 4, true], [0, 9, false],
      [Math.PI/4, 31, true], [Math.PI/4, 34, false],
    ] as const) {
      const {g,x,y,shoot,hp} = lane();
      const b = addStruct(g, kind, x+120, y+offset, angle, 1);
      shoot();
      expect(b.max - b.hp, `${angle} ${offset}`).toBe(hit ? 15 : 0);
      expect(g.hero.hp < hp).toBe(!hit);
    }
  });
}

test('杭と油火の上を抜け、見張り台や鍛冶場を射る。奥の柵には届かない', () => {
  for (const kind of ['tower','smithy','ballista','brazier','holylamp'] as const) {
    const {g,x,y,hp,shoot} = lane();
    const floor = addStruct(g, 'spikes', x+210, y, 0, 1), pot = addStruct(g, 'firepot', x+180, y, 0, 1);
    const b = addStruct(g, kind, x+112, y, Math.PI/4, 1);
    const wall = addStruct(g, 'palisade', x+50, y, Math.PI/2, 1);
    // ここでは施設の迎撃を次の一射まで待たせ、敵が放った矢を単独で追う。
    floor.cd = pot.cd = b.cd = 2;
    shoot();
    expect([floor,pot,b,wall].map(q => q.max-q.hp), kind).toEqual([0,0,15,0]);
    expect(g.hero.hp).toBe(hp);
  }
});

test('発射の手元に掛かった柵が砕けても同じ矢が先へ抜けない。次の矢だけが通る', () => {
  const {g,x,y,f,hp,shoot} = lane();
  const b = addStruct(g, 'palisade', f.x-7, y, Math.PI/2, 1);
  b.hp = 1;
  shoot();
  expect(b.hp).toBe(0); expect(g.hero.hp).toBe(hp);
  f.x = x+240;
  shoot();
  expect(g.hero.hp).toBeLessThan(hp);
});

test('敵の矢は防いだ位置だけに数える。門が壊れた後の一射はその奥の柵に残る', () => {
  const {g,x,y,shoot} = lane();
  g.zone.marks.set('lamp', {x,y});
  const gate = addStruct(g, 'gate', x+148, y, Math.PI/2, 1);
  const back = addStruct(g, 'palisade', x+57, y, Math.PI/2, 1);
  const raid = g.horde = startHorde(g, {day:1,kind:'archers',lead:null,big:false,roads:[0]});
  raid.spawnT=60;
  gate.hp = 1;
  shoot();
  expect(gate.hp).toBe(0);
  expect(raid.record.posts[station(gate)].aided).toBe(1);
  expect(raid.record.posts[station(back)].aided).toBe(0);
  shoot();
  expect(raid.record.posts[station(gate)].aided).toBe(1);
  expect(raid.record.posts[station(back)].aided).toBe(1);
  expect(fieldwork(raid.record).join()).toContain('門 1発');
});

test('既存の石垣に遮られる。隣の建物に石垣の傷を付けない', () => {
  const {g,x,y,shoot,hp} = lane();
  const b = addStruct(g, 'wall', x+120, y, Math.PI/2, 1);
  for (let i=130;i<143;i++) g.zone.nav[g.zone.cellOf(x+i,y)] = SOLID;
  shoot();
  expect(b.hp).toBe(b.max); expect(g.hero.hp).toBe(hp);
});

test('灯の前で受けた矢は灯にも、傍らの仲間にも二重に当たらない。回避すると後ろに抜ける', () => {
  for (const dodge of [false,true]) {
    const {g,x,y,shoot,hp} = lane();
    g.zone.marks.set('lamp', {x,y});
    const raid = g.horde = startHorde(g,{day:1,kind:'archers',lead:null,big:false,roads:[0]});
    raid.spawnT=60;
    const pal = g.summon('thrall', x+14, y, 10, {type:'cut',dmg:1}, 80);
    g.hero.x=x+17;
    if (dodge) g.hero.ghost=1;
    shoot();
    expect(g.hero.hp < hp).toBe(!dodge);
    if (!dodge) {
      expect(pal.hp).toBe(80);
      expect(raid.hp).toBe(raid.max);
    } else expect(pal.hp < 80 || raid.hp < raid.max).toBe(true);
  }
});

test('自動プレイも弓兵の兆しを見てから門を用意する。再訪のたびに同じ方角へ重ねない', () => {
  const g = new Game({seed:42}), p = new Player(g,PLANS[0]);
  g.enter('home');
  g.store = {wood:3000,stone:1500,dust:2500,iron:900};
  const gates = () => g.structs.filter(q => q.kind==='gate');
  g.plan = { day:g.day+2, kind:'archers', roads:[0,1], lead:null, big:false };
  p.construct(); expect(gates()).toHaveLength(0);
  g.plan.day--;
  p.construct(); expect(gates()).toHaveLength(3);
  const lamp = g.homeZone!.mark('lamp');
  for (const k of [0,1,2]) {
    const at = g.homeZone!.mark(`road${k}`), dir = Math.atan2(at.y-lamp.y,at.x-lamp.x);
    expect(gates().some(q=>Math.abs(Math.cos(dir-q.rot))<0.01 && Math.cos(dir-Math.atan2(q.y-lamp.y,q.x-lamp.x))>0.99)).toBe(true);
  }
  p.construct(); expect(gates()).toHaveLength(3);
});
