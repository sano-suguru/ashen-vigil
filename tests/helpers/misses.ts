// 何万もの点や組を確かめる時に、失敗した物を集めて終わりに一度だけ確かめる（ループの中で expect を呼ぶと、一回ごとの重さが積もる）。
// 大きく壊れた時に何十万もの行を並べて出さないよう、記録するのは初めの数件だけで、ほかは数だけ数える。
import { expect } from 'vitest';

const KEEP = 20;

export class Misses {
  readonly first: string[] = [];
  count = 0;

  add(what: string): void {
    if (this.count++ < KEEP) this.first.push(what);
  }

  /** 失敗した物がないことを確かめる。落ちた時は、数と初めの数件を出す。 */
  expectNone(label: string): void {
    expect(this.first, `${label}：${this.count} 件（初めの ${this.first.length} 件）`).toEqual([]);
  }
}
