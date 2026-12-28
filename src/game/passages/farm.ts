import { inShape, stagger } from '../combat';
import type { Game } from '../game';
import type { Foe } from '../types';
import { along, angle, dist, type Action, type Company } from './company';

// 弩の一発を合図に放たれる使役犬。合図より先に弩兵の姿勢を崩せば、鎖ごと林に逃げる。
function levy(g:Game, c:Company): Action {
  const [foot,left,right]=c.retinue;
  c.place(g,foot,52,0);
  c.place(g,left,10,-43); c.place(g,right,10,43);
  left.waiting=right.waiting=true;
  // 弩を張ったまま犬を引いては来ない。近接でも最初の合図に間に合う。
  c.leader.cds.unstrung=-1;
  let ready = true;
  const dogs = (g:Game, flee:boolean) => {
    if (!ready) return;
    ready=false;
    for (const f of c.retinue) if (f.waiting) {
      if (flee && f.state==='sleep') {
        g.fx({k:'snap',x:f.x,y:f.y});
        c.dismiss(g,f);
      } else c.signal(g,f);
    }
  };
  return {
    clue:'犬は初弾が合図。弦を巻く間に射るか、撃つ前に弩兵を崩すと逃げる。',
    shot(g,f,s) {
      if (!ready || f!==c.leader || s.hit.far || (!s.hit.basic && !s.hit.skill) || f.state!=='act' || f.pose!=='kneel') return;
      // 弦を巻く間は板を脇に置き、両手が塞がっている。
      stagger(g,f,0.87);
      dogs(g,true);
    },
    loose(g,f) { if (f===c.leader) dogs(g,false); },
    fall(g,f) { if (f.kind==='dog' || f===c.leader) dogs(g,f===c.leader); },
    tick(g) {
      if (!ready) return;
      if (left.state!=='sleep' || right.state!=='sleep') dogs(g,false);
      else if (c.leader.state==='stagger') dogs(g,true);
    },
  };
}

// 落穂拾いに担ぎ出された袋。鎌を引かせると中身がこぼれ、鼠は追うのをやめて集まる。
function gleanings(g:Game, c:Company): Action {
  const point = along(c.leader,c.dir,42), p = g.zone.near(point.x,point.y,7,38);
  c.marks.push({ ...p, dir:c.dir, kind:'grain', v:0 });
  c.retinue.forEach((f,i) => c.place(g,f,-19-i%2*14, (i-2)*24));
  return {
    clue:'鎌が届きそうな所に麦袋。縫い目から金具が出ている。',
    impact(g,f,s) {
      if (f!==c.leader || f.pose!=='grab' || !inShape(s,p.x,p.y,13) || !g.zone.sees(f.x,f.y,p.x,p.y)) return;
      g.fx({k:'snap',x:p.x,y:p.y});
      c.secure(g,p);
      for (const rat of c.retinue) if (rat.hp>0 && dist(rat,p)<170) {
        g.stopScript(rat);
        rat.state='sleep'; rat.think=5; rat.cds.fed=6;
        rat.post={ ...p, heading:angle(rat,p) };
        rat.waiting=true;
        g.after(5,()=>{ delete rat.post; delete rat.waiting; rat.think=0; });
      }
    },
  };
}

// 破れた轍。斜めにかするだけでは外れず、実際に車輪がぶつかった所で荷を落とす。
function axle(g:Game, c:Company): Action {
  c.place(g,c.retinue[2],-43,8);
  return {
    clue:'車軸が一本しか残っていない。壁にぶつければ荷が落ちる。',
    crash(g,f) {
      if (f!==c.leader) return;
      const p=along(f,f.heading,-19);
      g.fx({k:'wallhit',x:f.x,y:f.y});
      g.fx({k:'snap',x:p.x,y:p.y});
      stagger(g,f,1.85);
      c.secure(g,p);
    },
  };
}

// 立会人には攻撃を当てず、剣の届く所で屍騎士と戦う。乱戦を選んでも品を失うことはない。
function singleCombat(g:Game,c:Company): Action {
  const crew=c.retinue;
  for (const [i,f] of crew.entries()) {
    f.waiting=true;
    c.place(g,f,-78, (i-1)*78);
    f.heading = angle(f,c.leader);
  }
  let observing=true;
  const intervene = (g:Game) => {
    if (!observing) return;
    observing=false;
    for (const f of c.retinue) c.signal(g,f);
    g.fx({k:'horn',x:c.sight.x,y:c.sight.y});
  };
  const watching = () => c.retinue.every(f=>f.state==='sleep' && f.waiting);
  return {
    clue:'屍騎士が一人で進み出る。脇の三人に手を出さず、近くで相手をする。',
    tick(g) {
      if (!observing) return;
      const f=c.leader;
      if (!watching() || f.hp<f.max && f.hp>0 && dist(g.hero,f)>197) { intervene(g); return; }
      for (const q of crew) q.heading=angle(q,f);
    },
    fall(g,f:Foe) {
      if (!observing) return;
      if (f!==c.leader || !watching() || dist(g.hero,f)>197) { intervene(g); return; }
      observing=false;
      for (const q of crew) c.dismiss(g,q);
      g.note('黒い旗が伏せられた。','place');
    },
  };
}

export function farmParty(g:Game, c:Company): Action | undefined {
  switch(c.leader.kind) {
    case 'pavise': return levy(g,c);
    case 'gleaner': return gleanings(g,c);
    case 'cart': return axle(g,c);
    case 'deadknight': return singleCombat(g,c);
  }
}
