import { expect, test, vi } from 'vitest';
import { act, arena, foe, learn, run, wear } from '../helpers/game';
import { forecast } from '../../src/game/skill-forecast';
import { payment, skillReady, useSkill } from '../../src/game/hero';
import { SKILL_IDS, SKILLS } from '../../src/game/skills';
import { buildingTip } from '../../src/ui/wardbook';
import { skillNote, skillText } from '../../src/ui/describe';
import { WALLED } from '../../src/world/zone';
import { WEAPONS } from '../../src/game/weapons';

test('技の帳面を何度開いても、待ち伏せ・エコー・十字撃ち・六体撃破を消費しない', () => {
  const g = arena(), h = g.hero;
  g.level = 20;
  wear(g, 'bow', 'weapon', { virtues: ['fan', 'bank', 'fork'] });
  wear(g, 'helm', 'head', { virtues: ['cross'] });
  wear(g, 'boots', 'feet', { virtues: ['sentry'] });
  wear(g, 'ring', 'ring1', { virtues: ['echo', 'tally'] });
  wear(g, 'ring', 'ring2', { virtues: ['radius'] });
  learn(g, 'volley');
  for (let i = 0; i < 3; i++) foe(g, 'zombie', -60, 37 * (i - 1), { still: true });
  run(g, 90);
  g.buff('tally', 3); g.buff('echo', 1); g.works.echoIndex = SKILL_IDS.indexOf('smite');
  const state = () => JSON.stringify([g.rng.state, h, g.works, g.stats, g.params, g.gear]);
  g.takeFx();
  const before = state();
  for (let i = 0; i < 3; i++) for (const id of SKILL_IDS) forecast(g, id);
  const f = forecast(g, 'volley');
  expect(f.P.echo).toBe(1);
  expect(f.P.ring).toBe(3);
  expect(f.count).toBe(4);
  expect(f.gift.twice && f.expanded && f.gift.free).toBe(true);
  expect(f.spirit).toBe(0);
  expect(g.takeFx()).toHaveLength(0);
  expect(state()).toBe(before);
  expect(useSkill(g, 0, act({}, g))).toBe(true);
  const after = forecast(g, 'volley');
  expect(after.gift.twice || after.expanded || after.gift.free).toBe(false);
  expect(after.P.ring + after.P.echo).toBe(0);
  expect(after.count).toBe(7);
  expect(after.spirit).toBeGreaterThan(0);
});

test.each(SKILL_IDS)('%s の発動で減った気力・体力とクールダウンを開く直前に照合する', id => {
  const g = arena(), s = SKILLS[id], h = g.hero;
  g.level = 24;
  if (s.fam in WEAPONS) wear(g, s.fam);
  wear(g, 'charm', 'amulet', { virtues: ['martyr'] });
  wear(g, 'ring', 'ring1', { virtues: ['miniature'] });
  wear(g, 'mail', 'body', { virtues: ['pawned'] });
  learn(g, id);
  h.spirit = 4;
  const hp = h.hp = g.stats.hp;
  const f = forecast(g, id);
  expect(!!payment(g, 0)).toBe(f.hp > 0);
  expect(payment(g, 0) === 'pawn').toBe(f.gift.pawn > 0);
  expect(useSkill(g, 0, act({}, g))).toBe(true);
  expect(hp - h.hp).toBeCloseTo(f.hp);
  expect(4 - h.spirit).toBeCloseTo(f.spirit);
  expect(h.cds[id]).toBeCloseTo(f.P.cd);
});

test.each(['normal', 'stake', 'fan', 'cross', 'tally', 'pawned', 'martyr', 'full'])('連ね矢の表示と放った矢の数・威力・消費が一致する　%s', kind => {
  const g = arena(), h = g.hero;
  wear(g, 'bow', 'weapon', { virtues: kind === 'stake' ? ['stake'] : kind === 'fan' || kind === 'cross' ? ['fan', 'drill'] : [] });
  if (kind === 'cross') wear(g, 'helm', 'head', { virtues: ['cross'] });
  if (kind === 'tally') wear(g, 'ring', 'ring1', { virtues: ['tally'] });
  if (kind === 'pawned') wear(g, 'mail', 'body', { virtues: ['pawned'] });
  if (kind === 'martyr') wear(g, 'charm', 'amulet', { virtues: ['martyr'] });
  learn(g, 'volley');
  for (const y of [-35, 0, 35]) foe(g, 'zombie', -56, y, { still: true, hp: 1e4 });
  run(g, 10);
  const spirit = h.spirit = kind === 'pawned' ? 2 : g.stats.spirit, hp = h.hp = g.stats.hp;
  if (kind === 'tally') g.buff('tally', 4);
  if (kind === 'full') g.statFlags.fullspirit = 1;
  const f = forecast(g, 'volley'), shots = vi.spyOn(g, 'shoot');
  expect(payment(g, 0)).toBe(kind === 'pawned' ? 'pawn' : kind === 'martyr' ? 'blood' : '');
  expect(useSkill(g, 0, act({}, g))).toBe(true);
  expect(hp - h.hp).toBeCloseTo(f.hp);
  expect(spirit - h.spirit).toBeCloseTo(f.spirit);
  run(g, 12);
  expect(shots).toHaveBeenCalledTimes(f.count * (f.P.ring + 1));
  expect(shots.mock.results[0].value.hit.dmg).toBeCloseTo(f.near);
});

