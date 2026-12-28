import { expect, test } from 'vitest';
import { fieldErrand } from '../../src/game/night/field';
import { Errand } from '../../src/game/night/errand';
import { kill, stagger } from '../../src/game/combat';
import { familyOf } from '../../src/game/gear';
import { HUNTS } from '../../src/game/hunts';
import { VIRTUES, compatible, virtuesFor } from '../../src/game/properties';
import { arena, foe, run } from '../helpers/game';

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
  s.rule = fieldErrand(g,s);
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
