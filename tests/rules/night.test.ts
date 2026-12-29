import { expect, test } from 'vitest';
import { loadGame, saveGame } from '../../src/game/save';
import { errandRule } from '../../src/game/night';
import { Errand } from '../../src/game/night/errand';
import { hitFoe, kill, stagger } from '../../src/game/combat';
import { familyOf } from '../../src/game/gear';
import { FOES } from '../../src/game/foes';
import { HUNTS } from '../../src/game/hunts';
import { VIRTUES, compatible, virtuesFor } from '../../src/game/properties';
import { arena, foe, run, wear } from '../helpers/game';

test('夜の依頼を果たすと地図に挙げた細工の片方が必ず入る。最初の死や重なった抽選で二重に渡さない', () => {
  const g = arena();
  for (const q of HUNTS) {
    expect(VIRTUES[q.find[0]]).toBeDefined();
    expect(VIRTUES[q.find[1]]).toBeDefined();
    const saw = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const f = foe(g, q.kind, 48, 0, { rank:2, level:14 });
      f.hunt = q.id;
      f.traits = [...q.traits];
      g.hero.ghost = 999;
      g.drops.length=0;
      kill(g,f,{dmg:1,type:'cut'},0);
      if (f.traits.includes('unquiet')) {
        expect(g.drops.filter(d=>d.item)).toHaveLength(0);
        run(g,103);
        expect(g.foes.find(v=>v!==f && v.hunt===q.id)?.poiseMax).toBe(f.poiseMax);
        const second=g.foes.find(v=>v.hunt===q.id && v.hp>0)!;
        expect(second).toBeDefined();
        kill(g,second,{dmg:1,type:'cut'},0);
      }
      const drops=g.drops.filter(d=>d.item?.rank===2);
      expect(drops,q.id).toHaveLength(1);
      const item=drops[0].item!, pool=virtuesFor(item.kind,undefined,item.kind==='weapon'?familyOf(item):undefined);
      for (const [j,id] of item.virtues.entries()) {
        expect(pool.some(v=>v.id===id)).toBe(true);
        expect(compatible(id,item.virtues.slice(0,j))).toBe(true);
        saw.add(id);
      }
      expect(q.find.some(id=>item.virtues.includes(id)),q.id).toBe(true);
      g.foes.length=0;
    }
    expect(q.find.every(id=>saw.has(id)),q.id).toBe(true);
  }
});

function night(id: string, dx = 142) {
  const g = arena(), task = HUNTS.find(q => q.id === id)!;
  const f = foe(g,task.kind,dx,0,{ rank:2, hp:9999 });
  f.traits = [...task.traits]; f.hunt = id;
  f.tgt = g.hero; f.think = 0;
  g.errands.set(id,new Errand(task,{x:f.x,y:f.y},f,[]));
  const s = g.errands.get(id)!;
  s.rule = errandRule(g,s);
  return {g, f, s, h:g.hero};
}

test('夜番に応じた時だけ足元に影が落ちる。背を向けるか懐へ入ればひるむ', () => {
  for (const style of ['watch','lookAway','inside']) {
    const {g,f,h} = night('nolantern');
    run(g,46);
    expect(g.takeFx().some(e=>e.k==='beckon')).toBe(true);
    if (style==='inside') h.x = f.x - 26;
    run(g,35,{ax:style==='lookAway'?h.x-120:h.x+120});
    expect(f.state==='stagger',style).toBe(style!=='watch');
    expect(g.tells.some(t=>t.foe===f.id && t.omen==='shadow')).toBe(style==='watch');
    run(g,36);
    expect(h.hp<g.stats.hp).toBe(style==='watch');
  }
});

test('空荷は突進でその場に落ち、馬が通り過ぎてから踏んでも紐を引ける', () => {
  for (const stop of [true,false]) {
    const {g,h,s,f} = night('mule');
    h.ghost=9;
    run(g,106);
    const bag = s.props.find(p=>p.kind==='pannier')!;
    expect(bag.tie).toBe(f);
    expect(bag.frame).toBe(2);
    expect(Math.hypot(bag.x-f.x,bag.y-f.y)).toBeGreaterThan(160);
    if(stop) { h.x=bag.x; h.y=bag.y; }
    run(g,2);
    expect(f.state==='stagger').toBe(stop);
    expect(f.cds.shatter>0).toBe(stop);
    expect(!bag.tie).toBe(stop);
  }
});

