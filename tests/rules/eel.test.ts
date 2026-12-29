import { expect, test } from 'vitest';
import { circle, kill, strike } from '../../src/game/combat';
import { followEel } from '../../src/game/eel';
import { Errand } from '../../src/game/night/errand';
import { marshErrand } from '../../src/game/night/marsh';
import { HUNTS } from '../../src/game/hunts';
import { SOLID, WALLED } from '../../src/world/zone';
import { arena, foe, run } from '../helpers/game';

function watergate(still=false) {
  const g=arena(), h=g.hero, f=foe(g,'eel',127,0,{rank:2,hp:4000,still});
  f.hunt='greateel';
  f.tgt=h; f.think=0; f.heading=Math.PI;
  const task=HUNTS.find(q=>q.id===f.hunt)!;
  const s=new Errand(task,{x:f.x,y:f.y},f,[]);
  g.errands.set(task.id,s); s.rule=marshErrand(g,s);
  followEel(g,f);
  return {g,h,f};
}

test('八つの節の泥鰻と、十二の節の大鰻。頭を外しても尾を斬れ、身を貫く矢は一発を一度だけ数える',()=>{
  const {g,h,f}=watergate(true);
  const little=foe(g,'eel',-127,0,{still:true});
  run(g,1);
  expect(little.spine).toHaveLength(8);
  expect(f.spine).toHaveLength(12);
  const q=f.spine![11], s=circle(q.x,q.y,5);
  expect(Math.hypot(q.x-f.x,q.y-f.y)).toBeGreaterThan(85);
  expect(strike(g,s,{type:'cut',dmg:10})).toEqual([f]);
  const hit=g.takeFx().find(e=>e.k==='hit')!;
  expect(hit.x).toBeGreaterThan(f.x+78);
  const struck=f.spine!.find(j=>j.x===hit.x && j.y===hit.y)!;
  expect(hit.z).toBeCloseTo(struck.lift+struck.r*0.76);
  expect(strike(g,circle(f.x,f.y,130),{dmg:11,type:'fire'})).toEqual([f]);
  expect(g.takeFx().filter(e=>e.k==='hit')).toHaveLength(1);
  g.shoot({team:'hero',x:q.x+34,y:h.y,z:6,vx:-381,vy:0,r:5,life:0.7,chain:0,pierce:9,ret:false,look:'arrow',home:0,hit:{type:'pierce',dmg:10}});
  run(g,32);
  const hits=g.takeFx().filter(e=>e.k==='hit');
  expect(hits).toHaveLength(1);
  expect(hits[0].x).toBeGreaterThan(f.x+76);
  kill(g,f,{type:'cut',dmg:10},0);
  expect(g.bodies[0].spine).toHaveLength(12);
  g.takeCorpse(g.bodies[0]);
  expect(g.bodies).toHaveLength(0);
});

test('発光している背を直接狙えば放電を止められる。頭や尾、地面に残る火では止まらない',()=>{
  for (const aim of ['head','tail','blade','arrow','fire','escape']) {
    const {g,h,f}=watergate();
    run(g,55);
    expect(f.cds.live).toBeGreaterThan(0);
    expect(g.tells.find(t=>t.foe===f.id)?.omen).toBe('water');
    const q=aim==='head'?f:f.spine![aim==='tail'?11:4];
    if (aim==='arrow') g.shoot({team:'hero',x:q.x,y:q.y-39,z:9,vx:0,vy:300,r:3,life:0.6,chain:0,pierce:0,ret:false,look:'arrow',home:0,hit:{type:'pierce',dmg:5}});
    else if (aim==='escape') h.y+=62;
    else strike(g,circle(q.x,q.y,3),aim==='fire'?{type:'fire',dmg:8,hazard:true,far:true}:{type:'cut',dmg:5});
    run(g,11);
    const stopped=aim==='blade'||aim==='arrow';
    expect(f.state==='stagger',aim).toBe(stopped);
    expect(g.tells.some(t=>t.foe===f.id),aim).toBe(!stopped);
    expect(f.cds.live>0,aim).toBe(!stopped);
    run(g,90);
    expect(g.takeFx().some(e=>e.k==='discharge'),aim).toBe(!stopped);
    expect(h.hp<g.stats.hp,aim).toBe(!stopped && aim!=='escape');
  }
});

test('水門の石をまたいで背を伸ばさず、放電も石に届く所で止まる',()=>{
  const {g,h,f}=watergate(), z=g.zone;
  for (let y=-130;y<=130;y+=4) z.nav[z.cellOf(f.x+27,f.y+y)]=SOLID;
  delete f.spine;
  followEel(g,f);
  run(g,22);
  expect(f.cds.live).toBeGreaterThan(0);
  for(const q of f.spine!) expect(q.x).toBeLessThan(f.x+27);
  for (let y=-124;y<=124;y+=4) z.nav[z.cellOf(h.x+56,h.y+y)]=SOLID;
  run(g,50);
  const sign=g.tells.find(t=>t.foe===f.id)!;
  expect(sign.r).toBeLessThan(Math.hypot(h.x-sign.x,h.y-sign.y)-35);
  run(g,85);
  expect(h.hp).toBe(g.stats.hp);
});

test.each([SOLID, WALLED])('角を曲がる鰻の頭と尾には別々に遮蔽が掛かる　%j', wall => {
  for (const blockTail of [false, true]) {
    const g = arena(), h = g.hero, z = g.zone;
    const f = foe(g, 'eel', 94, -38, { hp: 9999, still: true });
    run(g, 1);
    // 手前へ伸びた背が角で西へ曲がり、最後の二節だけが頭と別の射線に掛かる。
    const tail = f.spine![7];
    for (const [i, part] of f.spine!.entries()) {
      part.x = f.x - Math.max(0, i - 4) * 6;
      part.y = f.y + Math.min(i + 1, 5) * 7;
    }
    z.nav[z.cellOf(h.x + 48, h.y + (blockTail ? -3 : -18))] = wall;
    const seen = new Set<number>();
    const struck = strike(g, circle(tail.x, tail.y, 3), { type: 'cut', dmg: 8 },
      { from: h, alongGround: wall === WALLED, seen });
    const hits = g.takeFx().filter(e => e.k === 'hit');
    expect(struck.includes(f)).toBe(!blockTail);
    expect(seen.has(f.id)).toBe(!blockTail);
    expect(hits).toHaveLength(blockTail ? 0 : 1);
    if (!blockTail) expect(hits[0].y).toBe(tail.y);
  }
});

test('水底で呼吸する時も頭と背が連なり、放電・時止め・眠りでは一緒に止まる', () => {
  const { g, f } = watergate();
  f.moving = false;
  const start = f.swim!;
  g.tick += 6;
  followEel(g, f);
  expect(f.swim!).toBeGreaterThan(start);
  const mark = { swim: f.swim, spine: f.spine!.map(p => ({ ...p })) };
  for (const condition of ['stop', 'current', 'sleep']) {
    g.tick += 11;
    f.cds.live = +(condition === 'current');
    f.pace = +(condition !== 'stop');
    f.state = condition === 'sleep' ? 'sleep' : 'act';
    followEel(g, f);
    expect(f.swim, condition).toBe(mark.swim);
    expect(f.spine, condition).toEqual(mark.spine);
  }
});
