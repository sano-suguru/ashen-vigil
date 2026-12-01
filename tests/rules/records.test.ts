// 人物の記録と言葉（設計書 §8・§17・§19）：書き出し・書き換えを見分ける・別の世界で迎える・世界の終わりの引き継ぎ・
// 言い伝え・流れ者の身の上。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as Records from '../../src/game/records';
import * as Residents from '../../src/game/residents';
import { resolveRaid } from '../../src/game/life';
import { spawnWanderer } from '../../src/game/travel';
import { newGame, SEED } from '../helpers/game';

describe('人物の記録', () => {
  test('書き出せて（数 KB に収まる）、書き換えた記録は読み込めない', () => {
    const g = newGame();
    const who = g.rOf(g.home).find((r) => r.age >= 15)!;
    g.note(who, 'ある集落が落ちたと聞き、泣いた。');
    const text = Records.serialize(Records.makeRecord(g, who));
    // S5-63
    expect(text.length).toBeLessThan(4096);
    expect(typeof Records.validate(JSON.parse(text))).not.toBe('string');
    const bad = JSON.parse(text);
    bad.age = 99;
    expect(typeof Records.validate(bad)).toBe('string'); // S5-64
  });

  test('別の世界で読み込むと流れ者として来て、同じ人を二度は迎えない', () => {
    const g = newGame();
    const who = g.rOf(g.home).find((r) => r.age >= 15)!;
    const text = Records.serialize(Records.makeRecord(g, who));
    const g2 = new Game(SEED + 1);
    Records.importText(g2, text);
    expect(g2.incoming).toHaveLength(1); // S5-65
    expect(Records.importText(g2, text)).toContain('もう'); // S5-66
  });
});

describe('この世界を閉じる時の引き継ぎ（§30）', () => {
  test('世界を閉じる時に選んだ人は、次の世界へ引き継がれる', () => {
    // S5-67
    const g = newGame();
    const who = g.rOf(g.home).find((r) => r.age >= 15)!;
    Records.bequeath(g, who);
    const next = new Game(SEED + 3);
    expect(next.incoming).toHaveLength(1);
    expect(next.incoming[0].name).toBe(who.name);
  });

  test('生き残りがいなければ、亡くなった人が言い伝えとして古い記録に残る', () => {
    // S5-68
    const g = newGame();
    const lg = g.rOf(g.home).find((r) => r.age >= 15)!;
    Residents.die(g, lg, '屍者に襲われた');
    Records.bequeath(g, lg);
    const next = new Game(SEED + 5);
    expect(next.extraLore.some((r) => r.id === 'legend' && r.text.includes(lg.name))).toBe(true);
    expect(next.loreSeen).toContain('legend');
  });

  test('世界の終わりに選べるのは、生きていて名前を知っている人', () => {
    // S5-69
    const g = newGame();
    Residents.die(g, g.rOf(g.home).find((r) => r.age >= 15)!, '屍者に襲われた');
    const cands = Records.endCandidates(g);
    expect(cands.length).toBeGreaterThan(0);
    expect(cands.every((r) => r.alive)).toBe(true);
    // 訪れていない集落の人は名前を知らない。
    const far = g.settlements.find((s) => s.id !== g.boundSid && !s.seen)!;
    expect(cands.some((r) => r.sid === far.id)).toBe(false);
  });
});

describe('流れ者の身の上', () => {
  test('始まる前の歴史の、滅んだ町から作られる', () => {
    // S4-43
    const g = newGame();
    const wd = spawnWanderer(g);
    const story = wd?.record.map((n) => n.text).join(' ') ?? '';
    expect(wd).toBeTruthy();
    expect(g.world.history.towns.some((t) => !t.home && story.includes(t.name))).toBe(true);
  });

  test('遊んでいる間に起きたこと（集落の陥落など）からも作られる', () => {
    // S5-62
    const g = newGame();
    const camp = g.settlements.find((s) => s.id !== g.boundSid && !s.fallen && g.rOf(s).length <= 4)!;
    for (let i = 0; i < 20 && !camp.fallen; i++) resolveRaid(g, camp, 400, 'large');
    expect(camp.fallen).toBe(true);
    let story: string | null = null;
    for (let i = 0; i < 20 && !story; i++) story = Records.eventStory(g);
    expect(story).toBeTruthy();
    expect(story!.includes(camp.name) || g.residents.some((r) => story!.includes(r.name))).toBe(true);
  });
});
