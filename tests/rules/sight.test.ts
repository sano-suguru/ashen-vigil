import { expect, test } from 'vitest';
import { heirloom } from '../helpers/heirloom';
import { arena, foe, learn, run, wear } from '../helpers/game';
import { beginFrame, clearFigures } from '../../src/art/figures';
import { shotPose } from '../../src/game/flight';
import { woundHeight } from '../../src/game/foes';
import { GIANTS, joint } from '../../src/game/giants';
import { Camera } from '../../src/render/camera';
import { Xray, XRAY_ALLY, XRAY_FOE } from '../../src/render/xray';
import { pickShot, type Shown } from '../../src/render/sight';
import { foeShown } from '../../src/render/look';
import { loadSettings, saveSettings } from '../../src/settings';
import { SOLID } from '../../src/world/zone';
import type { Game } from '../../src/game/game';
import type { Sight, Foe } from '../../src/game/types';

const dummy = { still: true, hp: 1e6 };

function frame(g: Game, f: Foe, cam: Camera, lean = 0) {
  beginFrame(Infinity);
  const s = foeShown(g, f, cam.angle, 1), { tile } = s.sp, k = cam.zoom * s.scale;
  const q: Shown = { ...s, frame: 1, x:f.x, y:f.y, z:f.z, chest:woundHeight(f) };
  const last = new WeakMap<object, Shown>([[f, q]]);
  const ray = new Xray({} as never);
  const at = cam.toScreen(f.x, f.y, f.z);
  const add = (tint: string) => {
    ray.owner = f;
    ray.figure(tile, tint, false, 1, Math.round(at.x-s.sp.ax*k), Math.round(at.y-s.sp.ay*k),
      tile.width*k, tile.height*k, null, lean, at.y);
  };
  add(XRAY_FOE);
  const pick = (x: number, y: number) => pickShot(g, x, y, ray.figures, last)?.sight;
  return { add, q, pick, at };
}

function view(g: Game) {
  const cam = new Camera();
  cam.w = 1120; cam.h = 660; cam.fit(cam.h); cam.jump(g.hero.x, g.hero.y);
  return cam;
}

test('鴉の絵を指した一射が胸の高さに届く。地面と補正を区別し、空や割り込んだ味方に吸われない', () => {
  const g = arena(), cam = view(g);
  wear(g, 'bow', 'weapon', { make:0, virtues:[] });
  const f = foe(g, 'crow', 168, 0, dummy);
  f.heading = 7*Math.PI/8; f.poseT = 1;
  const { pick, at, add, q } = frame(g, f, cam);
  const p = cam.toScreen(f.x, f.y, woundHeight(f)), mouse = cam.toWorld(p.x, p.y);
  const aim = pick(Math.round(p.x), Math.round(p.y));
  expect(aim).toEqual({ x:f.x, y:f.y, z:woundHeight(f), r:f.r });
  expect(pick(at.x, at.y-35*cam.zoom)).toBeUndefined();
  q.waterline = p.y-1;
  expect(pick(p.x,p.y)).toBeUndefined();
  q.waterline = undefined;
  add(XRAY_ALLY);
  expect(pick(p.x,p.y)).toBeUndefined();
  const click = { ax:mouse.x, ay:mouse.y };
  run(g, 60, i => ({ ...click, attack:!i }));
  expect(f.hp).toBe(f.max);
  run(g, 12, i => ({ ...click, sight:aim, attack:!i }));
  const s = g.shots[0];
  expect(s.vy).toBeCloseTo(0);
  expect(s.home).toBe(0);
  const { peak, fall } = s.rise!;
  expect(shotPose(s, 0, 0.5)!.angle).toBeLessThan(0);
  expect(shotPose({ ...s, t:peak }, 0, 0.5)!.z).toBe(aim!.z);
  expect(shotPose({ ...s, t:peak+fall }, 0, 0.5)).toBeUndefined();
  expect(s.z).toBe(13);
  run(g, 25);
  expect(f.hp).toBeLessThan(f.max);
  clearFigures();
});

