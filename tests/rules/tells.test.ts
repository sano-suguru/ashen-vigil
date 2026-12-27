// 構えている敵を遅らせた時、攻撃より先に足元の予兆だけが消えないこと。
import { expect, test } from 'vitest';
import { arena, foe, run } from '../helpers/game';
import { FOES } from '../../src/game/foes';
import { stagger } from '../../src/game/combat';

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
