import { expect, test } from 'vitest';
import { arena, foe, learn, run, wear } from '../helpers/game';
import type { Family } from '../../src/game/types';
import { Effects } from '../../src/render/effects';
import { Sheet } from '../../src/render/cels';
import { BACKSWING } from '../../src/art/stack/backswing';
import { HANDS, fellStep, strokeStep } from '../../src/game/handling';
import { facesShield, shieldFacing } from '../../src/game/shield';
import { SKILLS } from '../../src/game/skills';
import { Part } from '../../src/art/stack/kit';
import { gearKey, POSE_N, rigOf, warrior, type Pose, type Rig } from '../../src/art/stack/warrior';
import { TECHNIQUES, techniqueFrame } from '../../src/art/stack/techniques';

const families = Object.keys(HANDS) as Family[];

// 腰 14.8、肩 24、握りの補正 1.8。手が届くかを骨組みの点から測る。
function armLength(g: Rig, side: number): number {
  const angle = g.twist * 9.2 / 10.2;
  const x = side*4.7*Math.cos(angle), y = side*4.7*Math.sin(angle);
  const hand = side < 0 ? g.handR : g.handL, c = Math.cos(g.lean), s = Math.sin(g.lean);
  return Math.hypot(hand[0]-x, hand[1]-y*c-9.2*s, hand[2]+1.8+g.drop*0.5-14.8-9.2*c+y*s);
}

test('通常攻撃と武器の技で、腕を伸ばし切っても届かない場所に柄を置かない', () => {
  for (const fam of families) {
    const poses = new Set(HANDS[fam].flatMap(h => h.swings.map(s => s.pose as Pose)));
    for (const s of Object.values(SKILLS)) if (s.fam === fam) {
      expect(s.pose in TECHNIQUES, s.id).toBe(true);
      poses.add(s.pose as Pose);
    }
    for (const pose of poses) for (let f=0;f<POSE_N[pose];f++) {
      const g = rigOf(fam, pose, f);
      for (const sign of [-1,1]) expect(armLength(g,sign), `${fam} ${pose} ${f} ${sign}`).toBeLessThan(11.01);
      if (pose !== 'hurl' && (fam === 'spear' || fam === 'great' || fam === 'mace')) {
        const distance = Math.hypot(...g.handR.map((x,i) => x-g.handL[i]));
        expect(distance, pose).toBeCloseTo(fam === 'spear' ? 8.4 : fam === 'great' ? 4 : 4.2);
      }
    }
  }
});

test('盾打ちは命中時に左手を突き出す。返し刃は剣を横向きに保つ', () => {
  const shield = rigOf('sword','bash',2), parry = rigOf('sword','riposte',2);
  expect(shield.handL[1]).toBeGreaterThan(rigOf('sword','block',0).handL[1]+4);
  expect(shield.handL[1]).toBeGreaterThan(shield.handR[1]);
  expect(parry.dir[0]).toBeGreaterThan(0.7);
  expect(parry.handR[1]).toBeGreaterThan(parry.handL[1]);
});

test('三度の旋回で防御も三周し、足は交互に地を蹴る', () => {
  const g = arena(), h = g.hero;
  wear(g,'sword'); learn(g,'whirl'); h.spirit=g.stats.spirit;
  const turns: number[] = [], feet = new Set<number>();
  for (let i=0;i<42;i++) {
    run(g,1,{skills:i===0?1:0,ax:h.x+100,ay:h.y});
    const a = h.act;
    if (a?.pose !== 'spin' || !a.fired) continue;
    turns.push(shieldFacing(h)-a.dir);
    const rig = rigOf('sword','spin',techniqueFrame(a));
    feet.add(Math.sign(rig.footL[2]-rig.footR[2]));
  }
  expect(turns.at(-1)).toBeCloseTo(6*Math.PI);
  expect(feet).toEqual(new Set([-1,0,1]));
});

test('乱れ突きは六度、穂先を引いてから前に出す', () => {
  const g=arena(); wear(g,'spear'); learn(g,'flurry'); g.hero.spirit=g.stats.spirit;
  const thrusts: number[] = [];
  let previous = -1;
  for (let i=0;i<35;i++) {
    run(g,1,{skills:i===0?1:0});
    const a=g.hero.act;
    if (a?.pose !== 'flurry') continue;
    const f=techniqueFrame(a);
    if ((f===2 || f===4) && f!==previous) thrusts.push(f);
    previous=f;
  }
  expect(thrusts).toEqual([2,4,2,4,2,4]);
});