test('膝を折った鳥と馬、空の鎧、渡し守と奈落の蟲。各向きの姿で胴の位置を指せる', () => {
  const g = arena(), cam = view(g);
  for (const kind of ['kite','stilt','crow','horse','armor','ferryman','quarry']) {
    const f = foe(g, kind, 170, 0, { ...dummy, rank: ['ferryman','quarry'].includes(kind) ? 3 : 0 });
    for (const t of [0,0.13,0.3]) for (let i=0; i<16; i++) {
      f.heading = i*Math.PI/8; f.poseT = t;
      const z = woundHeight(f);
      const lean = i%2 ? 0.23 : -0.19;
      const { pick, at } = frame(g, f, cam, lean);
      const p = cam.toScreen(f.x, f.y, z);
      const u = p.x - lean * (p.y-at.y);
      expect([-1,0,1].some(j=>pick(u+j*cam.zoom,p.y)?.z===z), [kind,t,i].join('/')).toBe(true);
    }
  }
  clearFigures();
});

test.each(['毎回新しい相手', '同じ相手を続けて狙う'])('巨体は火の粉を指す。床に投影した継ぎ目を狙った時と同じく、手前の胴にも止まる。%s', mode => {
  const g = arena(), h = g.hero, cam = view(g);
  wear(g, 'bow', 'weapon', { make:0, virtues:[] });
  let weak = 0, body = 0, lost = 0;
  const fresh = mode === '毎回新しい相手';
  for (const kind of Object.keys(GIANTS)) {
    let previous: Foe | undefined;
    for (let i=0; i<16; i++) {
      // 全方位の初撃を確かめる場合と、一度外れた金具を射続ける場合を分ける。
      g.foes = [];
      const f: Foe = fresh || !previous ? foe(g, kind, 168, 0, dummy) : previous;
      if (!g.foes.length) g.foes.push(f);
      previous = f;
      const missing = f.loosed;
      f.x=h.x+168; f.y=h.y; f.vx=f.vy=f.hitT=0; f.poseT=1; f.heading=i*Math.PI/8;
      const seam = joint(f), p = cam.toScreen(seam.x, seam.y, seam.z);
      const { pick, q } = frame(g,f,cam);
      q.seam = { ...seam, sx:p.x, sy:p.y };
      const sight = pick(Math.round(p.x), Math.round(p.y));
      expect(sight).toEqual(seam);
      const mouse = cam.toWorld(p.x,p.y);
      g.probe = (_,hit) => { if (hit?.basic) { if (hit.joint) weak++; else body++; } };
      h.combo=h.comboT=0;
      run(g, 62, j => ({ ax:mouse.x, ay:mouse.y, sight, attack:!j }));
      if (f.loosed && !missing) lost++;
    }
    if (!fresh) expect(previous?.loosed).toBe(true);
  }
  expect(weak + body).toBe(64);
  expect(weak).toBe(fresh ? 31 : 4);
  if (!fresh) expect(lost).toBe(4);
  clearFigures();
});

test('矢を放す寸前の狙いを使う。相手が離れる、手前に割り込まれる、壁に遮られる時は当たらない', () => {
  for (const mode of ['away','early','late','block','wall','sleep','hidden','zone']) {
    const g = arena(), {x,y}=g.hero, cam=view(g);
    wear(g,'bow','weapon',{make:0, virtues:[]});
    const f = foe(g,'zombie',175,0,dummy);
    const { pick } = frame(g,f,cam);
    const p = cam.toScreen(f.x,f.y,woundHeight(f));
    const sight = pick(p.x,p.y);
    expect(sight).toBeDefined();
    if (mode==='sleep') { f.state='sleep'; f.cds.unseen=0.5; }
    if (mode==='hidden') f.hidden=true;
    if (mode==='zone') g.foes=[];
    if (['sleep','hidden','zone'].includes(mode)) {
      expect(pick(p.x,p.y)).toBeUndefined();
      continue;
    }
    run(g,10,i=>({ ax:x+170, ay:y+140, sight:(mode==='early' && i>1 || mode==='late' && i<2) ? undefined : sight, attack:!i }));
    if (mode==='away') { f.y+=55; expect(sight!.y).toBe(y); }
    const block = mode==='block' && foe(g,'armor',110,0,dummy);
    if (mode==='wall') {
      g.zone.nav[g.zone.cellOf(x+120,y)]=SOLID;
      expect(pick(p.x,p.y)).toBeUndefined();
    }
    run(g,60);
    expect(f.hp < f.max, mode).toBe(mode==='late');
    if (block) expect(block.hp).toBeLessThan(block.max);
  }
  clearFigures();
});

