// 泥の上と下にいる者。仲間の印ではなく、何を餌と見なして寄ってくるかで動く。
import { inShape, kill, stagger } from '../combat';
import type { Game } from '../game';
import { wound } from '../paths/wayside';
import { along, angle, dist, furniture, type Action, type Company, type Point } from './company';

function wader(g:Game,c:Company): Action {
  c.retinue.forEach((q,i)=>c.place(g,q,i<3?49:-58,i<3?(i-1)*32:0));
  return {
    clue:'沼蛭を足元まで寄せ、長いくちばしが落ちる前に離れる。',
    impact(g,f,s) {
      if (f!==c.leader || f.pose!=='attack' || s.shape!=='circle') return;
      const leech=c.retinue.find(q=>q.hp>0 && q.kind==='leech' && !q.hidden && inShape(s,q.x,q.y,q.r));
      if (!leech || !g.zone.sees(f.x,f.y,leech.x,leech.y)) return;
      // 一度についばむのは一匹。足に食らいついた相手でも逃げ遅れれば一緒に刺される。
      kill(g,leech,{dmg:leech.hp,type:'pierce',hazard:true},angle(f,leech));
      const body=g.bodies.find(b=>b.id===leech.id);
      if (body) g.takeCorpse(body);
      g.fx({k:'gnaw',x:leech.x,y:leech.y});
      stagger(g,f,1.18);
    },
  };
}

function mud(g:Game,c:Company): Action {
  c.place(g,c.retinue[0],22,68);
  return {
    clue:'吐き溜まりの下を墓蟲が動く。穴を開けさせると泥が引く。',
    impact(g,f,s) {
      if (f.kind!=='worm' || s.shape!=='circle' || f.pose!=='attack') return;
      const pools=g.patches.filter(p=>p.team==='foe' && p.kind==='rot' && dist(p,f)<p.r+f.r && p.life>p.t);
      if (!pools.length) return;
      // 空いた穴へ胆汁を流す。装備で残した穢れや、他の離れた水溜まりには触れない。
      g.patches=g.patches.filter(p=>!pools.includes(p));
      for (const p of pools) g.fx({k:'splash',x:p.x,y:p.y,r:p.r});
      g.fx({k:'splash',x:f.x,y:f.y,r:s.r+7});
      stagger(g,f,2.25);
      for (const q of c.group) if (q!==f && q.hp>0 && inShape(s,q.x,q.y,q.r))
        wound(g,q,s,52,'pierce',265,45);
    },
  };
}

// 頭を向けている間は、犬の中に混じる人狼だけがこちらを見返す。背を見せると飛びかかる。
function stalk(g:Game,c:Company): Action {
  const f=c.leader;
  f.waiting=true;
  for (const [i,dog] of c.retinue.entries()) c.place(g,dog,62,(i-1)*57);
  let lost=0;
  return {
    clue:'犬の群れに一頭、後ろ足で立つものがいる。目を離すと跳ぶ。',
    tick(g,dt) {
      if (!f.waiting || f.hp<=0 || g.hero.dead>0) return;
      const h=g.hero,d=dist(h,f);
      if (d>310 || !g.zone.sees(f.x,f.y,h.x,h.y)) { lost=0; return; }
      f.heading=angle(f,h);
      if (d<54 || !c.retinue.some(q=>q.hp>0)) { c.signal(g,f); return; }
      if (d>228 || Math.cos(h.aim-angle(h,f))>0.64) { lost=0; return; }
      if (lost<0.2 && lost+dt>=0.2) g.fx({k:'hound',x:f.x,y:f.y});
      lost+=dt;
      if (lost>=0.76) { c.signal(g,f); f.think=0; }
    },
  };
}

