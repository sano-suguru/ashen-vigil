import { expect, test } from 'vitest';
import { armShot } from '../../src/game/ballistics';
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