test('秤皿に残る人数を量り、手下ごと自分に落とす。皿を外れた後まで狙い直さない', () => {
  for (const side of ['even','left','right']) {
    const {g,h,f,s} = night('scales');
    run(g,22);
    const [a,b]=s.props.filter(p=>p.kind==='pan');
    const plate=side==='left'?a:b;
    if (side!=='even') s.escorts.push(foe(g,'skeleton',plate.x-h.x,plate.y-h.y,{still:true}));
    run(g,103);
    if(side==='even') { expect(f.state).toBe('stagger'); expect(g.tells.length).toBe(0); continue; }
    expect(g.tells.some(t=>t.foe===f.id&&t.x===plate.x)).toBe(true);
    h.y+=55;
    run(g,48);
    expect(f.cds.shatter>0).toBe(side==='left');
    expect(h.hp).toBe(g.stats.hp);
    expect(s.escorts[0].cds.shatter).toBeGreaterThan(0);
  }
});

test('空の鎧と自分の間に花冠を挟んだ時だけ剣を下ろす。花冠を残した場所で再び立つ', () => {
  for (const behind of [true,false]) {
    const {g,f,s,h} = night('suitor');
    const crown=s.props[0];
    if (behind) {
      h.x=f.x+(crown.x-f.x)*2.35;
      h.y=f.y+(crown.y-f.y)*2.35;
    }
    run(g,54);
    expect(f.state==='stagger').toBe(behind);
    kill(g,f,{type:'cut',dmg:1000},0);
    run(g,103);
    expect(s.leader).not.toBe(f);
    expect(s.leader.hunt).toBe('suitor');
    expect(Math.hypot(s.leader.x-crown.x,s.leader.y-crown.y)).toBeLessThan(7);
    kill(g,s.leader,{type:'cut',dmg:1000},0);
    expect(g.errands.size).toBe(0);
  }
});

test('秤の傾きが決まってから崩しても、皿と予兆、これから落ちる分銅を全て取り除く', () => {
  const {g,h,s,f}=night('scales');
  h.y+=90;
  run(g,14); h.y-=115;
  run(g,113);
  expect(g.tells.some(t=>t.foe===f.id)).toBe(true);
  stagger(g,f,2);
  expect(s.props).toHaveLength(0);
  expect(g.tells).toHaveLength(0);
  run(g,72);
  expect(h.hp).toBe(g.stats.hp);
});

test('重石は縄の内側を巻き込まず、一周で一度だけ当たる。振り始めに足場を崩すと男の方が倒れる',()=>{
  for(const action of ['stay','close','push']){
    const {g,f,h,s}=night('floater',92);
    run(g,39);
    expect(g.tells.some(t=>t.foe===f.id&&t.shape==='ring')).toBe(true);
    if (action==='close') h.x=f.x-33;
    if (action==='push') f.vy=292;
    run(g,48);
    expect(f.state==='stagger').toBe(action==='push');
    if (action!=='push') expect(s.props.some(p=>p.kind==='sinker'&&p.lift>5)).toBe(true);
    run(g,91);
    const hits=g.takeFx().filter(e=>e.k==='hurt');
    expect(hits,action).toHaveLength(action==='stay'?1:0);
    expect(h.hp<g.stats.hp,action).toBe(action==='stay');
  }
});

test('鐘に足音で返事をすると、その名の死者が一人起きる。足を止めて斬ることはできる',()=>{
  for(const walking of [false,true]){
    const {g,h,f,s}=night('caller');
    run(g,62);
    expect(s.props).toHaveLength(3);
    expect(s.props.filter(p=>p.frame)).toHaveLength(1);
    run(g,45,walking?{my:1}:{attack:true});
    expect(f.state==='stagger').toBe(!walking);
    expect(s.props).toHaveLength(2);
    const y=h.y;
    run(g,46,{mx:1});
    const dead=g.foes.find(q=>q!==f);
    expect(!!dead).toBe(walking);
    if(dead) {
      expect(dead.name).toBe('渡し守ネス');
      expect(dead.noLoot).toBe(true);
      expect(Math.abs(dead.y-y)).toBeLessThan(32);
      expect(h.hp).toBe(g.stats.hp);
    }
  }
});

