import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { makeItem } from '../../src/game/gear';
import { setSkill } from '../../src/game/learn';
import { artStep, fitWornArt, wornArts } from '../../src/game/relic-arts';
import { loadGame, saveGame } from '../../src/game/save';
import { SKILLS } from '../../src/game/skills';
import { UNIQUES } from '../../src/game/uniques';
import { WEAPONS } from '../../src/game/weapons';
import type { SlotName } from '../../src/game/types';
import { arena } from '../helpers/game';

function take(g: Game, id: string, slot?: SlotName) {
  const t = makeItem(g.rng, { level: 16, unique: id });
  g.addItem(t); g.equip(t, slot);
  return t;
}

test('技を使わない盾は欄を要求せず、習得前と、教わって手動で空けた欄を区別する', () => {
  const g = arena({ origin: 'knight' });
  take(g, 'wellchain'); expect(wornArts(g)).toEqual([]);
  const hands = take(g, 'gatekeeper');
  expect(wornArts(g)).toEqual([{ id: 'bash', items: [hands], step: { kind: 'learn', level: 3 } }]);
  expect(fitWornArt(g, 'bash', 0, 'lunge')).toBe(false);
  g.flags['learn:bash'] = 1;
  expect(artStep(g, 'bash')).toEqual({ kind: 'choose' });
  expect(fitWornArt(g, 'bash', 2, null)).toBe(false);
  setSkill(g, 0, null);
  expect(fitWornArt(g, 'bash', 0, 'lunge')).toBe(false);
  expect(fitWornArt(g, 'bash', 0, null)).toBe(true);
  expect(artStep(g, 'bash')).toEqual({ kind: 'ready', slot: 0 });
  expect(fitWornArt(g, 'bash', 1, 'smite')).toBe(false);
  expect(g.skillBar[1]?.id).toBe('smite');
});

test('投げ槍を待つ二品は同じ欄を使い、指輪二つで同じ働きは増えない。選んだ欄を記録して戻せる', () => {
  const g = new Game({ seed: 44, origin: 'hunter' });
  g.enter('home'); g.level = 16;
  const a = take(g, 'tether'), b = take(g, 'farecoin', 'ring1');
  take(g, 'farecoin', 'ring2');
  const before = JSON.stringify(saveGame(g));
  expect(wornArts(g)).toEqual([{ id: 'hurl', items: [a, b], step: { kind: 'weapon', family: 'spear' } }]);
  expect(fitWornArt(g, 'hurl', 0, 'volley')).toBe(false);
  expect(JSON.stringify(saveGame(g))).toBe(before);
  const spear = makeItem(g.rng, { base: 'spear', level: 10 });
  g.addItem(spear); g.equip(spear);
  expect(wornArts(g)[0].step.kind).toBe('choose');
  g.hero.cds.hurl = 2;
  expect(fitWornArt(g, 'hurl', 4, null)).toBe(true);
  expect(g.hero.cds.hurl).toBe(2);
  const loaded = loadGame(saveGame(g))!;
  expect(wornArts(loaded)[0].step).toEqual({ kind: 'ready', slot: 4 });
  expect(loaded.skillBar[1]?.id).toEqual('lance');
});

test('装備の技から入れ替えると通常の操作と同じく、外した穢れの衣の消費が止まる', () => {
  const g = arena({ origin: 'sexton' }); g.level = 24;
  setSkill(g, 2, 'shroud');
  g.toggle('shroud', { r: 10, hit: { dmg: 1, type: 'taint' }, hp: 0.02 });
  take(g, 'kiln');
  expect(fitWornArt(g, 'torch', 2, 'shroud')).toBe(true);
  expect(g.toggles.shroud).toBeUndefined();
  expect(fitWornArt(g, 'oil', 3, null)).toBe(false);
});

test('全固有品を着直し、必要な武器なら選べる。身に着けなくなった品からは替えられない', () => {
  const g = arena(); g.level = 30;
  for (const u of Object.values(UNIQUES)) {
    const id = u.skill;
    if (!id) continue;
    const fam = SKILLS[id].fam;
    if (fam in WEAPONS) {
      const it = makeItem(g.rng, { level: 20, base: fam });
      g.addItem(it); g.equip(it);
    }
    take(g, u.id);
    g.skillBar.forEach((_, i) => setSkill(g, i, null));
    expect(wornArts(g).find(a => a.id === id)?.step.kind, u.id).toBe('choose');
    expect(fitWornArt(g, id, 1, null), u.id).toBe(true);
    expect(g.params[1], u.id).toBeTruthy();
    g.gear = {};
    expect(fitWornArt(g, id, 1, id)).toBe(false);
  }
});
