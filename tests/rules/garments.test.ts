import { expect, test } from 'vitest';
import { arena, foe, run, wear, learn } from '../helpers/game';
import { GATED, SOLID, WALLED, WATERY } from '../../src/world/zone';
import { hurtHero, kill, hitFoe } from '../../src/game/combat';
import type { Game } from '../../src/game/game';
import { needsNeedle } from '../../src/game/accessories';

const dummy = { still:true, hp:5000 };
const dodge = (i:number) => ({dodge:!i});

function across(g:Game, mat:number, distance=15):void {
  for (let t=-70; t<=70; t+=4) g.zone.nav[g.zone.cellOf(g.hero.x+distance,g.hero.y+t)] = mat;
}

test('追い剥ぎの刃はすり抜けた敵だけを一度ずつ斬る。背後、横に離れた相手、着地点より先は無傷', () => {
  for (const angle of [0,0.63,1.57,2.12,3.14,4.41]) {
    const g = arena(), h = g.hero, {x,y} = h;
    wear(g,'boots','feet',{virtues:['razor']});
    const c = Math.cos(angle), s = Math.sin(angle);
    const row = [-8,18,48,72,98].map(d=>foe(g,'rat',c*d,d*s,dummy));
    row.push(foe(g,'rat',c*35-s*33,s*35+c*33,dummy));
    const hits:number[] = [];
    g.probe = (f,hit) => { if (hit) hits.push(row.indexOf(f)); };
    run(g,19,i=>({dodge:!i, ax:x+c*110, ay:y+s*110}));
    expect(hits).toEqual([1,2,3]);
    expect(row.map(f=>f.slow>0 && f.bleed>0)).toEqual([false,true,true,true,false,false]);
    expect(g.takeFx().filter(e=>e.art==='heelBlade')).toHaveLength(3);
  }
});

test('柵で回避が止まると向こうにある足は斬れない。脱出の縄や抜け殻も木柵を越えず、門なら通る', () => {
  for (const mat of [WALLED,WATERY,SOLID,GATED]) {
    const g = arena(), h = g.hero, {x} = h;
    wear(g,'boots','feet',{virtues:['slip','razor']});
    wear(g,'mail','body',{virtues:['molt']});
    const far = foe(g,'rat',27,0,dummy), near = foe(g,'rat',-13,1,dummy);
    across(g,mat);
    h.statuses.root = 2; h.statuses.rot = 5;
    run(g,19,dodge);
    expect(h.statuses.root + h.statuses.rot).toBe(0);
    expect((h.x-x)>70).toBe(mat===GATED);
    expect(near.root).toBeGreaterThan(0);
    expect(near.rot).toBeGreaterThan(0);
    expect(near.bleed).toBe(0);
    expect(far.hp < far.max, String(mat)).toBe(mat===GATED);
    if (mat===GATED) expect(Math.min(far.bleed,far.rot,far.root)).toBeGreaterThan(0);
  }
});

test('同じ場所に強い火や沼があっても、脱いだ上着は燃焼と腐敗を運ぶ。一体に一度ずつ、遅れた追手にも移る', () => {
  for (const floor of ['rot','fire','none']) {
    const g = arena(), h = g.hero, { x,y } = h;
    wear(g,'mail','body',{virtues:['molt']});
    wear(g,'boots','feet',{virtues:['stubble']});
    if (floor==='rot'||floor==='fire') g.patch(floor,x,y,45,6,{dmg:61,type:floor==='rot'?'taint':'fire'},0.56);
    const f = foe(g,'zombie',23,0,dummy), late = foe(g,'rat',275,0,dummy);
    const raised = foe(g,'rat',-24,0,dummy);
    raised.state = 'rise'; raised.stateT = 6;
    Object.assign(h.statuses,{burn:2.1,burnDps:7,rot:4.1,rotDps:9});
    const touched:number[]=[];
    g.probe = (q,b) => { if (b?.rot && b.burn) touched.push(q.id); };
    run(g,27,dodge);
    expect(h.statuses.burn+h.statuses.burnDps+h.statuses.rot+h.statuses.rotDps).toBe(0);
    expect(f.burn>0&&f.rot>0).toBe(true);
    expect(raised.rot).toBe(0);
    expect(late.rot).toBe(0);
    const p = g.patches.find(p=>p.molt)!;
    expect([p.x,p.y]).toEqual([x,y]);
    late.x = x+15;
    run(g,141);
    expect(late.rot).toBeGreaterThan(0);
    expect(touched).toEqual([f.id,late.id]);
    run(g,15);
    expect(g.patches.some(p=>p.molt)).toBe(false);
  }
});

