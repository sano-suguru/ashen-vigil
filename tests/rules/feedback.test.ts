import { expect, it } from 'vitest';
import { arena, foe, wear } from '../helpers/game';
import { hitFoe } from '../../src/game/combat';
import { Cues } from '../../src/audio/cues';
import type { AudioEngine, SfxName } from '../../src/audio/audio';
import type { Fx } from '../../src/game/types';

const hear = () => {
  const g = arena(), names: SfxName[] = [];
  const cues = new Cues({ play(name: SfxName) { names.push(name); } } as AudioEngine);
  return (list: Fx[], now: number) => {
    cues.on(g, list, now, () => 0);
    return names.splice(0);
  };
};

it('踏み込み斬りと盾打ちは中断できる構えで鳴らさず、回避・盾受けと区別する', () => {
  const cue = hear(), p = { x: 0, y: 0 };
  expect(cue(['lunge', 'bash'].map(text => ({ ...p, k: 'cast', text })), 1)).toEqual([]);
  expect(cue([{ ...p, k: 'dash', art: 'lunge' }, { ...p, k: 'cone', art: 'bash' }], 1.1)).toEqual(['sliding_cut', 'shield_drive']);
  expect(cue([{ ...p, k: 'dodge' }, { ...p, k: 'shield' }], 1.4)).toEqual(['dodge', 'buckler']);
});

it('短時間の多重ヒットをまとめても強打を隠さない。重装兵には骨の音を使わない', () => {
  const cue = hear(), hit = { k: 'hit', type: 'cut', x: 0, y: 0, text: 'zombie' };
  expect(cue([hit, hit, hit], 1)).toEqual(['hit_edge']);
  expect(cue([hit, { ...hit, text: 'deadknight', r: 1 }], 1.03)).toEqual(['hit_mail']);
  expect(cue([{ ...hit, text: 'skeleton' }], 1.08)).toEqual(['hit_bone']);
  expect(cue([{ ...hit, type: 'pierce' }], 1.23)).toEqual(['hit_point']);
});

it('ライフスティールは実際に戻った体力だけを通知し、満タンの時は鳴らさない', () => {
  for (const loss of [0, 1]) {
    const g = arena(), h = g.hero;
    wear(g, 'ring', 'ring1', { virtues: ['bite'] });
    const f = foe(g, 'zombie', 30, 0, { still: true, hp: 9999 });
    g.takeFx();
    hitFoe(g, f, { type: 'holy', skill: 'smite', dmg: 12 }, h.x, h.y);
    h.hp = g.stats.hp - loss;
    hitFoe(g, f, { type: 'cut', basic: true, dmg: 10 }, h.x, h.y);
    const recovered = g.takeFx().filter(q => q.k === 'heal');
    expect(h.hp).toBe(g.stats.hp);
    expect(recovered.map(q => q.n)).toEqual(loss ? [1] : []);
    expect(hear()(recovered, 2)).toEqual(loss ? ['pulse_draw'] : []);
  }
});

it('番の初打、二打目、太鼓の応答を聞き分ける。骨がいくつ立ち上がっても残響は一つ', () => {
  const cue = hear(), p = { x: 2048, y: 2048 };
  expect(cue([{ ...p, k: 'downbeat' }, { ...p, k: 'ribrise' }], 1)).toEqual(['hide_center']);
  expect(cue([{ ...p, k: 'upbeat' }, { ...p, k: 'ribring' }], 1.6)).toEqual(['hide_rim','skeleton_rattle']);
  const grid = [2088,2038,2070].map(x => ({k:'ribrise', x, y:p.y, text:'drum'}));
  expect(cue(grid, 2.3)).toEqual(['drum_answer']);
  const ribs = grid.map(q => ({...q,text:''}));
  expect(cue([{...p,k:'downbeat'}, ...ribs], 3)).toEqual(['hide_center']);
  expect(cue(ribs, 4)).toEqual(['bell_toll','skeleton_rattle']);
});

it('蝋を垂らす音と、点火した時、水桶で消した時とが違う', () => {
  const cue = hear(), p = { x:0, y:0 };
  expect(cue([{...p,k:'tallow'}],1)).toEqual(['spill']);
  expect(cue([{...p,k:'soak'}],2)).toEqual(['quench_vat']);
  expect(cue([{...p,k:'catchfire'}],4)).toEqual(['torch_swap','fuse']);
});