test('人狼が四つ足で追うのは遠吠えの前の足跡。曲がった所もたどるが、吠えた後に動いた先へは向き直らない',()=>{
  for(const side of [false,true]){
    const {g,h,f,s}=night('doghusband',133);
    run(g,18);
    run(g,29,{my:1});
    run(g,29,{mx:-1});
    run(g,20);
    const trail=s.props.filter(p=>p.kind==='scent');
    expect(trail.length).toBeGreaterThanOrEqual(5);
    expect(trail.every(p=>p.frame===1)).toBe(true);
    const end=trail[trail.length-1];
    run(g,35,side?{my:1}:{});
    let near=Infinity;
    for(let i=0;i<74;i++){
      run(g,1);
      near=Math.min(near,Math.hypot(f.x-trail[2].x,f.y-trail[2].y));
    }
    expect(near).toBeLessThan(11);
    expect(h.hp<g.stats.hp).toBe(!side);
    expect(Math.hypot(end.x-f.x,end.y-f.y)).toBeLessThan(18);
    expect(s.props.every(p=>p.kind!=='scent'||!p.opacity)).toBe(true);
  }
});

test('森の墓地では三枚の札を使い切ると、鐘を打ってもそれ以上の死者は起きない',()=>{
  const {g,h,f,s}=night('caller');
  h.ghost=999; h.moving=true;
  const named=s.rule!;
  for(let i=0;i<3;i++){
    expect(named.when?.(g,f)).toBe(true);
    for(const _ of named.run(g,f)) s.tick(g,1/60);
    expect(g.foes).toHaveLength(i+2);
    expect(s.props).toHaveLength(2-i);
  }
  expect(new Set(g.foes.slice(1).map(q=>q.name)).size).toBe(3);
  expect(named.when?.(g,f)).toBe(false);
  expect(f.traits).not.toContain('calling');
  for(let i=0;i<4;i++) for(const _ of FOES.bell.moves[0].run(g,f)) s.tick(g,1/60);
  expect(g.foes).toHaveLength(4);
});

test('人狼は鼻を伏せた時だけ軽い打撃に踏ん張る。重い一打、遠吠え中の反撃、鎧の破壊では崩れる',()=>{
  for(const mode of ['light','heavy','bark','open']){
    const {g,f,h}=night('doghusband',133);
    run(g,mode==='bark'?102:31);
    expect(f.pose).toBe(mode==='bark'?'howl':'scent');
    if(mode==='open') f.cds.shatter=2;
    hitFoe(g,f,{dmg:1,type:'blunt',poise:f.poiseMax*(mode==='heavy'?2.45:1.1)},h.x,h.y);
    expect(f.state==='stagger',mode).toBe(mode!=='light');
  }
});

test('坑口から逃げる鎧を正面から止めると、こぼした油には火が入らない。火の筋は端が重なっても一度だけ当たる',()=>{
  for(const action of ['bar','follow','detour']){
    const {g,s,h,f}=night('twentieth',121);
    const x=f.x;
    run(g,56);
    expect(f.x).toBeGreaterThan(x);
    const start=s.props.find(p=>p.kind==='slag')!;
    h.x=action==='bar'?f.x+37:start.x+16;
    h.y=f.y+(action==='detour'?53:0);
    run(g,60);
    if(action==='bar'){
      expect(f.state).toBe('stagger');
      expect(s.props.some(p=>p.kind==='slag')).toBe(false);
    } else {
      expect(f.x-x).toBeGreaterThan(132);
      expect(g.tells.filter(t=>t.foe===f.id&&t.omen==='ember').length).toBeGreaterThan(3);
    }
    run(g,74);
    expect(h.hp<g.stats.hp,action).toBe(action==='follow');
    expect(g.takeFx().filter(e=>e.k==='hurt')).toHaveLength(action==='follow'?1:0);
  }
});

