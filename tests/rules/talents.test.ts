import { expect, test } from 'vitest';
import { arena, learn, run, wear } from '../helpers/game';
import { Game } from '../../src/game/game';
import { saveGame, loadGame } from '../../src/game/save';
import { LEVEL_CAP } from '../../src/game/scale';
import { deepen } from '../../src/game/spots';
import { TALENT_CAP, pointTotal, grantPoint, TALENT_LIST, LINES, TIER_NEED, canDrop, canTake, dependsOnPoint, missingPoints } from '../../src/game/talents';
import { forecast } from '../../src/game/skill-forecast';
import { trapPower } from '../../src/game/base';
import { SKILL_IDS, SKILLS } from '../../src/game/skills';

function plain() {
  const g = arena();
  g.level = 21;
  g.gear = {};
  g.talents = {};
  g.rites = [];
  const bow = wear(g, 'bow', 'weapon', { level: 15, rank: 0, affixes: [], virtues: [] });
  return { g, bow };
}

test('仕掛けの2割は一度だけ。掘り返しは起こした骸、虎挟みの遺品の補正は設置技にだけ働く', () => {
  const { g, bow } = plain();
  const base = SKILL_IDS.map(id => forecast(g, id).near), before = trapPower(g,1);
  for (const t of ['traps', 'graves', 'far', 'both']) {
    g.talents = t === 'both' ? { traps:1, graves:1 } : t === 'far' ? {} : { [t]:1 };
    bow.affixes = t === 'far' ? [['far',25]] : [];
    g.refresh();
    for (const [i,id] of SKILL_IDS.entries()) {
      const tags = SKILLS[id].tags, placed = tags.includes('patch');
      let k = 1;
      if ((t === 'traps' || t === 'both') && (placed || tags.includes('ally'))) k *= 1.2;
      if ((t === 'graves' || t === 'both') && id === 'raise') k *= 1.3;
      if (t === 'far' && placed) k *= 1.25;
      expect(forecast(g,id).near, t+' '+id).toBeCloseTo(base[i]*k, 6);
    }
    expect(trapPower(g,1)).toBeCloseTo(before * (t === 'both' || t === 'traps' ? 1.08 : 1));
  }
});

test('掘り返しは骸の攻撃と体力を実際に1.3倍にする。守り人の影と拠点は変わらない', () => {
  function raise(graves: number, id: string) {
    const { g } = plain();
    g.talents = { graves, traps:1 };
    g.bodies.push({ id:g.nextId(), x:g.hero.x+80, y:g.hero.y, t:1, heading:0, dir:0, used:false, tint:0, scale:1, rank:0, kind:'skeleton' });
    learn(g,id);
    const dmg = forecast(g,id).near;
    run(g,34,i=>({ skills:+!i }));
    expect(g.allies).toHaveLength(1);
    const [a] = g.allies;
    expect(a.hit.dmg).toBeCloseTo(dmg);
    return { dmg:a.hit.dmg, hp:a.max, post:trapPower(g,3) };
  }
  for (const id of ['raise','warden']) {
    const before = raise(0,id), after = raise(1,id), k = id === 'raise' ? 1.3 : 1;
    expect(after.dmg).toBeCloseTo(before.dmg*k);
    expect(after.hp).toBeCloseTo(before.hp*k);
    expect(after.post).toBe(before.post);
  }
});

test('どの列の振り分けでも、外せない時に示す能力は1点戻せる。振り直して行き止まりにならない', () => {
  const reached = new Set<string>();
  for (const { id } of LINES) {
    const list = TALENT_LIST.filter(t => t.line === id);
    const points: Record<string, number> = {};
    const total = (tier: number) => list.reduce((n,t) => n + (t.tier < tier ? points[t.id] : 0), 0);
    const valid = () => list.every(t => !points[t.id] || total(t.tier) >= TIER_NEED[t.tier]);
    function walk(i: number) {
      if (i < list.length) {
        const t = list[i];
        for (let n = 0; n <= t.max; n++) { points[t.id] = n; walk(i+1); }
        return;
      }
      if (!valid()) return;
      for (const t of list) {
        const n = points[t.id], lack = Math.max(0, TIER_NEED[t.tier] - total(t.tier));
        expect(missingPoints(points,t)).toBe(lack);
        expect(canTake(points,t)).toBe(n < t.max && !lack);
        if (!n) { expect(canDrop(points,t)).toBe(false); continue; }
        if (n === t.max) reached.add(t.id);
        points[t.id]--;
        const returns = valid();
        points[t.id]++;
        expect(canDrop(points,t)).toBe(returns);
        const first = dependsOnPoint(points,t);
        if (returns) expect(first).toBeUndefined();
        else {
          expect(first?.tier).toBeGreaterThan(t.tier);
          expect(first?.line).toBe(t.line);
          expect(canDrop(points,first!)).toBe(true);
        }
      }
    }
    walk(0);
  }
  expect(reached.size).toBe(TALENT_LIST.length);
});

