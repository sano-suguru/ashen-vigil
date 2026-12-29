import { expect, test } from 'vitest';
import { arena, foe, learn, run, wear } from '../helpers/game';
import { hitFoe, hurtHero } from '../../src/game/combat';
import { makeItem } from '../../src/game/gear';
import { facesShield } from '../../src/game/shield';
import { retortStep, swingMarks } from '../../src/game/handling';

const still = { hp: 10000, still: true };
function counter(make = 0, ...more: string[]) {
  const g = arena(), h = g.hero;
  const sword = wear(g, 'sword', 'weapon', { virtues: ['retort', ...more], make });
  const f = foe(g, 'zombie', 32, 0, still);
  run(g, 1);
  function receive() {
    hurtHero(g, 10, 'cut', f.x, f.y, { foe: f });
    expect(h.buffs.retort).toBe(2);
  }
  receive();
  g.takeFx();
  const hits: [number, string][] = [];
  g.probe = (foe, hit) => { if (hit) hits.push([foe.id, hit.type]); };
  return { g, h, f, sword, hits, receive };
}

test.each([-25, 0, 60])('反撃。盾と刃を違う相手へ返せる。速さ %i', speed => {
  const { g, h, f, hits } = counter(), back = foe(g, 'zombie', -26, 0, still);
  g.stats.speed = speed;
  const times: number[] = [];
  for (let t = 0; t < 24; t++) {
    const turn = hits.length > 0;
    run(g, 1, { attack: t === 0, ax: h.x + (turn ? -80 : 80), ay: h.y });
    for (const e of g.takeFx()) if (e.k === 'cone' || e.k === 'swing') {
      expect(e.art).toBe(turn ? 'attack' : 'retort');
      expect(Math.cos(e.a!)).toBeCloseTo(turn ? -1 : 1);
      times.push(t);
    }
    if (!h.act) continue;
    expect(retortStep(h.act) >= 0).toBe(!h.act.fired);
    expect(facesShield(g, turn ? -1 : 1, 0)).toBe(true);
  }
  expect(hits).toEqual([[f.id, 'blunt'], [back.id, 'cut']]);
  expect(times).toHaveLength(2);
  expect(times[1] - times[0]).toBeGreaterThanOrEqual(3);
  expect(g.buffed('retort')).toBe(false);
});

test('2秒の末尾で振っても盾から入る。期限を越えたり連打したりしても二度は出ない', () => {
  for (const wait of [0, 119, 120, 138]) {
    const { g, hits } = counter();
    run(g, wait);
    run(g, 28, { attack: true });
    expect(hits.filter(([, type]) => type === 'blunt'), String(wait)).toHaveLength(+(wait < 120));
    expect(hits.filter(([, type]) => type === 'cut').length).toBeGreaterThanOrEqual(2);
  }
});

test.each([0, 1, 2, 3])('挟み斬りとの重なり。型 %i で盾を前に打ち出す間は正面を守る', make => {
  for (const i of [0, 1, 2]) {
    const { g, h, f, hits } = counter(make, 'scissor');
    const back = foe(g, 'zombie', -28, 0, still);
    h.combo = i; h.comboT = 1;
    run(g, 5, k => ({ attack: k === 0 }));
    expect(hits).toEqual([[f.id, 'blunt']]);
    expect(facesShield(g, 1, 0)).toBe(true);
    run(g, 6);
    expect(facesShield(g, -1, 0)).toBe(i === 1 && make !== 3);
    expect(hits.filter(([id]) => id === f.id)).toHaveLength(2);
    expect(hits.filter(([id]) => id === back.id)).toEqual(i === 1 ? [[back.id, make === 3 ? 'cut' : 'blunt']] : []);
  }
});

test('技では反撃を消費しない。反撃中に次の一打を受けた分は別に返せる', () => {
  const { g, h, f, hits, receive } = counter();
  learn(g, 'bash');
  run(g, 1, { skills: 1 });
  expect(h.act?.skill).toBe('bash');
  run(g, 50);
  expect(g.buffed('retort')).toBe(true);
  f.x = h.x + 32; f.y = h.y;
  hits.length = 0;
  run(g, 5, t => ({ attack: !t }));
  expect(hits).toEqual([[f.id, 'blunt']]);
  expect(g.buffed('retort')).toBe(false);
  receive();
  run(g, 24, { attack: true });
  expect(hits.filter(([, type]) => type === 'blunt')).toHaveLength(2);
});

test('盾を当てた後で回避か持ち替えを挟んだら、残りの一打を出さない', () => {
  for (const which of ['dodge', 'bow', 'sword', 'death']) {
    const { g, sword, hits, f } = counter();
    run(g, 5, t => ({ attack: !t }));
    if (which === 'dodge') run(g, 1, { dodge: true });
    else if (which === 'death') g.heroDown(null);
    else {
      const next = makeItem(g.rng, { base: which, level: 1, rank: 1 });
      g.addItem(next); g.equip(next); g.equip(sword);
    }
    run(g, 19);
    expect(hits, which).toEqual([[f.id, 'blunt']]);
    expect(g.buffed('retort')).toBe(false);
  }
});

