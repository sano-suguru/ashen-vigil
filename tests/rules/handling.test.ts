import { expect, test } from 'vitest';
import { arena, foe, learn, run, wear } from '../helpers/game';
import { Game } from '../../src/game/game';
import type { Family, Intent } from '../../src/game/types';
import { loadGame, saveGame } from '../../src/game/save';
import { BASES, basicType, itemLore, itemName, gradeOf, makeItem } from '../../src/game/gear';
import { VIRTUES } from '../../src/game/properties';
import { forge, orders, temper } from '../../src/game/craft';
import { HANDS, handling, swingMarks } from '../../src/game/handling';
import { fireWeapon } from '../../src/game/ballistics';
import { WALLED, SOLID } from '../../src/world/zone';
import { POSE_N, rigOf, type Pose } from '../../src/art/stack/warrior';
import { STROKES } from '../../src/art/stack/strokes';
import { TRAILS } from '../../src/render/swing-paths';

const families = Object.keys(HANDS) as Family[];
test('野で拾う武器の形は、最初と最後の土地どちらでも全種類が手に入る', () => {
  const g = arena();
  for (const level of [1, 36]) for (const base of families) {
    const forms = new Set<number>();
    for (let i = 0; i < 120; i++) {
      const item = makeItem(g.rng, {base, level});
      forms.add(gradeOf(item));
      expect(itemName(item)).toContain(BASES[base].names[item.make!]);
      expect(handling(base, item).hint).toBe(HANDS[base][item.make!].hint);
    }
    expect(forms.size).toBe(BASES[base].names.length);
  }
});

test('細工の一覧から33種すべてを注文でき、付く細工と武器の形を勝手に変えない', () => {
  const g = arena(), made = new Set<string>();
  g.store.iron = g.store.dust = 1e6;
  for (const base in BASES) {
    const forms = BASES[base].fam ? [0,1,2,3] : [undefined];
    for (const {gift,aims} of orders(base)) for (const a of aims) for (const form of forms) {
      const it = forge(g, base, a.id, form, gift.id)!;
      expect(it.virtues).toEqual([gift.id]);
      if (BASES[base].fam) expect(basicType(it)).toBe(basicType({ base, virtues:[gift.id] }));
      expect(it.affixes.some(([k]) => a.keys.includes(k))).toBe(true);
      expect(it.make).toBe(form ?? 0);
      made.add(gift.id);
    }
  }
  expect(made).toEqual(new Set(Object.values(VIRTUES).filter(v => !v.foundOnly).map(v => v.id)));
  const iron = g.store.iron;
  expect(forge(g, 'bow', 'steel', 0, 'bank')).toBeNull();
  expect(forge(g, 'bow', 'steel', 0, 'second')).toBeNull();
  expect(forge(g, 'bow', 'fire', 0, 'tripwire')).toBeNull();
  expect(forge(g, 'bow', 'steel', 4)).toBeNull();
  expect(forge(g, 'mail', 'wall', 1)).toBeNull();
  expect(g.store.iron).toBe(iron);
});

test('鍛え直しも再開も得物の名前、姿、由来、戦い方を変えない', () => {
  const g = new Game({seed:42}); g.enter('home');
  g.store.iron = g.store.dust = 1e6;
  const items = families.flatMap(f => HANDS[f].map((_,i) => forge(g, f, 'fire', i)!));
  const looks = items.map(it => [it.id, itemName(it), itemLore(it), gradeOf(it)]);
  g.level = 36;
  for (const it of items) expect(temper(g,it)).toBe(true);
  g.equip(items[7]);
  const l = loadGame(JSON.parse(JSON.stringify(saveGame(g))))!;
  for (const [id,name,lore,grade] of looks) {
    const it = [...l.items, l.gear.weapon!].find(q => q.id === id)!;
    expect([it.level,itemName(it),itemLore(it),gradeOf(it)]).toEqual([36,name,lore,grade]);
  }
  expect(handling(l.family(),l.gear.weapon).swings[2].pose).toBe('bit');
});