test('根を外せない回避や回復待ちでは上着を脱がず、炎か腐敗の片方だけなら他方を作らない', () => {
  for (const how of ['locked','stuck','burn','rot','clean']) {
    const g = arena(), h = g.hero;
    wear(g,'mail','body',{virtues:['molt']});
    if (how==='locked') h.dodgeCd=1;
    if (how==='stuck') h.statuses.root=1;
    if (how!=='clean' && how!=='burn') h.statuses.rot=3;
    if (how==='burn') h.statuses.burn=3;
    run(g,5,dodge);
    const p = g.patches.find(p=>p.molt);
    expect(!!p?.hit.rot).toBe(how==='rot');
    expect(!!p?.hit.burn).toBe(how==='burn');
    expect(h.statuses.rot>0).toBe(how==='stuck'||how==='locked');
  }
});

test('回避の十四コマ目と次の境目で刃がかすめる。左右の刃の厚みは斜めでも変わらない', () => {
  for (let j=0; j<20; j++) {
    const g = arena(), {x,y} = g.hero, a = j*Math.PI/10;
    wear(g,'boots','feet',{virtues:['razor','rewind']});
    const make = (u:number, v:number) => foe(g,'rat',u*Math.cos(a)-v*Math.sin(a),u*Math.sin(a)+v*Math.cos(a),dummy);
    const inside = [make(5,15.97),make(77,15.97),make(77,-15.97)], outside = [make(24,-16.03),make(49,16.03)];
    const hit:number[] = [];
    g.probe = (f,b) => { if (b?.type==='cut') hit.push(f.id); };
    run(g,19,i=>({dodge:!i, ax:x+200*Math.cos(a), ay:y+200*Math.sin(a)}));
    expect(hit.sort()).toEqual(inside.map(f=>f.id).sort());
    expect(outside.every(f=>f.hp===f.max)).toBe(true);
  }
});

test('踏ん張って受けた分だけ初めの一歩が伸び、重なった打撃にも上限がある。背中の敵は巻き込まない', () => {
  const sprint = (force:number, count:number, dir:number) => {
    const g = arena(), h = g.hero, {x,y} = h;
    wear(g,'mail','body',{virtues:['anchored']});
    const q = foe(g,'zombie',40*dir,9,dummy), flank = foe(g,'zombie',28*dir,37,dummy);
    const rear = foe(g,'zombie',-35*dir,0,dummy);
    run(g,1);
    for (let i=0;i<count;i++) hurtHero(g,4,'cut',x+110,y,{foe:q,push:force});
    expect(h.vx).toBe(0);
    expect(g.buffed('anchored')).toBe(true);
    run(g,1,{mx:dir});
    expect(q.hp).toBeLessThan(q.max);
    expect(g.buffed('anchored')).toBe(false);
    run(g,13,{mx:dir});
    const distance = (h.x-x)*dir;
    run(g,5); run(g,3,{mx:-dir});
    expect(flank.hp).toBe(flank.max);
    expect(rear.hp).toBe(rear.max);
    const effects = g.takeFx();
    expect(effects.filter(e=>e.art==='shoulder')).toHaveLength(1);
    expect(effects.filter(e=>e.k==='weight')).toHaveLength(1);
    return distance;
  };
  const light = sprint(85,1,1), heavy = sprint(240,1,1);
  expect(heavy).toBeGreaterThan(light+11);
  expect(sprint(240,1,-1)).toBeCloseTo(heavy);
  const limit = sprint(500,1,-1);
  expect(limit).toBeGreaterThan(heavy+8);
  expect(sprint(150,3,1)).toBeCloseTo(limit);
  expect(sprint(3600,1,1)).toBeCloseTo(limit);
});

