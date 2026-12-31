import { expect, test } from 'vitest';
import { arena, foe, run, wear } from '../helpers/game';
import { SOLID, WALLED } from '../../src/world/zone';
import { foeStrike, hurtAlly, circle } from '../../src/game/combat';
import { muster } from '../../src/game/warband';

const dummy = { hp:3000, still:true };
const sickle = { type:'cut' as const, dmg:16 };

test('号令で振りかけの鎌を持ち込まない。骸九体と影五体が一度ずつ、別の足場で取り囲む', () => {
  for (const size of [1,4,14]) {
    const g = arena(), { x, y } = g.hero;
    wear(g,'helm','head',{virtues:['drummer']});
    const old = foe(g,'zombie',-49,0,dummy), far = foe(g,'zombie',173,0,dummy);
    const band = Array.from({length:size},(_,i) => {
      const a = g.summon(i<9 ? 'thrall' : 'shade',x-29,y,10,sickle,80);
      a.cd = 0;
      a.quarry = old;
      return a;
    });
    run(g,6);
    expect(band.every(a => a.pose==='attack')).toBe(true);
    const hit: number[] = [];
    g.probe = (f,b) => { if (b?.far) hit.push(f.id); };
    muster(g,0);
    for (const [i,a] of band.entries()) {
      expect(Math.hypot(far.x-a.x,far.y-a.y)).toBeLessThan(a.reach+far.r);
      expect(band.slice(i+1).every(q => Math.hypot(a.x-q.x,a.y-q.y)>=13)).toBe(true);
    }
    run(g,28);
    expect(g.takeFx().filter(e=>e.art==='pennant')).toHaveLength(1);
    expect(hit).toEqual(band.map(()=>far.id));
  }
});

test('合図は三打目だけ。横の敵や背後の敵を飛び越えて照準の先を狙う', () => {
  for (const combo of [0,1,2]) {
    const g = arena(), h = g.hero;
    wear(g,'hood','head',{virtues:['drummer']});
    const side = foe(g,'zombie',102,48,dummy), far = foe(g,'zombie',184,0,dummy);
    foe(g,'zombie',-31,0,dummy);
    const a = g.summon('thrall',h.x-103,h.y,9,sickle,80);
    a.cd = 3;
    h.combo = combo; h.comboT = 1;
    run(g,39,i=>({ax:h.x+195,ay:h.y,attack:i===0}));
    expect(side.hp).toBe(side.max);
    expect(far.hp < far.max).toBe(combo===2);
    expect(g.takeFx().some(e=>e.art==='pennant')).toBe(combo===2);
  }
});

test('囮には命令を出さない。木柵の向こうは指せるが、見えない敵と囲めない場所へは送らない', () => {
  for (const mode of ['decoy','hidden','rise','wall','fence','narrow','niche','side','back','split']) {
    const g = arena(), { x, y } = g.hero;
    wear(g,'helm','head',{virtues:['drummer']});
    const a = g.summon(mode==='decoy'?'decoy':'shade',x-100,y,7,sickle,80);
    const f = foe(g,'zombie',mode==='back'?-32:108,mode==='side'?119:0,dummy);
    if (mode==='hidden') f.hidden = true;
    if (mode==='rise') f.state = 'rise';
    const q = mode==='split' ? foe(g,'zombie',135,70,dummy) : f;
    run(g,1);
    if (mode==='wall' || mode==='fence' || mode==='split') {
      for (let i=-44; i<=20; i+=4) g.zone.nav[g.zone.cellOf(x+72,y+i)] = mode==='fence'?WALLED:SOLID;
    }
    if (mode==='niche') {
      for (const u of [-12,12]) for (let i=-16; i<=16; i+=4) {
        g.zone.nav[g.zone.cellOf(f.x+u,f.y+i)] = WALLED;
        g.zone.nav[g.zone.cellOf(f.x+i,f.y+u)] = WALLED;
      }
    }
    if (mode==='narrow') for (let u=60; u<180; u+=4) for (const v of [9,-9]) g.zone.nav[g.zone.cellOf(x+u,y+v)] = SOLID;
    muster(g,0);
    if (mode==='narrow') {
      expect(a.y).toBe(y);
      expect(Math.abs(a.x-f.x)).toBeGreaterThan(34);
    }
    const success = mode==='fence'||mode==='split'||mode==='narrow';
    expect(g.takeFx().some(e=>e.art==='pennant'),mode).toBe(success);
    expect(g.zone.passes(a.x,a.y,5)).toBe(true);
    if (success) expect(a.order?.id).toBe(q.id);
    else expect(a.x).toBeLessThan(x);
  }
});

