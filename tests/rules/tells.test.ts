// 構えている敵を遅らせた時、攻撃より先に足元の予兆だけが消えないこと。
import { expect, test } from 'vitest';
import { arena, foe, run, wear } from '../helpers/game';
import { FOES } from '../../src/game/foes';
import { MARSHHOLD as M } from '../../src/world/land/marshhold';
import { seesFlame } from '../../src/game/holds';
import { stagger, circle } from '../../src/game/combat';

function begin(kind: string, move: string) {
  const g = arena(), f = foe(g, kind, 145, 0, { rank: 3 });
  f.state = 'act'; f.wait = 0; f.phase = 1; f.tgt = g.hero;
  f.script = FOES[kind].moves.find(m => m.id === move)!.run(g, f);
  g.hero.ghost = 5;
  return { g, f };
}

test.each([
  ['turnkey', 'lock'], ['undersong', 'verse'], ['swordchild', 'orbit'], ['root', 'cage'],
  ['pierman', 'courses'], ['pierman', 'river'], ['nameless', 'blank'], ['heartward', 'beat'],
  ['plague', 'tide'], ['wickman', 'eclipse'],
])('%s の %s は攻撃範囲も安全な場所も、構えと同じ速度で進み、中断で消える', (kind, move) => {
  const { g, f } = begin(kind, move);
  f.slow = 5;
  run(g, 9);
  const on = g.tells.slice();
  expect(on.length).toBeGreaterThan(0);
  if (move === 'tide' || move === 'eclipse') expect(on.some(t => t.safe)).toBe(true);
  const t = on[0].t;
  f.stop = 22;
  run(g, 22);
  expect(on[0].t).toBe(t);
  run(g, 23);
  for (const s of on) {
    expect(g.tells).toContain(s);
    expect(s.t).toBeCloseTo(t + 23 * 0.75 / 60, 6);
    expect(s.t).toBeLessThan(s.dur);
  }
  stagger(g, f);
  expect(g.tells).toHaveLength(0);
});

test('すでに落ち始めた剣は子の動きが止まっても落ちる。呼び戻す手を止めれば帰りの刃は消える', () => {
  const { g, f } = begin('swordchild', 'recall');
  run(g, 6);
  const loose = g.tells.slice();
  expect(loose.length).toBe(7);
  const t = loose[0].t;
  f.stop = 18;
  run(g, 18);
  expect(loose[0].t).toBeCloseTo(t + 0.3, 6);
  run(g, 30);
  expect(g.takeFx().filter(e => e.k === 'sword')).toHaveLength(7);
  expect(g.tells).toHaveLength(0);
  run(g, 44);
  expect(g.tells.filter(t => t.shape === 'line')).toHaveLength(7);
  stagger(g, f);
  expect(g.tells).toHaveLength(0);
  run(g, 62);
  expect(g.takeFx().filter(e => e.k === 'swords')).toHaveLength(0);
});

test.each(['beat','last'])('胸の骨の番 %s は、二打のたびに撥の構え、命中、音が揃う', skill => {
  const {g, f} = begin('heartward',skill);
  g.hero.ghost = 60;
  const blows: string[] = [];
  for (let i = 0; i < 900 && f.state === 'act'; i++) {
    run(g,1);
    for (const e of g.takeFx()) {
      if (e.k !== 'downbeat' && e.k !== 'upbeat') continue;
      expect(f.pose).toBe(e.k);
      expect(Math.abs(f.poseT - f.poseHit)).toBeLessThan(1/60 + 1e-6);
      blows.push(e.k);
    }
  }
  expect(blows).toEqual(Array(skill==='beat'?3:4).fill(['downbeat','upbeat']).flat());
});

test('番の初打を見て四分の一秒後に歩き始めても、次の輪が当たるまでに懐へ戻れる', () => {
  const {g, f} = begin('heartward','beat');
  g.hero.ghost = 0;
  g.hero.x = f.x-138;
  const before = g.hero.hp;
  let wait = -1;
  for (let i=0;i<100;i++) {
    run(g,1,{mx:wait>=15?1:0});
    if (wait>=0) wait++;
    for (const e of g.takeFx()) {
      if (e.k==='downbeat') wait=0;
      if (e.k==='upbeat') {
        expect(wait).toBeGreaterThanOrEqual(35);
        expect(f.x-g.hero.x).toBeLessThan(101);
        expect(g.hero.hp).toBe(before);
        return;
      }
    }
  }
  throw Error('二拍目を打たずに終わった');
});

