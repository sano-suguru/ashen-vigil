// 最後の形の共通の運び：予兆と打ち込みを順に繰り返す。
import type { Game } from '../game';
import type { Foe, Omen, Wound } from '../types';
import { pose, dmgOf, type Script } from '../foes';
import { foeStrike, inShape, type Shape } from '../combat';

export interface Step { s: readonly Shape[]; wind: number; /** 立っていれば当たらない所。青い印で見せる。 */ safe?: Shape }
/** 主の間を覆い、離れて射る者にも立つ所を選ばせる長さ（主が呼び戻される 560 より遠く）。 */
export const FAR = 600;

/** 予兆と打ち込みを順に繰り返す。一度の打ち込みで受けるのは、形が重なっていても一つだけ。 */
export function* steps(g: Game, f: Foe, list: readonly Step[], o: { type: Wound; fx: string; pose: string; dmg?: number; rec: number; /** 部屋を貫く形は、一つの絵を引き伸ばすと画面を覆うので、代わりに見せる絵をここで出す。 */ show?: (q: Shape) => void; /** 主の兆しと違う物が来る時の、地面の絵。 */ omen?: Omen }): Script {
  for (const { s, wind, safe } of list) {
    pose(f, o.pose, wind + 0.12, wind);
    for (const q of s) g.tell(f, q, wind, false, false, o.omen);
    if (safe) g.tell(f, safe, wind, false, true);
    yield wind;
    let done = !!safe && inShape(safe, g.hero.x, g.hero.y, 0);
    for (const q of s) {
      const on = inShape(q, g.hero.x, g.hero.y, g.hero.r);
      foeStrike(g, f, q, dmgOf(f) * (o.dmg ?? 1.1), o.type, { push: 120, spare: on && done });
      done ||= on;
      if (o.show) o.show(q); else g.fx({ k: o.fx, x: q.x, y: q.y, a: q.dir, r: q.r, type: o.type });
    }
    yield 0.12;
  }
  pose(f, 'stagger', o.rec); yield o.rec;
}
