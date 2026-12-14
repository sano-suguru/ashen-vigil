// 人の姿（src/art/person.ts）：どの体も、すべての姿を描ける（姿を足した時に、ある体だけ描けない抜けを出さない）。
import { describe, expect, test } from 'vitest';
import { personFigure, heroAloftPose, PERSON_POSES, type Body } from '../../src/art/person';
import { residentFigure } from '../../src/art/figures';
import { knight, hurtPose } from '../../src/art/stack/knight';

const look = { sex: 'f', age: 'adult', job: 'watchman', hair: 2, skin: 1, cloth: 3 } as const;
const kid = { sex: 'm', age: 'child', job: 'none', hair: 1, skin: 2, cloth: 0 } as const;
const BODIES: [string, Body][] = [
  ['騎士（盾）', { kind: 'knight', off: 'shield', gear: { sword: 1, armor: 0 } }],
  ['騎士（松明）', { kind: 'knight', off: 'torch', gear: { sword: 2, armor: 2 } }],
  ['武器を持つ人', { kind: 'armed', look, off: 'shield', weapon: 'spear', armor: 1, sick: false, mark: { hurt: true } }],
  ['武器を持つ子ども', { kind: 'armed', look: kid, off: 'torch', weapon: 'stick', armor: 0, sick: true, mark: {} }],
  ['務めの道具を持つ住民', { kind: 'plain', look, sick: false, mark: { bandage: true }, armor: 0 }],
  ['子ども', { kind: 'plain', look: kid, sick: false, mark: {}, armor: 0 }],
];

describe('人の姿', () => {
  test.each(BODIES)('%s は、すべての姿をどのフレームでも描ける', (_name, b) => {
    for (const pose of PERSON_POSES) for (let frame = 0; frame < 4; frame++) {
      const sp = personFigure(b, pose, { frame, step: frame * 3, hold: pose === 'work' ? 'axe' : undefined });
      expect(sp.canvas, `${pose} ${frame}`).toBeTruthy();
    }
  });
});

describe('高い所の主人公の姿', () => {
  const at = { ladder: false, climbing: false, shooting: false, hurt: false, walking: false, stone: false };
  test('上を歩いている最中に打たれても、のけぞる（地面と同じ）', () => {
    expect(heroAloftPose({ ...at, walking: true, hurt: true })).toBe('bowHurt');
    expect(heroAloftPose({ ...at, walking: true, hurt: true, stone: true })).toBe('stoneHurt');
  });
  test('射る最中・梯子や石段の途中は、打たれても止めない', () => {
    expect(heroAloftPose({ ...at, shooting: true, hurt: true })).toBe('aim');
    expect(heroAloftPose({ ...at, ladder: true, climbing: true, hurt: true })).toBe('climb');
    expect(heroAloftPose({ ...at, climbing: true, hurt: true })).toBe('stairs');
  });
});

describe('倒れ伏した姿（§45）', () => {
  test('騎士でない主人公は、倒れ伏しても鍛冶場の鎧と包帯をそのまま着ている', () => {
    const mark = { bandage: true };
    const b: Body = { kind: 'armed', look, off: 'shield', weapon: 'sword', armor: 2, sick: false, mark };
    expect(personFigure(b, 'fallen', { frame: 1, step: 4 })).toBe(residentFigure(look, 4, 'fallen', 1, false, undefined, undefined, mark, 2));
  });
});


describe('騎士の高い所ののけぞり', () => {
  test.each([['bowHurt', 'bowIdle'], ['stoneHurt', 'stoneIdle']] as const)('%s は %s と違う形で、打たれた色に染まる', (hurt, idle) => {
    expect(knight('shield', hurt, 0)).not.toEqual(knight('shield', idle, 0));
    expect(hurtPose(hurt)).toBe(true);
    expect(hurtPose(idle)).toBe(false);
  });
});