function start(fam: Family, make: number, step = 2, virtues: string[] = []) {
  const g = arena();
  wear(g, fam, 'weapon', {make, virtues, affixes:[]});
  g.hero.comboT = 1; g.hero.combo = step;
  return g;
}
const dummy = (g: Game, dx: number, dy = 0) => foe(g, 'zombie', dx, dy, {hp:10000,still:true});
function fire(g: Game, it: Partial<Intent> = {}) {
  for (let i=0; i<30; i++) {
    run(g,1,{attack:i===0,...it});
    if (g.hero.act?.fired) return;
  }
  throw new Error('構えから振り出せなかった');
}

test('各型の構えと振り抜きには絵があり、各段の命中で対応する合図が届く', () => {
  const set = new Set<string>();
  for (const fam of families) for (const [make,hand] of HANDS[fam].entries()) for (const [i,s] of hand.swings.entries()) {
    const pose = s.pose as Pose, n = POSE_N[pose];
    expect(n).toBeGreaterThan(0);
    const g = start(fam, make, i); fire(g);
    expect(g.hero.act?.pose).toBe(pose);
    const trail = g.takeFx().find(e => e.k === 'swing')!;
    expect([trail.type,trail.art,trail.n]).toEqual([fam,pose,i]);
    if (!(pose in STROKES)) continue;
    set.add(pose);
    const frames = Array.from({length:n}, (_,f) => rigOf(fam,pose,f));
    expect(new Set(frames.map(r => JSON.stringify(r))).size).toBe(n);
    for (const rig of frames) {
      expect(Math.min(rig.footR[2], rig.footL[2])).toBe(0);
      expect(Math.hypot(...rig.dir)).toBeCloseTo(1,2);
    }
    expect(TRAILS[pose as keyof typeof TRAILS].n).toBeGreaterThan(1);
  }
  expect(set).toEqual(new Set(Object.keys(STROKES)));
});

test('剣は左へ払い右へ返す。長剣は同じ間合いで横の敵を外し、奥に届く', () => {
  for (const i of [1,2]) {
    const g = start('sword',1,i), side = (i === 1 ? -1 : 1)*34;
    const a = dummy(g,0,side), b = dummy(g,0,-side);
    fire(g);
    expect(a.hp).toBeLessThan(a.max); expect(b.hp).toBe(b.max);
  }
  const g = start('sword',2), near = dummy(g,34,28), far = dummy(g,85);
  fire(g); expect(far.hp).toBeLessThan(far.max); expect(near.hp).toBe(near.max);
});

test('両手剣はその場で背面も斬る。斧は前に落ち、両刃斧は遅れて振り返す', () => {
  for (const make of [0,1,3]) {
    const g = start('great', make), front=dummy(g,33), behind=dummy(g,-26);
    fire(g);
    expect(front.hp).toBeLessThan(front.max); const hp = front.hp;
    expect(behind.hp < behind.max).toBe(make === 1);
    run(g,13);
    expect(front.hp).toBe(hp);
    expect(behind.hp < behind.max).toBe(make !== 0);
  }
});

test('振りかぶり中や二打の間に同系統の武器を替えても、二本の能力を合成できない', () => {
  const swap = (g: Game) => {
    const item = makeItem(g.rng,{base:g.family(),level:1,make:1,source:'starter'});
    g.addItem(item); g.equip(item);
  };
  const g = start('bow',3);
  run(g,2,{attack:true});
  expect(g.hero.act?.pose).toBe('parting');
  swap(g); run(g,15);
  expect(g.shots.length).toBe(0); expect(g.hero.comboT).toBe(0);
  const q=start('great',3,2,['second']), behind=dummy(q,-22);
  fire(q); swap(q); run(q,32);
  expect(behind.hp).toBe(behind.max);
  expect(q.takeFx().some(e => e.k === 'swing' && e.text === 'ghost')).toBe(false);
});

