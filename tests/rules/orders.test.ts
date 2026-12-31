import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { pattern, BASES } from '../../src/game/gear';
import { wakePack } from '../../src/game/foe-ai';
import { foeDied } from '../../src/game/death';
import { saveGame, loadGame } from '../../src/game/save';
import { compatible, virtuesFor } from '../../src/game/properties';
import { delivery, knownOrder, order, ordersFor, ORDERS, promised, takenOrder, TOKENS } from '../../src/game/orders';
import { UNIQUES } from '../../src/game/uniques';
import { WINGS } from '../../src/world/gen/sites/wing';
import { wear } from '../helpers/game';

const trades = { ...ORDERS, ...TOKENS };
test('受け取る二枠は実在し、同じ装備に同時に付く。場所や地金を変えただけの組を含めない', () => {
  expect(Object.keys(ORDERS).sort()).toEqual(Object.keys(WINGS).sort());
  const g = new Game({ seed:42 }), all = new Set<string>();
  let three = 0;
  for (const [zone,t] of Object.entries(trades)) {
    for (const [base,a,b] of t.stock) {
      const key = [a,b].sort().join('+');
      expect(all.has(key),zone+key).toBe(false);
      all.add(key);
      const u = BASES[base], allowed = virtuesFor(u.kind,undefined,u.fam).map(v => v.id);
      expect(allowed,zone+base).toEqual(expect.arrayContaining([a,b]));
      expect(compatible(a,[b]),key).toBe(true);
    }
    for (g.depth=0;g.depth<4;g.depth++) {
      const q = order(g,zone)!;
      for (let i=0;i<60;i++) {
        const v = delivery(g,1+(i%50),q);
        const ids = virtuesFor(v.kind,undefined,BASES[v.base].fam).map(u=>u.id);
        if (v.rank!==2 || v.base!==q.base || !q.pair.every(k=>v.virtues.includes(k)) ||
            v.virtues.some((k,n) => !ids.includes(k) || !compatible(k,v.virtues.slice(0,n)))) throw Error(zone+' '+v.virtues.join('/'));
        if (v.virtues.length===3) three++;
      }
    }
  }
  expect(all.size).toBe(108);
  expect(three).toBeGreaterThan(100);
  expect(three).toBeLessThan(500);
});

test('受け取りの順は夜を深めて一巡する。帳面を見ても他の抽選を変えず、読み直しても同じ品', () => {
  const g = new Game({ seed:1127 }), before=g.rng.state;
  for (const [zone,t] of Object.entries(trades)) {
    const keys = Array.from({ length:64 },(_,i) => {
      g.depth = i;
      return order(g,zone)!.pair.join('/');
    });
    for (let i=0;i<keys.length;i+=4) {
      expect(new Set(keys.slice(i,i+4)).size,zone).toBe(t.stock.length);
      if (i) expect(keys[i],zone).not.toBe(keys[i-1]);
    }
    expect(new Set(keys.filter((_,i)=>i%4===0)).size,zone).toBeGreaterThan(1);
  }
  expect(g.rng.state).toBe(before);
  g.depth=2; g.enter('fort'); g.flags['seen:fort']=1;
  const q = knownOrder(g,'fort');
  const restored = loadGame(saveGame(g))!;
  expect(knownOrder(restored,'fort')).toEqual(q);
  expect(ordersFor(g,promised(q!)).map(p=>p.zone)).toEqual(['fort']);
  expect(ordersFor(g,{ ...promised(q!),unique:'gatekeeper' })).toEqual([]);
  expect(ordersFor(g,{ ...promised(q!),slot:'feet',family:'rite' })).toEqual([]);
});

test('深層は着けたまま対面して初めて決まる。鍛冶の見本でよい。後付け・大群は無効。撤退で仕切り直せる', () => {
  const g = new Game({seed:123456}), zone='gallowsdeep';
  g.enter(zone);
  g.flags['seen:'+zone]=1;
  expect(knownOrder(g,zone)).toBeUndefined();
  g.flags['known:headsman']=1;
  expect(knownOrder(g,zone)?.active).toBe(false);
  const f = g.spawnPack(g.zone.packs.findIndex(p=>p.boss==='ropewife')).find(p=>p.boss)!;
  const m = f.def.moves.find(m=>m.id==='measure')!;
  wakePack(g,f);
  expect(f.recognized).toBe(false);
  wear(g,'great','weapon',pattern('headsman',10));
  expect(takenOrder(g,f)).toBeUndefined();
  g.bossReset(f);
  expect(knownOrder(g,zone)?.active).toBe(true);
  wakePack(g,f);
  expect(f.recognized).toBe(true);
  wear(g,'bow');
  expect(takenOrder(g,f)?.zone).toBe(zone);
  expect(m.when!(g,f)).toBe(false);
  f.hp=f.max*0.8;
  expect(m.when!(g,f)).toBe(true);
  f.delays.set(m.id,0);
  expect(m.when!(g,f)).toBe(false);
  f.horde=true;
  expect(takenOrder(g,f)).toBeUndefined();
});

test.each(Object.keys(trades))('%sで実際の主を倒した時に地図で掲げた品が手に入り、次の夜まで表示が消える',zone => {
  const g=new Game({seed:42}), t=trades[zone];
  g.enter(zone);
  g.flags['seen:'+zone]=1;
  if (TOKENS[zone]) {
    const id = TOKENS[zone].unique, u = UNIQUES[id];
    g.flags['known:'+u.boss]=1;
    wear(g,u.base,u.kind==='ring'?'ring1':u.kind,pattern(id,15));
  }
  const q=knownOrder(g,zone)!;
  const f=g.spawnPack(g.zone.packs.findIndex(p=>p.boss===t.boss)).find(p=>p.boss===t.boss)!;
  wakePack(g,f);
  if (ORDERS[zone]) {
    const flag='won:'+zone+'/wing';
    g.flags[flag]=1;
    expect(takenOrder(g,f)).toBeUndefined();
    expect(ordersFor(g,promised(q))).toEqual([]);
    delete g.flags[flag];
  }
  expect(takenOrder(g,f)?.active).toBe(true);
  f.hp=0; f.state='dead'; foeDied(g,f);
  const items=g.drops.flatMap(d=>d.item?[d.item]:[]);
  const it=items.at(-1)!;
  expect(it.base).toBe(q.base);
  expect(it.virtues.slice(0,2)).toEqual(q.pair);
  expect(items.filter(i=>i.rank===2)).toHaveLength(2);
  expect(knownOrder(g,zone)).toBeUndefined();
  expect(takenOrder(g,f)).toBeUndefined();
});
