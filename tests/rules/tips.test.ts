// 手引き（tips.ts）：住民が頭の上の吹き出しで一文ずつ言う。途中でやめた話は、収まってから初めから話し直す。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as Hero from '../../src/game/hero';
import * as Tips from '../../src/game/tips';
import { noRaids, run } from '../helpers/game';

function commoner(): Game {
  const g = new Game(12345, undefined, { birth: 'farmer' });
  noRaids(g);
  return g;
}

/** 主人公の集落の、主人公でない大人に、二文の手引きを一文目まで言わせる。 */
function speaking(g: Game) {
  const r = Hero.heroOf(g)!;
  const other = g.rOf(g.settlement(r.sid)!).find((o) => o.age >= 15 && o !== r && o.inside == null)!;
  const lines = ['一つ目。', '二つ目。'];
  g.tipsSeen.push('work');
  g.tipSpeaking = { id: 'work', rid: other.id, lines, i: 0, t: 0.1 };
  other.sayText = lines[0];
  other.sayT = 0.1;
  return { other, lines };
}

describe('手引きを途中でやめたら、初めから話し直す', () => {
  test('話し手に乗り移ったら、続きを主人公に言わせず、ほかの人が話し直す', () => {
    const g = commoner();
    const { other, lines } = speaking(g);
    Hero.possess(g, other);
    // 乗り移った時に消えても、手引きが続きの台詞を言わせないかを見るため、言いかけの台詞を戻す。
    other.sayText = lines[0];
    other.sayT = 0.1;
    Tips.update(g, 0.2);
    expect(g.tipSpeaking).toBeNull();
    expect(other.sayText).toBeNull();
    expect(g.tipsSeen).not.toContain('work');
    expect(g.tipsCut).toContain('work');
  });

  test('話し手が家に入ったら、ほかの人が話し直す', () => {
    const g = commoner();
    const { other } = speaking(g);
    other.inside = g.bOf(g.settlement(other.sid)!)[0].id;
    Tips.update(g, 0.2);
    expect(g.tipSpeaking).toBeNull();
    expect(g.tipsSeen).not.toContain('work');
    expect(g.tipsCut).toContain('work');
    other.inside = null;
    run(g, 0.1, { keepKnight: false });
  });
});