test('何度振り直しても、使った点と残した点の合計に対して上限が掛かる', () => {
  const g = arena();
  expect(TALENT_LIST.reduce((n,t) => n+t.max,0)).toBe(59);
  for (let i=1;i<=TALENT_CAP;i++) {
    expect(grantPoint(g)).toBe(i);
    if (i%3) {
      const t = TALENT_LIST.find(t => canTake(g.talents,t))!;
      g.talents[t.id] = (g.talents[t.id] ?? 0)+1; g.points--;
    }
    expect(pointTotal(g)).toBe(i);
  }
  expect(g.points).toBe(12);
  expect(grantPoint(g)).toBe(0);
  for (let i=0;i<24;i++) {
    const t = TALENT_LIST.find(t => canDrop(g.talents,t))!;
    g.talents[t.id]--; g.points++;
    expect(grantPoint(g)).toBe(0);
    expect(pointTotal(g)).toBe(TALENT_CAP);
  }
  expect(g.points).toBe(TALENT_CAP);
});

test('防衛とレベル上昇が重なっても上限を越えない。先の土地と戦利品は残る', () => {
  const g = new Game({seed:41});
  g.enter('home');
  g.flags['slain:rider'] = 1;
  g.plan = {day:g.day,kind:'herd',roads:[0,1],lead:null,big:false};
  g.talents = {marrow:3, plate:2};
  g.points = TALENT_CAP-6;
  g.beginHorde(); g.takeFx();
  g.endHorde(true);
  const fx = g.takeFx();
  expect(fx.find(e => e.k==='hordewon')?.talent).toBe(TALENT_CAP);
  expect(fx.some(e => e.k==='levelup')).toBe(true);
  expect(fx.filter(e => e.k==='levelup').every(e => e.talent===0)).toBe(true);
  expect(pointTotal(g)).toBe(TALENT_CAP);
  expect(g.flags['land:marsh']).toBe(1);
  expect(g.drops.filter(d=>d.item)).toHaveLength(4);
  const copy = loadGame(saveGame(g))!;
  deepen(copy);
  expect(pointTotal(copy)).toBe(TALENT_CAP);
  const hp = copy.stats.hp;
  copy.gainXp(1e8);
  expect(copy.level).toBe(LEVEL_CAP);
  expect(copy.stats.hp).toBeGreaterThan(hp);
  expect(pointTotal(copy)).toBe(TALENT_CAP);
  copy.plan = {day:copy.day,kind:'herd',roads:[0,1],lead:null,big:false};
  copy.beginHorde(); copy.takeFx(); copy.endHorde(true);
  expect(copy.takeFx().find(e=>e.k==='hordewon')?.talent).toBe(0);
  expect(pointTotal(copy)).toBe(TALENT_CAP);
  expect(copy.drops.filter(d=>d.item)).toHaveLength(4);
  for (const d of copy.drops) if (d.item) expect(d.item.level).toBe(LEVEL_CAP);
});

test('最初から未使用のままレベル50に上げても、最後の能力点がいつ得られたか分かる', () => {
  const g = arena();
  g.gainXp(1e8);
  const got = g.takeFx().filter(e=>e.k==='levelup');
  expect(got).toHaveLength(LEVEL_CAP-1);
  expect(got.filter(e=>e.talent).map(e=>e.talent)).toEqual(Array.from({length:TALENT_CAP},(_,i)=>i+1));
  expect(g.points).toBe(36);
});
