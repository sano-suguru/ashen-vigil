import { expect, test } from 'vitest';
import { arena, foe } from '../helpers/game';
import { LifeBars } from '../../src/render/life';
import { DamageNumbers } from '../../src/render/numbers';

function field() {
  const g=arena(), {x,y}=g.hero, bars=new LifeBars();
  const cam={
    zoom:1, toScreen:(a:number,b:number,z=0)=>({x:400+a-x,y:225+b-y-z}),
    flatY:(_a:number,b:number)=>b,
  };
  const plotted: {x:number;y:number;w:number;h:number}[]=[];
  const screen={canvas:{width:800,height:450},fillStyle:'',
    fillRect(a:number,b:number,w:number,h:number) {
      if (this.fillStyle==='rgba(12,10,10,0.75)') plotted.push({x:a+w/2,y:b,w,h});
    }};
  const draw=(id?:number)=>{
    plotted.length=0;g.tick++;
    return bars.draw(g,cam,screen,1,id);
  };
  return {g,cam,plotted,draw};
}

test('手前の敵の棒と特性で、主人公や奥で攻めに移った相手を隠さない。数字も同じ範囲を空ける',()=>{
  const {g,cam,draw,plotted}=field();
  foe(g,'zombie',0,17,{rank:2}).traits=['hard','calling'];
  const attack=foe(g,'skeleton',100);
  attack.state='act'; attack.poseT=0.28; attack.poseHit=0.43;
  foe(g,'zombie',100,17,{rank:2}).traits=['hard','calling'];
  const room=draw();
  expect(plotted).toHaveLength(0);
  expect(room).toHaveLength(2);
  const n=new DamageNumbers();
  for (const dx of [0,100,200]) n.add({k:'hit',id:dx+1,n:2,x:g.hero.x+dx,y:g.hero.y+20},0,32);
  const numbers=n.labels(cam.toScreen,800,450,1,room);
  expect(numbers.some(p=>p.id===201)).toBe(true);
  for (const p of numbers) {
    expect(room.every(b=>Math.abs(b.x-p.x)>=b.half+p.half || b.bottom<=p.top || b.top>=p.bottom)).toBe(true);
  }
  attack.poseT=0.8;
  for(let i=0;i<9;i++)draw();
  expect(plotted.map(p=>p.x)).toEqual([500]);
});

test('押し合う敵の体力と印を重ねない。わずかに離れた一瞬で再表示せず、照準を移した時にはすぐ読む',()=>{
  const {g,draw,plotted}=field();
  for(let dx=0;dx<4;dx++){
    const f=foe(g,'zombie',80+dx,0,{rank:1});f.traits=['calling'];
    f.hp=f.max*(dx===2?0.15:0.6);
  }
  const a=g.foes[0], low=g.foes[2];
  draw();
  expect(plotted.map(p=>p.x)).toEqual([482]);
  a.x+=40;
  draw();
  expect(plotted.map(p=>p.x)).toEqual([482]);
  a.x-=40;
  draw(a.id);
  expect(plotted.map(p=>p.x)).toEqual([480]);
  draw(low.id);
  expect(plotted.map(p=>p.x)).toEqual([482]);
  a.x-=36;
  for(let i=0;i<9;i++)draw();
  expect(plotted).toHaveLength(2);
  expect(plotted.some(p=>p.x===444)).toBe(true);
});

test('引いて見た集団は読み切れる数だけ。遠くで瀕死の敵と狙った敵を取りこぼさない',()=>{
  const {g,draw,plotted}=field();
  for(let i=0;i<24;i++){
    const f=foe(g,'skeleton',-345+i*30,75);
    f.hp=f.max*(i===23?0.1:0.64);
  }
  draw();
  expect(plotted.length).toBeLessThanOrEqual(13);
  expect(plotted.some(p=>p.x===745)).toBe(true);
  draw(g.foes[0].id);
  expect(plotted.some(p=>p.x===55)).toBe(true);
  for(let i=0;i<40;i++) {
    draw();
    for(const p of plotted)for(const q of plotted)if(p!==q)
      expect(Math.abs(p.x-q.x)).toBeGreaterThanOrEqual((p.w+q.w)/2);
  }
});