// 木杭の間の小さな鈴。切るのは縁のひも。鈴そのものを撃てば鳴る。
// 身を伏せて抜ける、両脇から回る、音を立てて寄せる、いずれも選べる。
function trapSite(g:Game, c:Company) {
  const z=g.zone;
  const clear = (a:Point,b:Point) => {
    const n=Math.ceil(dist(a,b)/4), d=angle(a,b), span=dist(a,b);
    for(let i=0;i<=n;i++) {
      const p=along(a,d,span*i/n);
      if(!z.fits(p.x,p.y,8) || c.group.some(f=>dist(f,p)<=17)) return false;
    }
    return true;
  };
  // 壺や墓標は歩ける小物でも、見下ろすと手前から鈴を隠す。袋と鈴には、回り込んで見た時の余白も取る。
  const props=furniture(z,c.leader);
  const margin=(p:Point) => {
    let clearance=32;
    for (const q of props) clearance=Math.min(clearance,dist(p,q));
    return clearance;
  };
  const start=along(c.leader,c.dir,31);
  let best=-Infinity, site={dir:c.dir, at:along(c.leader,c.dir,72),reach:10,pack:z.near(start.x,start.y,6,25)};
  // 横切る位置と結び目を探す。片側は、立ったまま脇を通って袋を取れる余白を優先する。
  for(const turn of [0,0.25,-0.25,0.54,-0.54,0.94,-0.94,1.42,-1.42,2,-2,2.62,-2.62,Math.PI,
    0.12,-0.12,0.4,-0.4,0.72,-0.72,1.18,-1.18,1.68,-1.68,2.34,-2.34]) {
    const d=c.dir+turn, pack=along(c.leader,d,31);
    if(!z.fits(pack.x,pack.y,7) || !z.sees(c.leader.x,c.leader.y,pack.x,pack.y))continue;
    const packRoom=margin(pack);
    for(const step of [76,64,92,108,59,122,84]) {
      const at=along(c.leader,d,step), far=along(at,d,21);
      if(!clear(pack,far))continue;
      for(const sign of [0,1,-1,0.5,-0.5,1.5,-1.5]) {
        const p=along(at,d,0,sign*14), from=along(p,d,21);
        if(sign && (!clear(from,far) || !clear(from,pack)))continue;
        const free=margin(p);
        let width=0;
        for(let m=4;m<=60;m+=4) {
          const a=along(p,d,0,m), b=along(p,d,0,-m);
          if(!z.fits(a.x,a.y,3)||!z.fits(b.x,b.y,3))break;
          width=m;
        }
        if(width<12)continue;
        for(let reach=width;reach>=Math.min(width,30);reach-=4) {
          const room=[1,-1].some(s=>[19,12].some(clearance=>{
            const a=along(p,d,clearance,(reach+13)*s),b=along(a,d,-clearance*2);
            return clear(from,a)&&clear(a,b)&&clear(b,pack);
          }));
          const score=(room ? 480 : 0) + (reach>=32 ? 165 : 0) + Math.min(44,reach)
            - Math.abs(step-76)*0.18 - Math.abs(turn)*13 - Math.abs(sign)*4
            + free + packRoom*1.25 + Math.min(free,packRoom)*3.1;
          if(score>best) { best=score;site={dir:d,at:p,reach,pack}; }
          if(room && reach>=42 && Math.min(free,packRoom)>=29 && score>=728)return site;
          if(room) break;
        }
      }
    }
  }
  return site;
}

function noose(g:Game,c:Company): Action {
  c.retinue.forEach((q,i)=>c.place(g,q,-24,[55,-55,0][i]));
  const {pack,dir,at,reach} = trapSite(g,c);
  const a=along(at,dir,0,reach), b=along(at,dir,0,-reach);
  c.cords.push({a,b,z:10});
  c.marks.push({ ...pack, dir, kind:'satchel', v:0 });
  c.marks.push({ ...a, dir, kind:'peg', v:0 },{ ...b, dir, kind:'peg', v:1 },
    { ...at, dir, kind:'clapper', v:0 });
  for (const q of c.group) q.waiting=true;
  let watching=true, taut=true;
  function slack() { taut=false; c.cords.length=0; c.marks.length=1; }
  function alarm(g:Game) {
    if(!watching)return;
    watching=false;
    if(taut){g.fx({k:'tripbell',...at}); slack();}
    for(const q of c.group) c.signal(g,q);
  }
  return {
    clue:'一筋の縄と小さな鈴。鳴らさずに通れば、革袋まで手が届く。',
    fall(g) { alarm(g); },
    blow(g,s,h) {
      if(!taut || h.hazard || h.far || h.quiet || h.dmg<=0) return;
      if (inShape(s,at.x,at.y,7)) {alarm(g);return;}
      for (const p of [a,b]) if(inShape(s,p.x,p.y,8)) {
        g.fx({k:'snap',...p}); slack(); return;
      }
    },
    tick(g) {
      if(!watching || g.hero.dead>0) return;
      const h=g.hero, x=h.x-at.x,y=h.y-at.y;
      if(c.group.some(q=>q.state!=='sleep') || c.group.some(q=>dist(h,q)<14)) {alarm(g);return;}
      if (taut && h.act?.kind!=='dodge' && h.z<=10 && Math.abs(x*Math.cos(dir)+y*Math.sin(dir))<=7 &&
        Math.abs(y*Math.cos(dir)-x*Math.sin(dir))<reach+4) { alarm(g);return; }
      if(dist(h,pack)>17 || !g.zone.sees(h.x,h.y,pack.x,pack.y))return;
      // 袋を取った一歩で見つかるのを避け、引き返す間を置く。こちらが攻撃すれば気付かれる。
      g.after(3.2,()=>{ for(const q of c.group) { delete q.waiting; q.think=0; } });
      g.fx({k:'chest',...pack,n:2});
      c.secure(g,pack);
    },
  };
}

export function marshParty(g:Game,c:Company): Action | undefined {
  switch(c.leader.kind) {
    case 'stilt':return wader(g,c);
    case 'hanged':return noose(g,c);
    case 'bloated':return mud(g,c);
    case 'werewolf':return stalk(g,c);
  }
}