test('体力が四割を切る支払いは血の契約に置き換えず、気力不足になる', () => {
  const g = arena(), h = g.hero;
  wear(g, 'mail', 'body', { virtues: ['pawned'] });
  learn(g, 'smite');
  h.spirit = 0; h.hp = g.stats.hp * 0.41;
  const f = forecast(g, 'smite');
  expect(f.hp).toBe(0);
  expect(f.spirit).toBeGreaterThan(0);
  expect(skillReady(g, 0)).toBe('spirit');
  expect(payment(g, 0)).toBe('');
  expect(useSkill(g, 0, act({}, g), true)).toBe(false);
});

test.each([false, true])('投げ槍は残りを投げ、上限で呼び戻す。手甲 %s', tied => {
  const g = arena();
  wear(g, 'spear');
  if (tied) wear(g, 'gauntlets', 'hands', { unique: 'tether' });
  learn(g, 'hurl');
  for (let i = 0; i < (tied ? 3 : 4); i++) {
    const f = forecast(g, 'hurl'), back = i === (tied ? 2 : 3);
    expect(f.throwNext?.back).toBe(back);
    expect(f.count).toBe(back ? tied ? 6 : 3 : tied ? 3 : 1);
    run(g, 12, t => ({ skills: t ? 0 : 1 }));
    expect(g.shots).toHaveLength(f.count);
    expect(g.shots[0].hit.dmg).toBeCloseTo(f.near);
    run(g, 48);
  }
});

test.each([false, true])('巡る灯の二度目は気力を消費しない。燭台 %s', stand => {
  const g = arena();
  wear(g, 'rite', 'weapon', stand ? { unique: 'vigil' } : {});
  learn(g, 'orbit');
  const f = forecast(g, 'orbit');
  expect(f.count).toBe(stand ? 6 : 3);
  expect(f.spirit).toBeGreaterThan(0);
  run(g, 40, t => ({ skills: t ? 0 : 1 }));
  expect(g.orbs[0].n).toBe(f.count);
  const next = forecast(g, 'orbit');
  expect(next.spirit).toBe(0);
  expect(next.command).toContain(stand ? '運ぶ' : '放つ');
  g.hero.spirit = 0;
  expect(skillReady(g, 0)).toBe('');
  expect(useSkill(g, 0, act({}, g))).toBe(true);
  expect(g.hero.spirit).toBe(0);
});

test.each([false, true])('連ね矢。一体に集中しても、貫通した先の別の敵や次の一射は全力で届く。手前の敵が無敵 %s', immune => {
  const g = arena(), h = g.hero;
  wear(g, 'bow', 'weapon', { virtues: ['drill'] });
  learn(g, 'volley');
  const near = foe(g, 'zombie', 20, 0, { hp: 1e5, still: true });
  const row = [-2, -1, 0, 1, 2].map(n => foe(g, 'zombie', 170, Math.tan(n * 0.15) * 170, { hp: 1e5, still: true }));
  const power = forecast(g, 'volley').near;
  for (let i = 0; i < 2; i++) {
    if (immune) near.immune = 1;
    near.x = h.x + 20; near.vx = near.vy = 0;
    const blows: [number, number][] = [];
    g.probe = (f, hit) => { if (hit?.skill === 'volley') blows.push([f.id, hit.dmg / power]); };
    run(g, 52, t => ({ skills: !t ? 1 : 0 }));
    const hits = (id: number) => blows.filter(([n]) => id === n).map(([,k]) => k);
    expect(hits(near.id)).toHaveLength(immune ? 0 : 5);
    hits(near.id).forEach((k,j) => expect(k).toBeCloseTo(j ? 0.7 : 1));
    for (const f of row) expect(hits(f.id)).toEqual([1]);
  }
});

