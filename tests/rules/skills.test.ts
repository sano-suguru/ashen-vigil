// 技・変化・固有装備・能力・穢れ：どの組み合わせも動き、付けた物が技の動きを変える。
import { describe, expect, test } from 'vitest';
import { arena, foe, learn, run, wear } from '../helpers/game';
import { SKILLS, SKILL_IDS } from '../../src/game/skills';
import { MODS, MOD_IDS } from '../../src/game/mods';
import { UNIQUES, UNIQUE_IDS } from '../../src/game/uniques';
import { makeItem, SLOTS } from '../../src/game/gear';
import { kill } from '../../src/game/combat';
import { TALENT_LIST } from '../../src/game/talents';
import { skillReady } from '../../src/game/hero';
import { TAINT_IDS } from '../../src/game/taints';
import type { Family, Foe } from '../../src/game/types';
import type { Game } from '../../src/game/game';

const BASE: Record<string, string> = { sword: 'sword', great: 'great', spear: 'spear', mace: 'mace', bow: 'bow', rite: 'rite' };
/** 技を敵の輪の中で使い、与えた傷と起きた合図を返す。 */
function cast(id: string, set: (g: Game) => void = () => undefined, ticks = 200): { dealt: number; trace: string; g: Game } {
  const g = arena(), s = SKILLS[id]; g.level = 20;
  if (BASE[s.fam]) wear(g, BASE[s.fam]);
  learn(g, id); set(g); g.refresh();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283, d = i % 2 ? 40 : 95; foe(g, 'zombie', Math.cos(a) * d, Math.sin(a) * d, { still: true, hp: 1e5 }); }
  // 死者を起こす技のための亡骸と、消える技のための的。
  const weak: Foe[] = [];
  for (let i = 0; i < 8; i++) { const f = foe(g, 'zombie', 26 + (i % 4) * 9, i < 4 ? 14 : -14, { hp: 1e5, still: true }); if (i > 4) weak.push(f); else f.hp = 0, kill(g, f, { mult: 1, type: 'cut' } as never, 0); }
  run(g, 20, { attack: true });
  for (const f of weak) f.hp = 1;
  g.hero.spirit = g.stats.spirit = 999; g.hero.cds = {}; g.takeFx();
  const parts: string[] = [], d0 = g.tally.dealt;
  for (let i = 0; i < ticks; i++) { g.hero.spirit = 999; g.hero.hp = g.stats.hp * 0.5; run(g, 1, { skills: i < 60 ? 1 : 0 }); if (id === 'riposte' && i === 6) foe(g, 'skeleton', 22); for (const e of g.takeFx()) if (e.k !== 'hit') parts.push(`${e.k}${e.r ? Math.round(e.r) : ''}`); parts.push(`${Math.round((g.hero.cds[id] ?? 0) * 10)}/${Math.round(g.hero.hp * 10)}/${g.shots.length}/${g.patches.length}/${g.allies.length}`); }
  return { dealt: g.tally.dealt - d0, trace: parts.join(), g };
}

test('完成の条件：技は 36 種以上、技を変える固有装備は 40 種以上、武器 6 系統と力 3 系統', () => {
  expect(SKILL_IDS.length).toBeGreaterThanOrEqual(36);
  expect(UNIQUE_IDS.filter((u) => UNIQUES[u].skill && UNIQUES[u].tweak).length).toBeGreaterThanOrEqual(40);
  expect(new Set(SKILL_IDS.map((s) => SKILLS[s].fam)).size).toBe(9);
});

describe('技', () => {
  test.each(SKILL_IDS)('%s は使え、何かが起きる', (id) => {
    const r = cast(id);
    expect(r.g.hero.cds[id] !== undefined || r.trace.length > 0).toBe(true);
    if (!['oil', 'smoke', 'aegis', 'raise', 'shadow', 'warcry', 'riposte', 'warden', 'vault'].includes(id)) expect(r.dealt, id).toBeGreaterThan(0);
  });
  test('付けられる変化はどれも、付けた技の働きを変える', () => {
    const dull: string[] = [];
    for (const m of MOD_IDS) {
      const fits = SKILL_IDS.filter((s) => MODS[m].fit(SKILLS[s]));
      expect(fits.length, m).toBeGreaterThan(1);
      const works = (id: string): boolean => { const long = m === 'linger' ? 900 : 200, base = cast(id, undefined, long), on = cast(id, (g) => { g.skillMods[id] = [m]; g.skillBar[0] = { id, mods: [m] }; }, long); return base.trace !== on.trace || Math.abs(base.dealt - on.dealt) >= 1; };
      if (!fits.some(works)) dull.push(m);
    }
    expect(dull).toEqual([]);
  });
  test('固有装備はどれも、名指しの技の動きを変える', () => {
    const dull: string[] = [];
    for (const u of UNIQUE_IDS) {
      const d = UNIQUES[u]; if (!d.skill) continue;
      const wearU = (g: Game): void => { const it = makeItem(g.rng, { level: 1, unique: u }); it.affixes = []; if (d.kind !== 'weapon' || d.base === BASE[SKILLS[d.skill!].fam]) g.gear[d.kind === 'ring' ? 'ring1' : d.kind as 'head'] = it; };
      const base = cast(d.skill), on = cast(d.skill, wearU);
      if (base.trace === on.trace && Math.abs(base.dealt - on.dealt) < 1) dull.push(`${u}（${d.skill}）`);
    }
    expect(dull).toEqual([]);
  });
});