test('剣束の切れ目を辿れば懐に残れる。同じ向きで待つと二振り目に斬られる', () => {
  const strikes = (follow: boolean) => {
    const {g,f} = begin('swordchild','orbit'), h=g.hero;
    h.ghost=0;
    const before=h.hp, gaps:number[]=[];
    for (let i=0;i<360 && f.state==='act';i++){
      run(g,1);
      const q=g.tells.find(t=>t.safe && t.foe===f.id);
      if (q && gaps.at(-1)!==q.dir) {
        gaps.push(q.dir);
        if (follow || gaps.length===1) {
          h.x=f.x+Math.cos(q.dir)*54;
          h.y=f.y+Math.sin(q.dir)*54;
        }
      }
      if (h.hp<before) return gaps.length;
    }
    expect(gaps).toHaveLength(4);
    return 0;
  };
  expect(strikes(false)).toBe(2);
  expect(strikes(true)).toBe(0);
});

test.each([0,1])('扇が回る向きが変わっても、兆しから四分の一秒後に歩き出せば間に合う　形態 %i', phase => {
  const {g,f} = begin('swordchild','orbit'), h=g.hero;
  f.phase=phase;
  h.ghost=0;
  h.x=f.x-45;
  const before=h.hp, stock=h.dodges;
  let swings=0;
  for (let i=0;i<360 && f.state==='act';i++){
    const q=g.tells.find(t => t.safe && t.foe===f.id);
    const dx=q ? f.x+Math.cos(q.dir)*45-h.x : 0, dy=q ? f.y+Math.sin(q.dir)*45-h.y : 0;
    const d=Math.hypot(dx,dy);
    run(g,1,q && q.t>=0.25 && d>2 ? {mx:dx/d,my:dy/d} : {});
    swings += g.takeFx().filter(e=>e.k==='bladefan').length;
  }
  expect(swings).toBe(3+phase);
  expect(h.hp).toBe(before);
  expect(h.dodges).toBe(stock);
});

test('渡し綱の帰りを盾で受けるには向き直る。横へ出ても、回避で抜けてもよい', () => {
  const cross = (plan: 'side' | 'stay' | 'guard' | 'step' | 'roll') => {
    const {g, f} = begin('ferryman','coins'), h = g.hero;
    wear(g,'sword','weapon',{ virtues: [], make:0 });
    h.ghost = 0;
    const lost: number[] = [], tried = new Set<string>();
    let blocks = 0, a = 1;
    for (let n=0;n<350 && f.state==='act';n++) {
      const wake = g.tells.find(t=>t.tow), hp = h.hp;
      if (plan==='guard' && wake?.tow==='back') a = -1;
      const dodge = plan==='roll' && wake?.tow && wake.tow!=='slack' && !tried.has(wake.tow)
        && wake.t>=wake.dur && Math.abs(wake.x-h.x)<55;
      if (dodge) tried.add(wake!.tow!);
      run(g,1,{ ax:h.x + (plan==='side'?0:a*120), ay:h.y+(plan==='side'?120:0), dodge:!!dodge,
        mx:dodge?(wake!.tow==='out'?1:-1):0, my:plan==='step' && n>12 && n<77?1:0 });
      blocks += g.takeFx().filter(e=>e.k==='shield').length;
      if (h.hp<hp) lost.push(hp-h.hp);
    }
    expect(g.tells.filter(t=>t.tow)).toHaveLength(0);
    if (plan==='roll') expect(tried.size).toBe(2);
    return {lost,blocks};
  };
  const side = cross('side'), turn = cross('guard'), fixed = cross('stay');
  expect(side.lost).toHaveLength(2);
  expect(turn.blocks).toBe(2);
  expect(fixed.blocks).toBe(1);
  expect(turn.lost[1]).toBeCloseTo(side.lost[1]*0.75);
  expect(fixed.lost[1]).toBeCloseTo(side.lost[1]);
  expect(cross('step').lost).toHaveLength(0);
  expect(cross('roll').lost).toHaveLength(0);
});

test('舟が止まった時は動き始めた綱も消え、帰りの綱は出ない', () => {
  const { g,f }=begin('ferryman','coins');
  run(g,69);
  const w = g.tells.find(t=>t.tow)!;
  expect(w.t).toBeGreaterThan(w.dur);
  expect(w.tow).toBe('out');
  stagger(g,f,4);
  expect(g.tells).not.toContain(w);
  g.hero.ghost = 0;
  const hp = g.hero.hp;
  run(g,212);
  expect(g.hero.hp).toBe(hp);
  expect(g.takeFx().filter(e=>e.k==='fare')).toHaveLength(1);
  expect(f.cds.board > 0).toBe(false);
});