test('走って受けた時、時間切れ、脱いだ鎧、別の土地に勢いを残さない。壁を越えず、根が絡んだ時は放たない', () => {
  for (const mode of ['running','pull','wait','other','root','wall','fence','gate','dodge','passage']) {
    const g = arena(), h = g.hero, {x,y} = h;
    const coat = wear(g,'mail','body',{virtues:['anchored']});
    const f = foe(g,'rat',36,0,dummy);
    run(g,1,{mx:mode==='running'?1:0});
    if (mode==='wall'||mode==='gate'||mode==='fence') across(g,mode==='wall'?SOLID:mode==='gate'?GATED:WALLED,23);
    hurtHero(g,11,'cut',x+90,y,{foe:f,push:mode==='pull'?-232:232});
    if (mode==='running'||mode==='pull') {
      expect(Math.abs(h.vx)).toBeGreaterThan(110);
      expect(g.buffed('anchored')).toBe(false);
    }
    if (mode==='other') {
      const spare = {...coat,id:19};
      g.items.push(spare); g.equip(spare); g.equip(coat);
    }
    if (mode==='wait') run(g,126);
    if (mode==='root') h.statuses.root = 2;
    if (mode==='passage') g.enter('home');
    run(g,9,i=>({mx:1,dodge:mode==='dodge' && !i}));
    expect(f.hp<f.max,mode).toBe(mode==='gate');
    expect(g.takeFx().some(e=>e.art==='shoulder'),mode).toBe(['wall','gate','fence'].includes(mode));
  }
});

function withWax(skill:string) {
  const g=arena();
  g.level=24;
  wear(g,'helm','head',{ virtues:['gravewax'] });
  learn(g,skill);
  kill(g,foe(g,'zombie',30,0,dummy),{type:'cut',dmg:6000},0);
  run(g,19);
  expect(g.bodies.length).toBe(1);
  return g;
}

test('骸の護りは柵越しの骸を崩さない。手が届く骸を選び、護りが強ければ再使用も保留',()=>{
  for (const mat of [SOLID,WALLED,WATERY,GATED]) {
    const g=withWax('smite'), h=g.hero;
    across(g,mat);
    kill(g,foe(g,'zombie',-37,0,dummy),{type:'cut',dmg:6000},0);
    run(g,18);
    run(g,2,{skills:1});
    expect(g.bodies.map(b=>b.x-h.x)).toEqual([mat===GATED?-37:30]);
    expect(h.ward).toBeCloseTo(g.stats.hp*0.17);
    const fx=g.takeFx();
    expect(fx.find(e=>e.art==='wick')?.x).toBe(h.x+(mat===GATED?30:-37));
    expect(fx.some(e=>e.art==='tallow')).toBe(true);
    run(g,210); h.cds.smite=0; h.spirit=g.stats.spirit;
    g.ward(g.stats.hp*0.3,8,'panes');
    run(g,2,{skills:1});
    expect(h.act?.skill).toBe('smite');
    expect(g.bodies.length).toBe(1);
    expect(g.works.glass).toBe(1);
    expect(h.cds['v.gravewax']>0).toBe(false);
  }
});

test('骸を使う技や護りの祈りと競合しない。棺覆いを着ている間は別の技を挟んでも衣に回せる',()=>{
  for (const id of ['raise','corpseburst','aegis','shroud']) {
    const g=withWax(id), h=g.hero;
    if (id==='shroud') {
      wear(g,'robe','body',{unique:'pall'});
      learn(g,'smite',1);
    }
    run(g,2,{skills:1});
    expect(h.act?.skill).toBe(id);
    expect(h.ward).toBe(0);
    expect(g.bodies).toHaveLength(1);
    expect(g.takeFx().some(e=>e.art==='wick')).toBe(false);
    run(g,29);
    if (id==='aegis') {
      expect(h.ward).toBeGreaterThan(g.stats.hp*0.17);
      expect(g.bodies).toHaveLength(1);
    }
    if (id==='shroud') {
      expect(g.toggles.shroud?.hp).toBe(0);
      run(g,2,{skills:2});
      expect(h.act?.skill).toBe('smite');
      expect(h.ward).toBe(0);
      expect(g.bodies).toHaveLength(1);
      run(g,70);
      expect(g.bodies).toHaveLength(0);
      expect(g.toggles.shroud?.hp).toBe(0);
    }
  }
});

