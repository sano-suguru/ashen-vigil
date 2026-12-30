import { expect, it } from 'vitest';
import { arena, foe, learn, run, wear } from '../helpers/game';
import { HIGHHOLD as H } from '../../src/world/land/highhold';
import { MARSHHOLD as M } from '../../src/world/land/marshhold';
import { makeItem } from '../../src/game/gear';
import { circle, hitFoe, stagger } from '../../src/game/combat';
import { Effects } from '../../src/render/effects';
import { BLOOD } from '../../src/render/strikes';
import { Sheet } from '../../src/render/cels';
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

it('死霊の追尾と矢は同時に聞こえる。主が一度に吐く玉はそれぞれの一息にまとめる', () => {
  const cue = hear(), shot = (text: string) => ({ k: 'foeshot', text, x: 0, y: 0 });
  expect(cue([shot('foearrow'), shot('wisp'), shot('wisp')], 1)).toEqual(['bow', 'wisp_cast']);
  expect(cue([shot('foearrow'), shot('wisp')], 1.1)).toEqual(['bow']);
  expect(cue([shot('wisp')], 1.21)).toEqual(['wisp_cast']);
  for (const [look, voice] of [['foemote', 'lamp_spit'], ['bile', 'throat_spray'], ['soul', 'drowned_breath']]) {
    expect(cue(Array.from({ length: 5 }, () => shot(look)), 2)).toEqual([voice]);
  }
  const star = { k: 'pinhole', x: 0, y: 0 };
  expect(cue([star, star], 3)).toEqual(['prism', 'snuff']);
});

it('棘を放つ音、薬瓶の栓、炉の風、背水の角灯は別々に鳴り、囲みが緩むたびに角灯を鳴らし直さない', () => {
  const cue = hear(), p = { x: 0, y: 0 };
  const lamp = { ...p, k: 'crowd', art: 'lamps' };
  expect(cue([{ ...p, k: 'burst', art: 'impale' }, { ...p, k: 'smokeout', art: 'tonic' },
    { ...p, k: 'blast', art: 'furnace' }, lamp], 1)).toEqual(['quills', 'stopper', 'bellows', 'lamp_wick']);
  expect(cue([lamp], 1.4)).toEqual([]);
  expect(cue([lamp], 3.5)).toEqual(['lamp_wick']);
});

it('踏み込み斬りと盾打ちは中断できる構えで鳴らさず、回避・盾受けと区別する', () => {
  const cue = hear(), p = { x: 0, y: 0 };
  expect(cue(['lunge', 'bash'].map(text => ({ ...p, k: 'cast', text })), 1)).toEqual([]);
  expect(cue([{ ...p, k: 'dash', art: 'lunge' }, { ...p, k: 'cone', art: 'bash' }], 1.1)).toEqual(['sliding_cut', 'shield_drive']);
  expect(cue([{ ...p, k: 'dodge' }, { ...p, k: 'shield' }], 1.4)).toEqual(['dodge', 'buckler']);
});

