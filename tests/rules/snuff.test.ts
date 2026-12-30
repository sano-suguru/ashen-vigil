import { test, expect } from 'vitest';
import { arena, foe, run } from '../helpers/game';
import { Bot, PLANS } from '../../tools/lib/bot';
import { startHorde } from '../../src/game/hordes';
import { stagger } from '../../src/game/combat';
import { addStruct } from '../../src/game/base';

function night() {
  const g = arena({ seed: 42 }), { x, y } = g.hero;
  g.homeZone = g.zone;
  g.zone.marks.set('lamp',{ x, y });
  g.plan = { day: 1, kind: 'shoal', roads: [1], lead: null, big: false };
  const h = g.horde = startHorde(g,g.plan);
  h.spawnT = 60;
  const call = (dx=-132) => {
    const f = foe(g,'boglight',dx,42,{ hp:1000 });
    f.horde = true; f.state = 'act'; f.tgt = g.hero; f.wait = 0;
    f.script = f.def.moves[0].run(g,f);
    return f;
  };
  return { g, h, x, y, call };
}

test('迷い火の跡が灯に重なると着弾時に一度だけ守り火を奪う。重ねがけで即死しない', () => {
  const { g, h, call } = night(), initial = h.fire;
  const f = call();
  call(); call();
  run(g,72);
  expect(h.hp).toBe(h.max);
  expect(h.fire).toBe(initial);
  expect(g.tells.filter(t => t.snuff==='primed')).toHaveLength(3);
  run(g,17);
  const events = g.takeFx();
  expect(events.filter(e => e.k === 'drawLamp')).toHaveLength(3);
  expect(events.filter(e => e.k === 'snuff')).toHaveLength(3);
  expect(g.patches).toHaveLength(1); // 同じ地点の腐れは重ならない。
  expect(h.max - h.hp).toBeCloseTo(13 * f.dmgK);
  expect(h.record.damage.boglight).toBeCloseTo(h.max - h.hp);
  expect(h.fire).toBe(initial - 10);
  run(g,25);
  expect(h.max - h.hp).toBeCloseTo(13 * f.dmgK);
});

test.each(['break','roll','late','miss','lure'])('迷い火を灯から引き離すか、残った印を回避で踏み消す　%s', mode => {
  const { g, h, x, y, call } = night();
  if (mode==='lure') g.hero.x = x+83;
  const f = call();
  run(g,42);
  if (mode==='break') stagger(g,f);
  if (mode==='roll' || mode==='miss') {
    g.hero.x = x+51;
    run(g,16,i=>({dodge: !i,mx: mode==='roll'?-1:1}));
  }
  run(g,47);
  if (mode==='late') run(g,8,i=>({dodge: !i,mx:1}));
  const burns = mode==='miss' || mode==='late';
  expect(h.hp<h.max).toBe(burns);
  expect(g.patches.some(p=>Math.hypot(p.x-x,p.y-y)<24)).toBe(burns);
  expect(h.record.player.cleared ?? 0).toBe(mode==='roll'?1:0);
  if (mode==='lure') expect(g.patches.some(p=>p.x>x+50)).toBe(true);
});

test.each([true,false])('青銅の舌があれば、敵も矢も届かない距離で印だけを鐘で払える　%s', bell => {
  const { g, h, x, y, call } = night();
  call();
  const lamp = addStruct(g,'holylamp',x+93,y+9,0,2);
  lamp.cd = 9;
  if (bell) g.flags['salvage:city'] = 1;
  run(g,42);
  g.hero.x = x+57;
  run(g,47,i=>({dodge: !i,mx:1}));
  expect(h.hp===h.max).toBe(bell);
  expect(h.record.player.cleared ?? 0).toBe(bell?1:0);
  expect(g.takeFx().some(e=>e.k==='sanctuary')).toBe(bell);
});

test('自動プレイも印が見えてから回避を切る。遠くへ誘った時は回避を使わない', () => {
  for (const near of [true, false]) {
    const { g, h, call } = night();
    if (!near) g.hero.x += 63;
    const b = new Bot(g,PLANS.find(p => p.id==='counter')!,{miss:0,react:0.3,press:1});
    call();
    run(g,14);
    expect(b.fight()?.dodge).toBe(false);
    run(g,18);
    g.hero.x = h.x+69;
    const action = b.fight()!;
    expect(action.dodge).toBe(near);
    if (near) {
      expect(action.mx).toBeLessThan(-0.8);
      run(g,55,i=>i ? {} : action);
      expect(h.record.player.cleared).toBe(1);
      expect(h.hp).toBe(h.max);
    }
  }
});
