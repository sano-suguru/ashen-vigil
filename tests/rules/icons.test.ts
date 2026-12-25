import { expect, test } from 'vitest';
import { BASES } from '../../src/game/gear';
import { MODS } from '../../src/game/mods';
import { SKILLS } from '../../src/game/skills';
import { TALENTS } from '../../src/game/talents';
import { UNIQUES } from '../../src/game/uniques';
import { Brush } from '../../src/ui/brush';
import { MARKED } from '../../src/ui/marks';
import { NAMED } from '../../src/ui/named-art';
import { field, SKILL } from '../../src/ui/skill-art';
import { WEAR } from '../../src/ui/wear-art';
import { WEAPON } from '../../src/ui/weapon-art';

test('技・装備・変化・能力のすべてに絵があり、持ち主のない絵が残っていない', () => {
  const same = (a: readonly string[], b: readonly string[]): void => expect([...a].sort()).toEqual([...b].sort());
  same(Object.keys(SKILL), Object.keys(SKILLS)); same(MARKED.mods, Object.keys(MODS)); same(MARKED.talents, Object.keys(TALENTS));
  const bases = Object.entries(BASES), arms = bases.flatMap(([, b]) => (b.fam ? [0, 1, 2, 3].map((g) => `${b.fam}${g}`) : []));
  same(Object.keys(WEAR), bases.filter(([, b]) => !b.fam).map(([k]) => k)); same([...Object.keys(WEAPON), ...Object.keys(NAMED)], [...arms, ...Object.keys(UNIQUES)]);
});

test('技の絵は枠いっぱいに一つの形を置き、灰色にしても地から浮く', () => {
  const lum = (c: number): number => (c >> 16) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11;
  for (const [id, s] of Object.entries(SKILLS)) {
    const back = new Brush(26), p = new Brush(26); field(back, s.fam); field(p, s.fam); SKILL[id](p); let x0 = 26, x1 = 0, y0 = 26, y1 = 0, bright = 0, on = 0;
    p.px.forEach((c, i) => { if (c === back.px[i]) return; const x = i % 26, y = (i / 26) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); on++; if (lum(c) > lum(back.px[12 + 12 * 26]) + 45) bright++; });
    expect(Math.max(x1 - x0, y1 - y0), `${s.name} の大きさ`).toBeGreaterThanOrEqual(21); expect(bright / on, `${s.name} の明暗の差`).toBeGreaterThan(0.25);
  }
});
