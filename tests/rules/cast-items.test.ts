import { expect, test, vi } from 'vitest';
import { arena, foe, learn, run, wear } from '../helpers/game';
import { affects, beginCast, canSet, wornTick } from '../../src/game/accessories';
import { hitFoe, hurtHero } from '../../src/game/combat';
import { payment } from '../../src/game/hero';
import { SOLID } from '../../src/world/zone';
import { setSkill } from '../../src/game/learn';
import { WEAPONS } from '../../src/game/weapons';
import { SKILLS, SKILL_IDS } from '../../src/game/skills';

const traps = SKILL_IDS.filter(id => canSet(SKILLS[id]));
test.each(traps)('%s を設置して3秒以上待つ。残り火と血の刃は、同じ敵に重なっても最初の一撃のみ', id => {
  const g = arena(), h = g.hero, s = SKILLS[id];
  g.level = 20;
  if (s.fam in WEAPONS) wear(g, s.fam);
  wear(g, 'gauntlets', 'hands', { virtues: ['setpiece'] });
  wear(g, 'charm', 'amulet', { virtues: ['brand', 'martyr'] });
  wear(g, 'helm', 'head', { virtues: ['cross'] });
  learn(g, id);
  const before = h.hp = g.stats.hp;
  run(g, 195, i => ({ skills: i === 0 ? 1 : 0 }));
  expect(g.traps).toHaveLength(1);
  expect(h.hp).toBeLessThan(before);
  const paid = affects(s, 'martyr');
  expect(g.buffed('kindled')).toBe(false);
  expect(g.takeFx().filter(e => e.k === 'ray')).toHaveLength(0);
  const struck = foe(g, 'zombie', 100, 0, { hp: 1e6, still: true });
  for (const dx of [72, 113, 123]) foe(g, 'zombie', dx, 3, { hp: 1e6, still: true });
  run(g, 112);
  expect(g.traps).toHaveLength(0);
  expect(g.buffed('kindled')).toBe(true);
  hitFoe(g, struck, { dmg: 10, type: 'cut', basic: true }, h.x, h.y);
  expect(g.buffed('kindled')).toBe(false);
  expect(g.patches.some(p => p.kind === 'fire')).toBe(true);
  run(g, 72);
  expect(g.buffed('kindled')).toBe(false);
  expect(g.takeFx().filter(e => e.k === 'ray')).toHaveLength(paid ? 1 : 0);
});

test('空振りした技に払った血と残り火は、次の別の技に移らない', () => {
  const g = arena();
  wear(g, 'charm', 'amulet', { virtues: ['brand', 'martyr'] });
  learn(g, 'bash');
  g.hero.hp = g.stats.hp;
  run(g, 24, i => ({ skills: i === 0 ? 1 : 0 }));
  expect(g.hero.hp).toBeLessThan(g.stats.hp);
  const f = foe(g, 'zombie', 45, 0, { hp: 1e4, still: true });
  hitFoe(g, f, { skill: 'riposte', type: 'cut', dmg: 10 }, g.hero.x, g.hero.y);
  run(g, 12);
  expect(g.buffed('kindled')).toBe(false);
  expect(g.takeFx().some(e => e.k === 'ray')).toBe(false);
});

test('技の欄を入れ替えても鐘綱を引いた技が半減し、同じ技を別の欄から使ってもエコーは出ない', () => {
  const g = arena(), h = g.hero;
  g.level = 15;
  wear(g, 'ring', 'ring1', { virtues: ['echo'] });
  wear(g, 'charm', 'amulet', { virtues: ['bellrope'] });
  learn(g, 'nova', 0);
  learn(g, 'bash', 1);
  beginCast(g, SKILLS.nova, g.params[0]!);
  h.cds.nova = 4; h.cds.bash = 2;
  h.x += 70; wornTick(g, 0.1);
  setSkill(g, 1, 'nova');
  expect(g.skillBar[0]?.id).toBe('bash');
  h.x -= 70; wornTick(g, 0.1);
  expect(h.cds.nova).toBe(2);
  expect(h.cds.bash).toBe(2);
  beginCast(g, SKILLS.nova, g.params[1]!);
  h.cds.nova = 0;
  wornTick(g, 0.1);
  expect(g.buffed('bellrope')).toBe(false);
  expect(beginCast(g, SKILLS.nova, g.params[1]!).echo).toBe(0);
  expect(beginCast(g, SKILLS.bash, g.params[0]!).echo).toBe(1);
});

