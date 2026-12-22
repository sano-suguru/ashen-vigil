/**
 * 最小ヒープ。比べ方と入れ替えの順は素直な入れ替え式と同じで（同じ優先度の取り出し順も同じ）、
 * 入れ替えの代わりに穴をずらし、型付き配列を使い回して、ガベージを出さない。
 */
export class Heap {
  private k = new Int32Array(1024);
  private p = new Float64Array(1024);
  size = 0;
  /** 直前に pop した要素の優先度。 */
  topPri = 0;
  clear(): void {
    this.size = 0;
  }
  push(key: number, pri: number): void {
    if (this.size === this.k.length) {
      const k = new Int32Array(this.size * 2), p = new Float64Array(this.size * 2);
      k.set(this.k); p.set(this.p);
      this.k = k; this.p = p;
    }
    const k = this.k, p = this.p;
    let i = this.size++;
    while (i > 0) {
      const j = (i - 1) >> 1;
      if (p[j] <= pri) break;
      k[i] = k[j]; p[i] = p[j];
      i = j;
    }
    k[i] = key; p[i] = pri;
  }
  pop(): number {
    const k = this.k, p = this.p;
    const top = k[0];
    this.topPri = p[0];
    const n = --this.size;
    if (n > 0) {
      const lk = k[n], lp = p[n];
      let i = 0;
      while (i * 2 + 1 < n) {
        const l = i * 2 + 1, r = l + 1;
        // 同点では左の子を選び、親と同じなら動かさない（川や道筋の選択に影響する）。
        // 左右は予測しにくい。右を選ぶ時だけ 1 を足すと、V8 では分岐を減らせる。
        const m = l + +(r < n && p[r] < p[l]);
        if (p[m] >= lp) break;
        k[i] = k[m]; p[i] = p[m];
        i = m;
      }
      k[i] = lk; p[i] = lp;
    }
    return top;
  }
}
