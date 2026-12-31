import { expect, test } from 'vitest';
import { arena, foe, learn, run, wear } from '../helpers/game';
import { heirloom } from '../helpers/heirloom';
import { SOLID, WALLED } from '../../src/world/zone';
import { quiver } from '../../src/game/javelins';
import { leverStep } from '../../src/game/handling';
import type { Game } from '../../src/game/game';

const still = { still: true, hp: 1e6 };
function line(g: Game, make: number, virtue: string, barrier: number, hands = false) {
  wear(g, 'spear', 'weapon', { make, virtues: [virtue] });
  if (hands) wear(g, 'gauntlets', 'hands', { virtues: ['wallop'] });
  const h = g.hero, { x, y } = h;
  const row = [37,81,125,167,209].map(d => foe(g, 'zombie', d, 2, still));
  if (barrier) for (let i = -80; i <= 80; i += 8) g.zone.nav[g.zone.cellOf(x+94,y+i)] = barrier;
  const hits = row.map(() => 0);
  g.probe = f => { hits[row.indexOf(f)]++; };
  h.combo = 2; h.comboT = 1;
  run(g, 57, i => ({ attack: !i, ax: x+300, ay: y }));
  g.probe = null;
  return { row, hits };
}

test('ジャベリンは貫いた相手を抜け、最初に穂先の届かなかった敵の手前へ。壁があればそこで止まる', () => {
  for (const make of [0,1,2,3]) for (const barrier of [0,SOLID,WALLED]) {
    const g = arena();
    const { hits } = line(g, make, 'javelin', barrier);
    expect(hits).toEqual(barrier === SOLID ? [1,1,0,0,0] : [1,1,1,0,0]);
    expect(g.stuck).toHaveLength(1);
    expect(g.stuck[0].x - 2048).toBeGreaterThan(barrier === SOLID ? 80 : 100);
    expect(g.stuck[0].x - 2048).toBeLessThan(barrier === SOLID ? 94 : 125);
    expect(g.stuck[0].t).toBeLessThan(6);
    run(g, 351);
    expect(g.stuck).toHaveLength(0);
  }
});

test('敵列の奥に残った槍の影を選んで渡る。銅貨がなければ戻る三本で二列目を貫く', () => {
  for (const coin of [true, false]) {
    const g = coin ? heirloom('spear','farecoin') : arena();
    const { row } = line(g, 1, 'javelin', 0);
    learn(g, 'hurl');
    const q = g.stuck[0];
    if (!coin) for (let i = 0; i < 2; i++) {
      run(g, 48, j => ({ skills: +!j, ax: q.x+160, ay: q.y+24*i }));
    }
    expect(quiver(g,g.params[0]!).n).toBe(coin ? 1 : 3);
    const hp = row[1].hp, pos = g.hero.x;
    run(g, 42, j => ({ skills: +!j, ax: q.x, ay: q.y }));
    expect(g.stuck).toHaveLength(0);
    expect(row[1].hp).toBeLessThan(hp);
    if (coin) expect(Math.abs(g.hero.x-q.x)).toBeLessThan(10);
    else expect(g.hero.x).toBe(pos);
  }
});

test('串刺しは四人を同じ向きへ。柵の向こうに届き、石塀の先へは柄の絵も伸びない。手甲で押し出しが強まる', () => {
  for (const barrier of [0,WALLED,SOLID]) {
    const normal = arena(), hard = arena();
    const { row, hits } = line(normal, 0, 'spit', barrier);
    const { row: hardRow } = line(hard, 0, 'spit', barrier, true);
    expect(hits).toEqual(barrier === SOLID ? [1,1,0,0,0] : [1,1,1,1,0]);
    const fx = normal.takeFx().find(e => e.art === 'spit')!;
    if (barrier !== SOLID) {
      expect(fx.r).toBeCloseTo(168);
      expect(hardRow[2].x - row[2].x).toBeGreaterThan(6);
    } else expect(fx.x + fx.r! - 2048).toBeLessThan(94);
  }
});

test('石突きは正面と後ろに一人ずつ。足止め中は退けない。返す前に回避すれば当たらない', () => {
  for (const make of [0,1,2,3]) for (const mode of ['still','root','dodge']) {
    const g = arena(), h = g.hero, { x } = h;
    wear(g, 'spear', 'weapon', { make, virtues: ['butt'] });
    const lead = foe(g,'zombie',30,0,still), rear = foe(g,'zombie',-28,0,still);
    const hits: number[] = [];
    g.probe = f => {
      hits.push(f.id);
      if (f === rear) expect(leverStep(h.act!)).toBe(2);
    };
    if (mode === 'root') h.statuses.root = 2;
    h.combo = 1; h.comboT = 1;
    run(g, 35, i => ({ attack: !i, dodge: i === 7 && mode === 'dodge' }));
    expect(hits).toEqual(mode === 'dodge' ? [lead.id] : [lead.id, rear.id]);
    if (mode === 'still') expect(h.x-x).toBeLessThan(-20);
    if (mode === 'root') expect(h.x).toBe(x);
  }
});

test('構えた迎撃の穂先は一本だけ。突いた相手へ二度入らず、後から入った敵を止める', () => {
  for (const mode of ['still','swap','leave','dodge','stagger','wall','late']) {
    const g = arena(), h = g.hero;
    wear(g, 'spear','weapon',{ virtues:['brace'] });
    const first = foe(g,'zombie',67,0,still);
    const victims: number[] = [];
    g.probe = f => { victims.push(f.id); };
    if (mode === 'wall') g.zone.nav[g.zone.cellOf(h.x+45,h.y)] = SOLID;
    run(g, 10,i => ({ attack: !i }));
    if (mode === 'wall') {
      expect(g.braced).toBeUndefined();
      expect(victims).toEqual([]);
      continue;
    }
    expect(g.braced).toBeDefined();
    expect(victims).toEqual([first.id]);
    const p = g.braced!;
    if (mode === 'swap') wear(g, 'spear', 'weapon', { make: 3, virtues:['brace'] });
    if (mode === 'dodge') run(g, 2, { dodge:true });
    if (mode === 'stagger') h.act!.kind = 'stagger';
    if (mode === 'late') run(g, 46);
    if (mode === 'leave') { h.y += 32; run(g,2); h.y -= 32; }
    const last = foe(g,'rat',p.x-h.x,p.y-h.y,still);
    run(g, 15);
    if (mode === 'still') {
      expect(victims).toEqual([first.id,last.id]);
      expect(last.root).toBeGreaterThan(0);
      expect(g.takeFx().filter(e => e.k === 'caughtPoint')).toHaveLength(1);
    } else {
      expect(victims).toEqual([first.id]);
      expect(g.braced).toBeUndefined();
    }
  }
});