test('範囲集中と範囲拡大を別々に装備すると、技を休んだ後だけ広がる', () => {
  const g = arena();
  wear(g, 'ring', 'ring1', { virtues: ['radius'] });
  wear(g, 'charm', 'amulet', { virtues: ['miniature'] });
  learn(g, 'nova');
  const p = g.params[0]!;
  expect(p.area).toBeCloseTo(0.6);
  const after = beginCast(g, SKILLS.nova, p);
  expect(after.area).toBeCloseTo(0.87);
  expect(after.dmg).toBeCloseTo(1.4);
  expect(beginCast(g, SKILLS.nova, p).area).toBeCloseTo(0.6);
  run(g, 185);
  expect(beginCast(g, SKILLS.nova, p).area).toBeCloseTo(0.87);
});

test('護りが割れた傷で硝子の護りも出る。元の祈りの反撃は待たせず一度だけ', () => {
  const g = arena(), h = g.hero;
  wear(g, 'mail', 'body', { virtues: ['window'] });
  learn(g, 'aegis');
  h.hp = g.stats.hp;
  const f = foe(g, 'zombie', -50, 0, { hp: 1e5, still: true });
  run(g, 20, i => ({ skills: i === 0 ? 1 : 0 }));
  expect(h.ward).toBeGreaterThan(0);
  h.hp = g.stats.hp * 0.52;
  hurtHero(g, g.stats.hp * 0.54, 'cut', f.x, f.y, { foe: f });
  expect(g.takeFx().filter(e => e.art === 'aegisBreak')).toHaveLength(1);
  expect(f.hp).toBeLessThan(f.max);
  expect(h.ward).toBeCloseTo(g.stats.hp * 0.30);
  expect(g.onWardBreak).toBeNull();
});

test('移動と防御では待ち伏せを空費しない。地面に残る火を直接の一撃と数えない', () => {
  const g = arena();
  wear(g, 'boots', 'feet', { virtues: ['sentry'] });
  learn(g, 'riposte');
  run(g, 70);
  run(g, 10, i => ({ skills: i === 0 ? 1 : 0 }));
  expect(g.hero.cds.riposte).toBeGreaterThan(0);
  expect(g.hero.cds['v.sentry']).toBeFalsy();
  for (const id of ['snatch', 'bite', 'wallop']) {
    expect(affects(SKILLS.firewalk, id)).toBe(false);
    expect(affects(SKILLS.flurry, id)).toBe(true);
  }
});

test.each(['volley', 'sending'])('%s を十字撃ちしてエコーと待ち伏せを重ねる。広がりと正面の総威力を保ち、同じ敵の上で分裂を繰り返さない', id => {
  const g = arena(), s = SKILLS[id];
  g.level = 15;
  wear(g, s.fam, 'weapon', { virtues: ['fan', 'fork', 'drill'] });
  wear(g, 'helm', 'head', { virtues: ['cross'] });
  wear(g, 'ring', 'ring1', { virtues: ['echo'] });
  wear(g, 'boots', 'feet', { virtues: ['sentry'] });
  learn(g, id); learn(g, 'smite', 1);
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3;
    foe(g, 'zombie', Math.cos(a) * 74, Math.sin(a) * 74, { still: true, hp: 1e6 });
  }
  run(g, 78, t => ({ skills: t ? 0 : 2 }));
  const base = g.params[0]!, power = g.power(base.type, s.fam, s.tags) * base.dmg * s.mult;
  const shoot = vi.spyOn(g, 'shoot');
  run(g, 210, t => ({ skills: t ? 0 : 1 }));
  const shots = shoot.mock.results.map(q => q.value as ReturnType<typeof g.shoot>);
  const first = shots.filter(o => o.hit.skill === id);
  expect(first).toHaveLength(4 * 4 + 4 + 4);
  expect(first.slice(0, 4).reduce((n, q) => n + q.hit.dmg, 0)).toBeCloseTo(7 * power * 0.6);
  expect(first[16].hit.dmg).toBeCloseTo(first[0].hit.dmg * 0.5);
  expect(first[20].hit.dmg).toBeCloseTo(first[0].hit.dmg);
  expect(first.every(q => q.splitSpots === first[0].splitSpots)).toBe(true);
  const n = first[0].splitSpots!.size;
  expect(n).toBeGreaterThan(0);
  expect(n).toBeLessThanOrEqual(3);
  expect(shots.length - first.length).toBe(n * 2);
  expect(g.shots).toHaveLength(0);
});

