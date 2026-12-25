// 主の死に際の形。体力が残りわずかになると、その者の話を最後まで見せる技を一つだけ足す。
// 手数を増やすのではなく、立つ所を読む順番を変える。打ち終わりには、必ず長い隙を置く。
import { FOES, pose, face, type Move } from './foes';
import { BOSSES, M, leapTo, sweepBeam } from './bosses';
import { arc, circle, ring, type Shape } from './combat';

import { FAR, steps } from './forms/steps';
import { FIELD_FORMS } from './forms/field';
import { MARSH_FORMS } from './forms/marsh';
import { HIGH_FORMS } from './forms/high';
import { CITY_FORMS } from './forms/city';

/** 死に際に入る体力の割合。 */
const LAST = 0.25;
const FORMS: Record<string, Move['run']> = {
  ...FIELD_FORMS, ...MARSH_FORMS, ...HIGH_FORMS, ...CITY_FORMS,
  // 主の間が絞首台で埋まり、列の者が三人おきに落とされる。落とされたばかりの台は、もう空いている。三度の後、本人が最後の首を取りに跳ぶ。
  *headsman(g, f) {
    const d = 124, h = g.hero, a = face(g, f), c = Math.cos(a), n = Math.sin(a), rows: Shape[][] = [[], [], []];
    // 三角に並ぶ台を三組に分ける。初めの組の一つは、いま立っている所に来る。
    for (let j = -7; j <= 7; j++) for (let i = -9; i <= 9; i++) { const u = (i + j / 2) * d, v = j * d * 0.866; if (Math.hypot(u, v) < FAR) rows[(((i - j) % 3) + 3) % 3].push(circle(h.x + u * c - v * n, h.y + u * n + v * c, 66)); }
    yield* steps(g, f, rows.map((s, i) => ({ s, wind: i ? 0.95 : 1.35 })), { type: 'blunt', fx: 'hang', pose: 'hang', omen: 'noose', rec: 0.1 });
    yield* leapTo(g, f, { r: 64, air: 0.5, rec: 0.1, type: 'cut', pose: 'leap' }); pose(f, 'kneel', 2.2); yield 2.2;
  },
  // 鐘の真下と外が、かわるがわる鳴る。
  *toller(g, f) { const { x, y } = f, on = circle(x, y, 112), out = ring(x, y, FAR, 120); yield* steps(g, f, [on, out, on, out, on].map((s, i) => ({ s: [s], wind: i ? 0.85 : 1.2 })), { type: 'blunt', fx: 'bell', pose: 'heave', rec: 2.2 }); },
  // 開いている部屋は一つだけで、隣へ隣へと移っていく。
  *plague(g, f) { const x = f.homeX, y = f.homeY, a0 = face(g, f), t = g.rng.chance(0.5) ? 1 : -1; yield* steps(g, f, [0, 1, 2, 3].map((i) => ({ s: [arc(x, y, a0 + t * i * 1.571, FAR, 4.5)], wind: i ? 1.05 : 1.5 })), { type: 'taint', fx: 'gore', pose: 'slam', rec: 2.1 }); },
  // 吊られた者が枝から一斉に落ちる。幹の下だけが空き、次に根がそこを突く。
  *root(g, f) { const { x, y } = f, out = ring(x, y, FAR, 122), on = circle(x, y, 112); yield* steps(g, f, [{ s: [out], wind: 2 }, { s: [on], wind: 1.05 }, { s: [out], wind: 1.05 }, { s: [on], wind: 1.05 }], { type: 'blunt', fx: 'hangfall', pose: 'attack', rec: 2.4 }); },
  // 灯が部屋を一回りし、消える前にもう一度、逆へ回る。
  *lampkeeper(g, f) { yield* sweepBeam(g, f, { len: 420, w: 11, turn: 5, dur: 3 }); yield* sweepBeam(g, f, { len: 420, w: 11, turn: -5, dur: 3 }); pose(f, 'stagger', 1.6); yield 1.6; },
};
/** 主の技の表へ足す。奥の階の主も揃ってから、deep-bosses.ts が一度だけ呼ぶ。 */
export function addLastForms(): void {
  for (const [id, run] of Object.entries(FORMS)) {
    const b = BOSSES[id] as { phases: readonly number[] }; b.phases = [...b.phases, LAST]; const at = b.phases.length;
    // 初めの一度はすぐに見せ、その後はほかの技に混ぜる。
    (FOES[id].moves as Move[]).push(M('last', 0, 900, 13, run, { when: (_g, f) => f.phase >= at, w: 8 }));
  }
}
