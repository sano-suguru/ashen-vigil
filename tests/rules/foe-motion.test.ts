import { expect, test } from 'vitest';
import { FOES } from '../../src/game/foes';
import { BOSS_ART, type BossPose } from '../../src/art/stack/boss';
import { crownHeight } from '../../src/render/badges';
import { shadeFigure } from '../../src/art/stack/kit';
import { UNDEAD, undeadFrames } from '../../src/art/figures';
import { arena, foe, run } from '../helpers/game';

function wind(kind: string, id: string, range: number) {
  const g = arena(), f = foe(g, kind, range);
  f.tgt = g.hero;
  f.state = 'act';
  f.script = FOES[kind].moves.find(m => m.id === id)!.run(g, f);
  f.wait = 0;
  run(g, 1);
  return { g, f };
}

test('大振り・走り出し・着地の区別が実際の技から姿絵まで届く', () => {
  const g = arena();
  const check = (kind: Parameters<typeof undeadFrames>[0] | 'rammer', id: string, ...poses: string[]) => {
    const move = FOES[kind].moves.find(m => m.id === id)!;
    g.foes = []; g.tells = []; g.hero.ghost = 10;
    const f = foe(g, kind, (move.min + move.max) / 2);
    f.tgt = g.hero; f.state = 'act';
    const script = move.run(g, f), seen = new Set<string>();
    for (let i = 0; i < 300 && !script.next().done; i++) seen.add(f.pose);
    expect([...seen], kind + '/' + id).toEqual(poses);
    for (const pose of poses) {
      const frames = kind === 'rammer' ? BOSS_ART[kind].n[pose as BossPose] ?? 0 : undeadFrames(kind, pose);
      expect(frames, kind + '/' + pose).toBeGreaterThan(pose === 'guard' ? 0 : 1);
    }
  };
  check('wraith', 'pass', 'pass', 'guard');
  check('bloated', 'spew', 'spew');
  check('tree', 'roots', 'roots');
  check('armor', 'spin', 'spin', 'reap');
  check('horse', 'stomp', 'rear');
  check('werewolf', 'rend', 'attack', 'return', 'bite');
  check('werewolf', 'pounce', 'crouch', 'pounce');
  check('werewolf', 'howl', 'howl');
  for (const k of ['cart', 'rammer', 'horse', 'beetle'] as const) {
    check(k, k === 'cart' ? 'ram' : k === 'beetle' ? 'roll' : 'charge', 'brace', 'run', 'brake');
  }
});

test('死霊を横から押しても、当たるのは手を開いた二箇所', () => {
  for (const gap of [84.6, 117.5, 150.4]) {
    const { g, f } = wind('wraith', 'pass', gap);
    const [a, b] = g.tells;
    expect(a).toMatchObject({ shape: 'circle', r: 24 });
    expect(b).toMatchObject({ shape: 'circle', r: 24 });
    expect(a.x - b.x).toBeCloseTo(65.8);
    const hp = g.hero.hp, times: number[] = [];
    f.y += 68; f.slow = 3;
    for (let i = 0; i < 80; i++) {
      run(g, 1);
      for (const p of [a, b]) if (Math.abs(f.x - p.x) < 0.1 && !times.includes(p.id)) {
        expect(f.y).toBeCloseTo(p.y);
        expect(Math.abs(p.t - p.dur)).toBeLessThan(0.035);
        times.push(p.id);
      }
    }
    expect(times).toEqual([a.id, b.id]);
    expect(g.hero.hp < hp).toBe(gap !== 117.5);
  }
});

test('膨れ屍を止めると、口を離れた胆汁だけが予告地点に落ちる', () => {
  for (const released of [false, true]) {
    const { g, f } = wind('bloated', 'spew', 106);
    const mark = g.tells[0], hp = g.hero.hp;
    run(g, released ? 45 : 33);
    g.stopScript(f); f.state = 'stagger'; f.stateT = 2;
    expect(g.tells.includes(mark)).toBe(released);
    expect(g.lobs.length).toBe(+released);
    run(g, 22);
    expect(g.hero.hp < hp).toBe(released);
    expect(g.patches.some(p => p.x === mark.x && p.y === mark.y)).toBe(released);
    expect(g.tells).not.toContain(mark);
  }
});

test('人狼は予告した時刻と場所で着地する。空中で押されても別の所を打たない', () => {
  for (const blocked of [false, true]) {
    const { g, f } = wind('werewolf', 'pounce', 132);
    const hp = g.hero.hp, mark = g.tells[0];
    run(g, 37);
    expect(f.z).toBeGreaterThan(30);
    expect(g.hero.hp).toBe(hp);
    f.y += 72;
    if (blocked) g.zone.nav[g.zone.cellOf(mark.x, mark.y)] = 1;
    run(g, 13);
    expect(f.z).toBe(0);
    expect(Math.abs(mark.t - mark.dur)).toBeLessThan(0.06);
    expect(g.hero.hp < hp).toBe(!blocked);
    if (!blocked) {
      expect(f.x).toBeCloseTo(mark.x, 0);
      expect(f.y).toBeCloseTo(mark.y, 0);
    }
  }
});

test('手を振る死霊、旗、鎧の刃、坑夫のつるはしが、体力の棒を横切らない',()=>{
  const g=arena();
  for(const [kind,pose,frame] of [
    ['wraith','beckon',3],['banner','walk',2],['armor','attack',1],['miner','attack',1],['tree','walk',0],['dog','walk',2],['dog','attack',1],
    ['hammerer','forge',3],['bell','walk',1],
  ] as const){
    const f=foe(g,kind==='miner'?'armor':kind==='hammerer'?'deadknight':kind,91,2,{rank:2});
    if(kind==='miner') f.hunt='twentieth';
    if(kind==='hammerer') f.hunt='hammerer';
    f.state=pose==='walk'?'chase':'act';f.pose=pose;
    const m=UNDEAD[kind].model(pose,frame);
    let high=0;
    for(let j=0;j<16;j++){
      const p=shadeFigure(m,j*Math.PI/8);
      for(let y=0;y<p.height;y++)for(let x=Math.max(0,Math.floor(p.ax)-10);x<Math.min(p.width,p.ax+10);x++){
        if(p.pixels[x+p.width*y]) high=Math.max(high,p.ay-y);
      }
    }
    expect(crownHeight(f)-high*f.scale,kind).toBeGreaterThan(3.5);
  }
});