test('大矢の罠を置き、高い武器に持ち替えても、その場には仕掛けた弓の一本が残る', () => {
  const g = arena(), s = SKILLS.volley;
  wear(g, 'bow', 'weapon', { virtues: ['stake', 'bank'] });
  wear(g, 'gauntlets', 'hands', { virtues: ['setpiece'] });
  learn(g, s.id);
  const base = g.params[0]!, dmg = g.power(base.type, s.fam, s.tags) * base.dmg * s.mult * 2.35;
  run(g, 55, t => ({ skills: t ? 0 : 1 }));
  expect(g.traps).toHaveLength(1);
  wear(g, 'mace', 'weapon', { level: 26 });
  const shoot = vi.spyOn(g, 'shoot');
  foe(g, 'zombie', 104, 0, { still: true, hp: 1e6 });
  run(g, 20);
  expect(shoot).toHaveBeenCalledTimes(1);
  const q = shoot.mock.results[0].value;
  expect(q.look).toBe('greatarrow');
  expect(q.banks).toBeGreaterThan(0);
  expect(q.hit.dmg).toBeCloseTo(dmg);
});

test.each([[], ['fan'], ['stake']].map(virtues => ({ virtues })))('十字撃ちの連ね矢は、照準の先の一体を射抜く $virtues', ({ virtues }) => {
  const g = arena();
  wear(g, 'bow', 'weapon', { virtues });
  wear(g, 'helm', 'head', { virtues: ['cross'] });
  learn(g, 'volley');
  for (const a of [0.72, 2.6, 4.1]) foe(g, 'zombie', Math.cos(a) * 78, Math.sin(a) * 78, { still: true, hp: 1000 });
  const f = foe(g, 'zombie', 278, 0, { still: true, hp: 1000 });
  run(g, 48, t => ({ ax: f.x, ay: f.y, skills: t ? 0 : 1 }));
  expect(g.hero.cds['v.cross']).toBeGreaterThan(1);
  expect(f.hp).toBeLessThan(1000);
});

test('血の刃は最初の手に一度だけ。別の技も次の八秒間は気力で出せる', () => {
  const g = arena(), h = g.hero;
  wear(g, 'bow');
  wear(g, 'charm', 'amulet', { virtues: ['martyr'] });
  learn(g, 'volley', 0); learn(g, 'longshot', 1);
  h.hp = g.stats.hp; h.spirit = g.stats.spirit;
  const before = h.spirit;
  expect(payment(g, 0)).toBe('blood');
  expect(payment(g, 1)).toBe('blood');
  run(g, 1, { skills: 1 });
  const after = h.hp;
  expect(after).toBeLessThan(g.stats.hp);
  expect(h.spirit).toBe(before);
  expect(payment(g, 1)).toBe('');
  run(g, 75);
  run(g, 1, { skills: 2 });
  expect(h.act?.skill).toBe('longshot');
  expect(h.hp).toBeGreaterThanOrEqual(after);
  expect(h.spirit).toBeLessThan(before);
  run(g, 400);
  expect(payment(g, 0)).toBe('');
  run(g, 6);
  expect(payment(g, 0)).toBe('blood');
  h.hp = g.stats.hp * 0.699;
  expect(payment(g, 0)).toBe('');
});

