import { expect, test } from 'vitest';
import { arena, foe, run, wear } from '../helpers/game';
import { advanceShot } from '../../src/game/shot-hit';
import { SOLID } from '../../src/world/zone';
import { GIANTS, braced, joint, openJoint } from '../../src/game/giants';
import { circle, hitFoe, stagger, strike } from '../../src/game/combat';
import { loot } from '../../src/game/death';
import { BASES } from '../../src/game/gear';
import { TROPHY } from '../../src/game/rewards';
import { compatible, virtuesFor } from '../../src/game/properties';
import type { Game } from '../../src/game/game';
import type { Family, Foe, Hit } from '../../src/game/types';

const kinds = Object.keys(GIANTS);
const cut: Hit = { type: 'cut', dmg: 7, basic: true, step: 0, crit: -2 };

function ready(kind: string) {
  const g = arena(), f = foe(g,kind,115);
  f.heading = 0;
  f.cds.expose = 1;
  f.state = 'act';
  f.pose = 'idle';
  run(g,1);
  return { g, f };
}

function at(g: Game, f: Foe, hit: Hit = cut, side = 1) {
  const p = joint(f);
  return hitFoe(g,f,openJoint(g,f,hit), f.x + side*(p.x-f.x)*4, f.y + side*(p.y-f.y)*4);
}

test.each(kinds)('%s は継ぎ目の側から自分で打つ。追撃、地形、仲間、体の向こう側からは外れない', kind => {
  const {g,f} = ready(kind);
  f.cds.expose = 0;
  at(g,f);
  f.cds.expose = 1;
  for (const hit of [{...cut, far:true}, {...cut, hazard:true}, {...cut,basic:false}, {...cut,dmg:0}]) at(g,f,hit);
  at(g,f,cut,-1);
  expect(f.loosed).toBeUndefined();
  expect(g.takeFx().some(e=>e.k==='unfasten')).toBe(false);
  g.tell(f, circle(f.x,f.y,110),1);
  const before = f.hp;
  const damage = at(g,f,{dmg:14,type:'blunt',skill:'bash'});
  expect(f.hp).toBeCloseTo(before-damage);
  expect(f.loosed).toBe(true);
  expect(f.state).toBe('stagger');
  expect(g.tells).toHaveLength(0);
  const held = f.stateT;
  for (let i=0; i<4; i++) at(g,f);
  expect(f.stateT).toBe(held);
  expect(g.takeFx().filter(e=>e.k==='unfasten')).toHaveLength(1);
  run(g,105);
  expect(braced(f)).toBe(false);
  expect(f.state).not.toBe('stagger');
});

test.each(kinds)('%s を倒す最後の一撃でも間に合う。崩れた後の一度も有効', kind => {
  const {g,f} = ready(kind);
  f.cds.expose = 0;
  stagger(g,f);
  f.hp = 1;
  const p = joint(f);
  strike(g,circle(p.x,p.y,5),cut,{from:{x:2*p.x-f.x, y:2*p.y-f.y}});
  expect(f.state).toBe('dead');
  expect(g.bodies.find(b=>b.id===f.id)?.loosed).toBe(true);
  expect(g.drops.find(d=>d.item)?.item?.rank).toBe(2);
  expect(g.takeFx().filter(e=>e.k==='unfasten')).toHaveLength(1);
});

test('鎌は懐、飛ぶ鳥、塀の向こう、眠ったままの者、主を巻き込まない。落ちた鎌で次の鎌は落ちない', () => {
  const {g,f} = ready('harrow'), h=g.hero;
  const inner=foe(g,'skeleton',135), outer=foe(g,'zombie',195), bird=foe(g,'crow',115,67);
  const other=foe(g,'harrow',115,-83), wall=foe(g,'dog',30), sleeping=foe(g,'dog',60,64), boss=foe(g,'deadknight',48,-44);
  other.cds.expose=0.9; bird.z=28;
  g.zone.nav[g.zone.cellOf(h.x+71,h.y)]=SOLID;
  run(g,1);
  boss.rank=3; sleeping.state='sleep';
  const speed=f.speed, hp=h.hp;
  at(g,f);
  expect(f.speed).toBeLessThan(speed);
  expect(f.def.moves.find(m=>m.id==='harvest')!.when!(g,f)).toBe(false);
  expect(h.hp).toBe(hp);
  for (const safe of [inner,wall,bird,sleeping,boss]) expect(safe.hp,safe.kind).toBe(safe.max);
  expect(outer.hp).toBeLessThan(outer.max);
  expect(other.hp).toBeLessThan(other.max);
  expect(other.loosed).toBeUndefined();
});

test('船首に網を巻く。網だけ失い、尾は動く。絡まった足も離れる', () => {
  const {g,f}=ready('keel'), n=foe(g,'dog',215,12,{hp:500});
  run(g,1);
  at(g,f);
  expect(n.root).toBeGreaterThan(1.5);
  expect(n.vx).toBeLessThan(0);
  expect(f.def.moves.find(m=>m.id==='net')!.when!(g,f)).toBe(false);
  expect(f.def.moves.find(m=>m.id==='hull')!.when).toBeUndefined();
  run(g,131);
  expect(n.root).toBeLessThanOrEqual(0);
});

