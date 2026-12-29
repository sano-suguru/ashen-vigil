import { expect, test } from 'vitest';
import { FOES } from '../../src/game/foes';
import { MARSHHOLD as M } from '../../src/world/land/marshhold';
import { SOLID } from '../../src/world/zone';
import { armShot } from '../../src/game/ballistics';
import { GIANTS, joint } from '../../src/game/giants';
import { arena, foe, run, wear } from '../helpers/game';

test.each([0,1,2])('ブーメランが戻るとき、実際に飛び移った %i 回だけチェインの減衰を残す',hops=>{
  const g=arena();
  wear(g,'bow','weapon',{virtues:['drill','relay','return']});
  const first=foe(g,'zombie',49,0,{still:true,hp:1e5});
  for(let i=0;i<hops;i++)foe(g,'zombie',97+i*47,0,{still:true,hp:1e5});
  armShot(g,g.shoot({team:'hero',x:g.hero.x+9,y:g.hero.y,z:12,vx:570,vy:0,r:6,
    hit:{type:'pierce',dmg:100,crit:-1},life:0.6,chain:0,home:0,pierce:0,ret:false,look:'arrow'}),true);
  run(g,137);
  const hits=g.takeFx().filter(q=>q.k==='hit' && q.id===first.id).map(q=>q.n!);
  expect(hits).toHaveLength(2);
  // 各一打に独立して掛かる 0.93〜1.07 の乱数は残す。
  const ratio=0.5*0.75**hops;
  expect(hits[1]/hits[0]).toBeGreaterThanOrEqual(ratio*0.93/1.07);
  expect(hits[1]/hits[0]).toBeLessThanOrEqual(ratio*1.07/0.93);
  expect(g.shots).toHaveLength(0);
});

const dummy = { hp: 1e5, still: true };
function dart(g: ReturnType<typeof arena>, x: number, y = 0, r = 6) {
  return g.shoot({ team: 'hero', x: g.hero.x + x, y: g.hero.y + y, z: 12, vx: 950, vy: 0, r,
    hit: { type: 'pierce', dmg: 10, crit: -1, push: 0, poise: 0 }, life: 0.72, chain: 0,
    home: 0, pierce: 0, ret: false, look: 'arrow' });
}

test('灯台へ移ったその刻みから矢が当たる。残した予兆や移る前の体には当たらない', () => {
  const g = arena(), h = g.hero, f = foe(g, 'lampkeeper', 60, 0, { rank: 3 });
  g.zone.put('marshhold', M.stand, h.x + 360, h.y, 0, { r: 11, breaks: M.standDown });
  f.state = 'act'; f.immune = 0;
  f.script = FOES.lampkeeper.moves.find(m => m.id === 'blink')!.run(g, f);
  f.script.next(); f.wait = 0;
  const old = dart(g, 52), target = dart(g, 304);
  run(g, 1);
  expect(f.x - h.x).toBeGreaterThan(300);
  expect(g.shots).toContain(old);
  expect(g.shots).not.toContain(target);
  expect(g.foesNear(f.x, f.y, 0)).toEqual([f]);
  expect(g.takeFx().filter(q => q.k === 'hit' && q.id === f.id)).toHaveLength(1);
});

test('狭めた矢の縁をかすめる墓鼠。刻みの真ん中と両端で同じ幅まで当たり、外には届かない', () => {
  const g = arena(), r = 3.6, f = foe(g, 'rat', 166, 0, dummy);
  for (const k of [0, 0.02, 0.22, 0.4, 0.5, 0.62, 0.98, 1]) for (const extra of [0.04, -0.04]) {
    const before = f.hp;
    dart(g, 166 - k * 950 / 60, f.r + r + extra, r);
    run(g, 1);
    expect(f.hp < before, String(k)).toBe(extra < 0);
    g.shots.length = 0;
  }
});

test.each([false, true])('先に触れた鼠から順に、貫通が足りる所まで当てる。奥からの配置 %s', reverse => {
  const g = arena();
  const rats = (reverse ? [1, 0] : [0, 1]).map(i => foe(g, 'rat', 50 + 10 * i, 0, dummy));
  const front = rats[+reverse], back = rats[1 - +reverse];
  dart(g, 37);
  run(g, 1);
  expect(front.hp).toBeLessThan(front.max);
  expect(back.hp).toBe(back.max);
  const through = dart(g, 37);
  through.pierce = 1;
  run(g, 1);
  expect([...through.seen]).toEqual([front.id, back.id]);
  expect(back.hp).toBeLessThan(back.max);
});

test('敵を先に貫いて壁に当てる。破片は手前の敵から一対だけ出て、反射は壁一枚に一度', () => {
  const g = arena();
  wear(g, 'bow', 'weapon', { virtues: ['fork', 'bank', 'drill'] });
  const front = foe(g, 'rat', 41, 0, dummy);
  for (let y = -32; y <= 32; y += 4) g.zone.nav[g.zone.cellOf(2048 + 48, 2048 + y)] = SOLID;
  const s = armShot(g, dart(g, 33), true);
  run(g, 1);
  expect(front.hp).toBeLessThan(front.max);
  expect(s.banks).toBe(1);
  expect(s.vx).toBeLessThan(0);
  const shards = g.shots.filter(q => q.look === 'shard');
  expect(shards).toHaveLength(2);
  expect(shards.every(q => q.vx > 0 && q.seen.has(front.id))).toBe(true);
  run(g, 3);
  expect(g.takeFx().filter(e => e.k === 'hit' && e.id === front.id)).toHaveLength(1);
});