test('渡し賃を受け取った後のよろめきから立ち直ると、舳先へ密着しても舟が動く', () => {
  const {g,f}=begin('ferryman','coins');
  g.hero.ghost=20;
  g.hero.x=f.x-38;
  f.delays.set('coins', 9);
  for (let i=0;i<290 && !(f.cds.board>0);i++) run(g,1);
  expect(f.cds.board).toBeGreaterThan(0);
  stagger(g,f);
  run(g,171);
  expect(f.delays.get('ferry')).toBeGreaterThan(0);
  expect(f.cds.board).toBeUndefined();
  expect(g.tells.some(t=>t.foe===f.id && t.shape==='line' && !t.tow && t.stay)).toBe(true);
  const x=f.x;
  run(g,72);
  expect(f.x).toBeLessThan(x-105);
});

test('蝋は主人公の足跡を順にたどり、点火前に主を崩すと跡ごと消える', () => {
  const { g, f } = begin('wickman','wax');
  const y = g.hero.y;
  run(g,110,{my:1});
  const trail = g.tells.filter(t=>t.fuel === 'wax');
  expect(trail).toHaveLength(8);
  expect(trail[0].shape).toBe('circle');
  expect(trail.at(-1)!.y).toBeGreaterThan(y+125);
  expect(trail.slice(1).every(t=>t.shape==='line' && Math.sin(t.dir)>0.98)).toBe(true);
  expect(trail.at(-1)!.dur-trail.at(-1)!.t).toBeGreaterThan(trail[0].dur-trail[0].t+0.91);
  stagger(g,f);
  run(g,104);
  expect(g.tells.some(t=>t.fuel==='wax')).toBe(false);
  expect(g.patches.some(t=>t.kind==='fire')).toBe(false);
});

test('動かずに芯を引きつけると火は一か所で済む', () => {
  const { g } = begin('wickman','wax');
  run(g,123);
  expect(g.tells.filter(t=>t.fuel==='wax')).toHaveLength(1);
  const x=g.hero.x;
  run(g,48,{mx:-1});
  expect(g.patches.filter(t=>t.kind==='fire')).toHaveLength(1);
  expect(g.patches.find(t=>t.kind==='fire')?.x).toBeCloseTo(x,1);
});

test.each([
  ['sword',1,0,false,true], ['sword',-1,0,false,false], ['sword',1,-1,false,true],
  ['spear',1,-1,false,false], ['spear',1,0,true,false], ['spear',1,0,false,true],
] as const)('灯を見る向きと衝立で光を避ける（%s、照準%i、移動%i、衝立%s）', (w,aim,mx,wall,hurt) => {
  const {g,f}=begin('lampkeeper','unveil'), h=g.hero;
  wear(g,w);
  h.ghost=0; h.hp=g.stats.hp;
  const hp=h.hp;
  if (wall) g.zone.put('marshhold',M.screen,h.x+78,h.y,0,{r:30,breaks:M.screenDown});
  const look=()=>({ax:h.x+100*aim,ay:h.y,mx});
  run(g,72,look);
  const t=g.tells.find(v=>v.glare)!;
  expect(t.glare).toBe('crown');
  expect(seesFlame(g,t)).toBe(hurt);
  expect(h.hp).toBe(hp);
  run(g,20,look);
  expect(h.hp<hp).toBe(hurt);
  expect(f.state).toBe('act');
});

test('灯守りから目を背けた先に別の灯が開く。構えを崩すとそこからは照らされない', () => {
  const {g,f}=begin('lampkeeper','unveil'), h=g.hero;
  wear(g,'sword');
  g.zone.put('marshhold',M.stand,h.x-138,h.y,0,{r:11,breaks:M.standDown});
  g.zone.put('marshhold',M.stand,h.x+93,h.y+68,0,{r:11,breaks:M.standDown});
  const face={ax:h.x-100,ay:h.y};
  h.ghost=0;h.hp=g.stats.hp;
  run(g,112,face);
  const t=g.tells.find(v=>v.glare==='stand')!;
  expect(t.x).toBeLessThan(h.x);
  expect(seesFlame(g,t)).toBe(true);
  expect(h.hp).toBe(g.stats.hp);
  stagger(g,f);
  run(g,95,face);
  expect(g.tells.some(v=>!!v.glare)).toBe(false);
  expect(h.hp).toBe(g.stats.hp);
});