test('薬一瓶のうち半分までを負傷者だけで分ける。軽傷の分を無駄にしない', () => {
  for (const lack of [[0,0],[1,0],[1,2],[1,60],[50,60],[0,70]]) for (const reverse of [false,true]) {
    const g = arena(), h = g.hero;
    wear(g,'ring','ring1',{affixes:[],virtues:['exchange']});
    const dose = g.stats.hp * 0.42 * (1+g.stats.heal/100);
    const crew = lack.map((n,i) => {
      const a = g.summon(i ? 'shade' : 'thrall',h.x+i*42,h.y,10,sickle,100);
      a.hp -= n;
      return a;
    });
    const decoy = g.summon('decoy',h.x,h.y,10,sickle,100);
    decoy.hp = 1;
    if (reverse) g.allies.reverse();
    h.lastHitT = 0;
    h.hp = 6;
    run(g,103,i=>({flask:i===0}));
    const gain = crew.map((a,i)=>a.hp-100+lack[i]);
    expect(gain[0]+gain[1]).toBeCloseTo(Math.min(dose/2,lack[0]+lack[1]));
    if (Math.min(...lack)>=dose/4) expect(gain[0]).toBeCloseTo(gain[1]);
    expect(h.hp-6+gain[0]+gain[1]).toBeCloseTo(dose);
    expect(decoy.hp).toBe(1);
  }
});

test('無傷でも仲間のために薬を使える。飲み始めてから最後の仲間が倒れたら失わない', () => {
  for (const mode of ['fresh','trace','hurt','dead','expired','ordinary']) {
    const g = arena(), h = g.hero;
    if (mode!=='ordinary') wear(g,'ring','ring1',{virtues:['exchange']});
    h.hp = g.stats.hp; h.flasks = 1;
    const a = g.summon('shade',h.x+60,h.y,mode==='expired'?0.1:9,sickle,80);
    if (mode!=='fresh') a.hp = mode==='trace'?79.74:11;
    g.drink();
    if (mode==='dead') a.hp = 0;
    run(g,23);
    expect(h.flasks,mode).toBe(mode==='hurt'?0:1);
    if (mode==='trace') expect(a.hp).toBeCloseTo(79.74);
    else expect(a.hp > 11).toBe(mode==='hurt'||mode==='fresh');
    expect(h.hp).toBe(g.stats.hp);
    expect(!!g.wisps.length).toBe(mode==='dead');
  }
});

test('離れた残り火は三か所まで。満タンでは拾わず、柵越しにも吸い込まない', () => {
  const g = arena(), h = g.hero, { x, y } = h;
  wear(g,'ring','ring1',{virtues:['exchange']});
  h.spirit = g.stats.spirit;
  for (const d of [48,100,109,185,250]) {
    const a = g.summon('thrall',x+d,y,10,sickle,30);
    a.hp = 0;
  }
  run(g,3);
  expect(g.wisps.map(p=>p.x-x)).toEqual([109,185,250]);
  h.x = x+109; run(g,2);
  expect(g.wisps).toHaveLength(3);
  h.spirit = 0; h.x = x+90;
  const k = g.zone.cellOf(x+96,y);
  g.zone.nav[k] = WALLED;
  run(g,2);
  expect(h.spirit).toBeLessThan(1);
  g.zone.nav[k] = 0;
  run(g,1);
  expect(h.spirit).toBeGreaterThanOrEqual(24);
  h.x = x+185;
  run(g,12);
  expect(g.wisps).toHaveLength(2);
  run(g,24);
  expect(h.spirit).toBeGreaterThanOrEqual(48);
  expect(g.wisps).toHaveLength(1);
  run(g,260);
  expect(g.wisps).toHaveLength(0);
});