test('感染は近くから三体。まだ立っていない者、無敵の者、すでに出血した者には回さない',()=>{
  for (const reverse of [false,true]) {
    const g=arena(), h=g.hero;
    wear(g,'ring','ring1',{virtues:['contagion']});
    const f=foe(g,'zombie',53,0,dummy);
    const qs=[51,46,-30,22,62,-46].map(d=>foe(g,'rat',53,d,dummy));
    const [asleep,protectedFoe,rising,old]=[-15,0,15,31].map(d=>foe(g,'rat',70,d,dummy));
    if (reverse) g.foes.reverse();
    run(g,2);
    asleep.state='sleep'; protectedFoe.immune=1; rising.state='rise'; old.bleedT=0.4; old.bleed=1;
    f.rotT=1.7; f.rot=7;
    hitFoe(g,f,{type:'cut',dmg:4,bleed:3,basic:true},h.x,h.y);
    expect(qs.map(q=>q.rot>0)).toEqual([false,true,true,true,false,false]);
    expect(g.takeFx().filter(e=>e.art==='scourge').map(e=>e.id)).toEqual([qs[3].id,qs[2].id,qs[1].id]);
    expect(qs[2].rotT).toBe(1.7);
    expect(qs[2].bleedT).toBe(4);
    expect(qs[2].rot).toBeCloseTo(4.55);
    expect([asleep,protectedFoe,rising,old].map(q=>q.rot)).toEqual([0,0,0,0]);
    expect(old.bleedT).toBe(0.4);
    hitFoe(g,f,{type:'cut',dmg:6,basic:true},h.x,h.y);
    expect(qs.filter(q=>q.rot>0)).toHaveLength(3);
  }
});

test('感染は石壁で止まり、飛び越せる柵ならうつる。対象なし・間接攻撃・傷の継続では次の機会を失わない',()=>{
  const g=arena(), h=g.hero;
  wear(g,'ring','ring1',{virtues:['contagion']});
  const f=foe(g,'zombie',26,0,dummy), b=foe(g,'rat',82,0,dummy);
  across(g,SOLID,52);
  run(g,1);
  f.rotT=4; f.rot=3;
  const hit={type:'holy' as const,dmg:7,skill:'smite'};
  hitFoe(g,f,hit,h.x,h.y);
  expect(b.rotT).toBe(0);
  across(g,WALLED,52);
  for (const delivery of [{far:true},{quiet:true}]) hitFoe(g,f,{...hit,...delivery},h.x,h.y);
  expect(b.rotT).toBe(0);
  expect(h.cds['v.contagion']>0).toBe(false);
  hitFoe(g,f,hit,h.x,h.y);
  expect(b.rotT).toBe(4);
  expect(h.cds['v.contagion']).toBeGreaterThan(0);
});

test('縫合の三針は深い傷をつけた相手にだけ残る。浅い傷で延びず、別の相手や間接攻撃では取り戻せない',()=>{
  const g=arena(), h=g.hero;
  wear(g,'mail','body',{virtues:['stitch']});
  h.hp=g.stats.hp;
  const a=foe(g,'zombie',31,0,dummy), b=foe(g,'zombie',30,29,dummy);
  const hit={type:'cut' as const,basic:true,dmg:9};
  const hurt=(foe:typeof a,d:number)=>hurtHero(g,d,'cut',foe.x,foe.y,{foe});
  hurt(a,33);
  const first=g.works.clot;
  expect(first).toBeCloseTo(Math.min((g.stats.hp-h.hp)*0.48,g.stats.hp*0.15));
  expect(first).toBeGreaterThan(0);
  run(g,23);
  const time=h.buffs.stitch;
  hurt(b,7);
  expect(h.buffs.stitch).toBe(time);
  expect(g.works.stitch).toBe(a.id);
  const after=h.hp;
  hitFoe(g,b,hit,h.x,h.y);
  hitFoe(g,a,{type:'fire',dmg:8,far:true,skill:'oil',burn:2},h.x,h.y);
  hitFoe(g,a,{...hit,quiet:true},h.x,h.y);
  expect(h.hp).toBe(after);
  hitFoe(g,a,{type:'cut',dmg:8,skill:'lunge'},h.x,h.y);
  hitFoe(g,a,hit,h.x,h.y);
  expect(h.hp-after).toBeCloseTo(first);
  expect(g.takeFx().filter(e=>e.art==='suture')).toHaveLength(1);
  expect(g.buffed('stitch')).toBe(false);
  hurt(b,8);
  hurt(a,48);
  expect(g.works.stitch).toBe(a.id);
  expect(g.works.clot).toBeGreaterThan(first);
  run(g,183);
  const lost=h.hp;
  hitFoe(g,a,hit,h.x,h.y);
  expect(h.hp).toBe(lost);
});

