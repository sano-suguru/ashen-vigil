import { test, expect } from 'vitest';
import { arena, foe, run, wear } from '../helpers/game';
import { hitFoe } from '../../src/game/combat';
import { SOLID } from '../../src/world/zone';

const dummy = { hp: 1e6, still:true };

test('照準で両端を結ぶ。二度当たる端点はなく、撃った後に立った場所は線を動かさない', () => {
  for (const reverse of [false,true]) for (const make of [0,1,2,3]) {
    const g = arena(), { x, y } = g.hero;
    wear(g,'rite','weapon',{ make, virtues:['conduit','hound'] });
    const row = [-60,0,60].map(d => foe(g,'zombie',120,d,dummy));
    if (reverse) g.foes.reverse();
    const hits: number[] = [];
    g.probe = (f,h) => { if (h?.far) hits.push(row.indexOf(f)); };
    run(g,76,i => ({ attack:i===2 || i===37, ax:x+120, ay:y+(i<35 ? -60 : 60), mx:i>40 ? -1 : 0 }));
    expect(hits).toEqual([1]);
    expect(row.every(f => f.hp < f.max)).toBe(true);
    const [fx] = g.takeFx().filter(e => e.art === 'filament');
    expect(fx.x).toBeCloseTo(x+120);
    expect(fx.y).toBeCloseTo(y-60);
    expect(fx.r).toBeCloseTo(120);
    expect(g.works.lightY).toBeCloseTo(y+60);
  }
});

test('貫通で三人を通る一発は、両端を糸でつないで真ん中だけを焼く', () => {
  const g = arena();
  wear(g,'rite','weapon',{ virtues:['conduit','drill'] });
  const fs = [75,149,201,250].map(d => foe(g,'rat',d,0,dummy));
  const direct: number[] = [], thread: number[] = [];
  g.probe = (f,h) => (h?.far ? thread : direct).push(fs.indexOf(f));
  run(g,68,i => ({ attack: !i }));
  expect(direct).toEqual([0,1,2]);
  expect(thread).toEqual([1]);
});

test('重なる糸で短時間に何度も焼かない。壁、時間切れ、三打目の殴打、同じ敵の移動ではつながらない', () => {
  for (const mode of ['many','wall','late','third','same']) {
    const g = arena(), { x, y } = g.hero;
    wear(g,'rite','weapon',{virtues:['conduit']});
    const row = [59,109,164].map(d => foe(g,'rat',d,0,dummy));
    const burn: number[] = [];
    g.probe = (f,h) => { if (h?.far) burn.push(row.indexOf(f)); };
    const hit = (i:number, step:number) => hitFoe(g,row[i],{basic:true,dmg:5,type:'holy',step},x,y);
    run(g,1);
    hit(0,0);
    if (mode==='wall') g.zone.nav[g.zone.cellOf(x+90,y)] = SOLID;
    if (mode==='late') run(g,195);
    if (mode==='same') row[0].x = x+160;
    hit(mode==='same' ? 0 : 2,mode==='third' ? 2 : 1);
    if (mode==='many') for (let i=0;i<9;i++) hit(i%2 ? 2 : 0,i%2);
    run(g,8);
    expect(burn).toEqual(mode==='many' ? [1] : []);
  }
});

test('多重射撃がチェインしても、一射に三本、間の敵はそれぞれ一度だけ', () => {
  const g = arena(), { x, y } = g.hero;
  wear(g,'rite','weapon',{ virtues:['conduit','fan','relay'] });
  const row = Array.from({length:9},(_,i) => foe(g,'rat',183*Math.cos((i-4)*0.22),183*Math.sin((i-4)*0.22),dummy));
  const burn: number[] = [], direct: number[] = [];
  g.probe = (f,h) => (h?.far ? burn : direct).push(row.indexOf(f));
  run(g,150,i => ({attack: !i, ax:x+200, ay:y}));
  expect(direct.length).toBeGreaterThan(4);
  expect(g.takeFx().filter(e => e.art === 'filament')).toHaveLength(3);
  expect(new Set(burn).size).toBe(burn.length);
});
