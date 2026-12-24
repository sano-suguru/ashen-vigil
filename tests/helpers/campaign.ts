// 通しの自動プレイ。一つが数十秒の計算で、同じファイルの中では並べて動かせないので、組み立てを三つのファイルに分けて走らせる。
import { expect, test } from 'vitest';
import { Game } from '../../src/game/game';
import { PLANS } from '../../tools/lib/bot';
import { Player } from '../../tools/lib/play';

export function campaign(ids: readonly string[]): void {
  test.each(ids)('%s：始まりから最後の主まで倒せる', (id) => {
    const plan = PLANS.find((p) => p.id === id)!, g = new Game({ seed: 42, origin: plan.origin }), p = new Player(g, plan);
    g.enter('home'); const won = p.campaign();
    expect([won, p.why]).toEqual([true, '']); expect(g.flags['slain:firstkeeper']).toBe(1);
  });
}