test('窯の鎚が鳴ってから直接打ち返した時だけ地鳴りが止まる。火床の余熱や連れの攻撃では止まらない',()=>{
  for(const action of ['early','answer','heat','ally','late']){
    const {g,s,h,f}=night('hammerer');
    const answer=()=>hitFoe(g,f,{type:'cut',dmg:1,hazard:action==='heat',far:action==='ally'},h.x,h.y);
    run(g,28);
    if(action==='early') answer();
    run(g,35);
    expect(g.takeFx().some(e=>e.k==='forgeknock')).toBe(true);
    expect(s.props.some(p=>p.kind==='anvil'&&p.frame>0)).toBe(true);
    if(action!=='early'&&action!=='late')answer();
    run(g,32);
    if(action==='late')answer();
    run(g,16);
    expect(g.takeFx().some(e=>e.k==='undermill'),action).toBe(action!=='answer');
    expect(f.state==='stagger').toBe(action==='answer');
    expect(s.props.length).toBe(action==='answer'?0:1);
    expect(h.hp===g.stats.hp).toBe(action==='answer');
  }
});

test('焼き場では生きた鴉だけが火を運べる。二列の予兆が出た後で担い手を落としても女が崩れる',()=>{
  for(const action of ['first','next','gap']){
    const {g,f,s,h}=night('birdwife',188);
    expect(s.rule?.when?.(g,f)).toBe(false);
    const near=foe(g,'crow',91),far=foe(g,'crow',117);
    for(const q of [near,far]){q.speed=0;q.delays.recover=8;s.escorts.push(q);}
    run(g,79);
    const lines=g.tells.filter(t=>t.foe===f.id);
    expect(lines.length).toBe(2);
    expect(s.props[0].lift).toBeGreaterThan(36);
    if(action==='gap')h.y=(lines[0].y+lines[1].y)/2;
    else kill(g,action==='first'?near:far,{type:'pierce',dmg:999},0);
    run(g,61);
    expect(f.state==='stagger',action).toBe(action==='first');
    expect(h.hp<g.stats.hp).toBe(action==='next');
    expect(g.tells.filter(t=>t.foe===f.id)).toHaveLength(0);
    if(action==='first') expect(s.props).toHaveLength(0);
  }
});

test('崖の鍋は一杯ずつ減る。回避で蹴倒した鍋は、主がもう一度起きても空のまま',()=>{
  for(const tip of [true,false]){
    const {g,h,f,s}=night('potwatcher',115);
    const pot=s.props[0];
    run(g,56);
    expect(f.pose).toBe('lap');
    if(tip){
      h.y=pot.y;h.x=pot.x-43;
      run(g,14,i=>({dodge:i===0,mx:1}));
      expect(f.state).toBe('stagger');
      expect(pot.frame).toBe(4);
    }else{
      run(g,131);
      expect(g.takeFx().some(e=>e.k==='spitbroth')).toBe(true);
    }
    expect(f.draughts).toBe(tip?0:2);
    kill(g,f,{type:'cut',dmg:1000},0);
    run(g,103);
    expect(s.leader).not.toBe(f);
    expect(s.leader.draughts).toBe(tip?0:2);
    expect(s.rule!.when!(g,s.leader)).toBe(!tip);
  }
});

test('門前の列に赤い札が行き渡ると一人増える。途中を切れば最後尾まで倒れ込む。空席からは増えない',()=>{
  for(const action of ['allow','kill','shove','empty']){
    const {g,s,h,f}=night('queue',222);
    h.ghost=10;
    if(action!=='empty')for(let i=0;i<7;i++){
      const q=foe(g,'zombie',84);
      q.speed=0;q.delays.recover=10;
      s.escorts.push(q);
    }
    s.rule=errandRule(g,s);
    if(action==='empty') {
      expect(s.rule!.when!(g,f)).toBe(false);continue;
    }
    const coords=s.escorts.map(q=>q.x);
    expect(coords[0]).toBeCloseTo(f.x-25);
    expect(coords[6]).toBeCloseTo(f.x-157);
    run(g,63);
    expect(s.props.filter(p=>p.kind==='docket'&&p.frame)).toHaveLength(1);
    const q=s.escorts[2];
    if(action==='kill')kill(g,q,{type:'cut',dmg:1000},0);
    if(action==='shove')q.y+=124;
    run(g,48);
    expect(f.state==='stagger',action).toBe(action!=='allow');
    expect(s.escorts[0].state==='stagger').toBe(action!=='allow');
    run(g,121);
    expect(g.takeFx().some(e=>e.k==='pressgate')).toBe(action==='allow');
    expect(s.escorts.filter(q=>q.noLoot)).toHaveLength(action==='allow'?1:0);
    expect(s.props.some(p=>p.kind==='receipt')).toBe(false);
  }
});

