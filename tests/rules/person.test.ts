// 人の姿（src/art/person.ts）：どの体も、すべての姿を描ける（姿を足した時に、ある体だけ描けない抜けを出さない）。
import { describe, expect, test, vi } from 'vitest';
import { personFigure, heroAloftPose, PERSON_POSES, type Body } from '../../src/art/person';
import { Tile } from '../../src/render/atlas';
import { beginFrame, clearFigures, residentFigure } from '../../src/art/figures';
import { knight, hurtPose, deadKnight, knTrail } from '../../src/art/stack/knight';
import { resident, resTrail, rigFor } from '../../src/art/stack/resident';
import { hero } from '../../src/art/stack/hero';
import { frameOf } from '../../src/art/stack/resmats';
import { Part, type Model } from '../../src/art/stack/kit';

const look = { sex: 'f', age: 'adult', job: 'watchman', hair: 2, skin: 1, cloth: 3 } as const;
const kid = { sex: 'm', age: 'child', job: 'none', hair: 1, skin: 2, cloth: 0 } as const;
const BODIES: [string, Body][] = [
  ['騎士（大剣）', { kind: 'knight', off: 'both', gear: { sword: 0, armor: 1 } }],
  ['大剣を持つ人', { kind: 'armed', look, off: 'both', weapon: 'sword', armor: 1, sick: false, mark: {} }],
  ['騎士（盾）', { kind: 'knight', off: 'shield', gear: { sword: 1, armor: 0 } }],
  ['騎士（松明）', { kind: 'knight', off: 'torch', gear: { sword: 2, armor: 2 } }],
  ['武器を持つ人', { kind: 'armed', look, off: 'shield', weapon: 'spear', armor: 1, sick: false, mark: { hurt: true } }],
  ['武器を持つ子ども', { kind: 'armed', look: kid, off: 'torch', weapon: 'stick', armor: 0, sick: true, mark: {} }],
  ['務めの道具を持つ住民', { kind: 'plain', look, sick: false, mark: { bandage: true }, armor: 0 }],
  ['子ども', { kind: 'plain', look: kid, sick: false, mark: {}, armor: 0 }],
];

describe('人の姿', () => {
  test('大剣を構えて振る間は盾や松明を描かない', () => {
    for (const pose of ['idle', 'walk', 'attack', 'attack2', 'attack3'] as const) {
      for (const model of [knight('both', pose, 1), hero(look, 'both', pose, 1, 1, 'sword')]) {
        expect(model.part.includes(Part.ItemR)).toBe(true);
        expect(model.part.includes(Part.ItemL)).toBe(false);
      }
    }
  });
  test.each(BODIES)('%s は、すべての姿をどのフレームでも描ける', (_name, b) => {
    for (const pose of PERSON_POSES) for (let frame = 0; frame < 4; frame++) {
      const sp = personFigure(b, pose, { frame, step: frame * 3, hold: pose === 'work' ? 'axe' : undefined });
      expect(sp.tile, `${pose} ${frame}`).toBeTruthy();
    }
  });
});

test('色違いの人を続けて描いても、一人ずつ焼いた時と肌・服・髪型・包帯の画素が一致する', () => {
  const put = vi.spyOn(Tile.prototype, 'put');
  function draw(hair: number, bandage = false) {
    const l = { ...look, job: 'none' as const, hair, skin: hair % 4, cloth: hair };
    put.mockClear();
    residentFigure(l, 3, 'walk', 1, false, undefined, undefined, { bandage });
    expect(put).toHaveBeenCalledOnce();
    return put.mock.calls[0][0].data;
  }
  try {
    beginFrame(Infinity);
    clearFigures();
    const first = draw(0);
    const colors = draw(2), bun = draw(1), wrapped = draw(1, true);
    expect(colors).not.toEqual(first);
    clearFigures();
    expect(draw(2)).toEqual(colors);
    clearFigures();
    expect(draw(1)).toEqual(bun);
    clearFigures();
    expect(draw(1, true)).toEqual(wrapped);
  } finally {
    put.mockRestore();
    clearFigures();
  }
});

