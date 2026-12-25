// 主の死に際の形。体力が残りわずかになると、その者の話を最後まで見せる技を一つだけ足す。
// 手数を増やすのではなく、立つ所を読む順番を変える。打ち終わりには、必ず長い隙を置く。
import { FOES, blow, charge, pose, face, type Move } from './foes';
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
  // 列の三人を、続けて。
  *headsman(g, f) { for (let i = 0; i < 3; i++) yield* leapTo(g, f, { r: 64, air: 0.5, rec: i < 2 ? 0.15 : 0.1, type: 'cut', pose: 'chop' }); pose(f, 'kneel', 2.2); yield 2.2; },
  // 鐘の真下と外が、かわるがわる鳴る。
  *toller(g, f) { const { x, y } = f, on = circle(x, y, 112), out = ring(x, y, FAR, 120); yield* steps(g, f, [on, out, on, out, on].map((s, i) => ({ s: [s], wind: i ? 0.85 : 1.2 })), { type: 'blunt', fx: 'bell', pose: 'heave', rec: 2.2 }); },
  // 開いている部屋は一つだけで、隣へ隣へと移っていく。
  *plague(g, f) { const x = f.homeX, y = f.homeY, a0 = face(g, f), t = g.rng.chance(0.5) ? 1 : -1; yield* steps(g, f, [0, 1, 2, 3].map((i) => ({ s: [arc(x, y, a0 + t * i * 1.571, FAR, 4.5)], wind: i ? 1.05 : 1.5 })), { type: 'taint', fx: 'gore', pose: 'slam', rec: 2.1 }); },
  // 吊られた者が枝から一斉に落ちる。幹の下だけが空き、次に根がそこを突く。
  *root(g, f) { const { x, y } = f, out = ring(x, y, FAR, 122), on = circle(x, y, 112); yield* steps(g, f, [{ s: [out], wind: 2 }, { s: [on], wind: 1.05 }, { s: [out], wind: 1.05 }, { s: [on], wind: 1.05 }], { type: 'blunt', fx: 'hangfall', pose: 'attack', rec: 2.4 }); },
  // 灯が部屋を一回りし、消える前にもう一度、逆へ回る。
  *lampkeeper(g, f) { yield* sweepBeam(g, f, { len: 420, w: 11, turn: 5, dur: 3 }); yield* sweepBeam(g, f, { len: 420, w: 11, turn: -5, dur: 3 }); pose(f, 'stagger', 1.6); yield 1.6; },
  // 底の口が外から閉じ、中から開く。
  *quarry(g, f) { const x = f.homeX, y = f.homeY, jaw = [ring(x, y, FAR, 226), ring(x, y, 214, 118), circle(x, y, 106)]; yield* steps(g, f, [...jaw, ...[...jaw].reverse().slice(1)].map((s, i) => ({ s: [s], wind: i ? 0.9 : 1.2 })), { type: 'blunt', fx: 'quake', pose: 'attack', rec: 2.2 }); },
  // 巨人の両の手が、谷の片側ずつを押さえる。
  *bones(g, f) { const x = f.homeX, y = f.homeY, a = face(g, f); yield* steps(g, f, [0, 3.1416, 1.5708, -1.5708].map((d, i) => ({ s: [arc(x, y, a + d, FAR, 2.95)], wind: i ? 1.05 : 1.4 })), { type: 'blunt', fx: 'quake', pose: 'attack', rec: 2.2 }); },
  // 落ちない所を先に告げてから、そのとおりに落とす。
  *stargazer(g, f) {
    const x = f.homeX, y = f.homeY, a = g.rng.range(0, 6.283), at: Shape[] = [];
    for (let i = 0; i < 4; i++) at.push(circle(x + Math.cos(a + i * 1.25) * 88, y + Math.sin(a + i * 1.25) * 88, 46));
    pose(f, 'guard', 1.8); for (const s of at) { g.tell(f, s, 0.55, false, true); yield 0.42; }
    yield* steps(g, f, at.map((safe, i) => ({ s: [circle(x, y, FAR)], safe, wind: i ? 1.1 : 1.3 })), { type: 'holy', fx: 'star', pose: 'attack', rec: 2.1 });
  },
  // 暗がりに退いては、違う方から駆け込む。
  *manor(g, f) {
    let a = face(g, f);
    for (let i = 0; i < 4; i++) {
      g.fx({ k: 'vanish', x: f.x, y: f.y }); a += 1.9; const h = g.hero;
      // 主人公から見える所にだけ出る。壁の向こうから突進の予兆だけが来ることのないように。
      for (let k = 0; k < 12; k++) { const b = a + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.5, p = g.zone.near(h.x - Math.cos(b) * 190, h.y - Math.sin(b) * 190, 10); if (Math.hypot(p.x - h.x, p.y - h.y) < 90 || !g.zone.sees(p.x, p.y, h.x, h.y)) continue; a = b; f.x = p.x; f.y = p.y; break; } g.fx({ k: 'howl', x: f.x, y: f.y });
      yield* charge(g, f, { wind: i ? 0.6 : 0.8, dist: 330, speed: 640, rec: 0.12, dmg: 1, w: 19, type: 'cut' });
    }
    yield* blow(g, f, { wind: 0.7, rec: 0.1, shape: 'circle', reach: 80, type: 'cut', dmg: 1.2 }); pose(f, 'crouch', 2.1); yield 2.1;
  },
};
/** 主の技の表へ足す。奥の階の主も揃ってから、deep-bosses.ts が一度だけ呼ぶ。 */
export function addLastForms(): void {
  for (const [id, run] of Object.entries(FORMS)) {
    const b = BOSSES[id] as { phases: readonly number[] }; b.phases = [...b.phases, LAST]; const at = b.phases.length;
    // 初めの一度はすぐに見せ、その後はほかの技に混ぜる。
    (FOES[id].moves as Move[]).push(M('last', 0, 900, 13, run, { when: (_g, f) => f.phase >= at, w: 8 }));
  }
}