test('戻る血の刃は最初に当たった場所から走る。横に動いて列を選べるが、石壁の向こうへは届かない', () => {
  for (const mode of ['stay', 'move', 'wall']) {
    const g = arena(), h = g.hero, z = g.zone;
    wear(g, 'bow');
    wear(g, 'charm', 'amulet', { virtues: ['martyr'] });
    learn(g, 'longshot');
    h.hp = g.stats.hp;
    const target = (x: number, y: number) => foe(g, 'zombie', x, y, { still: true, hp: 700 });
    const far = target(140, 0), center = target(64, 0), side = target(64, 50);
    const { firstHit } = beginCast(g, SKILLS.longshot, g.params[0]!);
    hitFoe(g, far, { dmg: 10, type: 'pierce', skill: 'longshot', firstHit }, h.x, h.y);
    expect(firstHit?.blood).toBe(0);
    far.y -= 65;
    if (mode === 'wall') for (let i = -96; i <= 96; i += 4) z.nav[z.cellOf(h.x + 96, h.y + i)] = SOLID;
    run(g, 16);
    expect(g.takeFx().filter(e => e.k === 'ray')).toHaveLength(0);
    if (mode !== 'stay') h.y += 91;
    run(g, 16);
    expect(center.hp < 700, mode).toBe(mode === 'stay');
    expect(side.hp < 700, mode).toBe(mode === 'move');
    const rays = g.takeFx().filter(e => e.k === 'ray');
    expect(rays).toHaveLength(1);
    if (mode === 'wall') expect(rays[0].r).toBeLessThan(62);
  }
});

test('遠くの敵を引き寄せても火種は残る。元の足場を通る次の敵を通常攻撃で燃やせる', () => {
  const g = arena(), h = g.hero;
  g.level = 20;
  wear(g, 'charm', 'amulet', { virtues: ['brand'] });
  wear(g, 'gauntlets', 'hands', { virtues: ['snatch'] });
  learn(g, 'smite');
  const f = foe(g, 'zombie', 100, 0, { still: true, hp: 1e5 });
  run(g, 30, i => ({ skills: i === 0 ? 1 : 0 }));
  expect(g.buffed('kindled')).toBe(true);
  expect(f.x).toBeLessThan(g.works.kindX - 60);
  const swing = { type: 'cut', basic: true, step: 0, dmg: 10 } as const;
  hitFoe(g, f, swing, h.x, h.y);
  expect(g.patches.some(p => p.kind === 'fire')).toBe(false);
  const next = foe(g, 'zombie', 111, 10, { still: true, hp: 1e5 });
  hitFoe(g, next, swing, h.x, h.y);
  expect(g.patches.filter(p => p.kind === 'fire')).toHaveLength(1);
  expect(g.buffed('kindled')).toBe(false);
});

test.each([true, false])('血の刃が返る前に壁激突で敵を飛ばした時、壁際に留まった敵だけを斬り返す（壁あり %s）', wall => {
  const g = arena(), h = g.hero;
  g.level = 20;
  wear(g, 'charm', 'amulet', { virtues: ['martyr'] });
  wear(g, 'gauntlets', 'hands', { virtues: ['wallop'] });
  learn(g, 'smite');
  h.hp = g.stats.hp;
  const f = foe(g, 'zombie', 100, 0, { still: true, hp: 1e5 });
  if (wall) for (let i = -4; i <= 4; i++) g.zone.nav[g.zone.cellOf(h.x + 120, h.y + i * 8)] = SOLID;
  run(g, 28, i => ({ skills: i === 0 ? 1 : 0 }));
  const hp = f.hp;
  expect(g.takeFx().some(e => e.k === 'clot')).toBe(true);
  expect(f.x - h.x < 120).toBe(wall);
  run(g, 12);
  expect(g.takeFx().filter(e => e.k === 'ray' && e.text === 'martyr')).toHaveLength(1);
  expect(f.hp < hp).toBe(wall);
});

test('刃と血の塊が重なる相手も一度。壁を挟んだ敵には塊が触れても斬らない', () => {
  const g = arena(), h = g.hero;
  g.level = 20;
  wear(g, 'charm', 'amulet', { virtues: ['martyr'] });
  learn(g, 'smite');
  h.hp = g.stats.hp;
  const f = foe(g, 'zombie', 102, 0, { still: true, hp: 1e5 });
  run(g, 20, i => ({ skills: i === 0 ? 1 : 0 }));
  const clot = g.takeFx().find(e => e.k === 'clot')!;
  expect(clot.x).toBeCloseTo(h.x + 102);
  g.zone.nav[g.zone.cellOf(h.x + 106, h.y)] = SOLID;
  f.x = h.x + 96; f.vx = 0;
  const far = foe(g, 'zombie', 119, 0, { still: true, hp: 1e5 });
  expect(far.x - clot.x).toBeLessThan(clot.r! + far.r);
  expect(g.zone.sees(clot.x, clot.y, far.x, far.y)).toBe(false);
  run(g, 13);
  expect(g.takeFx().filter(e => e.k === 'hit').map(e => e.id)).toEqual([f.id]);
  expect(far.hp).toBe(far.max);
});