test.each([true, false])('装備画面で一度外して持ち直す。手元の構えと追撃だけを中断する。武器の交換 %s', weapon => {
  const change = (g: Game) => {
    const old = g.gear.weapon!;
    const spare = makeItem(g.rng, { base: weapon ? g.family() : 'ring', level: 1, source: 'starter' });
    g.addItem(spare); g.equip(spare);
    if (weapon) g.equip(old);
  };

  const axe = start('great', 3, 2, ['second']), rear = dummy(axe, -22);
  fire(axe); change(axe); run(axe, 46);
  expect(rear.hp < rear.max).toBe(!weapon);
  expect(axe.takeFx().some(e => e.art === 'again')).toBe(!weapon);

  const bow = start('bow', 0, 0, ['salvo']), far = dummy(bow, 198);
  fire(bow); change(bow); run(bow, 46);
  expect(bow.takeFx().filter(e => e.k === 'hit' && e.id === far.id)).toHaveLength(weapon ? 1 : 2);

  const spear = start('spear', 0, 1, ['butt']), close = dummy(spear, -18);
  fire(spear); change(spear); run(spear, 26);
  expect(close.hp < close.max).toBe(!weapon);

  const point = start('spear', 0, 0, ['brace']);
  fire(point); change(point);
  const rush = dummy(point, 64);
  run(point, 8);
  expect(rush.hp < rush.max).toBe(!weapon);
});

test('槍の二段目は、横払い、集める突き、後退しながらの突きを選び分ける', () => {
  for (const make of [0,2,3]) {
    const g = start('spear',make,1), a = dummy(g,26,23), b = dummy(g,26,-23), far = dummy(g,69);
    fire(g);
    expect([a.hp < a.max, b.hp < b.max, far.hp < far.max]).toEqual([make !== 0, make !== 0, make === 0]);
    if (make === 3) { expect(a.vy).toBeLessThan(-80); expect(b.vy).toBeGreaterThan(80); }
  }
  const g = start('spear',1,1), startX = g.hero.x, f = dummy(g,49);
  fire(g,{mx:-1});
  expect(startX - g.hero.x).toBeGreaterThan(10); expect(f.hp).toBeLessThan(f.max);
});

test('槌の先は盾を越えて手前だけに当たり、鉄球とフランジメイスは押し出す向きが変わる', () => {
  const g=start('mace',1), near = dummy(g,35), far = dummy(g,67);
  near.guard=1; near.state='chase'; near.delays.recover=9; near.heading=Math.PI;
  fire(g);
  expect(near.hp).toBeLessThan(near.max); expect(far.hp).toBe(far.max);
  const q=start('mace',2), a=dummy(q,30,-12), b=dummy(q,58,15); fire(q);
  expect(a.vx).toBeLessThan(0); expect(a.vy).toBeLessThan(0); expect(b.vx).toBeGreaterThan(0); expect(b.vy).toBeGreaterThan(0);
  const z=start('mace',3), c=dummy(z,41,16); fire(z);
  expect(c.vx).toBeGreaterThan(100); expect(Math.abs(c.vy)).toBeLessThan(1);
});

test('三射目の狙い。短弓は開き、長弓は一矢。横弓は交差し、反り弓は前に狙った向きにも放つ', () => {
  for (const make of [0,1,2]) {
    const g=start('bow',make);
    fire(g,{ax:g.hero.x+134});
    const [a,b]=g.shots;
    if (make === 0) {
      expect((a.y-b.y)*(a.vy-b.vy)).toBeGreaterThan(0);
    } else if (make === 1) {
      expect(g.shots.length).toBe(1); expect(a.hit.bypass).toBe(true);
      expect(a.vx*a.life).toBeGreaterThan(500);
    } else {
      expect((a.y-b.y)*(a.vy-b.vy)).toBeLessThan(0);
      const time=(a.y-b.y)/(b.vy-a.vy);
      expect(a.x+a.vx*time).toBeCloseTo(g.hero.x+134);
    }
  }
  const g=start('bow',3,1), {x,y}=g.hero;
  fire(g,{ax:x,ay:y+184}); run(g,23);
  g.shots.length=0;
  fire(g,{ax:x+128,ay:y});
  expect(g.shots.length).toBe(2);
  expect(g.shots[0].vy).toBeGreaterThan(600); expect(g.shots[1].vx).toBeGreaterThan(600);
});

