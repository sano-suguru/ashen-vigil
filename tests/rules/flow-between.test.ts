// 人生と人生の間の早送り（設計書 §33 の 7・20）。時を流す仕組み（flow.test.ts）を、一生の終わりから次の人生へ渡す所で使う。
// 重いテストが多く、一つのファイルにまとめると CI で分けて走らせる時に一台だけ遅れるので、flow.test.ts から分けている。
import { describe, expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import * as Hero from '../../src/game/hero';
import * as Flow from '../../src/game/flow';
import * as Residents from '../../src/game/residents';
import { eraOf } from '../../src/game/time';
import { reload } from '../helpers/game';
import * as Review from '../../src/game/review';
import * as Life from '../../src/game/life';

describe('人生と人生の間（§33 の 7・20）', () => {
  /** 主人公に幼い娘を持たせてから死なせる。 */
  function diedWithChild(seed = 12345): { g: Game; dead: ReturnType<typeof Hero.heroOf> & object; kid: ReturnType<Game['makeResident']> } {
    const g = new Game(seed, undefined, { birth: 'farmer' });
    const dead = Hero.heroOf(g)!;
    dead.age = 30;
    const s = g.settlement(dead.sid)!;
    const kid = g.makeResident(s.id, 'f', 6, 'none', 'born', s.x + 20, s.y + 40);
    kid.parents = [dead.sex === 'm' ? dead.id : null, dead.sex === 'f' ? dead.id : null] as never;
    dead.children = [...dead.children, kid.id];
    Residents.assignHomes(g, s);
    g.residentsChanged();
    Residents.die(g, dead, 'テストで');
    return { g, dead, kid };
  }

  test('流れる年は 3〜8 年で、4〜5 年が出やすい（一様にしない。§15）', () => {
    const g = new Game(12345, undefined, { birth: 'farmer' });
    const count = new Map<number, number>();
    for (let id = 0; id < 2000; id++) { const y = Flow.betweenYears(g, id); count.set(y, (count.get(y) ?? 0) + 1); }
    expect([...count.keys()].sort()).toEqual([3, 4, 5, 6, 7, 8]);
    const top = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([y]) => y).sort();
    expect(top).toEqual([4, 5]);
  });

  test('死んだ後に時を流すと、その年数が過ぎ、主人公なしで止まらずに流れ切る。結びは保存に残る', () => {
    const { g, dead } = diedWithChild();
    expect(g.lifeOver?.rid).toBe(dead.id);
    const day0 = g.clock.day;
    Flow.runBetween(g, 4);
    expect(eraOf(g.cal, g.clock.day) - eraOf(g.cal, day0)).toBe(4);
    const res = Flow.endBetween(g)!;
    expect(res.title).toBe('4年後……');
    expect(res.lines[0]).toContain(`${dead.name}の死から、4年が過ぎた。`);
    expect(g.flowing).toBeNull();
    expect(g.life.interlude?.done?.title).toBe('4年後……');
    // まだ続ける人は選んでいない。
    expect(g.lifeOver?.rid).toBe(dead.id);
  });

  test('幼くて続ける人に選べない子の消息を伝え、流れた後の顔ぶれで続ける人を選ぶ', () => {
    const { g, dead, kid } = diedWithChild();
    expect(Review.successors(g, dead).some((c) => c.rid === kid.id)).toBe(false);
    Flow.runBetween(g, 5);
    const res = Flow.endBetween(g)!;
    // 子が生き延びるかは世界の成り行きなので、どちらでも消息が一行ある。
    expect(res.lines.some((l) => l.includes(`娘の${kid.name}`))).toBe(true);
  });

  test('家族の消息：幼い子の年と居場所・移った人・死んだ人（死因が無くても文が崩れない）', () => {
    const { g, kid } = diedWithChild();
    const dead = g.resident(g.lifeOver!.rid)!;
    const s = g.settlement(dead.sid)!;
    const other = g.settlements.find((o) => o.id !== s.id && !o.fallen)!;
    // よその集落で暮らしていた息子（動いていないので「移った」とは言わない）と、家にいた息子（よそへ移る）。
    const away = g.makeResident(other.id, 'm', 20, 'farmer', 'born', other.x, other.y);
    const mover = g.makeResident(s.id, 'm', 18, 'farmer', 'born', s.x, s.y);
    const lost = g.makeResident(s.id, 'm', 16, 'farmer', 'born', s.x, s.y);
    for (const o of [away, mover, lost]) { o.parents = [dead.sex === 'm' ? dead.id : null, dead.sex === 'f' ? dead.id : null] as never; dead.children.push(o.id); }
    g.residentsChanged();
    Flow.startBetween(g, 4);
    kid.age = 11;
    mover.sid = other.id;
    lost.alive = false;
    lost.deathCause = undefined;
    g.flowing!.done = true;
    const res = Flow.endBetween(g)!;
    expect(res.lines).toContain(`娘の${kid.name}は11歳になった。${s.name}で暮らしている。`);
    expect(res.lines).toContain(`息子の${mover.name}は、${other.name}へ移った。`);
    // 名前は乱数で決まるので、亡くなった親と同じ名のこともある。息子としての消息がないことを見る。
    expect(res.lines.some((l) => l.includes(`息子の${away.name}`))).toBe(false);
    expect(res.lines).toContain(`息子の${lost.name}が死んだ。`);
  });

  test('流れ終えて続ける人を選ぶと、人生の間の時の記録は消える', () => {
    const { g, dead } = diedWithChild();
    Flow.startBetween(g, 3);
    g.flowing!.done = true;
    Flow.endBetween(g);
    expect(g.life.interlude?.done).toBeTruthy();
    const c = Review.successors(g, dead).find((o) => o.rid >= 0)!;
    expect(c).toBeTruthy();
    Review.continueAs(g, dead, g.resident(c.rid)!);
    expect(g.lifeOver).toBeNull();
    expect(g.life.interlude).toBeUndefined();
  });

  test('流す前に保存して読み込み直しても、同じ流れになる（途中で閉じたら、次に開いた時に流す前からもう一度流す）', () => {
    const a = diedWithChild();
    a.g.life.interlude = { years: 4 };
    const b = reload(a.g);
    expect(b.life.interlude).toEqual({ years: 4 });
    Flow.runBetween(a.g, 4);
    Flow.runBetween(b, 4);
    expect(Flow.endBetween(b)).toEqual(Flow.endBetween(a.g));
  });

  test('早送りの景色の速さで刻んで進めても、一息に流した時と同じ結果になる（§33 の 32）', () => {
    // 前のゲームの刻みの余りを、次のゲームに持ち越さない（読み込み直すと、同じページで新しいゲームを作る）。
    // 別のゲームを先に半端に刻んでおく。刻みの余りが Game の外（モジュール）にあると、ここで a と b の結果が食い違う。
    Life.update(new Game(1, undefined, { birth: 'farmer' }), 2.9);
    const a = diedWithChild();
    const b = reload(a.g);
    Flow.runBetween(a.g, 3);
    Flow.startBetween(b, 3);
    // 1 フレームぶんずつ（世界の時で 30〜400 秒、ばらばらに）進める。
    let k = 0;
    while (!b.flowing!.done) Flow.advance(b, 1e9, 30 + ((k++ * 97) % 370));
    expect(Flow.endBetween(b)).toEqual(Flow.endBetween(a.g));
  });

  test('流れる間に家族が死ぬと、その時に大きな行として流れる（ゆっくりにして読ませる）', () => {
    const { g, kid } = diedWithChild();
    Flow.startBetween(g, 3);
    Flow.advance(g, 1e9, 10);
    expect(g.flowing!.lines.some((l) => l.big)).toBe(false);
    Residents.die(g, kid, '冬の病で');
    Flow.advance(g, 1e9, 10);
    const big = g.flowing!.lines.filter((l) => l.big);
    expect(big).toEqual([expect.objectContaining({ text: `娘の${kid.name}が死んだ。冬の病で。`, big: 'death' })]);
    // 二度は流さない。
    Flow.advance(g, 1e9, 10);
    expect(g.flowing!.lines.filter((l) => l.big).length).toBe(1);
  });

  test('流れる行が残す数を超えても、新しい行は通し番号で見つかる（古い行を前から捨てた数を数える）', () => {
    const { g, kid } = diedWithChild();
    const f = Flow.startBetween(g, 3);
    for (let i = 0; i < Flow.LINES_KEEP + 50; i++) g.chronicle.push({ day: g.clock.day, time: '', text: `埋め草${i}`, kind: 'info' });
    Flow.advance(g, 1e9, 10);
    expect(f.lines.length).toBe(Flow.LINES_KEEP);
    const seen = f.dropped + f.lines.length;
    expect(seen).toBeGreaterThanOrEqual(Flow.LINES_KEEP + 50);
    Residents.die(g, kid, '冬の病で');
    Flow.advance(g, 1e9, 10);
    // 画面がこれまでに見た通し番号より後ろに、家族の死の行がある。
    const fresh = f.lines.slice(seen - f.dropped);
    expect(fresh.some((l) => l.big === 'death')).toBe(true);
  });

  test('流れる間に亡くなった人の集落が落ちると、その時に大きな行として流れる', () => {
    const { g, dead } = diedWithChild();
    const s = g.settlement(dead.sid)!;
    Flow.startBetween(g, 3);
    s.fallen = true;
    Flow.advance(g, 1e9, 10);
    expect(g.flowing!.lines.filter((l) => l.big === 'fall').map((l) => l.text)).toEqual([`${s.name}が落ちた。`]);
  });
});
