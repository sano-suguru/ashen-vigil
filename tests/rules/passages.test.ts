import { expect, test } from 'vitest';
import { FOES } from '../../src/game/foes';
import { hitFoe, kill, stagger } from '../../src/game/combat';
import { along, Company } from '../../src/game/passages/company';
import { farmParty } from '../../src/game/passages/farm';
import { otherPassages } from '../../src/game/roam';
import { loadGame, saveGame } from '../../src/game/save';
import type { Game } from '../../src/game/game';
import type { Foe } from '../../src/game/types';
import { arena, foe, run } from '../helpers/game';

const tap={type:'cut' as const,dmg:1,far:true,crit:-2};
function company(kind:string, land='field') {
  const g=arena();
  const p=otherPassages(land).find(q=>q.lead===kind)!;
  const sight=g.sighting={index:0,group:p,x:1890,y:2048};
  g.zone.packs.push({x:sight.x,y:sight.y,r:50,foes:[kind]});
  const group=[p.lead,...p.party].map((k,i)=>{
    const f=foe(g,k,-158+i*7,i*19,{rank:i===0?1:0});
    f.state='sleep'; f.pack=1;
    return f;
  });
  const c=g.company=new Company(g,sight,group);
  c.rule=farmParty(g,c);
  return {g,c,f:c.leader,party:c.retinue};
}

function act(g:Game,f:Foe,id:string) {
  f.tgt=g.hero; f.state='act'; f.wait=0; f.script=FOES[f.kind].moves.find(m=>m.id===id)!.run(g,f);
}

test.each([42,1,526,500,591,606])('初日の一団は出直しても面子・特性・配置が同じ。地図の印や痕跡から辿れる　種 %i', (seed) => {
  const g=arena({seed});g.enter('field');
  const roster=(g:Game)=>g.company!.group.map(f=>[f.kind,f.rank,f.traits,f.x,f.y]);
  const first=roster(g), c=g.company!;
  expect(c.traces.length).toBeGreaterThan(2);
  expect(c.rule?.clue).toBeTruthy();
  expect(c.leader.rank).toBe(1);
  for (const f of c.group) {
    expect(g.zone.fits(f.x,f.y,Math.min(f.r,6))).toBe(true);
    expect(g.zone.sees(f.x,f.y,c.leader.x,c.leader.y)).toBe(true);
  }
  for(let i=0;i<31;i++) g.rng.next();
  expect(roster(loadGame(saveGame(g))!)).toEqual(first);
  g.enter('field');expect(roster(g)).toEqual(first);
  g.enter('home'); expect(g.company).toBeUndefined();
});

test('一騎討ちで屍騎士を討つと三人は引く。再起しても立会人はまだ見ている', () => {
  const {g,c,f,party}=company('deadknight');
  f.traits=['unquiet'];
  g.wake(f); run(g,20);
  kill(g,f,tap,0);
  run(g,185);
  expect(c.leader).not.toBe(f);
  expect(party.every(q=>q.waiting&&q.state==='sleep')).toBe(true);
  expect(g.sighting).toBe(c.sight);
  kill(g,c.leader,tap,0);
  expect(g.sighting).toBeNull();
  expect(party.every(q=>q.hp===0)).toBe(true);
  expect(g.tally.kills).toBe(2);
  expect(g.departures).toHaveLength(3);
  const x=party[0].x;
  run(g,57);
  expect(party[0].x).not.toBe(x);
  run(g,60);
  expect(g.departures).toHaveLength(0);
  expect(g.drops.some(d=>d.item?.virtues.some(k=>c.sight.group.find.includes(k)))).toBe(true);
});

test.each(['soldier','longbow'])('立会人への攻撃や遠方からの射撃で乱戦になる　%s', (from) => {
  const {g,c,f,party}=company('deadknight');
  if (from==='longbow') g.hero.x=f.x+260;
  hitFoe(g,from==='soldier'?party[2]:f,tap,g.hero.x,g.hero.y);
  run(g,2);
  expect(c.retinue.every(q=>q.state!=='sleep')).toBe(true);
  kill(g,f,tap,0);
  expect(g.sighting).not.toBeNull();
  for(const q of c.retinue) kill(g,q,tap,0);
  expect(g.sighting).toBeNull();
});

test.each([true,false])('弩の初弾を阻むと使役犬が逃げ、撃たせると襲ってくる　中断 %s', (stop) => {
  const {g,f,party}=company('pavise');
  g.wake(f); act(g,f,'crossbow');run(g,50);
  expect(f.pose).toBe('kneel');
  run(g,83);
  const dogs=party.filter(q=>q.kind==='dog');
  expect(dogs.every(q=>q.waiting && q.state==='sleep')).toBe(true);
  if(stop)stagger(g,f);
  run(g,18);
  expect(g.shots.length>0).toBe(!stop);
  expect(dogs.every(q=>q.state!=='sleep')).toBe(true);
  expect(dogs.every(q=>q.hp>0)).toBe(!stop);
  expect(g.departures).toHaveLength(stop?2:0);
  expect(g.tally.kills).toBe(0);
});

test.each([true,false])('鎌の先に麦袋を入れると中身がこぼれ、鼠が集まる　成功 %s', (right) => {
  const {g,c,f,party}=company('gleaner');
  const p=c.marks[0];
  Object.assign(g.hero,along(f,c.dir+(right?0:1.6),55));
  g.wake(f);act(g,f,'sheaf');
  run(g,29);
  expect(g.sighting).toBe(c.sight);
  run(g,6);
  expect(!g.sighting).toBe(right);
  expect(!!party[0].post).toBe(right);
  expect(g.drops.some(d=>d.item?.rank===2)).toBe(right);
  if (right) {
    expect(party.every(q=>q.waiting && q.post?.x===p.x)).toBe(true);
    run(g,310);
    expect(party.some(q=>q.waiting)).toBe(false);
  }
});

test.each([true,false])('荷車の突進を石壁で止めると積み荷が落ちる。生き残りを倒しても二度は落ちない　壁 %s', (wall) => {
  const {g,c,f,party}=company('cart');
  if(wall)g.relics.walls.push({ x:f.x+93,y:f.y,dir:0,time:0,half:54,life:3,kind:'stone' });
  g.wake(f); act(g,f,'ram');
  run(g,84);
  expect(!g.sighting).toBe(wall);
  expect((f.state==='stagger')).toBe(wall);
  expect(!!g.cleared.test?.[0]).toBe(wall);
  kill(g,f,tap,0);
  for(const q of party) kill(g,q,tap,0);
  expect(g.sighting).toBeNull();
  expect(g.drops.filter(d=>d.item?.rank===2 && d.item.virtues.some(k=>c.sight.group.find.includes(k)))).toHaveLength(1);
});


test.each([false,true])('弦を巻く手を撃てるのは、狙って放った矢。味方の流れ矢で鎖は外れない　味方 %s', (indirect) => {
  const {g,f,party}=company('pavise');
  g.wake(f);act(g,f,'crossbow');run(g,18);
  const {far,...arrow}=tap;
  g.shoot({team:'hero',x:f.x+28,y:f.y,z:11,vx:-340,vy:0,r:3,hit:{...arrow,type:'pierce',basic:true,...(indirect?{far}: {})},life:1,pierce:0,chain:0,ret:false,look:'arrow',home:0});
  run(g,8);
  expect(f.hp).toBeLessThan(f.max);
  expect(f.state==='stagger').toBe(!indirect);
  expect(party.some(q=>q.kind==='dog' && q.hp>0)).toBe(indirect);
});