test('能力と穢れは、どれを取っても戦える', () => {
  for (const t of TALENT_LIST) { const g = arena(); g.talents[t.id] = 1; g.refresh(); foe(g, 'zombie', 26); run(g, 40, { attack: true, dodge: false }); expect(g.stats.hp).toBeGreaterThan(20); }
  for (const t of TAINT_IDS) { const g = arena(); g.gear.weapon!.taint = t; g.refresh(); foe(g, 'zombie', 26); run(g, 40, { attack: true }); expect(g.stats.hp).toBeGreaterThan(10); }
});

test('武器の技は、その武器を持つ間だけ使える。力の技はどの武器でも使える', () => {
  for (const f of Object.keys(BASE) as Family[]) { const g = arena(); g.level = 30; wear(g, 'sword'); const id = SKILL_IDS.find((s) => SKILLS[s].fam === f)!; learn(g, id); expect(skillReady(g, 0) === 'weapon', f).toBe(f !== 'sword'); }
  const g = arena(); wear(g, 'bow'); learn(g, 'torch'); expect(skillReady(g, 0)).toBe('');
});

test('分かれる・飛び移る・並ぶ・掴まれないと書いた品は、その通りに動く', () => {
  const got = (skill: string, uniq: string | null): Game => { const g = arena(); g.level = 30; if (BASE[SKILLS[skill].fam]) wear(g, BASE[SKILLS[skill].fam]); learn(g, skill); if (uniq) { const u = makeItem(g.rng, { level: 30, unique: uniq }); g.gear[SLOTS.find((s) => s.kind === u.kind)!.slot] = u; g.refresh(); } g.hero.spirit = 500; return g; };
  const mire = (u: string | null): number => { const g = got('mire', u); run(g, 40, (i) => ({ skills: i === 1 ? 1 : 0 })); return g.patches.filter((p) => p.kind === 'rot').length; };
  expect(mire(null)).toBe(1); expect(mire('broodshell')).toBe(3);
  const bells = (u: string | null): number => { const g = got('knell', u); run(g, 60, (i) => ({ skills: i === 1 ? 1 : 0 })); return g.patches.filter((p) => p.kind === 'bell').length; };
  expect(bells(null)).toBe(1); expect(bells('lastbreath')).toBe(3);
  const fire = (u: string | null): number => { const g = got('torch', u); const f = [0, 1, 2, 3].map((i) => foe(g, 'zombie', 100 + i * 110, 0, { still: true, hp: 9e9 })); run(g, 150, (i) => ({ skills: i === 1 ? 1 : 0 })); return f.filter((q) => q.hp < q.max).length; };
  expect(fire(null)).toBe(1); expect(fire('nightlight')).toBe(4);
  const veil = (u: string | null): number => { const g = got('lunge', u); let n = 0; for (let i = 0; i < 60; i++) { run(g, 1, { skills: i === 1 ? 1 : 0 }); if (g.hero.ghost > 0) n++; } return n; };
  expect(veil(null)).toBe(0); expect(veil('erasedname')).toBeGreaterThan(30);
});
test('骨割りは、主の崩れを一発で一部だけ使う（使い切らず、動けないままにもしない）', () => {
  const left = (n: number): number => { const g = arena(); g.level = 20; wear(g, 'mace'); learn(g, 'break'); const f = foe(g, 'headsman', 30, 0, { rank: 3, hp: 1e7, still: true }); f.poise = f.poiseMax = 1e7; f.state = 'stagger'; f.stateT = 2.2; let used = 0;
    for (let i = 0; i < 30; i++) { const t = f.stateT; run(g, 1, { skills: i === 0 && n ? 1 : 0 }); if (t - f.stateT > 0.5) used++; } expect(used).toBe(n); return f.state === 'stagger' ? f.stateT : 0; };
  const idle = left(0), one = left(1); expect(one).toBeGreaterThan(0); expect(one).toBeLessThan(idle - 1);
});