test('先に鼠に止まれば壁で跳ねず、幅が壁の向こうにかかっただけでは別の鼠を射抜けない', () => {
  const g = arena();
  wear(g, 'bow', 'weapon', { virtues: ['bank'] });
  const front = foe(g, 'rat', 41, 0, dummy), behind = foe(g, 'rat', 60, 40, dummy);
  for (let y = -32; y <= 64; y += 4) g.zone.nav[g.zone.cellOf(2048 + 48, 2048 + y)] = SOLID;
  const s = armShot(g, dart(g, 33), true);
  const broad = armShot(g, dart(g, 33, 40, 16), true);
  run(g, 1);
  expect(front.hp).toBeLessThan(front.max);
  expect(s.banks).toBe(2);
  expect(g.shots).not.toContain(s);
  expect(broad.banks).toBe(1);
  expect(behind.hp).toBe(behind.max);
});

test('チェインが手前の鼠に当たった瞬間に向き直る。元の線の奥には同じ刻みで当てない', () => {
  const g = arena();
  wear(g, 'bow', 'weapon', { virtues: ['relay', 'drill'] });
  const back = foe(g, 'rat', 64, 0, dummy);
  const side = foe(g, 'rat', 40, 17, dummy);
  const front = foe(g, 'rat', 54, 0, dummy);
  const shot = armShot(g, dart(g, 41), true);
  run(g, 1);
  expect([...shot.seen]).toEqual([front.id]);
  expect(shot.x).toBeCloseTo(front.x - front.r - shot.r);
  expect(shot.vy).toBeGreaterThan(0);
  expect(shot.hops).toBe(1);
  run(g, 1);
  expect([...shot.seen]).toEqual([front.id, side.id]);
  expect(back.hp).toBe(back.max);
  run(g, 9);
  expect([...shot.seen]).toEqual([front.id, side.id, back.id]);
  expect(shot.hops).toBe(2);
});

test('止まった矢は触れた表側を二度打たない。突き抜けた矢や灯が背に刺されば回り込みになる',()=>{
  for (const look of ['arrow','mote']) for (const through of [false,true]) for (let i=0;i<12;i++) {
    const g=arena(), h=g.hero, {x,y}=h;
    wear(g,look==='arrow'?'bow':'rite','weapon',{virtues:through?['return','drill']:['return']});
    wear(g,'gauntlets','hands',{virtues:['switch']});
    const a=i*Math.PI/6, c=Math.cos(a), s=Math.sin(a);
    const q=foe(g,'zombie',c*61,s*61,dummy);
    q.heading=a+Math.PI;
    armShot(g,g.shoot({team:'hero',x:x+7*c,y:y+7*s,z:13,vx:510*c,vy:510*s,r:look==='arrow'?6:8,life:0.32,
      hit:{type:'pierce',basic:true,dmg:10,step:0},chain:0,home:look==='arrow'?0:3,pierce:0,ret:false,look}),true);
    const sides:number[]=[];
    g.probe=(f,p)=>{ if (p?.basic) sides.push(Math.round(Math.cos(f.hitDir-a)) || 0); };
    run(g,66);
    expect(sides,look+' '+i).toEqual(through?[1,-1]:[1]);
    expect(q.bleed>0).toBe(through);
    expect(g.takeFx().filter(e=>e.art==='sever')).toHaveLength(through?1:0);
  }
});

test('回り込みは相手から見た一打の向き。射手だけが後ろへ動いても成立せず、背後の壁からの反射は通る',()=>{
  for (const wall of [true,false]) {
    const g=arena(),h=g.hero, {x,y}=h;
    wear(g,'bow','weapon',{virtues:['bank']});
    wear(g,'gauntlets','hands',{virtues:['switch']});
    const q=foe(g,'zombie',64,0,dummy); q.heading=Math.PI;
    const arrow=(d:number)=>{
      const s=dart(g,d); s.hit.basic=true; return armShot(g,s,true);
    };
    arrow(10);
    run(g,6);
    expect(q.cds.incised).toBeGreaterThan(3);
    if (wall) g.zone.nav[g.zone.cellOf(x+144,y)]=SOLID;
    const s=arrow(wall?99:10);
    if (!wall) h.x=x+166;
    run(g,14);
    expect(s.seen.has(q.id)).toBe(true);
    expect(q.bleed>0).toBe(wall);
  }
});

test('矢が先に触れるのが弱点か胴かは位置で決まる。短い一歩でも長い一歩でも予測と一致する', () => {
  for (const kind of Object.keys(GIANTS)) {
    const g = arena(), f = foe(g, kind, 244, 0, { hp: 1e5 });
    f.state = 'act'; f.wait = 100; f.pose = 'idle'; f.poise = 1e5;
    f.heading = 0;
    const p = joint(f), dir = Math.atan2(p.y - f.y, p.x - f.x);
    for (const side of [0, 90, 180]) for (const speed of [410, 950]) {
      f.cds.clink = 0;
      const a = dir + side * Math.PI / 180, u = Math.cos(a), v = Math.sin(a);
      const s = dart(g, 0);
      s.hit.basic = true;
      s.x = p.x + 124 * u; s.y = p.y + 124 * v;
      s.vx = -speed * u; s.vy = -speed * v;
      s.home = 0.001;
      run(g, 24);
      // 舳先だけは、真横から見ても胴より手前に張り出す。
      const weak = side === 0 || side === 90 && kind === 'keel';
      expect(s.seen.has(f.id)).toBe(true);
      expect(s.guided?.part, kind + '/' + side).toBe(weak);
      expect(g.takeFx().some(e => e.k === 'joint'), kind + '/' + side).toBe(weak);
    }
  }
});