test('仲間を倒した射手に足枷。地を這う鎖は柵で止まり、石壁は足枷も遮る。主を縛らない', () => {
  for (const mode of ['arrow','fence','wall','boss','hidden','rise','immune','hazard','expired','decoy']) {
    const g = arena(), { x, y } = g.hero;
    wear(g,'charm','amulet',{virtues:['mourner']});
    const a = g.summon(mode==='decoy'?'decoy':'shade',x+62,y,10,sickle,20);
    a.speed = 0; a.cd = 5;
    const f = foe(g,'archer',159,0,{...dummy,rank:mode==='boss'?3:0});
    const witness = foe(g,'zombie',144,52,dummy);
    run(g,1); g.takeFx();
    if (mode==='fence'||mode==='wall') for (let i=-81; i<=81; i+=6) {
      g.zone.nav[g.zone.cellOf(x+120,y+i)] = mode==='fence' ? WALLED : SOLID;
    }
    if (mode==='hidden') f.hidden = true;
    if (mode==='immune') f.immune = 3;
    if (mode==='rise') { f.state = 'rise'; f.stateT = 11; }
    const blow = (d:number) => foeStrike(g,f,circle(a.x,a.y,4),d,'cut');
    if (mode==='expired') a.t = a.life;
    else if (mode==='hazard') { blow(3); hurtAlly(g,a,55); }
    else if (mode==='arrow'||mode==='fence') {
      g.shoot({team:'foe',from:f.id,x:f.x,y:f.y,vx:-448,vy:0,z:8,r:7,look:'arrow',home:0,life:1,
        hit:{type:'pierce',dmg:64},chain:0,pierce:0,ret:false});
    } else blow(50);
    run(g,26);
    const chain = mode==='arrow'||mode==='fence', tug = !['wall','fence','expired','decoy'].includes(mode);
    expect(f.root>0,mode).toBe(chain);
    expect(f.cds.fetter>0,mode).toBe(chain);
    expect(witness.x<x+144,mode).toBe(tug);
    expect(witness.hp<witness.max,mode).toBe(tug);
    const ev = g.takeFx();
    expect(ev.some(e=>e.art==='ironKnot'),mode).toBe(mode!=='expired' && mode!=='decoy');
    expect(ev.some(e=>e.art==='mourningLink'),mode).toBe(tug);
  }
});

test('弔いは連続して倒れても一度だけ。鎖を描く本数は抑え、囲んだ全員に一度当てる', () => {
  const g = arena(), {x,y} = g.hero;
  wear(g,'charm','amulet',{virtues:['mourner']});
  const foes = Array.from({length:12},(_,i)=>foe(g,'zombie',112+Math.cos(i*0.52)*89,Math.sin(i*0.52)*89,dummy));
  const kill = (i:number) => {
    const a = g.summon('thrall',x+112,y,5,sickle,25);
    hurtAlly(g,a,35,foes[i].id);
    hurtAlly(g,a,90,foes[1].id);
    expect(a.killer).toBe(foes[i].id);
  };
  const hits: number[] = [];
  g.probe = f => hits.push(f.id);
  kill(0); kill(1);
  run(g,5);
  expect(new Set(hits).size).toBe(12);
  expect(hits).toHaveLength(12);
  expect(g.takeFx().filter(e=>e.art==='mourningLink')).toHaveLength(4);
  expect(foes[0].root).toBeGreaterThan(1);
  expect(foes[1].root).toBe(0);
  run(g,88);
  kill(2);
  run(g,2);
  expect(foes[2].root).toBeGreaterThan(1);
  expect(g.takeFx().filter(e=>e.art==='ironKnot')).toHaveLength(1);
});