test('大矢に束ねた時に長弓の倍率を重ねない。連射しても次の武器には持ち越さない', () => {
  const damage = new Set<number>();
  for (const make of [0,1,2,3]) {
    const g=start('bow',make,2,['salvo','stake']);
    fire(g); expect(g.shots.length).toBe(1); expect(g.shots[0].look).toBe('greatarrow');
    damage.add(g.shots[0].hit.dmg);
    const w=makeItem(g.rng,{base:'bow',level:2,rank:0});
    g.addItem(w);g.equip(w);run(g,14);
    expect(g.shots.length).toBe(1);
  }
  expect(damage.size).toBe(1);
});

test('半マス横の壁も射出前に調べる。反射矢は築いた壁と野の障害物を抜けて始まらない', () => {
  for (const cell of [WALLED,SOLID]) {
    const g=start('bow',2,2,['bank']), z=g.zone, h=g.hero;
    g.homeZone=z; h.x+=4; h.y+=4;
    const wall=(dx:number,dy:number) => {z.nav[z.cellOf(h.x+dx,h.y+dy)]=cell;};
    wall(0,8); wall(8,0);
    fireWeapon(g,2,0,{type:'pierce',dmg:2},320,2,0.12,'cant');
    expect(g.shots.length).toBe(2);
    expect(g.shots[1].x).toBe(h.x); expect(g.shots[1].y).toBe(h.y);
    run(g,1);
    expect(g.shots[1].banks).toBe(1); expect(g.shots[1].vx).toBeLessThan(0);
  }
});

test('杖の三打目。押し戻す、遠くで弾ける、引き込む、直線を抜く、で間合いが違う', () => {
  for (let make=0; make<4; make++) {
    const g=start('rite',make), back=dummy(g,-33), mid=dummy(g,72,33), far=dummy(g,151), side=dummy(g,151,-32);
    fire(g,{ax:g.hero.x+151});
    expect([back, mid, far, side].map(f => f.hp < f.max)).toEqual([
      [true,false,false,false],[false,false,true,true],[false,true,false,false],[false,false,true,false]
    ][make]);
    if (make===2) expect(mid.vx).toBeLessThan(-35);
  }
});

test('灯を狙った先との間に壁があれば手前で弾ける', () => {
  const g=start('rite',1), {x,y}=g.hero;
  g.zone.nav[g.zone.cellOf(x+64,y)]=SOLID;
  const far=dummy(g,122), near=dummy(g,45); fire(g,{ax:x+130,ay:y});
  const e=g.takeFx().find(e=>e.k==='swing')!;
  expect(e.x-x).toBeLessThan(64);
  expect(near.hp).toBeLessThan(near.max); expect(far.hp).toBe(far.max);
});

test('二打目の振りかぶりでのけぞらされたら、振れなかった二打目を飛ばして三打目にはならない', () => {
  const g = arena(), h = g.hero;
  wear(g, 'bow', 'weapon');
  h.combo = 1; h.comboT = 0.8;
  run(g, 1, { attack: true });
  expect(h.act?.step).toBe(1);
  expect(h.act?.fired).toBe(false);
  g.heroStagger(0);
  expect(h.act?.kind).toBe('stagger');
  run(g, 27);
  run(g, 1, { attack: true });
  expect(h.act?.kind).toBe('attack');
  expect(h.act?.step).toBe(0);
});

test('六系統の照準の印は、通常攻撃を放つ瞬間に増える。三打目を放つまで二つ残る', () => {
  for (const family of families) {
    const g = arena(), h = g.hero, seen = new Set<string>();
    wear(g, family, 'weapon');
    expect(swingMarks(h)).toBe(0);
    for (let t = 0; t < 140 && seen.size < 6; t++) {
      run(g, 1, { attack: true });
      if (h.act?.kind !== 'attack') continue;
      const { step, fired } = h.act;
      seen.add(`${step}-${fired}`);
      expect(swingMarks(h), family).toBe((step + Number(fired)) % 3);
    }
    expect(seen.size, family).toBe(6);
  }
});

