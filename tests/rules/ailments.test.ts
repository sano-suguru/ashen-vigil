import { expect, test } from 'vitest';
import { arena, foe, run, wear } from '../helpers/game';
import { hitFoe } from '../../src/game/combat';
import { SOLID } from '../../src/world/zone';

const still = { hp:1e4, still:true };

test('燃え盛りは火を当てた時に計算する。火傷を負わせてから装備や能力を選び直しても毎秒の傷は変わらない', () => {
  const g = arena(), f = foe(g,'zombie',50,0,still);
  g.talents.inferno = 1;
  wear(g,'sword','weapon',{affixes:[['crit',40],['critDmg',50]]});
  const kit = g.kit;
  run(g,1);
  hitFoe(g,f,{kit,dmg:1,type:'fire',burn:25},2048,2048);
  const hp = f.hp;
  run(g,30);
  const second = f.hp, first = hp-second;
  expect(first).toBeGreaterThan(15);
  g.talents.inferno = 0;
  wear(g,'sword');
  run(g,30);
  expect(second - f.hp).toBeCloseTo(first,6);
});

for (const kind of ['burn','bleed','rot'] as const) {
  test.each([true,false])('致命傷が'+kind+'の時、畳みかけが働くのは傷を付けた時点で覚えていた場合だけ。取得 %s', had => {
    const g=arena(), f=foe(g,'zombie',52,0,still);
    g.talents.press=+had;
    wear(g,'sword');
    run(g,1);
    hitFoe(g,f,{dmg:1,type:'cut',[kind]:35},2048,2048);
    f.hp=6;
    g.talents.press=+!had;
    wear(g,'sword');
    run(g,32);
    expect(f.state).toBe('dead');
    expect(g.buffed('rush')).toBe(had);
  });
}

test('炎と腐敗が同時に尽きる瞬間にも一度だけ伝わる。石壁の陰、地中、起き上がる前の者には届かない', () => {
  const g=arena(), x=g.hero.x, y=g.hero.y;
  g.talents.spread=g.talents.contagion=1;
  wear(g,'sword');
  const f=foe(g,'zombie',0,0,still), near=foe(g,'archer',-59,0,still);
  const wall=foe(g,'zombie',60,0,still), hidden=foe(g,'zombie',0,55,still), rising=foe(g,'zombie',0,-60,still);
  run(g,1);
  hidden.hidden=true;
  rising.state='rise'; rising.stateT=2;
  g.zone.nav[g.zone.cellOf(x+29,y)]=SOLID;
  hitFoe(g,f,{type:'cut',dmg:0.1,burn:16,rot:14},x-20,y);
  const sourceRot = 14*(1+g.stats.rot/100);
  expect(f.rot).toBeCloseTo(sourceRot);
  f.burnT=f.rotT=1/60;
  f.hp=0.01;
  run(g,1);
  expect(f.state).toBe('dead');
  expect(near.burn).toBeCloseTo(16*0.8);
  expect(near.rot).toBeCloseTo(sourceRot*0.7);
  for (const q of [wall,hidden,rising]) expect(q.burnT+q.rotT).toBe(0);
});

test('酒蔵の火は主人公の討伐効果を呼ばない。燃焼が主な死因なら、かすかな腐敗で横取りしない', () => {
  const g=arena(), f=foe(g,'zombie',40,0,still);
  g.talents.press=1;
  wear(g,'sword');
  run(g,1);
  hitFoe(g,f,{type:'fire',dmg:1,burn:40,hazard:true,far:true},2048,2048);
  hitFoe(g,f,{type:'taint',dmg:1,rot:0.05},2048,2048);
  f.hp=3;
  run(g,20);
  expect(f.state).toBe('dead');
  expect(g.buffed('rush')).toBe(false);
});

test('燃え盛りを覚えた炎も隣へ移るごとに弱まり、弱い火で強い火の残り時間を伸ばさない', () => {
  const g = arena();
  g.talents.inferno = g.talents.spread = 1;
  wear(g,'sword','weapon',{affixes:[['crit',55],['critDmg',120]]});
  const a = foe(g,'zombie',40,0,still), b = foe(g,'zombie',107,0,still), c = foe(g,'zombie',175,0,still);
  const h = foe(g,'archer',71,40,still);
  run(g,1);
  hitFoe(g,h,{type:'fire',dmg:1,burn:60},2048,2048);
  h.burnT = 1;
  hitFoe(g,a,{type:'fire',dmg:1,burn:30},2048,2048);
  const fire = a.burn;
  expect(fire).toBeGreaterThan(60);
  a.hp = 0.1;
  run(g,1);
  expect(b.burn).toBeCloseTo(fire*0.8);
  expect(c.burn).toBe(0);
  b.hp = 0.1;
  run(g,1);
  expect(c.burn).toBeCloseTo(fire*0.8*0.8);
  expect(h.burn).toBeCloseTo(fire*2);
  expect(h.burnT).toBeCloseTo(1-2/60);
});

test('同じ一打から受ける腐敗でも最後の端数は残り時間だけ。途中で毒を抜いたら次の腐敗に足さない', () => {
  const g = arena(), f = foe(g,'archer',45,0,still);
  run(g,1);
  hitFoe(g,f,{type:'taint',rot:40,dmg:1},2048,2048);
  const hp = f.hp, d = f.rot;
  f.rotT = 1/40;
  run(g,6);
  expect(hp-f.hp).toBeCloseTo(d/40,7);
  f.rot = 12;
  hitFoe(g,f,{type:'taint',rot:2,dmg:1},2048,2048);
  expect(f.rot).toBeCloseTo(d/20);
});

test.each([true,false])('油を浴びた敵に施設か土地の火が移る時、手持ちの強さや能力に左右されない。油染みから %s', floor => {
  const scenario = (strong: boolean) => {
    const g = arena(), x = g.hero.x + 128, y = g.hero.y;
    if (strong) {
      g.talents.inferno = g.talents.fuel = g.talents.press = 1;
      wear(g, 'sword', 'weapon', { level:32, affixes:[['fire',80],['burn',90],['crit',80]] });
    } else wear(g,'sword');
    const f = foe(g,'zombie',128,0,still), adjacent = foe(g,'archer',159,0,still);
    f.oil = 3;
    run(g,1);
    let heroHits = 0;
    g.probe = (_,hit) => { if (hit) heroHits++; };
    if (floor) {
      g.patch('oil', x, y, 27, 6, { hazard:true, type:'blunt', dmg:0, oil:4 }, 0.3);
      g.igniteAt(x-23, y, 1);
    } else {
      g.patch('fire', x, y, 25, 2, { facility:'firepot', hazard:true, type:'fire', dmg:3, solid:true, ground:true, far:true }, 0.45);
    }
    run(g,27);
    expect(heroHits).toBe(0);
    expect(f.oil).toBe(0);
    expect(f.hp).toBeLessThan(f.max);
    expect(adjacent.burn).toBeGreaterThan(0);
    return [f.hp, adjacent.hp, f.burn, adjacent.burn];
  };
  expect(scenario(true)).toEqual(scenario(false));
});
