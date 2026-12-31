import { expect, test } from 'vitest';
import { FOES } from '../../src/game/foes';
import { circle, foeStrike, hitFoe, kill, stagger } from '../../src/game/combat';
import { along, Company, dist, furniture } from '../../src/game/passages/company';
import { marshParty } from '../../src/game/passages/marsh';
import { highParty } from '../../src/game/passages/high';
import { cityParty } from '../../src/game/passages/city';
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
  c.rule=farmParty(g,c) ?? marshParty(g,c) ?? highParty(g,c) ?? cityParty(g,c);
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

test('くちばしの予兆を沼蛭に重ね、突く前に離れる。一度についばむのは一匹だけ', () => {
  const {g,c,f,party}=company('stilt','marsh');
  const p=along(f,c.dir,69);
  Object.assign(g.hero,p);
  for(const q of party) if(q.kind==='leech') { Object.assign(q,p); stagger(g,q,2); }
  act(g,f,'spearbill');
  run(g,10);
  const hp=g.hero.hp;
  expect(g.tells.some(t=>t.foe===f.id && t.r===22)).toBe(true);
  Object.assign(g.hero,along(p,c.dir,0,67));
  run(g,36);
  expect(g.hero.hp).toBe(hp);
  expect(f.state).toBe('stagger');
  expect(party.filter(q=>q.kind==='leech' && q.hp<=0)).toHaveLength(1);
  expect(g.bodies.some(b=>b.kind==='leech'&&!b.used)).toBe(false);
});

test('墓蟲の突き上げは、重なった敵の胆汁だけを流す。離れた汁と自分の毒は残る', () => {
  const {g,f,party}=company('bloated','marsh');
  const q=party[0];
  Object.assign(g.hero, {x:q.x,y:q.y});
  f.x=q.x+24; f.y=q.y;
  stagger(g,f,4);
  const own=g.patch('rot',q.x,q.y,20,8,{...tap,dmg:0},0.2);
  g.foePatch('rot',q.x,q.y,36,5,1);
  g.foePatch('rot',q.x+90,q.y,36,5,1);
  act(g,q,'burrow');
  run(g,29);
  expect(q.hidden).toBe(true);
  expect(g.patches).toHaveLength(3);
  g.hero.y+=82;
  run(g,35);
  expect(g.patches).toHaveLength(2);
  expect(g.patches).toContain(own);
  expect(q.hidden).toBe(false);
  expect(q.state).toBe('stagger');
  expect(f.hp).toBeLessThan(f.max);
});

test('人狼の前へ犬を並べる時、別の群れが先にいる場所を避ける', () => {
  const {g,c,f,party} = company('werewolf','marsh');
  const p = along(f,c.dir,62);
  const other = foe(g,'dog',p.x-g.hero.x,p.y-g.hero.y);
  other.pack = 2;
  c.place(g,party[1],62,0);
  expect(dist(party[1],other)).toBeGreaterThanOrEqual(party[1].r+other.r+4);
  expect(dist(party[1],p)).toBeLessThan(35);
  expect(dist(other,p)).toBeCloseTo(0);
  expect(g.zone.sees(f.x,f.y,party[1].x,party[1].y)).toBe(true);
});

test('群れの犬を向かわせても、人狼は視線が外れるのを待つ。見直すと隙は消える', () => {
  const {g,c,f,party}=company('werewolf','marsh');
  const toward={ax:f.x,ay:f.y};
  run(g,27,toward);
  expect(party.every(q=>q.state!=='sleep')).toBe(true);
  expect(f.state).toBe('sleep');
  run(g,27);
  run(g,4,toward);
  run(g,28);
  expect(f.state).toBe('sleep');
  run(g,25);
  expect(f.state).not.toBe('sleep');
  expect(f.waiting).toBeUndefined();
  expect(c.leader).toBe(f);
});

