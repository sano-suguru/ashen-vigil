import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { FOES } from '../../src/game/foes';
import { pattern } from '../../src/game/gear';
import { TOKENS } from '../../src/game/orders';
import { UNIQUES } from '../../src/game/uniques';
import { stagger } from '../../src/game/combat';
import { MARSHHOLD as M } from '../../src/world/land/marshhold';
import { observed } from '../../src/ui/duel-notes';
import { act, arena, foe, learn, run, wear } from '../helpers/game';
import type { Intent } from '../../src/game/types';

function challenge(move:string, dist=118) {
  const t = Object.values(TOKENS).find(q => q.move===move)!;
  const g=arena(), h=g.hero;
  g.level=35; g.refresh();
  wear(g,'sword');
  const f=foe(g,t.boss,dist,0,{still:true,hp:50000,rank:3});
  f.boss=t.boss;
  if (move==='nest') {
    g.zone.put('marshhold',M.clutch,h.x-58,h.y,0,{ r:11,breaks:M.clutchDown });
    g.zone.put('marshhold',M.clutch,h.x,h.y+109,0,{ r:11,breaks:M.clutchDown });
  }
  run(g,1);
  expect(g.boss).toBe(f);
  const u=UNIQUES[t.unique];
  h.hp=g.stats.hp;
  const start=()=> {
    f.state='act'; f.script=f.def.moves.find(q=>q.id===t.move)!.run(g,f);
    f.wait=0; f.recognized=true;
  };
  function go(it:(i:number)=>Partial<Intent> = () => ({})) {
    start();
    let hits=0, shots=0, flashed=false;
    const seen=new Set<number>();
    for (let i=0;i<350;i++) {
      const hp=h.hp;
      g.update(act(it(i),g));
      for (const q of g.shots) if (q.team==='foe' && !seen.has(q.id)) { seen.add(q.id); shots++; }
      if (h.hp<hp) hits++;
      if (g.tells.some(q=>q.sign)) flashed=true;
      if (f.state!=='act') return { hits,shots,flashed,state:f.state,t:i };
    }
    throw Error(move+' 中断も決着もしない');
  }
  const item = (base='sword') => {
    if (u.kind!=='weapon') wear(g,base);
    wear(g,u.base,u.kind==='ring'?'ring1':u.kind,pattern(t.unique,24));
    if (u.skill) learn(g,u.skill);
    h.hp=g.stats.hp;
  };
  return { g,h,f,t,u,start,item,go };
}

test.each(Object.entries(TOKENS))('%sの一手はその場所の主に一つ。技の途中で崩すと、殴れる物も危険な印も消える',(zone,t)=>{
  const {g,f,start}=challenge(t.move);
  expect(FOES[t.boss].moves.filter(q=>q.id===t.move),zone).toHaveLength(1);
  expect(observed(t.boss,[t.move])).toBeTruthy();
  expect(observed(t.boss,[])).toBeUndefined();
  start();
  run(g,t.move==='pledge'?46:t.move==='rest'?36:7);
  expect(g.tells.some(q=>q.sign),zone).toBe(true);
  stagger(g,f,3);
  expect(f.unravel).toBeUndefined();
  expect(g.tells.filter(q=>q.foe===f.id)).toHaveLength(0);
  const hp=g.hero.hp;
  run(g,156);
  expect(g.hero.hp).toBe(hp);
});

const moveOut: Record<string, (i:number)=>Partial<Intent>> = {
  measure: i => ({ mx:i>23?-1:0 }),
  bolt: i => ({ my:i>22?1:0 }),
  pledge: i => ({ my:i>50?1:0 }),
  wheel: i => ({ my:i>27?-1:0 }),
  fare: i => ({ my:i>19?1:0 }),
  nest: i => ({ my:i>18?-1:0 }),
  refill: i => ({ mx:i>18?-1:0 }),
  shaft: i => ({ my:i>73?1:0 }),
  cagebird: i => ({ my:i>15?1:0 }),
  quiver: i => ({ my:i>50?1:0 }),
  lullaby: i => ({ my:i>15?-1:0 }),
};
test.each(Object.entries(moveOut))('%s は受け切ろうとすれば当たり、予備動作を見て歩けば避けられる',(id,step)=>{
  const still=challenge(id).go(), moving=challenge(id).go(step);
  expect(still.flashed).toBe(true);
  expect(still.hits,'止まる').toBeGreaterThan(0);
  expect(moving.hits,'歩く').toBe(0);
});

test('聖歌隊は足を止めた者を見つけられない。番人は赤い印を石で遮ると届かない',()=>{
  expect(challenge('rest').go().hits).toBe(0);
  expect(challenge('rest').go(i=>({ my:i>34?1:0 })).hits).toBeGreaterThan(0);
  expect(challenge('signature').go().hits).toBeGreaterThan(0);
  const {g,h,go}=challenge('signature');
  g.zone.put('fieldhold',1,h.x+58,h.y,0,{r:12,breaks:2});
  expect(go().hits).toBe(0);
});

