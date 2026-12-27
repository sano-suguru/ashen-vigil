import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { ORIGINS, ORIGIN_IDS } from '../../src/game/origins';
import { PEOPLE } from '../../src/game/story';
import { choose, talk } from '../../src/game/spots';

// 話し始めを飛ばしたり、先に来ている頼まれ事をふさがない。見つけた本人だけが聞ける余談。
test('書き置きと生前の姿が揃ったときにだけ生存者の話が変わる', () => {
  const count = new Map<string, number>();
  for (const [who, p] of Object.entries(PEOPLE)) {
    for (const [i,t] of p.talk.entries()) if (t.origin) {
      const key = t.when!.slice(5);
      expect(t.when).toBe('read:' + key);
      expect(ORIGINS[t.origin].traces[key], key).toBeTruthy();
      const g = new Game({ seed: 4, origin: t.origin });
      g.flags['built:smithy'] = 1;
      // 他の一度きりの会話や取引を済ませておく。
      for (const v of p.talk) if (v !== t && v.once) g.flags['said:' + v.once] = 1;
      expect(talk(g, who).i, key).not.toBe(i);
      g.flags[t.when!] = 1;
      const alt = new Game({ seed: 4, origin: ORIGIN_IDS.find(o => o !== t.origin)! });
      Object.assign(alt.flags, g.flags);
      expect(talk(alt, who).i, key).not.toBe(i);
      expect(talk(g, who).i, key).toBe(i);
      expect(talk(g, who).i, key).not.toBe(i);
      expect(t.give).toBeUndefined();
      expect(t.choose).toBeUndefined();
      count.set(t.origin, (count.get(t.origin) ?? 0) + 1);
    }
  }
  for (const who of ORIGIN_IDS) expect(count.get(who), who).toBeGreaterThanOrEqual(2);
});

test('品を持っていれば返すかどうかを先に尋ねる。返事をしてから書き置きの話になる', () => {
  for (const [origin, who, item, page] of [['hunter','widow','ring','field-cross'], ['knight','warder','seal','city-oath']] as const) {
    const g = new Game({ seed: 18, origin });
    g.flags['read:' + page] = g.flags['got:' + item] = g.flags['said:ward0'] = 1;
    const s = talk(g, who);
    expect(s.choose).toHaveLength(2);
    expect(g.flags['said:story:' + page]).toBeFalsy();
    choose(g, s, 0);
    expect(g.flags['q:' + item]).toBeTruthy();
    expect(PEOPLE[who].talk[talk(g, who).i].once).toMatch(/^hunt-/);
    expect(PEOPLE[who].talk[talk(g, who).i].origin).toBe(origin);
    expect(g.flags['said:story:' + page]).toBeTruthy();
  }
});