test.each([
  ['volley', 'bow', 5, 3], ['sending', 'rite', 5, 3], ['longshot', 'bow', 1, 1],
  ['crush', 'mace', 1, 1], ['bash', 'sword', 1, 1], ['wave', 'great', 1, 1],
  ['sweep', 'great', 1, 1], ['pierce', 'spear', 1, 1], ['lance', 'sword', 1, 1],
] as const)('%s の十字撃ち。足元の一体は一方向分だけ受け、他の向きを塞がない', (id, base, full, side) => {
  for (const cross of [false, true]) {
    const g = arena();
    g.level = 25;
    wear(g, base);
    if (cross) wear(g, 'helm', 'head', { virtues: ['cross'] });
    wear(g, 'ring', 'ring1', { virtues: ['radius'] });
    learn(g, id);
    const target = (x: number, y: number) => foe(g, 'zombie', x, y, { still: true, hp: 1e6 });
    const near = target(4, 0), flank = [target(0, 61), target(0, -61), target(-61, 0)];
    const hits: number[] = [];
    g.probe = (f, hit) => { if (hit?.skill === id) hits.push(f.id); };
    run(g, 92, t => ({ skills: t ? 0 : 1 }));
    expect(hits.filter(n => n === near.id), '十字撃ち ' + cross).toHaveLength(cross ? side : full);
    if (cross) expect(flank.filter(f => hits.includes(f.id))).toHaveLength(3);
  }
});

test.each(['fan', 'stake'])('十字撃ちと設置。罠の上にいる敵が四方の矢を飲み込まない（%s）', id => {
  const g = arena();
  g.level = 20;
  wear(g, 'bow', 'weapon', { virtues: [id, 'hound'] });
  wear(g, 'helm', 'head', { virtues: ['cross'] });
  wear(g, 'gauntlets', 'hands', { virtues: ['setpiece'] });
  wear(g, 'ring', 'ring1', { virtues: ['radius'] });
  learn(g, 'volley');
  const target = (x: number, y: number) => foe(g, 'zombie', x, y, { still: true, hp: 1e6 });
  const near = target(104, 0), flank = [target(70, 0), target(58, 60), target(58, -60)];
  const hits: number[] = [];
  g.probe = (f, hit) => { if (hit?.skill === 'volley') hits.push(f.id); };
  run(g, 145, t => ({ skills: t ? 0 : 1, ax: 2148, ay: 2048 }));
  expect(g.hero.cds['v.cross']).toBeGreaterThan(0);
  expect(hits.filter(n => n === near.id)).toHaveLength(id === 'fan' ? 4 : 1);
  expect(flank.some(f => hits.includes(f.id))).toBe(true);
});

test('骨片は一度に崩れた群れから五つだけ。二人まで貫き、同じ敵には一度、手前の敵には当たらない', () => {
  const g = arena(), h = g.hero;
  wear(g, 'gauntlets', 'hands', { virtues: ['shards'] });
  const target = (x: number, y: number) => foe(g, 'zombie', x, y, { still: true, hp: 1e6 });
  const a = target(42, 0), before = target(31, 0), rear = target(56, 0);
  const crowd = Array.from({ length: 48 }, (_, i) => target(77 + 14 * Math.floor(i / 8), (i % 8 - 4) * 14));
  const hit = (f: typeof a) => hitFoe(g, f, { dmg: 3, type: 'cut' }, h.x, h.y);
  run(g, 1);
  const ids: number[] = [];
  g.probe = (f, q) => { if (q?.far && q.type === 'pierce') ids.push(f.id); };
  hit(a);
  for (const f of crowd) hit(f);
  expect(g.shots).toHaveLength(5);
  run(g, 33);
  expect(ids).not.toContain(a.id);
  expect(ids).not.toContain(before.id);
  expect(ids).toContain(rear.id);
  expect(ids.length).toBeGreaterThan(5);
  expect(ids.length).toBeLessThanOrEqual(10);
  expect(new Set(ids).size).toBe(ids.length);
  hit(a);
  expect(g.shots).toHaveLength(0);
  hit(before);
  expect(g.shots).toHaveLength(5);
});