it('布や瓶に木の軋みを重ねず、囲いの鈴と署名の音を区別する', () => {
  const cue = hear(), p = { x: 0, y: 0 };
  const touch = (type: string): Fx => ({ ...p, k: 'mech', text: 'work', type });
  expect(cue([touch('linen4'), { ...p, k: 'unpin' }], 1)).toEqual(['linen', 'unpin']);
  expect(cue([touch('give'), touch('take')], 2)).toEqual(['flask_down', 'cabinet']);
  expect(cue([touch('e-bell'), { ...p, k: 'bell', text: 'fold', n: 1 }], 3)).toEqual(['fold_hound']);
  expect(cue([touch('sign')], 4)).toEqual(['seal_stamp']);
  expect(cue([touch('knock'), touch('shutters'), touch('answer')], 5)).toEqual(['knuckle', 'reply', 'drop_bar']);
  expect(cue([touch('signal-b'), touch('signal-d')], 6)).toEqual(['torch_swap']);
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

it('柱が折れて地形の型が変わる直前の材質で、破片と音が決まる', () => {
  const cue = hear(), g=arena(), {x,y}=g.hero;
  for (const [kind,variant,down,material,name] of [
    ['highhold',H.LENS,H.LENS_DOWN,'glass','mirror_crack'],
    ['marshhold',M.screen,M.screenDown,'stone','collapse_stone'],
    ['highhold',H.SCREEN,H.SCREEN_DOWN,'silk','drape'],
    ['marshhold',M.lectern,M.lecternDown,'quill','paper_tear'],
    ['highhold',H.RIB,H.RIB_DOWN,'bone','skeleton_rattle'],
    ['marshhold',M.raft,M.raftDown,'raft','backwash'],
  ] as const) {
    const p=g.zone.put(kind,variant,x,y-86,0,{r:22,breaks:down});
    expect(g.smash(circle(x,y-86,2))).toBe(1);
    expect(p.variant).toBe(down);
    const fx=g.takeFx();
    expect(fx[0].text).toBe(material);
    expect(cue(fx,1)).toEqual([name]);
    expect(g.smash(circle(x,y-86,2))).toBe(0);
  }
});

it('払った血が集まる音から、刃が戻る音へ。通常の光線で鳴る鐘とは別に聞こえる', () => {
  const cue = hear(), p = { x: 0, y: 0, text: 'martyr' };
  expect(cue([{ ...p, k: 'clot' }], 1)).toEqual(['blood_clot']);
  expect(cue([{ ...p, k: 'ray' }], 1.38)).toEqual(['blood_edge']);
  expect(cue([{ k: 'ray', x: 0, y: 0 }], 2)).not.toContain('blood_edge');
});

it('殻を踏むと鈴が鳴る。かき寄せてからあごを打ち合わせる', () => {
  const cue = hear();
  expect(cue([{ k: 'jawopen', x: 2118, y: 2118 }], 2)).toEqual(['sheep_bell']);
  expect(cue([{ k: 'jawsnap', x: 2118, y: 2048 }], 2.28)).toEqual(['brood_bite']);
});

it('拾い物の音。固有・細工三つ・細工付きの並は普通の品と区別し、同時なら順不同で一度だけ', () => {
  const g = arena(), cue = hear();
  const kinds = [[0, []], [1, ['bank']], [2, ['drill', 'bank']], [0, ['bank']], [2, ['drill', 'bank', 'fork']], [3, ['hound']]] as const;
  const events = kinds.map(([rank, gifts]) => {
    const it = makeItem(g.rng, { level: 12, base: 'bow', rank, unique: rank === 3 ? 'murder' : undefined });
    it.virtues = [...gifts];
    g.dropItem(g.hero.x, g.hero.y, it);
    return g.takeFx().find(e => e.k === 'itemdrop')!;
  });
  const sounds = ['leather_drop', 'iron_drop', 'steel_drop', 'silver_drop', 'gold_drop', 'relic_drop'];
  for (const [i, e] of events.entries()) {
    expect(cue([e], 3 * i)).toEqual([sounds[i]]);
    const part = events.slice(0, i + 1);
    expect(cue(part, 3 * i + 1)).toEqual([sounds[i]]);
    expect(cue(part.reverse(), 3 * i + 2)).toEqual([sounds[i]]);
  }
  expect(cue([events[3], { ...events[5], x: 3500 }], 20)).toEqual(['silver_drop']);
  expect(cue([events[5]], 20.05)).toEqual(['relic_drop']);
});

it('打ち込んだ鈴が五つ重なっても一斉に一度。石と余震の間も別に取る', () => {
  const cue = hear(), p = { x: 0, y: 0 };
  expect(cue([{ ...p, k: 'tune' }], 1)).toEqual(['tune_bell']);
  const group = Array.from({ length: 5 }, (_,i) => ({ x: i*15, y: 0, k: 'bell', art: 'resound' }));
  expect(cue(group, 1.7)).toEqual(['sound_bells']);
  const shake = { ...p, k: 'thud', art: 'tremorDust' };
  const chip = { ...shake, art: 'chips' };
  expect(cue([shake,chip,chip,chip], 1.94)).toEqual(['tremor','pebbles']);
  expect(cue([shake], 2.28)).toEqual(['tremor']);
  expect(cue([shake], 2.63)).toEqual(['tremor']);
});

it('体勢が崩れる時の音と絵を合わせる。小動物を鎧の破片で隠さない', () => {
  const g = arena(), fx = new Effects(), listen = hear();
  let time = 0;
  const size: Record<string, number> = {};
  for (const [kind, trace, sound] of [
    ['deadknight', 'stagger', 'guard_break'], ['organ', 'stagger:wood', 'wood_bend'],
    ['kite', 'stagger:feather', 'wings'], ['rat', 'stagger:fur', 'grit'],
    ['hand', 'stagger:ring', 'chains_step'], ['leech', 'stagger:mud', 'wet_boot'],
    ['wraith', 'stagger:ghost', 'crosswind'], ['zombie', 'stagger:flesh', 'drape'],
    ['skeleton', 'stagger:bone', 'skeleton_rattle'], ['beetle', 'stagger:shell', 'carapace'],
  ]) {
    const f = foe(g, kind, 55);
    if (kind === 'kite') f.z = 24;
    stagger(g, f);
    const event = g.takeFx().find(e => e.k === 'stagger')!;
    expect(listen([event], ++time)).toEqual([sound]);
    fx.on(event, g);
    const p = fx.plays.at(-1)!;
    expect(p.id).toBe(trace);
    expect(p.z).toBe(f.z);
    const frames = p.s;
    for (let q = 1; q <= (frames.seeds ?? 1); q++) for (let i = 0; i < frames.n; i++) {
      const sheet = new Sheet(0, frames.reach(p.r), frames.up, frames.down ?? 0);
      frames.air!(sheet, i, p.r, q);
      let pixels = 0;
      for (const v of sheet.px) if (v) pixels++;
      expect(pixels, `${kind} ${i}/${q}`).toBeGreaterThan(5);
      size[kind] = Math.max(size[kind] ?? 0, pixels);
    }
  }
  for (const kind of ['rat', 'leech', 'hand', 'beetle']) expect(size[kind] * 2).toBeLessThan(size.deadknight);
});

it('墓蟲の突き上げは中央を土煙で埋めず、土と肋骨の音が重なる', () => {
  const g = arena(), fx = new Effects(), e = { k: 'thud', x: 0, y: 0, r: 34, text: 'worm' };
  fx.on(e, g);
  expect(hear()([e], 1)).toEqual(['heave', 'skeleton_rattle']);
  const { s, id, r } = fx.plays.at(-1)!;
  expect(id).toBe('slam:worm');
  for (let j = 0; j < 16; j++) for (let q = 0; q < s.seeds!; q++) for (let i = 0; i < s.n; i++) {
    const sheet = new Sheet(j * Math.PI / 8, s.reach(r), s.up);
    s.air!(sheet, i, r, q);
    // 足元から高さ5～14の位置に出る頭の前を、飛んだ土と肋骨が半分以上塞がない。
    let covered = 0;
    for (let y = -14; y < -4; y++) for (let x = -4; x <= 4; x++)
      if (sheet.px[(sheet.oy + y) * sheet.w + sheet.ox + x]) covered++;
    expect(covered).toBeLessThan(45);
    s.ground!(sheet, i, r, q);
    expect(sheet.px.some(Boolean)).toBe(true);
  }
});

it('空を切る爪と鋏は傷の飛沫を残さない。鋏を閉じる音は群れで重ねない', () => {
  const fx = new Effects(), g = arena(), hearBite = hear();
  for (const [kind, trace] of [['beetle', 'pincers'], ['zombie', 'claws']]) {
    const event = { k: 'foeswing', x: 0, y: 0, a: 0, text: kind, n: 1.5, r: kind === 'beetle' ? 28 : 32 };
    if (kind === 'beetle') expect(hearBite([event, event, event], 1)).toEqual(['pincers']);
    fx.on(event, g);
    const { s, id, r } = fx.plays.at(-1)!;
    expect(id).toBe(trace);
    for (let i = 0; i < s.n; i++) {
      const sheet = new Sheet(0.37, s.reach(r), s.up);
      s.air!(sheet, i, r, 0);
      let pixels = 0, blood = 0;
      for (const c of sheet.px) if (c) {
        pixels++;
        if (BLOOD.some(p => p === (c & 0xffffff))) blood++;
      }
      expect(pixels).toBeGreaterThan(4);
      expect(blood).toBe(0);
    }
  }
});

it('同じ一太刀を、飛ぶ鴉の高さ、地面を這う殻、兵の胴に合わせる', () => {
  const g = arena(), fx = new Effects(), cue = hear();
  let t = 0;
  for (const [kind, height, sound, air] of [
    ['beetle', 3, 'hit_shell', 0], ['worm', 4, 'hit_bone', 0], ['crow', 6, 'hit_edge', 24],
    ['kite', 12, 'hit_bone', 19], ['armor', 22, 'hit_mail', 0],
  ] as const) {
    const f = foe(g, kind, 52, 8, { rank: 1 });
    f.z = air;
    hitFoe(g, f, { dmg: 3, type: 'cut', crit: -2 }, g.hero.x, g.hero.y);
    const hit = g.takeFx().find(e => e.k === 'hit')!;
    expect(hit.z).toBeCloseTo(f.z + height * f.scale);
    expect(cue([hit], ++t)).toEqual([sound]);
    fx.on(hit, g);
    const p = fx.plays.at(-1)!;
    expect(p.z).toBe(hit.z);
    expect(p.k, kind).toBeGreaterThan(0.44);
    expect(p.k < 0.75).toBe(height < 9);
  }
});

it('油を浴びた直後は黒い滴。火を当てるまでは着火の絵と音を出さず、水しぶきとも分ける', () => {
  const g = arena(), view = new Effects(), cue = hear();
  const { x, y } = g.hero;
  wear(g, 'rite');
  learn(g, 'oil'); learn(g, 'torch', 1);
  const group = [-15, 0, 15].map(v => foe(g, 'zombie', 66, v, { still: true, hp: 9000 }));
  const toss = (key: number) => {
    run(g, 60, i => ({ ax: x + 66, ay: y, skills: i === 0 ? key : 0 }));
    const events = g.takeFx();
    for (const e of events) view.on(e, g);
    return cue(events.filter(e => e.k === 'splash' || e.k === 'blast'), key);
  };
  g.takeFx();
  expect(toss(1)).toEqual(['pot_break', 'spill']);
  expect(group.every(f => f.oil > 0 && f.burnT === 0)).toBe(true);
  const splash = view.plays.map(p => p.id);
  expect(splash).toContain('splash');
  expect(splash.filter(id => id === 'hit:oildrop')).toHaveLength(3);
  expect(splash.some(id => id.includes('fire') || id === 'water')).toBe(false);
  view.clear();
  const sounds = toss(2);
  expect(sounds.filter(id => id === 'oil_flash')).toHaveLength(1);
  expect(sounds).not.toContain('collapse_stone');
  expect(sounds).toContain('fuse');
  expect(group.every(f => f.burnT > 0 && !f.oil)).toBe(true);
  expect(view.plays.map(p => p.id)).toEqual(expect.arrayContaining(['oilflash', 'oilpool', 'torch']));
  view.clear();
  view.on({ k: 'splash', x, y }, g);
  expect(view.plays.map(p => p.id)).toEqual(['water']);
});

it('一体への炎は大きく残し、同じ時に隣り合った火だけは後から出た分も含めて小さくする', () => {
  const g = arena(), view = new Effects();
  const burn = (x: number) => view.on({ k: 'hit', type: 'fire', text: 'zombie', x, y: 20 }, g);
  burn(213); burn(0);
  expect(view.plays.map(p => p.k)).toEqual([1, 1]);
  burn(22);
  expect(view.plays.map(p => p.k)).toEqual([1, 0.44, 0.44]);
  view.step(0.14);
  burn(0);
  expect(view.plays.at(-1)?.k).toBe(1);
});

it('空の鎧の二連撃で土煙や地割れを出さない。高い刃と低い刃をそれぞれ一度鳴らす', () => {
  const g = arena(), f = foe(g, 'armor', 44), fx = new Effects(), sound = hear();
  g.hero.ghost = 4; f.state = 'act'; f.tgt = g.hero; f.wait = 0;
  f.script = f.def.moves.find(m => m.id === 'spin')!.run(g, f);
  const heard: string[] = [];
  for (let i = 0; i < 150 && f.state === 'act'; i++) {
    run(g, 1);
    for (const e of g.takeFx()) {
      if (e.text !== 'armor' || e.type !== 'cut') continue;
      fx.on(e, g);
      heard.push(...sound([e, e], 1 + i / 60));
    }
  }
  expect(heard).toEqual(['iron_sweep', 'iron_reap']);
  expect(fx.plays.map(a => a.id)).toEqual(['armorSpin', 'armorReap']);
  expect(fx.stains.length).toBe(0);
  expect(fx.shake).toBe(0);
  for (const { s, r } of fx.plays) for (let i = 0; i < s.n; i++) {
    for (let j = 0; j < 16; j++) {
      const sheet = new Sheet(j * Math.PI / 8, s.reach(r), s.up);
      s.air!(sheet, i, r, 0);
      expect(sheet.px.some(Boolean)).toBe(true);
    }
  }
});

it('骸からの羽ばたきと傷口を狙った爪音を分け、二羽が同時に当たった爪音は一度だけ鳴らす', () => {
  const cue = hear(), p = { x: 2148, y: 2103 };
  expect(cue([{ ...p, k: 'crows' }], 1)).toEqual(['wings', 'crow_caw']);
  expect(cue([{ ...p, k: 'talons' }, { ...p, k: 'talons' }], 1.24)).toEqual(['talons']);
  expect(cue([{ ...p, k: 'talons' }], 1.32)).toEqual([]);
  expect(cue([{ ...p, k: 'talons' }], 1.56)).toEqual(['talons']);
});

it('重なる迷い火は一度だけ警告し、踏み消した音と鐘の音を鳴らし分ける', () => {
  const cue = hear(), p = { x:2048, y:2048 }, wick = { k:'drawLamp', ...p };
  expect(cue([wick,wick],1)).toEqual(['lamp_draw']);
  expect(cue([wick],1.31)).toEqual([]);
  expect(cue([{ k:'douse', ...p }, { k:'sanctuary', ...p }],1.48)).toEqual(['quench','clapper']);
  expect(cue([wick],1.7)).toEqual(['lamp_draw']);
});