test.each(['side','roll','line','bell','clumsy'])('縄の鈴と革袋　%s', (how) => {
  const {g,c}=company('hanged','marsh');
  const {a}=c.cords[0], center=c.marks.find(m=>m.kind==='clapper')!, bag=c.marks[0];
  const hp=g.hero.hp;
  if(how==='line'||how==='bell'){
    const p=how==='line'?a:center;
    g.landHit(circle(p.x,p.y,5),{type:'pierce',dmg:1,basic:true});
    expect(c.cords).toHaveLength(0);
  }
  if (how==='roll') {
    Object.assign(g.hero,along(center,c.dir,48));
    run(g,16,i=>({mx:-1,dodge:i===0}));
  } else if (how==='side') {
    Object.assign(g.hero,along(a,c.dir,0,22));
    run(g,1);
  } else {
    Object.assign(g.hero,{x:center.x,y:center.y});
    run(g,1);
  }
  Object.assign(g.hero,{x:bag.x,y:bag.y});
  run(g,2);
  const loud=how==='bell'||how==='clumsy';
  expect(!!g.sighting).toBe(loud);
  expect(g.takeFx().some(q=>q.k==='tripbell')).toBe(loud);
  expect(c.group.every(q=>q.state!=='sleep')).toBe(loud);
  if(!loud){
    expect(g.drops.some(d=>d.item?.rank===2)).toBe(true);
    expect(g.tally.kills).toBe(0);
    expect(g.hero.hp).toBe(hp);
    expect(g.cleared.test[0]).toBe(1);
  }
});


test.each([
  [42,'sunkway',1], [123456,'tree',7], [9377,'eelhouse',5], [123456,'eelhouse',4],
] as const)('種 %i の %s、%i 日目。鈴と杭を離し、袋や鈴が墓標や箱に重ならないようにする', (seed,id,day)=>{
  const g=arena({seed});g.day=day;g.enter(id);
  const c=g.company!, bell=c.marks.find(q=>q.kind==='clapper')!;
  expect(bell).toBeTruthy();
  const bag=c.marks[0], clutter=furniture(g.zone,c.leader);
  expect(clutter.every(p=>dist(p,bell)>20 && dist(p,bag)>20)).toBe(true);
  const poles=c.marks.filter(q=>q.kind==='peg');
  expect(poles).toHaveLength(2);
  for(const peg of poles) {
    expect(dist(peg,bell)).toBeGreaterThan(30);
    expect(g.zone.free(peg.x,peg.y)).toBe(true);
  }
  expect(g.zone.fits(bag.x,bag.y,6)).toBe(true);
  expect(c.traces.length).toBeGreaterThan(2);
});

test('仲間が留まり、鉤を放った側だけが進む。張った留め金を打つと両方が倒れ、荷が外れる',()=>{
  const {g,f,c,party:[other]}=company('climber','high');
  c.rule!.tick!(g,1/60);
  expect(c.marks).toHaveLength(0);
  act(g,f,'winch');
  run(g,55);
  const link=c.marks.find(m=>m.kind==='link')!;
  expect(link).toBeTruthy();
  const missed=along(link,c.dir,0,34);
  g.landHit(circle(missed.x,missed.y,8),tap);
  expect(c.finished).toBe(false);
  g.landHit(circle(link.x,link.y,8),tap);
  expect(c.finished).toBe(true);
  expect(c.cords).toHaveLength(0);
  expect([other,f].every(q=>q.state==='stagger' && q.stateT>2)).toBe(true);
  expect(g.drops.some(d=>d.item?.virtues.some(k=>c.sight.group.find.includes(k)))).toBe(true);
});