test('印は連続攻撃の権利に従う。着地の衝撃があれば回避を挟んでも三打目を狙える', () => {
  for (const act of ['dodge', 'landing', 'skill', 'rest', 'swap']) {
    const g = arena(), h = g.hero;
    wear(g, 'bow', 'weapon');
    learn(g, 'volley', 0);
    if (act === 'landing') wear(g, 'boots', 'feet', { virtues: ['landing'] });
    for (let t = 0; t < 65 && swingMarks(h) !== 2; t++) run(g, 1, { attack: true });
    expect(swingMarks(h)).toBe(2);
    if (act === 'skill') {
      run(g, 1, { skills: 1 });
      expect(h.act?.skill).toBe('volley');
    } else if (act === 'swap') {
      const other = makeItem(g.rng, { base: 'bow', level: 3 });
      g.items.push(other); g.equip(other);
    } else if (act === 'rest') run(g, 70);
    else run(g, 1, { dodge: true });
    expect(swingMarks(h), act).toBe(act === 'landing' ? 2 : 0);
    run(g, 90);
    expect(swingMarks(h)).toBe(0);
  }
});

for (const family of ['sword','spear','mace','great'] as const) {
  test(`${family}。攻撃速度が変わっても、同じ一歩で同じ位置まで刃が届く`, () => {
    for (const [make, hand] of HANDS[family].entries()) for (const [i, s] of hand.swings.entries()) {
      let hit: boolean | undefined;
      for (const speed of [0, 60, -25]) {
        const g = start(family, make, i), h = g.hero;
        const x = h.x, target = dummy(g, 118);
        g.stats.speed = speed;
        fire(g, { ax: x + 138 });
        expect(h.x - x, `${make}/${i} 速度${speed}`).toBeCloseTo(s.wind * s.lunge, 4);
        hit ??= target.hp < target.max;
        expect(target.hp < target.max).toBe(hit);
      }
    }
  });
}

test('追撃。倒したすぐ後で剣を振ると、普通なら足りない二人目まで踏み込む', () => {
  for (const speed of [0, 60, -25]) {
    const g = start('sword', 0, 0, ['pursuit']), h = g.hero;
    const one = foe(g, 'zombie', 30, 0, { hp: 1, still: true }), two = dummy(g, 104);
    g.stats.speed = speed;
    fire(g); run(g, 23);
    expect(one.state).toBe('dead');
    expect(g.buffed('pursuit')).toBe(true);
    const x = h.x;
    fire(g);
    expect(h.x - x).toBeCloseTo(52);
    expect(g.buffed('pursuit')).toBe(false);
    expect(two.hp).toBeLessThan(two.max);
  }
});

test('壁の奥、隠れた相手、手の内、足止め中、届かない相手や真横の敵に追撃を使わない', () => {
  for (const condition of ['wall','near','root','immune','hidden','far','side','foot']) {
    const g = start('great', 0, 0, ['pursuit']), h = g.hero;
    const f = dummy(g, condition === 'near' ? 36 : condition === 'far' ? 130 : 93, condition === 'side' ? 43 : 0);
    if (condition === 'wall') for (let y = -60; y <= 60; y += 4) g.zone.nav[g.zone.cellOf(h.x + 32, h.y + y)] = SOLID;
    if (condition === 'root') h.statuses.root = 1;
    if (condition === 'hidden') f.hidden = true;
    if (condition === 'immune') f.immune = 1;
    g.buff('pursuit', 2);
    fire(g, { ax: h.x + (condition === 'foot' ? 4 : 120) });
    expect(h.x - 2048).toBeLessThanOrEqual(condition === 'root' || condition === 'foot' ? 0 : 15);
    expect(g.buffed('pursuit'), condition).toBe(true);
    run(g, 120);
    expect(g.buffed('pursuit')).toBe(false);
  }
});