test('同系統の武器に替えて元に戻しても、反撃や追撃を持ち越さない', () => {
  const { g, sword } = counter(0, 'pursuit');
  const dying = foe(g, 'zombie', 36, 0, { hp: 1 }), kit = g.kit;
  const next = makeItem(g.rng, { base: 'sword', level: 12, rank: 2 });
  next.virtues = ['pursuit', 'retort'];
  g.addItem(next); g.buff('pursuit', 2);
  g.equip(next);
  hitFoe(g, dying, { kit, dmg: 100, type: 'cut' }, g.hero.x, g.hero.y);
  expect(dying.hp).toBeLessThanOrEqual(0);
  expect(g.buffed('pursuit')).toBe(false);
  g.equip(sword);
  expect(g.buffed('retort')).toBe(false);
  expect(g.buffed('pursuit')).toBe(false);
});

test.each(['bash', 'riposte'])('%s。成功の印から1秒だけ三打目へ。剣の細工が届く距離も変わる', skill => {
  for (const wait of [23, 59, 60, 70]) {
    const g = arena(), h = g.hero;
    wear(g, 'sword', 'weapon', { make: 2, virtues: ['rift'] });
    learn(g, skill);
    const f = foe(g, 'zombie', 33, 0, still), far = foe(g, 'zombie', 118, 0, still);
    run(g, 5, t => ({ skills: !t ? 1 : 0 }));
    expect(swingMarks(h)).toBe(0);
    if (skill === 'riposte') {
      const hp = h.hp;
      hurtHero(g, 11, 'cut', f.x, f.y, { foe: f });
      expect(h.hp).toBe(hp);
    } else run(g, 1);
    expect(f.hp).toBeLessThan(f.max);
    expect(h.comboT).toBe(1);
    run(g, wait);
    const step = wait < 60 ? 2 : 0;
    expect(swingMarks(h), String(wait)).toBe(step);
    f.x = h.x + 33; f.y = h.y;
    const blows: number[] = [];
    g.probe = (enemy, hit) => { if (enemy === f && hit?.basic) blows.push(hit.step!); };
    run(g, 40, t => ({ attack: !t }));
    expect(blows).toEqual([step]);
    expect(far.hp < far.max).toBe(wait < 60);
  }
});

test.each(['empty', 'miss', 'immune', 'cross', 'echo', 'setpiece', 'swap'])('手元の盾が効かなければ三打目に進まない　%s', kind => {
  const g = arena(), h = g.hero;
  wear(g, 'sword');
  const f = foe(g, 'zombie', kind === 'setpiece' ? 100 : kind === 'miss' || kind === 'echo' ? 148 : 36, 0, still);
  if (kind === 'immune') f.immune = 4;
  if (kind === 'cross') {
    wear(g, 'helm', 'head', { virtues: ['cross'] });
    f.x = h.x - 40;
    for (const dy of [-40, 40]) foe(g, 'zombie', 0, dy, still);
  }
  if (kind === 'echo') {
    wear(g, 'ring', 'ring1', { virtues: ['echo'] });
    g.buff('echo', 2); g.works.echoIndex = -1;
  }
  if (kind === 'setpiece') wear(g, 'gauntlets', 'hands', { virtues: ['setpiece'] });
  learn(g, kind === 'empty' || kind === 'swap' ? 'riposte' : 'bash');
  run(g, 1);
  run(g, 9, t => ({ skills: !t ? 1 : 0 }));
  if (kind === 'echo') f.x = h.x + 32;
  if (kind === 'swap') {
    expect(g.parry).toBeTruthy();
    const next = makeItem(g.rng, { base: 'sword', level: 2, rank: 1 });
    g.addItem(next); g.equip(next);
    expect(g.parry).toBeNull();
    hurtHero(g, 11, 'cut', f.x, f.y, { foe: f });
  }
  run(g, 32);
  expect(f.hp < f.max).toBe(['setpiece', 'cross', 'echo'].includes(kind));
  expect(swingMarks(h)).toBe(0);
});

test.each([0, 49, 59, 60])('着地の衝撃。盾を当てた後の印が見えていればその場で転がっても三打目に続く。%i 刻み後', wait => {
  for (const boots of [false, true]) {
    const g = arena(), h = g.hero;
    wear(g, 'sword');
    if (boots) wear(g, 'boots', 'feet', { virtues: ['landing'] });
    learn(g, 'bash');
    foe(g, 'zombie', 35, 0, still);
    run(g, wait + 6, i => ({ skills: !i ? 1 : 0 }));
    expect(swingMarks(h)).toBe(wait < 60 ? 2 : 0);
    const next = boots && wait < 60 ? 2 : 0;
    run(g, 1, { dodge: true });
    expect(h.act?.kind).toBe('dodge');
    expect(swingMarks(h)).toBe(next);
    run(g, 22);
    run(g, 1, { attack: true });
    expect(h.act?.kind).toBe('attack');
    expect(h.act?.step).toBe(next);
  }
});

test.each([1, 2])('着地の衝撃。振りかぶってもまだ当てていない分は数えない。%i 打後', stage => {
  const g = arena(), h = g.hero;
  wear(g, 'sword');
  wear(g, 'boots', 'feet', { virtues: ['landing'] });
  h.combo = stage; h.comboT = 0.8;
  run(g, 1, { attack: true });
  expect(h.act?.fired).toBe(false);
  expect(swingMarks(h)).toBe(stage);
  run(g, 1, { dodge: true });
  expect(swingMarks(h)).toBe(stage === 2 ? 2 : 0);
});