test('騎士の門は二つの扉が合った時にだけ当たる。騎士と扉を挟んで立つと復活まで封じ、一度で依頼を果たせる',()=>{
  for(const action of ['stay','outside','side','inside','cancel']){
    const {g,f,h,s}=night('knocker');
    run(g,48);
    expect(g.takeFx().some(e=>e.k==='doorbeat')).toBe(true);
    expect(s.props.filter(p=>p.kind==='door')).toHaveLength(2);
    if(action==='outside') h.x-=61;
    if(action==='side') h.y+=92;
    if(action==='inside') h.x+=61;
    if(action==='cancel') stagger(g,f,2.6);
    run(g,85);
    expect(g.takeFx().some(e=>e.k==='doorbar')).toBe(action!=='cancel');
    expect(h.hp<g.stats.hp,action).toBe(action==='stay');
    expect(!f.traits.includes('unquiet')).toBe(action==='outside');
    if(action==='cancel')expect(s.props).toHaveLength(0);
    if(action==='outside')expect(f.state).toBe('stagger');
    kill(g,f,{dmg:f.max,type:'holy'},0);
    run(g,103);
    const won=!!g.flags['won:hunt/knocker'];
    expect(won).toBe(action==='outside');
    expect(g.foes.some(q=>q.hunt==='knocker'&&q.hp>0)).toBe(!won);
  }
});

test('焼き手は近い死体を順に使う。四つまでで止まり、途中で死体を取り上げると次の一体は残る',()=>{
  for(const take of [true,false]){
    const {g,f,s,h}=night('baker',136);
    const sack=s.props[0];
    const bodies=[30,65,97,126,151].map(off=>{
      const q=foe(g,'zombie',sack.x-off-h.x,sack.y-h.y);
      kill(g,q,{type:'cut',dmg:q.hp},0);
      const b=g.bodies.find(b=>b.id===q.id)!;b.t=1.4;
      return b;
    });
    run(g,8);
    expect(f.pose).toBe('rake');
    h.x=sack.x-52;h.y=sack.y;
    expect(g.tells.filter(q=>q.foe===f.id)).toHaveLength(4);
    run(g,101);
    expect(bodies[0].used).toBe(true);
    expect(bodies[1].used).toBe(false);
    if(take)g.takeCorpse(bodies[1]);
    run(g,72);
    expect(sack.frame).toBe(1);
    expect(bodies[2].used).toBe(!take);
    expect(bodies[3].used).toBe(false);
    expect(f.state==='stagger').toBe(take);
    const fx=g.takeFx();
    expect(fx.filter(e=>e.k==='flourfire')).toHaveLength(take?2:4);
    expect(fx.filter(e=>e.k==='hurt')).toHaveLength(1);
  }
});

test('運河で見せた一撃は一度しか映らない。持ち替えても刃の形、射線、構えは撃った時のまま',()=>{
  for(const [weapon,kind] of [['sword','arc'],['mace','arc'],['spear','line'],['great','arc'],['bow','line'],['rite','line']]){
    const {g,h,s,f}=night('witness',166);
    const original=wear(g,weapon,'weapon',{level:1,virtues:[],make:0});
    run(g,21);
    const eye=s.props.find(p=>p.kind==='eye')!;
    expect(eye.frame).toBe(1);
    run(g,18,{attack:true});
    const mirror=s.props.find(p=>p.reflection)!;
    expect(mirror,weapon).toBeDefined();
    expect(mirror.reflection!.gear.weapon).toBe(original);
    const t=g.tells.filter(t=>t.foe===f.id);
    expect(t,weapon).toHaveLength(1);
    expect(t[0].shape,weapon).toBe(kind);
    expect(t[0].dir).toBeCloseTo(mirror.dir,1);
    wear(g,weapon==='sword'?'bow':'sword');
    // 二発目を反対へ向けて退く。正面に撃つと像の返しより先に追手を押し出してしまう。
    run(g,34,{mx:-1,ax:h.x-250,ay:h.y,attack:true});
    const q=foe(g,'hanged',mirror.x+31-h.x);
    q.speed=0;s.escorts.push(q);
    expect(mirror.reflection!.gear.weapon).toBe(original);
    expect(s.props.filter(p=>p.reflection)).toHaveLength(1);
    run(g,39,{mx:-1});
    expect(h.hp===g.stats.hp,weapon).toBe(true);
    expect(q.state,weapon).toBe('stagger');
    expect(g.takeFx().filter(e=>e.k==='stolen')).toHaveLength(1);
    run(g,36);
    expect(s.props.filter(p=>p.reflection)).toHaveLength(0);
  }
});