test('乱れ突きの絵は打った方向に伸びる。高速でも穂先の残像で敵を埋めない', () => {
  for (const speed of [0, 60]) {
    const g = arena(), fx = new Effects(), h = g.hero;
    wear(g, 'spear'); learn(g, 'flurry'); h.spirit = g.stats.spirit; g.stats.speed = speed;
    let strikes = 0, peak = 0, covered = 0;
    for (let i = 0; i < 42; i++) {
      run(g, 1, { skills: i === 0 ? 1 : 0, ax: h.x + 200, ay: h.y + i - 18 });
      for (const e of g.takeFx()) if (e.art === 'flurry') {
        fx.on(e, g); strikes++;
        expect(fx.plays.at(-1)?.a).toBe(e.a);
      }
      fx.step(1 / 60);
      peak = Math.max(peak, fx.plays.length);
      const pixels = new Set<number>();
      for (const p of fx.plays) {
        const s = new Sheet(p.a + Math.PI / 8, 128, 48, 15);
        p.s.air!(s, Math.floor(p.t * p.s.fps), p.r, p.q);
        for (let j = 0; j < s.px.length; j++) if (s.px[j]) pixels.add(j);
      }
      covered = Math.max(covered, pixels.size);
    }
    expect(strikes).toBe(6); expect(peak).toBeGreaterThan(0);
    expect(peak).toBeLessThanOrEqual(speed ? 3 : 2);
    expect(covered).toBeGreaterThan(85);
    expect(covered).toBeLessThan(700);
  }
});

test('回避すると手元の連打は止まる。押し続けても前の連打を重ねない', () => {
  for (const skill of ['flurry','whirl']) for (const speed of [0,60]) {
    for (const mode of ['stand','walk','dodge','swing','hold']) {
      const g = arena(), h = g.hero;
      wear(g,skill==='flurry'?'spear':'sword'); learn(g,skill);
      h.spirit=g.stats.spirit;g.stats.speed=speed;
      let count=0, cast=0, dodged=false;
      const limit=skill==='flurry'?6:3;
      for (let i=0;i<50;i++) {
        run(g,1,{skills:i===0||mode==='hold'?1:0,mx:mode==='walk'?1:0,attack:mode==='swing'&&i>9,dodge:mode==='dodge'&&i===10});
        const events=g.takeFx();
        if (events.some(e=>e.k==='cast')) {
          if (cast) expect(count).toBe(limit);
          cast++;count=0;
        }
        if(h.act?.kind==='dodge') dodged=true;
        for (const e of events) if (e.art===skill) {
          expect(dodged).toBe(false);
          expect(h.act?.skill).toBe(skill);
          if(skill==='flurry') expect(techniqueFrame(h.act!)).toBe(count%2?4:2);
          expect(++count).toBeLessThanOrEqual(limit);
        }
      }
      expect(cast).toBeGreaterThanOrEqual(1);
      if (mode==='dodge') { expect(dodged).toBe(true); expect(count).toBeGreaterThan(0); expect(count).toBeLessThan(limit); }
      else if(mode!=='hold') expect(count).toBe(limit);
    }
  }
});

test('祈り・道具・穢れと再入力の動作で、どの得物でも両手が届く', () => {
  const poses = new Set<Pose>(['castlamp', 'unlace', 'trade']);
  for (const s of Object.values(SKILLS)) if (!(s.fam in HANDS)) {
    expect(s.pose in TECHNIQUES,s.id).toBe(true);
    poses.add(s.pose as Pose);
  }
  for (const fam of families) {
    const tracks = new Set<string>();
    for (const pose of poses) {
      if (pose === 'castlamp' && fam !== 'rite') continue;
      const action = [];
      for (let f=0;f<POSE_N[pose];f++) {
        const g=rigOf(fam, pose, f);
        for (const sign of [-1,1]) expect(armLength(g,sign), `${fam} ${pose} ${f} ${sign}`).toBeLessThan(11.01);
        expect(Math.min(g.footR[2],g.footL[2])).toBe(0);
        action.push([g.handL,g.handR,g.footL,g.footR].flat().map(Math.round));
      }
      const path = JSON.stringify(action);
      expect(tracks.has(path),pose).toBe(false);
      tracks.add(path);
    }
  }
});

test('トライデントを突き切っても穂先は欠けず、構えた時は小さい枠を使う', () => {
  const gear = { fam:'spear', arm:'spear3', tier:3, head:'helm', headTier:0, body:'none', bodyTier:0, hands:0, feet:0 } as const;
  const thrust = warrior('watch','attack3',1,gear);
  const raised = warrior('watch','idle',0,gear);
  let end = -1;
  for (let i=0;i<thrust.part.length;i++) {
    if (thrust.part[i] === Part.ItemR) end = Math.max(end,Math.floor(i/thrust.w)%thrust.d);
  }
  expect((end+0.5-thrust.c)/thrust.r).toBeGreaterThan(37);
  expect(end).toBeLessThan(thrust.d-1);
  expect(raised.mat.length).toBeLessThan(thrust.mat.length);
});

test('同じ等級で兜からフードに替えても、旅姿と装備画面に兜の形が残らない', () => {
  const helm = { fam:'sword', arm:'sword1', tier:1, head:'helm', headTier:2, body:'robe', bodyTier:1, hands:0, feet:0 } as const;
  const hood = { ...helm, head:'hood' } as const;
  expect(gearKey(helm)).not.toEqual(gearKey(hood));
  for (const r of [undefined, 2.1]) {
    const a = warrior('herbalist','idle',0,helm,r), b = warrior('herbalist','idle',0,hood,r);
    expect(a.mat.some((v,i) => b.mat[i] !== v)).toBe(true);
  }
});