test('押した灯守りの頭から光る。先に倒した灯台からは目も光も出ない', () => {
  const { g, f } = begin('lampkeeper','unveil'), h = g.hero;
  wear(g,'sword');
  const x = h.x - 138, y = h.y;
  g.zone.put('marshhold',M.stand,x,y,0,{r:11,breaks:M.standDown});
  const face = {ax:h.x-100,ay:h.y};
  h.ghost = 0; h.hp = g.stats.hp;
  run(g,15,face);
  f.y += 59;
  run(g,4,face);
  expect(g.tells.find(v => v.glare)?.y).toBe(f.y);
  run(g,91,face);
  expect(g.tells.some(t => t.glare === 'stand')).toBe(true);
  expect(g.smash(circle(x,y,17))).toBe(1);
  run(g,2,face);
  expect(g.tells.some(t => t.glare)).toBe(false);
  run(g,80,face);
  expect(h.hp).toBe(g.stats.hp);
});

test.each(['通常', '減速', '途中で停止'])('渡し守の渦の十八の曲がり角は、次の角まで舟と筋が揃う（%s）', speed => {
  const {g,f} = begin('ferryman','last');
  g.hero.ghost = 60;
  const tracks = new Set<number>();
  for (let i = 0; i < 660; i++) {
    if (speed === '減速') f.slow = 1;
    if (speed === '途中で停止' && (i === 11 || i === 124 || i === 240)) f.stop = 21;
    run(g, 1);
    if (f.pose !== 'run') {
      if (tracks.size) break;
      continue;
    }
    const ahead = g.tells.find(t => t.foe === f.id && t.shape === 'line' && t.dir === f.heading);
    if (!ahead) throw Error(`${i}歩目で舟の筋が消えた`);
    tracks.add(ahead.id);
    expect(ahead.x).toBeCloseTo(f.x,5);
    expect(ahead.y).toBeCloseTo(f.y,5);
    expect(ahead.w).toBe(24);
    expect(ahead.r).toBeGreaterThan(0);
    expect(ahead.t).toBeGreaterThanOrEqual(ahead.dur - 1/60);
    expect(ahead.t).toBeLessThanOrEqual(ahead.dur + ahead.stay! + 1/60);
  }
  expect(tracks.size).toBe(18);
});

test('渡し守の舟が止められれば、その先の筋も出ない', () => {
  const {g,f} = begin('ferryman','last');
  run(g,92);
  expect(g.tells.length).toBeGreaterThan(1);
  stagger(g,f,3);
  for (let i=0; i<115; i++) {
    run(g, 1);
    expect(g.tells.some(t => t.foe === f.id)).toBe(false);
  }
});

test.each([
  ['pavise', 'crossbow', 'bolt_release'], ['penitent', 'lashes', 'chain'],
  ['bell', 'toll', 'bell'], ['headsman', 'drag', 'chain'], ['lampkeeper', 'beam', 'waxray'],
  ['deadknight', 'thrust', 'foeswing'], ['coal', 'stokefire', 'foeswing'],
])('構えを横に押した分と踏み込みを含めて予告する　%s の %s', (kind, move, fx) => {
  const { g, f } = begin(kind, move);
  run(g, 3);
  const t = g.tells[0], y = t.y, d = t.dir;
  f.y += 56;
  run(g, 6);
  expect(t.y - y).toBeCloseTo(56);
  expect(t.dir).toBe(d);
  g.takeFx();
  run(g, Math.round(t.dur * 60) - 6);
  const impact = g.takeFx().find(e => e.k === fx)!;
  expect(impact.x).toBeCloseTo(t.x);
  expect(impact.y).toBeCloseTo(t.y);
});

test('地中の根は刈り手を押した後も最初の畝を順に突き破る', () => {
  const { g, f } = begin('harrow', 'furrow');
  run(g, 5);
  const marks = g.tells.map(t => [t.x, t.y]);
  expect(marks).toHaveLength(4);
  f.y += 49;
  run(g, 65);
  f.y += 19;
  run(g, 30);
  expect(g.takeFx().filter(e => e.k === 'roots').map(e => [e.x, e.y])).toEqual(marks);
});
