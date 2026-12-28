import { expect, test } from 'vitest';
import { arena, foe, run, wear } from '../helpers/game';
import { SOLID, WALLED } from '../../src/world/zone';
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