test('証人の視線には連れの攻撃や罠を映さない。振った場所に居続けると刃が戻る。崩せば像も消える',()=>{
  for(const action of ['idle','hit','stagger']){
    const {g,s,f,h}=night('witness',139);
    run(g,21);
    const q={x:h.x,y:h.y,shape:'circle' as const,r:36,w:0,dir:0};
    g.landHit(q,{type:'cut',basic:true,dmg:1,far:true});
    g.landHit(q,{type:'cut',basic:true,dmg:1,hazard:true});
    expect(s.props.some(p=>p.reflection)).toBe(false);
    if(action!=='idle')g.landHit(q,{type:'fire',skill:'blast',dmg:10});
    run(g,39);
    if(action==='stagger')stagger(g,f,2);
    run(g,103);
    expect(g.takeFx().some(e=>e.k==='stolen')).toBe(action==='hit');
    expect(h.hp<g.stats.hp).toBe(action==='hit');
    expect(s.props.some(p=>p.reflection)).toBe(false);
  }
});

test('運河の目が開いても傷は通る。映った足元を離れるか鎧を割れば体勢も崩せる',()=>{
  for (const response of ['stay','leave','break','wait']){
    const {g,s,f,h}=night('witness',139);
    run(g,21);
    g.landHit({x:h.x,y:h.y,shape:'circle',r:38,w:0,dir:0},{type:'fire',skill:'blast',dmg:10});
    run(g,12);
    const eye=s.props.find(p=>p.kind==='eye')!;
    expect(eye.frame).toBe(2);
    if(response==='leave')h.y+=72;
    if(response==='break')f.cds.shatter=3;
    if(response==='wait')run(g,52);
    run(g,2);
    expect(eye.frame===2,response).toBe(response==='stay');
    const hp=f.hp;
    hitFoe(g,f,{dmg:1,type:'blunt',poise:f.poiseMax*2},h.x,h.y);
    expect(f.hp).toBeLessThan(hp);
    expect(f.state==='stagger',response).toBe(response!=='stay');
    if(response==='stay') expect(f.poise).toBe(f.poiseMax);
  }
});

test('頼まれ事の名を聞いただけでは手口は分からない。目にした手口は夜を逃しても地図に残る',()=>{
  const {g,h,s,f}=night('queue',360);
  g.flags['hunt:queue']=1;
  g.flags['hunt:witness']=1;
  s.tick(g,1/60);
  expect(g.flags['met:hunt/queue']).toBeUndefined();
  f.x=h.x+202;
  s.tick(g,1/60);
  s.tick(g,1/60);
  expect(g.notes.filter(n=>n.text===s.task.clue)).toHaveLength(1);
  expect(g.flags['met:hunt/queue']).toBe(1);
  g.enter('home');
  const q=loadGame(JSON.parse(JSON.stringify(saveGame(g))))!;
  expect(q.flags['met:hunt/queue']).toBe(1);
  expect(q.flags['met:hunt/witness']).toBeUndefined();
});

test('赤い札を渡せない列と、点火前に骨から離された焼き手は、不発の技だけ短い間でやり直す', () => {
  for (const id of ['queue', 'baker']) {
    const { g, f, s } = night(id, 142);
    if (id === 'queue') {
      const q = foe(g, 'zombie', 32);
      q.delays.recover = 10;
      s.escorts.push(q);
      s.rule = errandRule(g, s);
    }
    const key = s.rule!.id;
    run(g, 1);
    expect(f.state, id).toBe('act');
    expect(f.delays.get(key), id).toBeGreaterThan(4);
    // 選んでから実際に手を伸ばすまでの間に射程の外へ押す。
    if (id === 'queue') s.escorts[0].y += 167;
    else f.y += 264;
    run(g, 1);
    const retry = id === 'queue' ? 2.2 : 1;
    expect(f.delays.get(key), id).toBe(retry);
    expect(f.cds[key], id).toBeUndefined();
    expect(g.tells.some(q => q.foe === f.id), id).toBe(false);
    expect(s.props.some(p => p.kind === 'receipt' || p.kind === 'bonegrit'), id).toBe(false);
  }
});