test('刃と盾を反対に送る構えと後ろ薙ぎ。どの瞬間も両腕が届き、片足が地につく', () => {
  const paths = new Set<string>();
  for (const [key, n] of Object.entries(BACKSWING)) {
    const fam = key === 'retort' || key.startsWith('rear') ? 'sword' : 'great', path = [];
    for (let i = 0; i < n; i++) {
      const g = rigOf(fam, key as Pose, i);
      for (const side of [-1, 1]) expect(armLength(g, side), key + i).toBeLessThan(11.01);
      expect(Math.min(g.footL[2], g.footR[2])).toBe(0);
      if (fam === 'great') expect(Math.hypot(...g.handR.map((x, k) => x - g.handL[k]))).toBeCloseTo(4);
      path.push(g.handR.map(Math.round));
    }
    paths.add(JSON.stringify(path));
  }
  expect(paths.size).toBe(Object.keys(BACKSWING).length);
});

test.each([0, 1, 2, 3])('挟み斬り。型 %i の盾の向きと防御は振り始めから戻すまで合う。密着した敵は二度打たない', make => {
  const g = arena(), h = g.hero;
  wear(g, 'sword', 'weapon', { make, virtues: ['scissor'] });
  const front = foe(g, 'zombie', 31, 0, { hp: 1e5, still: true });
  const back = foe(g, 'zombie', -27, 0, { hp: 1e5, still: true });
  const close = foe(g, 'zombie', 7, -5, { hp: 1e5, still: true });
  h.combo = 1; h.comboT = 1;
  let struck = false;
  const hits: number[] = [];
  for (let t = 0; t < 32; t++) {
    run(g, 1, { attack: !t });
    const events = g.takeFx();
    hits.push(...events.filter(e => e.k === 'hit').map(e => e.id!));
    const a = h.act;
    if (!a) continue;
    const rig = rigOf('sword', a.pose as Pose, strokeStep(a));
    const yaw = Math.atan2(-rig.face[0], rig.face[1]);
    expect(Math.cos(shieldFacing(h) - a.dir - yaw)).toBeCloseTo(1);
    if (!events.some(e => e.art === (make === 3 ? 'backEdge' : 'backShield'))) continue;
    expect(facesShield(g, 1, 0)).toBe(make === 3);
    expect(facesShield(g, -1, 0)).toBe(make !== 3);
    expect(rig.handL[1] * (make === 3 ? 1 : -1)).toBeGreaterThan(6);
    expect(rig.handR[1] * (make === 3 ? -1 : 1)).toBeGreaterThan(5);
    struck = true;
  }
  expect(struck).toBe(true);
  expect(facesShield(g, 1, 0)).toBe(true);
  for (const f of [front, back, close]) expect(hits.filter(id => id === f.id)).toHaveLength(1);
});

test('切り倒し。振り抜きと一緒に動き、回避や持ち替えで消える。元の位置を後から打たない', () => {
  for (const speed of [-25, 0, 60]) for (const mode of ['walk', 'dodge', 'swap', 'one']) {
    const g = arena(), h = g.hero;
    wear(g, 'great', 'weapon', { virtues: ['hew'] });
    g.stats.speed = speed;
    const dummy = { still: true, hp: 1e5 };
    const first = foe(g, 'zombie', 41, -12, dummy);
    if (mode !== 'one') foe(g, 'zombie', 42, 10, dummy);
    const behind = foe(g, 'zombie', -34, 0, dummy);
    let returned = 0, swapped = false;
    for (let t = 0; t < 55; t++) {
      const after = first.hp < first.max;
      if (mode === 'swap' && after && !swapped) { wear(g, 'bow'); swapped = true; }
      run(g, 1, { attack: !t, dodge: mode === 'dodge' && after, my: +(mode === 'walk') });
      const e = g.takeFx().find(e => e.art === 'fellLeft');
      if (!e) continue;
      expect(fellStep(h.act!)).toBe(2);
      expect(Math.abs(h.y - e.y)).toBeLessThan(1);
      expect(e.y).toBeGreaterThan(2048);
      returned++;
    }
    expect(first.hp).toBeLessThan(first.max);
    expect(returned).toBe(+(mode === 'walk'));
    expect(behind.hp < behind.max).toBe(mode === 'walk');
  }
});

test('それぞれの武器を起こす四姿は握りが変わり、地面から浮かない', () => {
  const ready = new Set<string>();
  for (const fam of families) {
    const hands = new Set<string>();
    for (let f = 0; f < POSE_N.regrip; f++) {
      const g = rigOf(fam, 'regrip', f);
      for (const side of [-1, 1]) expect(armLength(g, side), fam + f).toBeLessThan(11.01);
      expect(Math.min(g.footL[2], g.footR[2])).toBe(0);
      hands.add(JSON.stringify([g.handR, g.handL]));
      if (!f) ready.add(JSON.stringify(g.dir));
    }
    expect(hands.size).toBe(4);
  }
  expect(ready.size).toBe(families.length);
});
