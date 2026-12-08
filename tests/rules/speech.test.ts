// 頭の上の吹き出し（設計書 §41）：言わせた台詞は、言った人がどう動いていても、時が過ぎれば消える。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as Hero from '../../src/game/hero';
import { noRaids, run } from '../helpers/game';

describe('吹き出しは時が過ぎれば消える（§41）', () => {
  test('自分では動かない住民（主人公・騎士・眠っている人狼）の吹き出しも消える', () => {
    const g = new Game(12345, undefined, { birth: 'farmer' });
    noRaids(g);
    const r = Hero.heroOf(g)!;
    const [a, b] = g.rOf(g.settlement(r.sid)!).filter((o) => o.age >= 15 && o !== r);
    a.job = 'knight';
    b.slumberT = 999;
    for (const o of [r, a, b]) { o.sayText = '残る？'; o.sayT = 1; }
    run(g, 2, { keepKnight: false });
    expect(r.sayText).toBeNull();
    expect(a.sayText).toBeNull();
    expect(b.sayText).toBeNull();
  });
});