test.each(['coal','weapon','patch'])('火薬に触れた火だけが時差を置いて樽をひとつ破裂させる　%s',from=>{
  const {g,f,c}=company('coal','high');
  const p=c.traces.filter(m=>m.kind==='powder').at(-1)!;
  expect(dist(p,c.marks[0])).toBeGreaterThan(120);
  g.landHit(circle(p.x,p.y,9),tap);
  expect(g.tells).toHaveLength(0);
  for(const q of c.group)stagger(g,q,9);
  if(from==='coal') {
    // 火掻きの狙いが火薬を横切る位置。
    Object.assign(g.hero,along(c.marks[0],c.dir,22));
    act(g,f,'stokefire');
  }
  if(from==='weapon') g.landHit(circle(p.x,p.y,9),{type:'fire',dmg:7});
  if(from==='patch') g.foePatch('fire',p.x,p.y,9,3,1);
  run(g,66);
  expect(c.finished).toBe(false);
  expect(g.tells.filter(t=>t.omen==='ember' && !t.foe)).toHaveLength(1);
  run(g,135);
  expect(c.finished).toBe(true);
  expect(g.takeFx().filter(q=>q.k==='blast')).toHaveLength(1);
  expect(f.hp).toBeLessThan(f.max);
});

test.each([true,false])('鎧を挟むと、死霊の鬼火は空の鎧をすり抜けて戻る　直線上 %s',direct=>{
  const {g,f,c,party}=company('armor','high');
  for(const q of c.group)stagger(g,q,9);
  if(direct)party[0].y=f.y;
  g.hero.x-=54;
  const h=g.hero, hp=h.hp;
  act(g,party[0],'wail');
  run(g,129);
  expect(h.hp<hp).toBe(!direct);
  expect(party[0].hp<party[0].max).toBe(direct);
  expect(f.hp).toBe(f.max);
});

test.each([true,false])('射手の矢は石を拾いに降りた鳥にだけ当たる　降下 %s',down=>{
  const {g,f,c,party}=company('kite','high');
  for(const q of c.group)stagger(g,q,9);
  const hp=g.hero.hp;
  party[1].y=f.y;
  f.z=down?0:23; f.pose=down?'crouch':'idle';
  act(g,party[1],'shot');
  run(g,109);
  expect(f.hp<f.max).toBe(down);
  expect(g.hero.hp<hp).toBe(!down);
});

test.each([[42,'high',2],[42,'masoncamp',4],[123456,'echomine',7]] as const)('凹凸のある道でも樽に火薬が続き、物陰に埋もれない　種 %i の %s、%i 日目',(seed,id,day)=>{
  const g=arena({seed});g.day=day;g.enter(id);
  const c=g.company!, barrel=c.marks[0], trail=c.traces.filter(p=>p.kind==='powder');
  expect(barrel.kind).toBe('blasting');
  expect(g.zone.fits(barrel.x,barrel.y,8)).toBe(true);
  expect(trail.length).toBeGreaterThanOrEqual(2);
  for (const [i,q] of trail.entries()) {
    const prev=i?trail[i-1]:barrel;
    expect(dist(prev,q)).toBeLessThan(23);
    expect(g.zone.sees(prev.x,prev.y,q.x,q.y)).toBe(true);
  }
  expect(g.zone.props.every(p=>p.flat || p.hidden || dist(p,barrel)>25)).toBe(true);
  expect(c.group.every(q=>dist(q,barrel)>24)).toBe(true);
  if(id==='high') {
    // 登り口で待つだけでは点かない。旗竿の上端とも離す。
    expect(g.zone.props.filter(p=>p.kind==='highset').every(p=>dist(p,barrel)>94)).toBe(true);
    const path=along(c.leader,c.dir,170);
    Object.assign(g.hero,path);
    act(g,c.leader,'stokefire');run(g,60);
    expect(g.tells.some(t=>t.omen==='ember'&&!t.foe)).toBe(false);
  }
});

