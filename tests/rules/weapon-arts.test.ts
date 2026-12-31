import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { familyOf, makeItem } from '../../src/game/gear';
import { loadGame, saveGame } from '../../src/game/save';
import { paramsOf } from '../../src/game/hero';
import { setSkill, skillsWith } from '../../src/game/learn';
import { SKILL_IDS, SKILLS } from '../../src/game/skills';
import { WEAPONS } from '../../src/game/weapons';
import type { Family } from '../../src/game/types';

function change(g: Game, fam: Family): void {
  const weapon = g.items.find(q => q.kind === 'weapon' && familyOf(q) === fam)!;
  const expected = skillsWith(g, fam);
  g.equip(weapon);
  expect(g.family()).toBe(fam);
  expect(g.skillBar).toEqual(expected);
  expect(g.params).toEqual(expected.map(q => q ? paramsOf(g, q.id) : null));
}

const bar = (g: Game) => g.skillBar.map(s => s?.id ?? null);
test('弓で技を入れ替えてから剣に戻す。共通の祈りは残り、盾打ちの位置と待ち時間も元のまま', () => {
  const g = new Game({ origin: 'knight', seed: 42 }); g.enter('home');
  g.level = 14;
  const first = ['bash', 'smite', 'lunge', 'riposte', 'aegis', 'oil'];
  first.forEach((id, i) => setSkill(g, i, id));
  g.addItem(makeItem(g.rng, { level: 13, unique: 'starfall' }));
  g.hero.cds.bash = 2;
  const old = JSON.stringify(saveGame(g));
  expect(skillsWith(g, 'bow').map(q => q?.id)).toEqual(['longshot', 'smite', 'volley', 'rain', 'aegis', 'oil']);
  expect(JSON.stringify(saveGame(g))).toBe(old);
  change(g, 'bow');
  setSkill(g, 0, 'volley');
  change(g, 'sword');
  expect(bar(g)).toEqual(first);
  expect(g.hero.cds.bash).toBe(2);
  const next = loadGame(JSON.parse(JSON.stringify(saveGame(g))))!;
  change(next, 'bow');
  expect(bar(next)).toEqual(['volley', 'smite', 'longshot', 'rain', 'aegis', 'oil']);
  setSkill(next, 2, 'torch');
  change(next, 'sword');
  expect(bar(next)).toEqual(['bash', 'smite', 'torch', 'riposte', 'aegis', 'oil']);
});

test('早く教わった雄叫びを弓へ移さない。技が足りない間だけ欄が空き、手で入れた祈りは押し出さない', () => {
  const g = new Game({ origin: 'knight', seed: 18 }); g.enter('home');
  g.level = 5;
  for (const base of ['great', 'bow']) g.addItem(makeItem(g.rng, { base, level: 5 }));
  g.flags['learn:warcry'] = 1;
  change(g, 'great');
  ['wave', 'smite', 'leap', 'warcry'].forEach((id, i) => setSkill(g, i, id));
  change(g, 'bow');
  expect(bar(g)).toEqual(['volley', 'smite', 'longshot', null, null, null]);
  change(g, 'great');
  expect(g.skillBar[3]?.id).toBe('warcry');
  change(g, 'bow');
  setSkill(g, 3, 'nova');
  change(g, 'great');
  expect(bar(g)).toEqual(['wave', 'smite', 'leap', 'nova', null, null]);
});

test('自分で空けた欄には勝手に技を戻さない。持ち替えた後に新しく開いた欄は使える', () => {
  const g = new Game({ seed: 15, origin: 'knight' }); g.enter('home');
  g.addItem(makeItem(g.rng, { base: 'bow', level: 1 }));
  setSkill(g, 0, null);
  change(g, 'bow');
  g.level = 3;
  setSkill(g, 0, 'longshot');
  setSkill(g, 2, 'volley');
  change(g, 'sword');
  expect(bar(g)).toEqual([null, 'smite', 'lunge', null, null, null]);
  change(g, 'bow');
  expect(bar(g)).toEqual(['longshot', 'smite', 'volley', null, null, null]);
});

test('全系統で独立した四つの技を選び、取り替える順を変えても同じ配置に戻る', () => {
  const g = new Game({ seed: 23, origin: 'knight' }); g.enter('home');
  g.level = 18;
  const families = Object.keys(WEAPONS) as Family[];
  const choices = new Map<Family, (string | null)[]>();
  families.forEach((fam, n) => {
    if (fam !== 'sword') {
      g.addItem(makeItem(g.rng, { base: fam, level: 17 })); change(g, fam);
    }
    const ids = SKILL_IDS.filter(id => SKILLS[id].fam === fam);
    const i = n % ids.length;
    const row = [...ids.slice(i), ...ids.slice(0, i), 'oil', 'lance'];
    row.forEach((id, k) => setSkill(g, k, id));
    expect(bar(g)).toEqual(row);
    choices.set(fam, row);
  });
  for (const fam of [...families.slice().reverse(), ...families]) {
    if (g.family() === fam) continue;
    change(g, fam);
    expect(bar(g)).toEqual(choices.get(fam));
  }
});