test.each([0, 3])('虎挟み。主の足は止まらず、踏んだ相手の傷が深くなる時間は同じ。段階 %i', rank => {
  const g = arena();
  wear(g, 'bow');
  learn(g, 'snare');
  const f = foe(g, 'zombie', 100, 0, { hp: 1e5, still: true, rank });
  run(g, 1, { skills: 1 });
  for (let t = 0; t < 40 && !f.mark; t++) run(g, 1);
  expect(f.mark).toBe(2);
  expect(f.root > 0).toBe(rank < 3);
  // 敵が止まっている間も、こちらは次を狙える。連続で当てても猶予を延ばさない。
  for (let i = 0; i < 119; i++) {
    if (i % 7 === 0) f.stop = 3;
    run(g, 1);
  }
  expect(f.mark).toBeCloseTo(1 / 60);
  run(g, 1);
  expect(f.mark).toBe(0);
});

test.each([false, true])('大矢の通常射撃は奥へ。引き寄せ付きの遠い連ね矢だけ逆に動く。引き寄せ %s', pull => {
  for (const shot of ['basic', 'far', 'near']) {
    const g = arena(), { x, y } = g.hero;
    g.level = 20;
    wear(g, 'bow', 'weapon', { virtues: ['stake'], make: 0 });
    wear(g, 'gauntlets', 'hands', { virtues: pull ? ['snatch'] : [] });
    learn(g, 'volley');
    const f = forecast(g, 'volley'), basic = shot === 'basic';
    expect(f.pullArrow).toBe(pull);
    expect(skillText(f).includes('引き寄せ')).toBe(pull);
    expect(skillNote(f).includes('通常射撃')).toBe(pull);
    expect(buildingTip(g, 'palisade').includes('通常射撃')).toBe(pull);
    const d = shot === 'near' ? 43 : 136;
    for (let q = -40; q <= 40; q += 8) g.zone.nav[g.zone.cellOf(x + d + 26, y + q)] = WALLED;
    const enemy = foe(g, 'zombie', d, 0, { still: true, hp: 10_000 });
    run(g, 61, t => ({ attack: basic && !t, skills: !basic && !t ? 1 : 0 }));
    const pushed = !(pull && shot === 'far');
    expect(enemy.hp).toBeLessThan(enemy.max);
    expect(enemy.x - x > d).toBe(pushed);
    expect(enemy.root > 0).toBe(pushed);
    expect(g.takeFx().some(e => e.art === 'wallPin')).toBe(pushed);
  }
});

test.each([45, 74])('連ね矢を仕掛けて%d更新。罠の威力が乗り、蝋火が三つになるまで待つと一打が強くなる', ticks => {
  const g = arena();
  wear(g, 'bow');
  wear(g, 'gauntlets', 'hands', { virtues: ['setpiece'], affixes: [['far', 30], ['ally', 20]] });
  learn(g, 'volley');
  const s = SKILLS.volley, f = forecast(g, s.id);
  const power = g.power(s.type, s.fam, [...s.tags, 'patch']) * s.mult;
  expect(f.near).toBeCloseTo(power);
  expect(skillNote(f)).toContain('1秒');
  run(g, ticks, t => ({ skills: t ? 0 : 1 }));
  const trap = g.traps[0];
  // 放つ所から一番近いのは頭上を通る敵。踏んだ本人は東にいる。
  const flying = foe(g, 'zombie', trap.x - g.hero.x - 7, 0, { hp: 1e6, still: true });
  flying.z = 26;
  foe(g, 'zombie', trap.x - g.hero.x + 22, 0, { hp: 1e6, still: true });
  wear(g, 'gauntlets', 'hands');
  const fire = vi.spyOn(g, 'shoot');
  run(g, 3);
  expect(fire).toHaveBeenCalledTimes(5);
  for (const q of fire.mock.results) {
    const shot = q.value as ReturnType<typeof g.shoot>;
    expect(shot.vx).toBeGreaterThan(0);
    expect(shot.hit.dmg).toBeCloseTo(power * (ticks >= 60 ? 1.45 : 1));
  }
});

test('罠の範囲を絞ると、縁をかすめても札は残る。踏み込んで初めて発動する', () => {
  const g = arena();
  wear(g, 'bow');
  wear(g, 'gauntlets', 'hands', { virtues: ['setpiece'] });
  wear(g, 'ring', 'ring1', { virtues: ['miniature'] });
  learn(g, 'volley');
  run(g, 96, t => ({ skills: t ? 0 : 1 }));
  const trap = g.traps[0], f = foe(g, 'zombie', 172, 0, { still: true });
  f.x = trap.x + 15 + f.r;
  run(g, 6);
  expect(g.traps).toHaveLength(1);
  f.x = trap.x + 9 + f.r;
  run(g, 6);
  expect(g.traps).toHaveLength(0);
});