test('炉の火は正面の列まで。拳で点けた火だけが消え、ほかの火は残る', () => {
  const {g,f}=ready('kiln'), h=g.hero;
  const a=foe(g,'zombie',185),b=foe(g,'skeleton',228),far=foe(g,'hand',298);
  const side=foe(g,'dog',169,49),back=foe(g,'zombie',45);
  g.foePatch('fire',f.x+55,f.y+38,24,5,5,f.id);
  g.foePatch('fire',f.x+55,f.y-38,24,5,5,a.id);
  g.patch('fire',f.x-214,f.y,24,5,{type:'fire',dmg:4},0.45);
  g.zone.nav[g.zone.cellOf(h.x+261,h.y)]=SOLID;
  run(g,1); at(g,f);
  expect(a.hp).toBeLessThan(a.max);
  expect(b.hp).toBeLessThan(b.max);
  for(const safe of [far,side,back]) expect(safe.hp,safe.kind).toBe(safe.max);
  run(g,1);
  expect(g.patches.map(p=>p.from)).toEqual([a.id,undefined]);
  f.state='act'; f.tgt=h; f.wait=0;
  f.script=f.def.moves.find(m=>m.id==='hammer')!.run(g,f);
  run(g,145);
  expect(g.takeFx().some(e=>e.k==='bellows')).toBe(false);
  expect(g.patches.some(p=>p.from===f.id)).toBe(false);
});

test('外れた小箱は六秒の間だけ敵の矢を止める。輪の外と味方の矢、消えた後は通す', () => {
  const {g,f}=ready('shrinebearer');
  at(g,f);
  const p=g.patches.find(q=>q.kind==='coffer')!;
  const fire=(dy=0,team:'foe'|'hero'='foe')=>g.shoot({ team, x:p.x-77,y:p.y+dy,z:8,vx:870,vy:0,r:4,hit:{type:'cut',dmg:1},life:2,pierce:1,chain:0,ret:false,look:'arrow',home:0 });
  const enemy=fire(), safe=fire(79), own=fire(0,'hero');
  run(g,2);
  expect(g.shots).not.toContain(enemy);
  expect(g.shots).toContain(safe);
  expect(g.shots).toContain(own);
  g.foes=[]; g.shots=[];
  run(g,361);
  expect(g.patches).not.toContain(p);
  const free=fire();
  run(g,2);
  expect(g.shots).toContain(free);
});

test.each(kinds)('%s が落とす品の一枠目と二枠目は維持する。三つ目の部位・系統・競合も検査', kind => {
  const {g,f}=ready(kind);
  const hands:Family[]=['sword','spear','great','mace','bow','rite'];
  let three=0, prior=0;
  for (const base of hands) {
    wear(g,base,'weapon');
    const item=(seed:number,loosed:boolean)=>{
      g.drops=[]; g.rng.state=seed; f.loosed=loosed;
      loot(g,f);
      return g.drops.find(d=>d.item)!.item!;
    };
    for (let i=0; i<64; i++) {
      const seed=(i*48337+1801)>>>0;
      const a=item(seed,false), b=item(seed,true);
      expect(a.rank).toBe(2);
      expect(b.base).toBe(a.base);
      expect(b.virtues.slice(0,a.virtues.length)).toEqual(a.virtues);
      expect(b.virtues.some(v=>TROPHY[kind].includes(v))).toBe(true);
      const valid=virtuesFor(b.kind,undefined,BASES[b.base].fam).map(v=>v.id);
      for(const id of b.virtues) {
        expect(valid).toContain(id);
        expect(compatible(id,b.virtues.filter(v=>v!==id))).toBe(true);
      }
      if (a.virtues.length===3) prior++;
      if (b.virtues.length===3) three++;
      expect(b.virtues.length).toBeLessThanOrEqual(3);
    }
  }
  expect(three).toBeGreaterThan(prior+35);
  expect(three).toBeLessThan(prior+125);
});


test('踏みとどまっていても通風口が外れる。中央の予兆が消え、次の一撃から普通の部位に戻る', () => {
  const {g,f}=ready('kiln');
  f.state='act'; f.pose='spill'; f.cds.steady=0.8; f.poseT=0.4; f.poseDur=1.96; f.poseHit=1.04;
  g.tell(f,circle(f.x,f.y,90),0.6,false,false,'ember');
  at(g,f);
  expect(f.loosed).toBe(true);
  expect(g.tells).toHaveLength(0);
  expect(f.state).toBe('stagger');
  expect(f.stateT).toBeLessThan(1);
  const blow=openJoint(g,f,cut);
  expect(blow.joint).toBeUndefined();
  expect(blow.dmg).toBe(cut.dmg);
  expect(blow.poise).toBeUndefined();
  expect(blow.bypass).toBeUndefined();
});

test.each(kinds)('%s の継ぎ目へ弾が届いた側は、高速な矢と小刻みに飛ぶ矢で一致する',kind=>{
  const {g,f}=ready(kind);
  const p=joint(f);
  const one=(a:number,n:number)=>{
    const dx=Math.cos(a),dy=Math.sin(a);
    const sx=p.x+120*dx,sy=p.y+120*dy;
    f.loosed=false; f.state='act'; f.pose='idle'; f.poseT=0; f.hp=f.max; f.cds.steady=0;
    g.shots=[]; g.patches=[];
    const s=g.shoot({team:'hero',x:sx,y:sy,z:8,vx:-dx*800,vy:-dy*800,r:3,hit:{...cut},life:1,pierce:0,chain:0,ret:false,look:'arrow',home:0});
    for (let i=1;i<=n;i++) {
      const {x,y}=s;
      s.x=sx-dx*120*i/n; s.y=sy-dy*120*i/n;
      if(advanceShot(g,s,x,y)) break;
    }
    expect(f.hp).toBeLessThan(f.max);
    return !!f.loosed;
  };
  let count=0;
  for(let i=0;i<32;i++) {
    const a=i*Math.PI/16;
    const fast=one(a,1);
    expect(one(a,48),String(i)).toBe(fast);
    if(fast) count++;
  }
  expect(count).toBeGreaterThan(0);
  expect(count).toBeLessThan(32);
});
