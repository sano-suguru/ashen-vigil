import type { Fx } from '../game/types';

export interface Block { x: number; half: number; bottom: number; top: number }
type Amount = { id: number; x: number; y: number; z: number; rank: number; big: boolean; value: number; type: string; t: number; age: number; lift?: number; paused?: boolean; pointed?: boolean };
type Point = (x: number, y: number, z: number) => { x: number; y: number };
type Label = Block & { id: number; text: string; size: number; opacity: number; type: string };
const life = (n: Amount) => n.big ? 0.8 : 0.6;
const overlaps = (a: Block, b: Block) => Math.abs(a.x-b.x) < a.half + b.half && a.top < b.bottom && a.bottom > b.top;

/** 同じ相手への連撃だけを足す。密集した十体の傷が一体の数字に見えないようにする。
 *  描く枠から漏れても時刻は進む。消した表示に後の一打を加算しない。 */
export class DamageNumbers {
  private amounts = new Map<number, Amount>();

  clear() { this.amounts.clear(); }

  add(e: Fx, rank: number, head: number) {
    const id = e.id ?? 0, old = this.amounts.get(id);
    const follow = old && old.age < 0.22 && Math.hypot(e.x - old.x, e.y - old.y) < 46 ? old : undefined;
    this.amounts.set(id, {
      id, x: e.x, y: e.y, z: head, rank, big: !!e.r || !!follow?.big,
      value: (follow?.value ?? 0) + (e.n ?? 0), type: e.type ?? 'cut',
      t: Math.min(0.1, follow?.t ?? 0), age: follow?.age ?? 0, lift: follow?.lift,
    });
  }

  step(dt: number) {
    for (const [id, n] of this.amounts) {
      n.t += dt; n.age += dt;
      if (n.t >= life(n)) this.amounts.delete(id);
    }
  }

  labels(at: Point, width: number, height: number, dpr: number, bars: readonly Block[], reading?: number): Label[] {
    const out: Label[] = [];
    const score = (n: Amount) => (n.id === reading ? 100 : 0) + 6 * n.rank + (n.lift !== undefined && !n.paused ? 3 : 0) + (n.big ? 2 : 0) - n.t;
    const limit = Math.max(5, Math.min(14, Math.floor(width / (dpr * 128))));
    const order = [...this.amounts.values()].map(n => ({
      n, priority: score(n), y: at(n.x, n.y, n.z).y,
    })).sort((a, b) => b.priority - a.priority || a.y - b.y);
    for (const { n } of order) {
      // 一度裏へ回った数字は同じ傷では戻さない。体力の棒が揺れても数字が明滅しない。
      const pointed = n.id === reading;
      if (pointed && !n.pointed) { n.paused = false; n.lift = undefined; }
      n.pointed = pointed;
      if (n.paused) continue;
      n.paused = true;
      if (out.length >= limit) continue;
      const k = n.t / life(n), s = at(n.x, n.y, n.z + 12 * k * (2-k));
      const size = n.big ? 18 : 14, text = String(Math.max(1, Math.round(n.value)));
      const half = (size * 0.33 * Math.max(3, text.length) + 5) * dpr, h = (size + 3) * dpr;
      const x = Math.round(s.x);
      if (x < half || x > width - half || s.y > height + h || s.y < 0) continue;
      // 頭よりも上に短く浮かせる。遠くへ追い出すと、隣の相手の数字に見える。
      const bottom = Math.max(h, Math.round(s.y - (n.rank && n.rank < 3 ? 22 : 10) * dpr));
      const t: Label = { id: n.id, x, half, bottom, top: bottom - h, size, text, opacity: Math.min(1, (1-k)*2.5), type: n.type };
      // 狭い所では、目の前の棒だけをよけてもすぐ隣の頭に掛かる。初めに頭の列の上を狙う。
      if (n.lift === undefined) {
        for (const b of bars) {
          if (Math.abs(b.x - x) > b.half + half + 4*dpr || b.top < bottom - 4*h || b.top > bottom + 6*dpr) continue;
          t.bottom = Math.min(t.bottom, b.top - 18*dpr);
        }
        t.bottom = Math.max(h + 9*dpr, t.bottom);
        n.lift = Math.max(0, bottom - t.bottom);
      }
      t.bottom = Math.max(h, bottom - n.lift);
      t.top = t.bottom - h;
      const before = t.bottom;
      for (const b of bars) if (overlaps(t,b)) {
        t.bottom = b.top - dpr; t.top = t.bottom - h;
      }
      if (t.top < 0 || t.bottom > height || before - t.bottom > 6*dpr || bars.some(b => overlaps(t, b))) continue;
      const room = { ...t, top: t.top - 8*dpr, bottom: t.bottom + 8*dpr };
      if (out.some(b => overlaps(room, b))) continue;
      n.lift = bottom - t.bottom;
      n.paused = false;
      out.push(t);
    }
    return out;
  }
}
