import { expect, test } from 'vitest';
import { GATED, SHUT, SOLID, WALLED, WATERY } from '../../src/world/zone';
import { blow, FOES, woundHeight } from '../../src/game/foes';
import { circle, inShape, stagger, strikeTargets } from '../../src/game/combat';
import { GRIPS, gripFrame, type Swing } from '../../src/core/censer';
import { censerAt, weightAt } from '../../src/render/censer';
import { BOSS_ART, bossModel, type BossPose } from '../../src/art/stack/boss';
import { giantPose, joint } from '../../src/game/giants';
import { SQ } from '../../src/render/voxel';
import { crownHeight } from '../../src/render/badges';
import { FLAIL_TIME, strikeFrame } from '../../src/render/look';
import { STRIKES } from '../../src/render/strikes';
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

test('飛び込む人狼は柵と門を越す。岩や閉じた扉、跳躍中に立った石壁ならその手前へ着地する', () => {
  for (const tile of [SOLID, SHUT, WATERY, WALLED, GATED, 'stone'] as const) {
    const { g, f } = wind('werewolf', 'pounce', 196);
    const h = g.hero, hp = h.hp, x = h.x + 35;
    run(g, 32);
    if (tile === 'stone') g.relics.walls.push({ kind: 'stone', x, y: h.y, dir: 0, half: 58, time: 0, life: 3 });
    else g.zone.nav[g.zone.cellOf(x, h.y)] = tile;
    run(g, 22);
    const jumped = tile === WALLED || tile === GATED;
    expect(f.z).toBe(0);
    expect(f.x < x).toBe(jumped);
    expect(h.hp < hp).toBe(jumped);
    expect(g.takeFx().some(e => e.k === 'thud')).toBe(jumped);
    expect(g.tells).toHaveLength(0);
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
    ['hammerer','forge',3],['bell','walk',1],['bell','attack',4],['banner','guard',4],['beetle','attack',2],['worm','attack',1],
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

test('行き止まりに押し込んだ死霊と鴉が壁から出て、見える場所まで飛んでから攻め直す',()=>{
  for (const kind of ['wraith','crow']) {
    const g=arena(), z=g.zone, h=g.hero;
    for(let i=-28;i<=28;i++)for(let j=-28;j<=28;j++)
      if(Math.abs(i)>=2 || j>=2) z.nav[z.cellOf(h.x+i*8,h.y+j*8)]=SOLID;
    const f=foe(g,kind,24,-6);
    f.tgt=h; f.moveDir=0;
    h.ghost=30;
    let attacks=0;
    for(let t=0;t<210;t++){
      const before=f.state;
      run(g,1);
      if (before!=='act' && f.state==='act') {
        expect(z.blocksShot(f.x,f.y)).toBe(false);
        expect(z.sees(f.x,f.y,h.x,h.y)).toBe(true);
        attacks++;
      }
    }
    expect(attacks,kind).toBeGreaterThan(0);
  }
});

test('水上や壁を抜ける技も、閉ざされた門を越えない。予兆を出した後に道が塞がることもある',()=>{
  for(const [kind,id] of [['wraith','pass'],['crow','dive']]) {
    const {g,f}=wind(kind,id,147),h=g.hero,z=g.zone;
    const k=z.cellOf(h.x+44,h.y);
    const when=FOES[kind].moves.find(m=>m.id===id)!.when;
    // 仕掛けが切り替わる直前の予兆を追う。門に沿って回り込んだ後の二撃目は待たせる。
    expect(g.tells.some(t=>t.foe===f.id)).toBe(true);
    f.delays.set(id, 5); f.delays.set('wail', 5);
    z.nav[k]=SOLID;
    expect(z.flies(f.x,f.y,h.x,h.y)).toBe(true);
    expect(when?.(g,f)??true).toBe(true);
    z.nav[k]=SHUT;
    expect(z.flies(f.x,f.y,h.x,h.y)).toBe(false);
    if(when)expect(when(g,f)).toBe(false);
    const hp=h.hp;
    for(let i=0;i<66;i++){
      run(g,1);
      expect(f.x-h.x).toBeGreaterThanOrEqual(48);
    }
    expect(h.hp).toBe(hp);
    expect(g.tells.some(t=>t.foe===f.id)).toBe(false);
  }
});

test('囚人を押しても香炉の錘は予告した線に残り、二振りをつなぐ瞬間に飛ばない', () => {
  for (const move of ['vigil', 'swinging']) {
    const { g, f } = wind('shrinebearer', move, move === 'vigil' ? 51 : 96);
    const trace = (pose: Swing, start: number, end: number) => {
      const lane = g.tells.find(t => t.foe === f.id && t.omen === (pose === 'heave' ? 'chain' : 'ember'))!;
      expect(f.pose).toBe(pose);
      const track = (t: number, cam: number) => censerAt(pose, t, f.x, f.y, f.heading, cam, f.censer);
      const [sx, sy] = track(start, 0).end;
      expect(sx).toBeCloseTo(lane.x);
      expect(sy).toBeCloseTo(lane.y);
      for (let i = 0; i <= 16; i++) {
        const t = start + (end - start) * i / 16;
        const { end: [x, y, z], left, right } = track(t, i * Math.PI / 8);
        expect(inShape(lane, x, y, 0.001)).toBe(true);
        expect(z).toBeGreaterThanOrEqual(10);
        expect(left.concat(right).every(Number.isFinite)).toBe(true);
        expect(left).not.toEqual(right);
      }
      const count = BOSS_ART.shrinebearer.n[pose];
      expect(GRIPS[pose].length).toBe(count);
      GRIPS[pose].forEach(([t], i) => expect(gripFrame(pose, t)).toBe(i));
    };
    f.x += 39; f.y += 31;
    if (move === 'vigil') trace('kneel', -0.1, 0.11);
    else {
      trace('heave', -0.11, 0.11);
      run(g, 66);
      trace('trail', -0.13, 0.13);
      expect(weightAt('heave', 0)).toEqual(weightAt('trail', -0.72));
    }
  }
});

test('石落としの投石は爪を離れる前だけ阻止できる。飛んだ後は鳥を止めても落ちる', () => {
  for (const released of [false, true]) for (const slow of [false, true]) {
    const { g, f } = wind('kite', 'scree', 106);
    f.z = 24;
    if (slow) f.slow = 2;
    const mark = g.tells[0], hp = g.hero.hp;
    run(g, released ? (slow ? 41 : 31) : 24);
    const n = BOSS_ART.kite.n.heave!;
    expect(strikeFrame(f, n) >= 3).toBe(released);
    g.stopScript(f); f.state = 'stagger'; f.stateT = 2;
    expect(g.tells.includes(mark)).toBe(released);
    expect(g.lobs).toHaveLength(+released);
    if (released) {
      const l = g.lobs[0];
      expect(l.x0).toBeCloseTo(f.x - 6);
      expect(l.z0).toBeCloseTo(29);
      expect(l.x1).toBe(mark.x);
      expect(l.y1).toBe(mark.y);
      expect(l.dur - l.t).toBeCloseTo(mark.dur - mark.t);
    }
    f.y += 80;
    run(g, 21);
    expect(g.hero.hp).toBe(hp);
    run(g, 11);
    expect(g.hero.hp < hp).toBe(released);
    expect(g.takeFx().filter(e => e.k === 'rock')).toHaveLength(+released);
    expect(g.lobs).toHaveLength(0);
    expect(g.tells).not.toContain(mark);
  }
});

test('葬列のオルガンは鳴る列と同じ側から順に管を持ち上げる', () => {
  const orders = new Set<string>();
  for (const extra of [false, true]) {
    const g = arena();
    if (extra) g.nextId();
    const f = foe(g, 'organ', 128);
    f.tgt = g.hero; f.state = 'act'; f.wait = 0;
    f.script = FOES.organ.moves[0].run(g, f);
    run(g, 1);
    const opening = g.tells.map(t => Math.sign(t.y - f.y));
    orders.add(opening.join());
    for (const [i, side] of opening.entries()) {
      f.poseT = f.poseHit + i * 0.4 - 0.16;
      const draw = strikeFrame(f, BOSS_ART.organ.n.call!);
      expect(draw).toBe(4 + 2 * side);
      f.poseT += 0.16;
      expect(strikeFrame(f, BOSS_ART.organ.n.call!)).toBe(draw + 1);
    }
  }
  expect(orders).toEqual(new Set(['-1,0,1', '1,0,-1']));
});

test.each(['平常', '鈍足', '俊敏', '鼓舞'])('苦行僧が打つ瞬間と腕・鎖・錘が一緒に進む　%s', pace => {
  const { g, f } = wind('penitent', 'lashes', 49);
  if (pace === '鈍足') f.slow = 4;
  if (pace === '俊敏') f.traits.push('swift');
  if (pace === '鼓舞') f.k = 3;
  g.takeFx();
  const art = STRIKES['chain:penitent'], n = BOSS_ART.penitent.n.chain!;
  expect(art.n / art.fps).toBe(FLAIL_TIME);
  const seen = new Set<number>();
  let blows = 0, pauses = 0;
  for (let i = 0; i < 140 && f.state === 'act'; i++) {
    const old = f.poseT;
    run(g, 1);
    if (f.state !== 'act') break;
    const frame = strikeFrame(f, n);
    seen.add(frame);
    for (const e of g.takeFx()) if (e.k === 'chain') {
      expect(frame).toBe(4);
      expect(f.poseT).toBeGreaterThanOrEqual(f.poseHit);
      blows++;
    }
    if (blows && old === f.poseT) pauses++;
    expect(frame >= 4).toBe(!!blows);
    expect(frame === 4 || frame === 5).toBe(f.poseT >= f.poseHit && f.poseT < f.poseHit + FLAIL_TIME);
  }
  expect(blows).toBe(1);
  expect(pauses).toBeGreaterThan(0);
  expect([...seen]).toEqual([0, 1, 2, 3, 4, 5, 6]);
});

test('離陸した石落としには地割れが届かない。空中で崩せば地面へ落ちて追撃できる', () => {
  for (const height of [0, 3, 12, 24]) {
    const { g, f } = wind('kite', 'scree', 82);
    f.z = height;
    run(g, 22);
    expect(f.z).toBe(24);
    const under = () => strikeTargets(g, circle(f.x, f.y, 21), { type: 'blunt', dmg: 3, ground: true });
    expect(under()).not.toContain(f);
    stagger(g, f);
    run(g, 3);
    expect(f.z).toBeGreaterThan(12);
    expect(f.z).toBeLessThan(24);
    run(g, 12);
    expect(f.z).toBe(0);
    expect(under()).toContain(f);
    expect(g.takeFx().filter(e => e.k === 'dirt')).toHaveLength(1);
    run(g, 18);
    expect(f.z).toBe(0);
    run(g, 27);
    expect(f.z).toBe(24);
    expect(under()).not.toContain(f);
  }
});

test('墓蟲は壁の手前に穴を開け、出た瞬間にそこを打ち、地上で歯を抜く', () => {
  const { g, f } = wind('worm', 'burrow', 170);
  const z = g.zone, h = g.hero;
  z.nav[z.cellOf(h.x + 84, h.y)] = SOLID;
  const dug = new Set<number>(), rose = new Set<number>();
  let hole = 0, hit = false;
  for (let t = 0; t < 258 && f.state === 'act'; t++) {
    if (f.hidden) {
      const tell = g.tells.find(a => a.foe === f.id);
      if (tell) {
        if (hole === 0) { hole = tell.x; h.y += 120; }
        expect(tell.x).toBe(hole);
      }
    } else if (f.pose === 'dig') {
      dug.add(strikeFrame(f, 4));
    } else {
      expect(f.pose).toBe('attack');
      rose.add(strikeFrame(f, 9));
      const thud = g.takeFx().find(e => e.k === 'thud');
      if (thud) {
        expect(strikeFrame(f, 9)).toBe(0);
        expect(thud.x).toBe(hole);
        expect(thud.y).toBe(h.y - 120);
        expect(z.fits(f.x, f.y, f.r)).toBe(true);
        hit = true;
      }
    }
    run(g, 1);
  }
  expect(hit).toBe(true);
  expect(hole - h.x).toBeGreaterThan(84 + f.r);
  expect(dug.size).toBe(4);
  expect(rose.size).toBe(9);
});

test('骸喰い虫は顎を左右に開いた後で挟み、転がる前に丸くなる動きと分かれる', () => {
  const { g, f } = wind('beetle', 'bite', 21);
  const frames = new Set<number>();
  let contact = -1;
  for (let i = 0; i < 60 && f.state === 'act'; i++) {
    const n = strikeFrame(f, undeadFrames('beetle', 'attack'));
    frames.add(n);
    if (g.takeFx().some(e => e.k === 'foeswing' && e.text === 'beetle')) contact = n;
    run(g, 1);
  }
  expect(g.hero.hp).toBeLessThan(g.stats.hp);
  expect(contact).toBe(3);
  expect([...frames]).toEqual([0, 1, 2, 3, 4, 5, 6]);
  const roll = wind('beetle', 'roll', 132);
  expect(roll.f.pose).toBe('brace');
});

test('小獣と鳥の胴に届く位置で血や破片を描く。角度が変わっても空中や足元を打たない', () => {
  const g = arena();
  for (const kind of ['rat', 'leech', 'hand', 'crow', 'dog', 'beetle', 'worm', 'eel', 'kite', 'boglight', 'stilt'] as const) {
    const f = foe(g, kind, 140, 0, { rank: 2 }), b = BOSS_ART[kind];
    f.z = FOES[kind].ai === 'fly' ? 24 : 0;
    const rise = Math.round((woundHeight(f) - f.z) / (b?.display ?? f.scale));
    const a = kind in UNDEAD ? UNDEAD[kind as keyof typeof UNDEAD] : undefined;
    const frames = b?.n.walk ?? a?.poses.find(([id]) => id === 'walk')?.[1];
    if (!frames) throw Error(kind);
    let missed = 0;
    for (let i = 0; i < frames; i++) {
      const shape = b ? bossModel(b, 'walk', i) : a!.model('walk', i);
      for (let j = 0; j < 16; j++) {
        const p = shadeFigure(shape, j * Math.PI / 8);
        const mid = Math.floor(p.ay - rise) * p.width + Math.floor(p.ax);
        if (!p.pixels.subarray(mid - 3, mid + 4).some(code => code > 1)) missed++;
      }
    }
    expect(missed, kind).toBe(0);
  }
});

test('大きく傾いて隙を晒した時も、弱点の印と当たりが体から離れない', () => {
  const g = arena();
  for (const [kind, pose, frame, t] of [
    ['harrow', 'walk', 3, 0],
    ['keel', 'grab', 1, 1.1],
    ['kiln', 'stagger', 0, 0],
    ['shrinebearer', 'kneel', 6, 2.23],
  ] as const) {
    const f = foe(g, kind, 160), art = BOSS_ART[kind], scale = art.display!;
    f.pose = pose; f.state = pose === 'stagger' ? 'stagger' : 'act';
    f.moving = pose === 'walk'; f.walk = (frame + 0.2) / 4;
    f.poseHit = 2; f.poseDur = 4; f.poseT = t;
    expect(giantPose(f)).toEqual({ name: pose, frame });
    const model = bossModel(art, pose, frame);
    for (let j = 0; j < 16; j++) {
      const a = j * Math.PI / 8;
      f.heading = a + Math.PI / 2;
      f.cds.expose = 0;
      const q = joint(f);
      f.cds.expose = 1;
      const p = joint(f);
      expect(p).toEqual({ ...q, r: q.r + (pose === 'stagger' ? 0 : 5) });
      const pic = shadeFigure(model, a);
      const x = Math.round(pic.ax + (p.x - f.x) / scale);
      const y = Math.round(pic.ay + ((p.y - f.y) * SQ - (p.z - f.z)) / scale);
      const i = y * pic.width + x;
      expect([-1, 0, 1].some(d => {
        const k = i + d * pic.width;
        return pic.pixels.subarray(k - 1, k + 2).some(c => c > 1);
      }), kind + '/' + j).toBe(true);
    }
  }
});

test('骸の犬を横に押すと跳躍の起点も動く。薄い壁や深い水を挟めば、空中の牙も届かない', () => {
  for (const tile of [0, SHUT, SOLID, WATERY]) for (const gap of [60, 74, 81, 89]) {
    const { g, f } = wind('dog', 'leap', gap);
    const h = g.hero, hp = h.hp, line = g.tells[0];
    h.y += 31; f.y += 31;
    g.zone.nav[g.zone.cellOf(h.x + 11, h.y)] = tile;
    run(g, 13);
    expect(line.y).toBeCloseTo(f.y);
    expect(line.x).toBeCloseTo(f.x);
    expect(f.z).toBe(0);
    const frames = new Set<number>();
    for (let i = 0; i < 46; i++) {
      run(g, 1);
      if (f.pose === 'land') {
        frames.add(strikeFrame(f, undeadFrames('dog', 'land')));
        expect(f.z).toBe(0);
        expect(g.tells).not.toContain(line);
      }
    }
    expect(h.hp < hp, tile + '/' + gap).toBe(!tile);
    expect([...frames]).toEqual([0, 1, 2, 3]);
    if (tile) expect(f.x - h.x).toBeGreaterThanOrEqual(16);
  }
});

test('踏み込みの中心が戸を越えていても、刃は持ち主の側から判定する', () => {
  for (const cover of ['none', 'shut', 'rock', 'stone']) {
    const g = arena(), h = g.hero, f = foe(g, 'deadknight', 32);
    f.tgt = h;
    const hp = h.hp;
    const hit = blow(g, f, { shape: 'circle', ahead: 29, wind: 0.4, rec: 0.3, reach: 24, type: 'cut' });
    hit.next();
    if (cover === 'stone') g.relics.walls.push({ kind: 'stone', x: h.x + 12, y: h.y, dir: 0, half: 65, time: 0, life: 3 });
    if (cover === 'rock' || cover === 'shut') g.zone.nav[g.zone.cellOf(h.x + 13, h.y)] = cover === 'rock' ? SOLID : SHUT;
    hit.next();
    expect(h.hp < hp, cover).toBe(cover === 'none');
  }
});

test('鎖鉤は直前に立った壁にも止まり、予告した時より遠くへ伸びない。坑夫も抜けない', () => {
  for (const wall of ['none', 'before', 'during']) {
    const { g, f } = wind('climber', 'winch', 164);
    const h = g.hero, hp = h.hp, x = h.x + 86;
    const lane = g.tells[0];
    if (wall !== 'none') {
      g.relics.walls.push({ kind: 'stone', x, y: h.y, dir: 0, half: 36, time: 0, life: 3 });
      if (wall === 'before') {
        g.stopScript(f);
        f.state = 'act'; f.wait = 0; f.tgt = h;
        f.script = FOES.climber.moves.find(m => m.id === 'winch')!.run(g, f);
        run(g, 2);
        expect(g.tells.at(-1)!.r).toBeLessThan(lane.r);
        g.relics.walls = [];
      }
    }
    run(g, 70);
    const line = g.takeFx().find(e => e.k === 'towline')!;
    expect(line.r! > 82).toBe(wall === 'none');
    expect(f.x < x).toBe(wall === 'none');
    expect(h.hp < hp).toBe(wall === 'none');
  }
});

test('坑夫の刃は石壁の所で火花を散らす。扇の開いた側には予告も当たりも残る', () => {
  for (const behind of [true, false]) {
    const g = arena(), h = g.hero, f = foe(g, 'climber', 42);
    f.tgt = h;
    const pick = blow(g, f, { wind: 0.46, rec: 0.9, reach: 49, w: 1.8, type: 'pierce', heavy: true });
    pick.next();
    const t = g.tells[0];
    expect(t.reaches!(h.x, h.y)).toBe(true);
    g.relics.walls.push({ kind: 'stone', x: h.x + 19, y: h.y - 19, half: 24, dir: 0, time: 0, life: 3 });
    if (!behind) h.y += 23;
    expect(t.reaches!(h.x, h.y)).toBe(!behind);
    const hp = h.hp;
    pick.next();
    expect(h.hp < hp).toBe(!behind);
    const fx = g.takeFx();
    const spark = fx.find(e => e.k === 'stir' && e.text === 'iron')!;
    expect(f.x - spark.x).toBeCloseTo(19, 0);
    expect(fx.find(e => e.k === 'foeswing')!.r).toBeLessThan(19);
  }
});

test('屍騎士は盾を構えてから剣を抜いた向きに踏み出す。解除を待って振り直さない', () => {
  for (const turn of [false, true]) {
    const { g, f } = wind('deadknight', 'raise', 33);
    const hp = g.hero.hp;
    let signs = 0, time = 0;
    run(g, 28, { my: 0.45 });
    expect(Math.sin(f.heading)).toBeGreaterThan(0.1);
    expect(f.guard).toBe(0.8);
    let a = 0;
    for (let i = 29; i <= 109; i++) {
      run(g, 1, turn && signs && i >= 63 ? { mx: 0.68, my: 1 } : {});
      for (const event of g.takeFx()) {
        if (event.k === 'shieldShift') {
          signs++;
          a = f.heading;
          expect(f.guard).toBeGreaterThan(0);
          expect(f.pose).toBe('guard');
          expect(f.poseHit - f.poseT).toBeCloseTo(0.72, 1);
        }
        if (event.k === 'foeswing') {
          time = i;
          expect(event.a).toBeCloseTo(a);
          expect(f.guard).toBe(0);
          expect(f.pose).toBe('sweep');
        }
      }
      if (signs) expect(f.heading).toBeCloseTo(a);
    }
    expect(signs).toBe(1);
    expect(time).toBe(97);
    expect(g.hero.hp < hp).toBe(!turn);
  }
});

test('屍騎士の盾を上げたままの手に光が走らず、攻撃に移ってから合図は一度だけ', () => {
  for (const swift of [false, true]) {
    const { g, f } = wind('deadknight', 'raise', 57);
    if (swift) { f.traits.push('swift'); f.k = 8; }
    let runs = 0, before = false;
    const seen = new Set<string>();
    for (let i = 0; i < 180 && f.state === 'act'; i++) {
      const dt = f.poseHit - f.poseT;
      const visible = dt > -0.02 && dt < 0.24;
      if (visible) expect(f.pose).toBe('sweep');
      if (visible && !before) runs++;
      before = visible;
      seen.add(f.pose + strikeFrame(f, undeadFrames('deadknight', f.pose)));
      run(g, 1);
    }
    expect(runs).toBe(1);
    expect(seen.size).toBe(12);
  }
});

test('踏み込めば一拍空く。吊られ屍は縄を引く間を取り直し、骸の犬は斜めに離れてから跳ぶ', () => {
  for (const kind of ['dog', 'hanged']) for (const a of [0, 1.8, 3.2, 5.4]) {
    const g = arena(), h = g.hero, hp = h.hp;
    const f = foe(g, kind, Math.cos(a) * 15, Math.sin(a) * 15);
    f.think = 0;
    run(g, 6);
    expect(f.state).toBe('chase');
    expect(f.moving).toBe(true);
    const dx = f.x - h.x, dy = f.y - h.y;
    expect(Math.hypot(dx, dy)).toBeGreaterThan(18);
    const side = dx * Math.sin(a) - dy * Math.cos(a);
    if (kind === 'hanged') {
      expect(side).toBeCloseTo(0);
      expect(Math.cos(f.heading - a)).toBeCloseTo(-1);
    } else expect(Math.abs(side)).toBeGreaterThan(5);
    expect(h.hp).toBe(hp);
    run(g, 90);
    expect(h.hp).toBeLessThan(hp);
  }
});

test('密着したまま足を縛ると、跳躍も縄を振るうための後退も始まらない', () => {
  for (const kind of ['dog', 'hanged']) {
    const g = arena(), h = g.hero, hp = h.hp;
    const f = foe(g, kind, 15);
    f.think = 0; f.root = 1.8;
    run(g, 96);
    expect(f.x).toBe(h.x + 15);
    expect(f.state).toBe('chase');
    expect(h.hp).toBe(hp);
    run(g, 100);
    expect(h.hp).toBeLessThan(hp);
  }
});
