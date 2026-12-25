// 最後の形の共通の運び：予兆と打ち込みを順に繰り返す。
import type { Game } from '../game';
import type { Foe, Omen, Tell, Wound } from '../types';
import { pose, dmgOf, type Script } from '../foes';
import { foeStrike, inShape, type Shape } from '../combat';

export interface Step { s: readonly Shape[]; wind: number; /** 立っていれば当たらない所。青い印で見せる。 */ safe?: Shape }
/** 主の間を覆い、離れて射る者にも立つ所を選ばせる長さ（主が呼び戻される 560 より遠く）。 */
export const FAR = 600;

/** 立っていてよい所に、足が掛かっているか。体の中心で決めると、敷石の縁に立って見えるのに当たる。 */
export const onSafe = (g: Game, s: Shape): boolean => inShape(s, g.hero.x, g.hero.y, 5);

/** 打った所に、小さな絵を散らす。形は主の間より大きいので、真ん中から 330 までに置き、立っていてよい所（safe）は空ける。並びは黄金角で均し、乱数を使わない（絵のために g.rng を進めない）。 */
export const strew = (g: Game, f: Foe, k: string, r: number, gap: number, type: Wound, at?: { x: number; y: number }) => (q: Shape, safe: readonly Shape[] = []): void => {
  const span = 330, n = Math.round((span / gap) ** 2 * 3.1), c = at ?? { x: f.homeX, y: f.homeY }; let put = 0;
  for (let i = 0; i < n && put < 26; i++) { const d = span * Math.sqrt((i + 0.5) / n), a = i * 2.39996, x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d; if (!inShape(q, x, y, -r * 0.5) || safe.some((c) => inShape(c, x, y, r * 0.5))) continue; g.fx({ k, x, y, a, r, type }); put++; }
};
/** 予兆と打ち込みを順に繰り返す。一度の打ち込みで受けるのは、形が重なっていても一つだけ。 */
export function* steps(g: Game, f: Foe, list: readonly Step[], o: { type: Wound; fx: string; pose: string; dmg?: number; rec: number; /** 主の決まりの兆しと違う絵を地に出す。 */ omen?: Omen; /** 影の予兆で、落ちてくる物。 */ cast?: Tell['cast']; /** 打った絵を、形ごとに置く（なければ fx を形の真ん中に一つ）。 */ show?(q: Shape, safe: readonly Shape[]): void }): Script {
  for (const { s, wind, safe } of list) {
    pose(f, o.pose, wind + 0.12, wind);
    for (const q of s) { const t = g.tell(f, q, wind); if (o.omen) t.omen = o.omen; if (o.cast) t.cast = o.cast; }
    if (safe) g.tell(f, safe, wind, false, true);
    yield wind;
    let done = !!safe && onSafe(g, safe);
    for (const q of s) {
      const on = inShape(q, g.hero.x, g.hero.y, g.hero.r);
      foeStrike(g, f, q, dmgOf(f) * (o.dmg ?? 1.1), o.type, { push: 120, spare: on && done });
      done ||= on;
      if (o.show) o.show(q, safe ? [safe] : []); else g.fx({ k: o.fx, x: q.x, y: q.y, a: q.dir, r: q.r, type: o.type });
    }
    yield 0.12;
  }
  if (o.rec) { pose(f, 'stagger', o.rec); yield o.rec; }
}
