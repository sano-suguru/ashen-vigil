// 主の死に際の形。体力が残りわずかになると、その者の話を最後まで見せる技を一つだけ足す。
// 手数を増やすのではなく、立つ所を読む順番を変える。打ち終わりには、必ず長い隙を置く。
import { FOES, charge, pose, face, dmgOf, reachOf, type Move } from './foes';
import { BOSSES, M, leapTo, sweepBeam } from './bosses';
import { arc, circle, line, ring, foeStrike, type Shape } from './combat';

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
  // 門が両側から閉じる。残った細い所を、門番が通る。
  *warden(g, f) {
    const x = f.homeX, y = f.homeY, a = face(g, f), nx = -Math.sin(a), ny = Math.cos(a), leaf = (d: number, w: number): Shape => line(x + nx * d - Math.cos(a) * FAR, y + ny * d - Math.sin(a) * FAR, a, FAR * 2, w);
    yield* steps(g, f, ([[430, 180], [192, 58], [94, 38]] as const).map(([d, w], i) => ({ s: [leaf(d, w), leaf(-d, w)], wind: i ? 0.75 : 1 })), { type: 'blunt', fx: 'doorbreak', pose: 'guard', rec: 0.1 });
    yield* charge(g, f, { wind: 0.8, dist: 420, speed: 420, rec: 1.7, dmg: 1.3, w: 26, heavy: true });
  },
  // 塚の剣が、中から外へ渦を巻いて立ち上がる。
  *swordheap(g, f) {
    pose(f, 'rise', 3); const { x, y } = f, a0 = face(g, f) - ((reachOf(g, f) - 34) / 15) * 0.5; // 渦の腕が、いま立っている所を通る
    for (let i = 0; i < 16; i++) { for (const arm of [0, 3.1416]) { const a = a0 + arm + i * 0.5, d = 40 + i * 15, c = circle(x + Math.cos(a) * d, y + Math.sin(a) * d, 34); g.tell(f, c, 0.85, true); g.after(0.85, () => { if (f.state === 'dead') return; foeStrike(g, f, c, dmgOf(f), 'cut', { push: 90 }); g.fx({ k: 'sword', x: c.x, y: c.y, r: 34, type: 'cut' }); }); } yield 0.13; }
    yield 0.8; pose(f, 'stagger', 1.9); yield 1.9;
  },
  // 橋板が一枚おきに焼け落ち、次に残りが落ちる。
  *rider(g, f) {
    const x = f.homeX, y = f.homeY, a = face(g, f), c = Math.cos(a), n = Math.sin(a), plank = (i: number): Shape => line(x + c * i * 62 + n * FAR, y + n * i * 62 - c * FAR, a + Math.PI / 2, FAR * 2, 25);
    const odd = [-9, -7, -5, -3, -1, 1, 3, 5, 7, 9].map(plank), even = [-8, -6, -4, -2, 0, 2, 4, 6, 8].map(plank);
    yield* steps(g, f, [{ s: odd, wind: 1.1 }, { s: even, wind: 0.8 }, { s: odd, wind: 0.8 }], { type: 'fire', fx: 'blast', pose: 'rear', rec: 0.2 });
    yield* charge(g, f, { wind: 0.7, dist: 460, speed: 540, rec: 1.9, dmg: 1.2, w: 23, heavy: true, pose: 'rear' });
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