test('縫合は倒れた敵や倒れた後に届く矢を覚えない。とどめを自分で刺せば取り戻せる',()=>{
  for (const last of [true,false]) {
    const g=arena(), h=g.hero;
    wear(g,'mail','body',{virtues:['stitch']});
    const a=foe(g,'zombie',28,0,{...dummy,hp:8}), b=foe(g,'zombie',-64,39,dummy);
    const hit={type:'pierce' as const,basic:true,dmg:19};
    hurtHero(g,14,'cut',a.x,a.y,{foe:a});
    kill(g,b,hit,0);
    hurtHero(g,48,'pierce',b.x,b.y,{foe:b});
    expect(g.works.stitch).toBe(a.id);
    const before=h.hp;
    hitFoe(g,a,{...hit,hazard:!last},h.x,h.y);
    expect(a.state).toBe('dead');
    expect(g.buffed('stitch')).toBe(false);
    expect(h.hp>before).toBe(last);
  }
});

test('同じ相手を殴り続けて縫い返せない。交わる糸を技で結べば次は普通に打ち返せる', () => {
  const g = arena(), h = g.hero;
  wear(g,'mail','body',{virtues:['stitch']});
  h.hp=g.stats.hp;
  const a=foe(g,'zombie',31,0,dummy), b=foe(g,'zombie',30,29,dummy);
  const blow={type:'cut' as const,basic:true,dmg:8};
  const cut={type:'cut' as const,skill:'lunge',dmg:8};
  const hurt=()=>hurtHero(g,19,'cut',a.x,a.y,{foe:a});
  hurt();
  expect(needsNeedle(g)).toBe(false);
  hitFoe(g,a,blow,h.x,h.y);
  hurt();
  expect(needsNeedle(g)).toBe(true);
  const lost=h.hp;
  hitFoe(g,a,blow,h.x,h.y);
  hitFoe(g,a,{...cut,far:true},h.x,h.y);
  hitFoe(g,a,{...cut,hazard:true},h.x,h.y);
  hitFoe(g,a,{...cut,quiet:true},h.x,h.y);
  hitFoe(g,b,cut,h.x,h.y);
  hitFoe(g,a,blow,h.x,h.y);
  expect(h.hp).toBe(lost);
  expect(needsNeedle(g)).toBe(true);
  const n=g.works.clot;
  hitFoe(g,a,cut,h.x,h.y);
  expect(h.hp).toBeCloseTo(lost+n);
  expect(needsNeedle(g)).toBe(false);
  hurt();
  expect(needsNeedle(g)).toBe(false);
  const before=h.hp;
  hitFoe(g,a,blow,h.x,h.y);
  expect(h.hp).toBeGreaterThan(before);
  expect(g.takeFx().filter(e=>e.art==='suture')).toHaveLength(3);
});

test('鎧を替えたり糸がほどけても同じ相手を覚える。別の敵の傷を縫うと通常攻撃でまた返せる', () => {
  const g=arena(), h=g.hero;
  wear(g,'mail','body',{virtues:['stitch']});
  h.hp=g.stats.hp;
  const a=foe(g,'zombie',31,0,dummy), b=foe(g,'zombie',30,29,dummy);
  const hurt=(f:typeof a,n=18)=>hurtHero(g,n,'cut',f.x,f.y,{foe:f});
  const close=(f:typeof a)=>hitFoe(g,f,{type:'cut',basic:true,dmg:9},h.x,h.y);
  hurt(a); close(a);
  hurt(a);
  expect(needsNeedle(g)).toBe(true);
  wear(g,'robe','body');
  expect(needsNeedle(g)).toBe(false);
  wear(g,'robe','body',{virtues:['stitch']});
  hurt(a);
  expect(needsNeedle(g)).toBe(true);
  run(g,184);
  expect(g.buffed('stitch')).toBe(false);
  hurt(a);
  expect(needsNeedle(g)).toBe(true);
  hurt(b,25);
  expect(g.works.stitch).toBe(b.id);
  expect(needsNeedle(g)).toBe(false);
  close(b);
  hurt(a);
  expect(needsNeedle(g)).toBe(false);
  close(a);
  expect(g.takeFx().filter(e=>e.art==='suture')).toHaveLength(3);
});
