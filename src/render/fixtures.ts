// 部材の有無と仕掛けの動きを一つの姿にする。時間は発射側から読み、休止中に弦や鐘だけが動かないようにする。
import { jammed } from '../game/siege';
import { BUILDS, fitted } from '../game/builds';
import type { Game } from '../game/game';
import type { BuildKind, Structure } from '../game/types';

/** 建てる前の見本は静止した姿。移設中は鍛えた姿を保つ。 */
export function fixturePose(g: Game, kind: BuildKind, b?: Structure): number {
  const lv = b?.level ?? 1;
  switch (kind) {
    case 'smithy': return Math.min(2, lv >> 1);
    case 'palisade': case 'wall': return lv > 2 ? 1 : 0;
    case 'ballista': {
      const part = +fitted(g, kind);
      // 索敵していない間の再確認の待ち（0.24 秒）と、射出直後の弦を区別する。
      if (b?.aim) return part + (b.aim.t <= 0.21 ? 4 : b.aim.t <= 0.38 ? 2 : 0);
      return b && b.cd > 1.61 ? part + 6 : part;
    }
    case 'firepot': {
      const part = +fitted(g, kind);
      return !b || b.cd < 3.04 ? part : b.cd > 3.37 ? part + 2 : part + 4;
    }
    // cd は建てたときにもばらつく。杭が刺さっても、網に掛けられない巨体には引き上げない。
    case 'spikes': return fitted(g, kind) ? (b?.echo ?? 0) > 0 ? 2 : 1 : 0;
    case 'holylamp': {
      if (!fitted(g, kind)) return 0;
      if (!b?.echo || b.echo < 3.69) return 1;
      const swing = Math.sin((4.5 - b.echo) * 20);
      return Math.abs(swing) < 0.39 ? 1 : swing > 0 ? 2 : 3;
    }
    default: return BUILDS[kind].variant;
  }
}

// 移設の見本と元の位置を同時に数えると、前と同じ所まで届くように見える。
export function otherLamps(g: Game, selected?: Structure): Structure[] {
  return g.structs.filter(b => b.kind === 'holylamp' && b !== selected && b.hp > 0 && !jammed(g, b));
}

export const fireHeight = (g: Game): number => fitted(g, 'firepot') ? 14 : 9;