test.each(['vow','front','dodge','other','broken'])('苦行僧の背後の輪。身代わりは祈っている間の従者の一撃だけ　%s',role=>{
  const {g,f,c,party}=company('penitent','city');
  for(const q of party)stagger(g,q,9);
  act(g,f,'penance');run(g,48);
  const p=c.marks[0],h=g.hero;
  expect(p.kind).toBe('vigil');
  expect(p.x).toBeLessThan(f.x);
  if(role!=='front') {h.x=p.x;h.y=p.y;}
  if(role==='dodge')h.ghost=1;
  if(role==='broken')stagger(g,f,2);
  const from=role==='other'?foe(g,'armor',20):party[0];
  const hp=h.hp;
  foeStrike(g,from,circle(h.x,h.y,27),10,'cut');
  expect(h.hp===hp).toBe(role==='vow'||role==='dodge');
  expect(f.hp<f.max).toBe(role==='vow');
  if(role==='vow') {
    expect(f.state).toBe('stagger');
    expect(party[0].cds.shelter).toBe(0);
    expect(c.marks.length).toBe(0);
    foeStrike(g,from,circle(h.x,h.y,27),10,'cut');
    expect(h.hp).toBeLessThan(hp);
  }
});

test.each(['steal','late','stone','stagger'])('金の楽譜は実際に鳴った列でだけ拾える　%s',choice=>{
  const {g,f,c,party}=company('organ','city');
  for(const q of party)stagger(g,q,9);
  act(g,f,'fugue');run(g,12);
  const p=c.marks[0],h=g.hero;
  expect(p.kind).toBe('folio');
  expect(p.lift).toBeUndefined();
  if(choice==='stone')g.relics.walls.push({x:f.x+47,y:f.y,dir:0,time:0,half:74,life:3,kind:'stone'});
  if(choice==='stagger')stagger(g,f,2.5);
  run(g,44);
  if(choice==='stone'||choice==='stagger'){
    expect(p.lift).toBeUndefined();
    h.x=p.x;h.y=p.y;
    run(g,62);
    expect(c.finished).toBe(false);
    expect(c.marks.every(q=>q.x<=f.x+47)).toBe(true);
    return;
  }
  expect(p.lift).toBeGreaterThan(0);
  if(choice==='late')run(g,112);
  h.x=p.x-16;h.y=p.y;
  run(g,3);
  expect(c.finished).toBe(false);
  run(g,3,{mx:1});
  expect(c.finished).toBe(choice==='steal');
  if (choice==='steal'){
    expect(f.state).toBe('stagger');
    expect(g.tells.some(s=>s.foe===f.id)).toBe(false);
    expect(g.drops.some(d=>d.item?.virtues.some(k=>c.sight.group.find.includes(k)))).toBe(true);
  }
});

test.each(['early','flight','passed','wrong'])('手に渡る前の指輪は投げた側から奪える　%s',timing=>{
  const {g,c,party}=company('wraith','city');
  const jewel=c.marks[0], old=party.find(q=>dist(q,jewel)<1)!;
  expect(old).toBeTruthy();
  for(const q of c.group)stagger(g,q,8);
  if(timing==='flight')run(g,205);
  if(timing==='passed'||timing==='wrong')run(g,228);
  if(timing==='flight')expect(jewel.lift).toBeGreaterThan(35);
  const now=party.find(q=>dist(q,jewel)<1);
  if(timing==='passed'||timing==='wrong') {
    expect(now).toBeTruthy();expect(now).not.toBe(old);
  }
  kill(g,timing==='passed'?now!:old,tap,0);
  expect(c.finished).toBe(timing!=='wrong');
  if(timing!=='wrong')expect(party.filter(q=>q.hp>0).every(q=>q.stateT>2 && q.stateT<3)).toBe(true);
  else { expect(g.sighting).toBeTruthy();kill(g,now!,tap,0); }
  const next=g.drops.filter(d=>d.item?.virtues.some(k=>c.sight.group.find.includes(k)));
  expect(next.length).toBeGreaterThanOrEqual(1);
  expect(g.sighting).toBeNull();
});