test('住民の歩きと立ち姿は一度に焼かず、次のフレームで正しい姿に追いつく', () => {
  clearFigures();
  try {
    beginFrame(Infinity);
    const first = residentFigure(look, 0, 'walk', 0), idle = residentFigure(kid, 0, 'idle', 0);
    beginFrame(0);
    expect(residentFigure(look, 0, 'walk', 1)).toBe(first);
    expect(residentFigure(kid, 0, 'idle', 1)).toBe(idle);
    // 初めて見る姿は省かず、感染や攻撃のコマも取り違えない。
    expect(residentFigure(look, 0, 'walk', 1, true)).not.toBe(first);
    const attack = residentFigure(look, 0, 'attack', 0);
    expect(residentFigure(look, 0, 'attack', 1)).not.toBe(attack);
    beginFrame(1);
    const next = residentFigure(look, 0, 'walk', 1);
    expect(next).not.toBe(first);
    expect(residentFigure(look, 0, 'walk', 1)).toBe(next);
    expect(residentFigure(kid, 0, 'idle', 1)).toBe(idle);
    beginFrame(Infinity);
    expect(residentFigure(kid, 0, 'idle', 1)).not.toBe(idle);
  } finally {
    beginFrame(Infinity);
    clearFigures();
  }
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

describe('屍騎士の姿', () => {
  test('集落の騎士が起き上がった屍騎士は、剣と鎧の段ごとに違う姿で、行方知れずの騎士とも違う', () => {
    const look = (gear?: { sword: number; armor: number }) => Array.from(deadKnight('walk', 0, 1, gear).mat).join();
    const missing = look(), mail = look({ sword: 1, armor: 1 }), plate = look({ sword: 2, armor: 2 });
    expect(new Set([missing, mail, plate]).size).toBe(3);
  });

  test('起き上がった騎士は、鎧の段の鉄と陣羽織の色を残す（行方知れずの騎士の錆びた色にしない）', () => {
    // 色の組の番号：1 鉄・3 陣羽織（knight.ts）。
    const col = (gear?: { sword: number; armor: number }) => { const m = deadKnight('walk', 0, 1, gear).mats; return [m[1].r.join(), m[3].r.join()]; };
    const missing = col(), mail = col({ sword: 1, armor: 1 }), plate = col({ sword: 2, armor: 2 });
    expect(mail[0]).not.toBe(missing[0]); expect(mail[1]).not.toBe(missing[1]);
    expect(plate[0]).not.toBe(mail[0]); expect(plate[1]).not.toBe(mail[1]);
  });

  test('騎士の振りの軌跡は、剣の段の長さの剣先を通る', () => {
    const far = (sword: number) => { const t = knTrail('attack', 1, { sword, armor: 0 })!; return Math.max(...t.map((q) => Math.hypot(q.p[0], q.p[1], q.p[2] - 20))); };
    expect(far(2) - far(1)).toBeGreaterThan(1.5);
    expect(far(1) - far(0)).toBeGreaterThan(1.5);
  });
});

describe('職業の体つき（§54）', () => {
  // 同じ身なり（綿入れと鍋兜）で体つきだけが違う組：見張りは大柄、騎士の務めの住民は既定の体。務めのない人も既定の体。
  const as = (job: 'watchman' | 'knight' | 'blacksmith' | 'none', sex: 'm' | 'f') => ({ sex, age: 'adult', job, hair: 1, skin: 1, cloth: 0 }) as const;
  /** 胴（Part.Body）の、その高さでの左右の幅（ボクセル）。 */
  const bodyWidth = (m: Model, z: number): number => {
    let lo = 1e9, hi = -1e9;
    for (let y = 0; y < m.d; y++) for (let x = 0; x < m.w; x++) {
      const i = m.idx(x, y, z);
      if (m.mat[i] && m.part[i] === Part.Body) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
    }
    return hi - lo;
  };
  const top = (m: Model, part?: number): number => {
    let t = 0;
    for (let i = 0; i < m.mat.length; i++) if (m.mat[i] && (part == null || m.part[i] === part)) t = Math.max(t, Math.floor(i / (m.w * m.d)));
    return t;
  };

  test.each(['m', 'f'] as const)('肩幅の広い職業は、どの服の作りでも胴が広い（%s）', (sex) => {
    // 肩のすぐ下の胴の幅（前掛け・帯・裾に並ばれない高さ）。細かい刻みで作って比べる。肩の高さは resident.ts の build と同じ割り出し。
    const at = (job: 'watchman' | 'knight' | 'blacksmith' | 'none') => {
      const l = as(job, sex), F = frameOf(l), r = 2;
      const sho = 11 + F.leg + (sex === 'f' ? 7.3 : 8.2) + F.torso;
      return bodyWidth(resident(l, 'idle', 0, r), Math.round((sho - 1.5) * r));
    };
    expect(at('blacksmith')).toBeGreaterThan(at('none'));
    expect(at('watchman')).toBeGreaterThan(at('knight'));
  });

  test('背の高い職業は、同じ身なりの既定の体より頭が高く、手も肩と一緒に上がる', () => {
    const big = resident(as('watchman', 'm'), 'idle', 0), plain = resident(as('knight', 'm'), 'idle', 0);
    expect(top(big, Part.Head)).toBeGreaterThan(top(plain, Part.Head));
    expect(top(big, Part.ArmR)).toBeGreaterThan(top(plain, Part.ArmR));
  });

  test('攻撃の振りの軌跡も、体つきで上がった手と一緒に上がる', () => {
    const F = frameOf(as('watchman', 'm'));
    const big = resTrail({ ...as('watchman', 'm'), hold: 'axe' }, 'attack', 1)!, plain = resTrail({ ...as('knight', 'm'), hold: 'axe' }, 'attack', 1)!;
    expect(big.length).toBe(plain.length);
    for (let i = 0; i < big.length; i++) expect(big[i].p[2] - plain[i].p[2]).toBeCloseTo(F.leg + F.torso);
  });

  test('背の高い体つきでも、振り上げた剣の先がスプライトの枠で切れない', () => {
    const tall = as('watchman', 'm'), F = frameOf(tall), plain = as('knight', 'm');
    const tip = (l: typeof tall | typeof plain) => top(hero(l, 'shield', 'attack', 0, 1, 'sword'), Part.ItemR);
    expect(tip(tall) - tip(plain)).toBeGreaterThanOrEqual(Math.floor(F.leg + F.torso));
    const priest = { ...tall, job: 'priest' } as const;
    const m = hero(priest, 'shield', 'attack', 0, 1, 'sword');
    expect(top(m, Part.ItemR)).toBeLessThan(m.h - 1);
  });

  const lowest = (m: Model, part: number) => { let z = 1e9; for (let i = 0; i < m.mat.length; i++) if (m.mat[i] && m.part[i] === part) z = Math.min(z, Math.floor(i / (m.w * m.d))); return z; };
  const TALL = ['priest', 'watchman', 'exorcist', 'hunter'] as const, SHORT = ['farmer', 'herbalist', 'gravekeeper', 'blacksmith'] as const;

  test('背の高さが違っても、働く姿の道具は同じ高さまで届く（地面や金床から浮かない・沈まない）', () => {
    for (const hold of ['hoe', 'smith', 'axe', 'hammer', 'pick'] as const) {
      const at = (job: (typeof TALL)[number] | (typeof SHORT)[number] | 'none') => lowest(resident({ sex: 'm', age: 'adult', job, hair: 1, skin: 1, cloth: 0, hold }, 'work', 2, 2), Part.ItemR);
      for (const job of [...TALL, ...SHORT]) expect(at(job), `${job} ${hold}`).toBe(at('none'));
    }
  });

  test('地面へ届かない働く姿（祈る・綱を引く）は、膝を曲げず背の高さのまま', () => {
    // 同じ姿（手の物）で、既定の体（務めなし）との頭の高さの差が、体つきの背の伸びと同じ。
    for (const [job, hold] of [['priest', 'pray'], ['watchman', 'rope']] as const) {
      const at = (j: typeof job | 'none') => top(resident({ sex: 'm', age: 'adult', job: j, hair: 1, skin: 1, cloth: 0, hold }, 'work', 1), Part.Head);
      const F = frameOf({ sex: 'm', age: 'adult', job, hair: 1, skin: 1, cloth: 0 });
      expect(at(job) - at('none'), job).toBeGreaterThanOrEqual(Math.floor(F.leg + F.torso));
    }
  });

  test('前かがみ・腰を落とす職業も、倒れて横たわった頭はほかの人と同じく地面に着いている（姿勢の癖は立つ・歩く姿だけ）', () => {
    // 頭のいちばん低い所（帽子や頭巾の形によらない）。
    const headLow = (job: 'gravekeeper' | 'gatherer' | 'peddler' | 'hunter' | 'bellringer' | 'none') => lowest(resident({ sex: 'm', age: 'adult', job, hair: 1, skin: 1, cloth: 0 }, 'down', 0), Part.Head);
    for (const job of ['gravekeeper', 'gatherer', 'peddler', 'hunter', 'bellringer'] as const) expect(headLow(job), job).toBe(headLow('none'));
  });

  test('倒れ伏す・のけぞる姿は、立ち姿から作っても職業の姿勢の癖を持ち込まない', () => {
    // 体の傾き・しゃがみ・首の出が、既定の体と同じ（墓守・採集人・行商人の前かがみ、狩人の腰、鐘つきの丸い肩）。
    const at = (job: 'gatherer' | 'peddler' | 'hunter' | 'bellringer' | 'gravekeeper' | 'none', pose: 'fallen' | 'hurt' | 'idle', f: number) => {
      const g = rigFor({ sex: 'm', age: 'adult', job, hair: 1, skin: 1, cloth: 0 }, pose, f);
      return [g.lean, g.crouch, g.stoop ?? 0];
    };
    for (const job of ['gatherer', 'peddler', 'hunter', 'bellringer', 'gravekeeper'] as const) {
      expect(at(job, 'fallen', 0), job).toEqual(at('none', 'fallen', 0));
      expect(at(job, 'hurt', 0), job).toEqual(at('none', 'hurt', 0));
      expect(at(job, 'idle', 0), job).not.toEqual(at('none', 'idle', 0)); // 立ち姿には癖がある
    }
  });

  test('持ち替えた物を持って立つ・歩く時も、同じ職業なら同じ姿勢の癖', () => {
    for (const [job, hold] of [['gatherer', 'stone'], ['gravekeeper', 'hoe'], ['peddler', 'bow']] as const) {
      const l = { sex: 'm', age: 'adult', job, hair: 1, skin: 1, cloth: 0 } as const;
      for (const pose of ['idle', 'walk'] as const) {
        // 務めのない人と比べた傾きの差が、持ち替えても変わらない。
        const quirk = (h?: typeof hold) => rigFor({ ...l, hold: h }, pose, 0).lean - rigFor({ ...l, job: 'none', hold: h }, pose, 0).lean;
        expect(quirk(hold), `${job} ${hold} ${pose}`).toBeCloseTo(quirk());
        expect(quirk(), job).not.toBe(0);
      }
    }
  });

  test('背の低い体つきが地面へ届く姿で振り上げても、脚は伸びない（腰は立ち姿よりほとんど上がらない）', () => {
    const hipTop = (m: Model) => top(m, Part.LegR);
    for (const job of ['farmer', 'herbalist'] as const) {
      const l = { sex: 'f', age: 'adult', job, hair: 1, skin: 1, cloth: 0, hold: 'hoe' } as const;
      // 曲げた膝のゆとり（fitRig の KNEE_SLACK）までは上がってよいので、細かい刻みで 1 ボクセルまで許す。
      for (const f of [0, 1, 2, 3]) expect(hipTop(resident(l, 'work', f, 4)), `${job} ${f}`).toBeLessThanOrEqual(hipTop(resident({ ...l, hold: undefined }, 'idle', 0, 4)) + 1);
    }
  });

  test('子どもは務めがないので、体つきを重ねない', () => {
    expect(frameOf({ sex: 'm', age: 'child', job: 'blacksmith', hair: 1, skin: 1, cloth: 0 })).toEqual(frameOf(as('none', 'm')));
  });
});