test.each([
  ['measure','great',9],['bolt','sword',21],['pledge','sword',54],['shaft','great',17],['quiver','bow',5],
] as const)('%s は対面時に持ち込んだ遺品の技を使って逆手に取れる',(id,base,frame)=>{
  const {go,item,h}=challenge(id);
  item(base);
  const outcome=go(i=>({ skills:i===frame?1:0,ax:h.x+(id==='shaft'?20:130),ay:h.y }));
  expect(outcome.state).toBe('stagger');
  expect(outcome.hits).toBe(0);
});

test('薬煙で銅貨を三枚とも防ぎ、巡りの祈りの灯を持ち込めば油溜まりを焼かせない',()=>{
  const a=challenge('fare');
  a.item();
  const smoke=a.go(i=>({ skills:i===17?1:0 }));
  expect(smoke.shots).toBe(3);
  expect(smoke.hits).toBe(0);
  const b=challenge('refill');
  b.item();
  const pool=b.go(i=>({ skills:i===12?1:0 }));
  expect(pool.hits).toBe(0);
  expect(b.g.patches.some(q=>q.kind==='fire')).toBe(false);
});

test('卵をすべて先に割った時は糸を張れず転ぶ。刀が卵に届くのは糸が掛かった時だけ',()=>{
  const a=challenge('nest');
  for (const p of [...a.g.zone.posts]) a.g.zone.fell(p);
  const done=a.go();
  expect(done.flashed).toBe(false);
  expect(done.state).toBe('stagger');
  const b=challenge('nest');
  const size=b.g.zone.posts.length;
  const hit=()=>b.g.landHit({shape:'circle',x:b.h.x,y:b.h.y,dir:0,r:130,w:0},{ basic:true,dmg:1,type:'cut' });
  hit(); expect(b.g.zone.posts.length).toBe(size);
  const res=b.go(i=>{ if(i===30) hit(); return {}; });
  expect(b.g.zone.posts.length).toBe(0);
  expect(res.state).toBe('stagger');
});

test('本来の部屋にある卵も根を食う母が使う',()=>{
  const g=new Game({seed:42}); g.enter('treedeep');
  const f=g.spawnPack(g.zone.packs.findIndex(p=>p.boss==='broodmother')).find(q=>q.boss)!;
  const eggs=g.zone.posts.filter(p=>p.kind==='marshhold' && p.variant===M.clutch);
  expect(eggs.length).toBeGreaterThanOrEqual(3);
  f.def.moves.find(q=>q.id==='nest')!.run(g,f).next();
  expect(g.tells.filter(t=>t.sign==='silk')).toHaveLength(Math.min(4,eggs.length));
});

test('聖歌隊が次の息を吸うまでに舌を打ち、沈黙させられる。舌を置くだけでは止まらない',()=>{
  const a=challenge('rest',180);
  a.item();
  const struck=a.go(i=>({skills:i===3?1:0,attack:i>34}));
  expect(struck.state).toBe('stagger');
  const b=challenge('rest',180);
  b.item();
  expect(b.go(i=>({skills:i===3?1:0})).state).toBe('chase');
});

test('撃たれる骨の鳥が骨髄の有無で変わる。番人の返しは弾を消す壁で防げる',()=>{
  expect(challenge('cagebird',200).go().shots).toBe(3);
  const a=challenge('cagebird',200);
  a.item('mace');
  a.g.relics.iron.take(a.g,a.f);
  const disarmed=a.go();
  expect(disarmed.shots).toBe(1);
  expect(disarmed.state).toBe('stagger');
  const b=challenge('cagebird',200);
  wear(b.g,'gauntlets','hands',pattern('gatekeeper',24));
  learn(b.g,'bash');
  const protectedByWall=b.go(i=>({skills:i===12?1:0}));
  expect(protectedByWall.shots).toBe(3);
  expect(protectedByWall.hits).toBe(0);
});

test('首輪の犬を先に光の下に送ると子守りが取り違える。印は裁きの光を置いてから一本当てれば止まる',()=>{
  const a=challenge('lullaby',155);
  a.item('bow');
  const dog=a.go(i=>({attack:i>=35}));
  expect(dog.state).toBe('stagger');
  expect(dog.hits).toBe(0);
  const b=challenge('signature',156);
  b.item('bow');
  const beam=b.go(i=>({skills:i===6?1:0,attack:i>43,ax:b.f.x,ay:b.f.y}));
  expect(beam.state).toBe('stagger');
  expect(beam.hits).toBe(0);
});

test('轍に柱があれば柱ごと壊れ、柱の陰まで車輪は来ない。柱のない側は走り続ける',()=>{
  const a=challenge('wheel',144);
  const p=a.g.zone.put('fieldhold',1,a.h.x+86,a.h.y,0,{r:13,breaks:2});
  const res=a.go();
  expect(a.g.zone.posts).not.toContain(p);
  expect(res.hits).toBe(0);
  expect(res.t).toBeGreaterThan(167);
});