function high(g: Game): Sight {
  return { x:g.hero.x+168, y:g.hero.y, z:36, r:8 };
}

test('弓と杖の直射、方向を選ぶ五つの技。扇の端まで胸に曲げない', () => {
  for (const [weapon,id] of [['bow',''], ['rite',''], ['bow','volley'], ['bow','longshot'], ['spear','hurl'], ['sword','lance'], ['rite','sending']]) {
    const g=arena(), {x,y}=g.hero;
    wear(g,weapon,'weapon',{make:0, virtues:[]});
    if (id) learn(g,id);
    const f=foe(g,'crow',168,0,dummy);
    const aim=high(g);
    for (let i=0; i<26 && !g.shots.length; i++) run(g,1,{ ax:x+164, ay:y+100, attack:!i&&!id, skills:i||!id?0:1, sight:aim });
    expect(g.shots.filter(s=>s.rise).length,id||weapon).toBe(1);
    expect(g.shots.find(s=>s.rise)!.vy).toBeCloseTo(0);
    run(g,55);
    expect(f.hp, id||weapon).toBeLessThan(f.max);
  }
});

test('設置と曲射は地面を使う。盾、回避、移動の狙いも奪わない', () => {
  for (const mode of ['defend','dodge','set','plunge','lunge']) {
    const g=arena(), h=g.hero, x=h.x, y=h.y;
    const bow=mode==='set'||mode==='plunge';
    wear(g,bow?'bow':'sword','weapon',{make:0,virtues:mode==='plunge'?['plunge']:[]});
    if (mode==='plunge') { h.combo=2; h.comboT=0.4; }
    if (mode==='set') { wear(g,'gauntlets','hands',{virtues:['setpiece']}); learn(g,'volley'); }
    if (mode==='lunge') learn(g,'lunge');
    const sight=high(g);
    run(g,10,i=>({ ax:x, ay:y+168, sight, attack:mode==='plunge'&&!i, skills:!i&&(mode==='set'||mode==='lunge')?1:0, dodge:mode==='dodge'&&!i }));
    if (mode==='set') { expect(g.traps[0]).toMatchObject({x,y:y+168}); expect(g.shots.length).toBe(0); }
    else if (mode==='plunge') expect(g.lobs[0]).toMatchObject({x1:x,y1:y+168});
    else if (mode==='defend') expect(h.heading).toBeCloseTo(Math.PI/2);
    else { expect(h.x).toBeCloseTo(x); expect(h.y).toBeGreaterThan(y); }
  }
});

test('渡し守の銅貨。刺さった槍と敵を指し分け、放す前に渡り先を変えられる', () => {
  for (const mode of ['shoot','warp','change','recall']) {
    const g=heirloom('spear','farecoin');
    const h=g.hero, {x,y}=h;
    const sight=high(g);
    const spear={x,y:y+188,dir:0,t:9};
    g.stuck=[spear];
    if (mode==='recall') g.stuck.push({x:x-100,y,dir:0,t:9},{x:x-102,y,dir:0,t:9});
    run(g,10,i=>{
      const ground=mode==='warp' || mode==='change'&&i<3 ? spear : {x:x+123, y:y-130};
      return { skills:!i?1:0, ax:ground.x, ay:ground.y, sight };
    });
    if (mode==='warp') {
      expect(h.y).toBeCloseTo(spear.y);
      expect(g.stuck).toHaveLength(0);
    } else if (mode==='recall') {
      expect(h.y).toBe(y);
      expect(g.stuck).toHaveLength(0);
      expect(g.shots.some(s=>s.rise)).toBe(false);
    } else {
      expect(h.y).toBe(y);
      expect(g.stuck).toHaveLength(1);
      expect(g.shots[0]?.rise).toBeDefined();
      expect(g.shots[0]?.vy).toBeCloseTo(0);
    }
  }
});

test('照準は既存の操作設定にも有効。切って保存すれば再読込後も切れる', () => {
  expect(loadSettings().aimAtBody).toBe(true);
  saveSettings({ ...loadSettings(), aimAtBody:false });
  expect(loadSettings().aimAtBody).toBe(false);
});
