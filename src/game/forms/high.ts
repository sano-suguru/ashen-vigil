// 高地と灰の荒野の主の、最後の形。どれも、その者が死ぬ前に見た物で主の間を満たす。
import type { Game } from '../game';
import type { Foe, Wound } from '../types';
import { blow, charge, face, pose, type Move } from '../foes';
import { arc, circle, inShape, line, ring, type Shape } from '../combat';
import { HIGHHOLD as HOLD } from '../../world/land/highhold';
import { FAR, steps } from './steps';

/** 打った所に、小さな絵を散らす。形は主の間より大きいので、真ん中から 330 までに置く。並びは黄金角で均し、乱数を使わない（絵のために g.rng を進めない）。 */
const strew = (g: Game, f: Foe, k: string, r: number, gap: number, type: Wound) => (q: Shape): void => {
  const span = 330, n = Math.round((span / gap) ** 2 * 3.1); let put = 0;
  for (let i = 0; i < n && put < 26; i++) { const d = span * Math.sqrt((i + 0.5) / n), a = i * 2.39996, x = f.homeX + Math.cos(a) * d, y = f.homeY + Math.sin(a) * d; if (!inShape(q, x, y, -r * 0.5)) continue; g.fx({ k, x, y, a, r, type }); put++; }
};
/** 主の間を貫く扇。遠い弧一本では足元に何も出ないので、内にも同じ向きの弧を重ね、どこに立っていても危ない側が読めるようにする（当たるのは一度だけ）。 */
const fan = (x: number, y: number, dir: number, w: number): Shape[] => [FAR, 330, 190, 96].map((r) => arc(x, y, dir, r, w));
/** 重ねた弧のうち、いちばん外の一つだけで絵を出す。 */
const once = (show: (q: Shape) => void) => (q: Shape): void => { if (q.r === FAR) show(q); };
/** 主の間に、まだ立っている黒い石。 */
const stones = (g: Game, f: Foe): { x: number; y: number }[] => g.zone.posts.filter((p) => p.kind === 'highhold' && p.variant === HOLD.SHARD && Math.hypot(p.x - f.homeX, p.y - f.homeY) < 320);

export const HIGH_FORMS: Record<string, Move['run']> = {
  // 奈落の口。底が外から閉じ、中から開く。
  *quarry(g, f) { const x = f.homeX, y = f.homeY, jaw = [ring(x, y, FAR, 226), ring(x, y, 214, 118), circle(x, y, 106)]; yield* steps(g, f, [...jaw, ...[...jaw].reverse().slice(1)].map((s, i) => ({ s: [s], wind: i ? 0.9 : 1.2 })), { type: 'blunt', fx: 'quake', pose: 'spill', rec: 2.2, show: strew(g, f, 'rock', 40, 74, 'blunt') }); },
  // 巨人の両の手が、谷の片側ずつを押さえる。押さえられた所の骨の束は潰れ、もう誰の体にもならない。
  *bones(g, f) {
    const x = f.homeX, y = f.homeY, a = face(g, f), show = strew(g, f, 'quake', 52, 84, 'blunt');
    yield* steps(g, f, [0, 3.1416, 1.5708, -1.5708].map((d, i) => ({ s: fan(x, y, a + d, 2.95), wind: i ? 1.05 : 1.4 })), { type: 'blunt', fx: 'quake', pose: 'heave', rec: 2.2, show: once((q) => { show(q); g.smash(q); }) });
  },
  // 落ちない所を先に告げてから、そのとおりに落とす。
  *stargazer(g, f) {
    const x = f.homeX, y = f.homeY, a = g.rng.range(0, 6.283), at: Shape[] = [];
    for (let i = 0; i < 4; i++) at.push(circle(x + Math.cos(a + i * 1.25) * 88, y + Math.sin(a + i * 1.25) * 88, 46));
    pose(f, 'guard', 1.8); for (const s of at) { g.tell(f, s, 0.55, false, true); yield 0.42; }
    yield* steps(g, f, at.map((safe, i) => ({ s: [circle(x, y, FAR)], safe, wind: i ? 1.1 : 1.3 })), { type: 'holy', fx: 'star', pose: 'heave', rec: 2.1, show: strew(g, f, 'star', 34, 80, 'holy') });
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
  // もう一段だけ。螺旋の段が足元から下へ抜けていき、残る二つの踏み板だけが、一段ずつ回る。掘り切ると、膝をつく。
  *foreman(g, f) {
    const x = f.homeX, y = f.homeY, a0 = face(g, f) + 0.4, t = g.rng.chance(0.5) ? 1 : -1, open = 1.05, w = Math.PI - open;
    yield* steps(g, f, [0, 1, 2, 3, 4].map((i) => ({ s: [0, Math.PI].flatMap((d) => fan(x, y, a0 + t * i * 0.56 + Math.PI / 2 + d, w)), wind: i ? 1.1 : 1.5 })), { type: 'blunt', fx: 'rock', pose: 'slam', rec: 0, show: once(strew(g, f, 'rock', 42, 78, 'blunt')) });
    pose(f, 'kneel', 2.6); yield 2.6;
  },
  // 殻の外が見えた晩。光が主の間を満たし、冷えた黒い石の陰だけが残る。石が残っていなければ、自分の殻の欠片を落として陰を作る。
  *fallenstar(g, f) {
    const hx = f.homeX, hy = f.homeY; let last: { x: number; y: number } | null = null;
    for (let i = 0; i < 4; i++) {
      const h = g.hero, near = stones(g, f).filter((p) => p !== last).map((p) => ({ p, d: Math.hypot(p.x - h.x, p.y - h.y) })).filter((o) => o.d < 240).sort((a, b) => a.d - b.d), pick = near.length ? near[g.rng.int(0, Math.min(1, near.length - 1))].p : null;
      const a1 = Math.atan2(h.y - hy, h.x - hx) + (i % 2 ? 0.8 : -0.8), s = pick ?? g.zone.near(hx + Math.cos(a1) * 110, hy + Math.sin(a1) * 110, 12); last = pick;
      // 光る者は、石をはさんで、陰が床の上に落ちる側に立つ。
      let star = { x: hx, y: hy }, shade = { x: s.x, y: s.y }, best = 1e9; const out = Math.atan2(s.y - hy, s.x - hx) + Math.PI;
      for (let k = 0; k < 12; k++) { const b = out + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.52, q = { x: s.x - Math.cos(b) * 58, y: s.y - Math.sin(b) * 58 }, p = { x: s.x + Math.cos(b) * 120, y: s.y + Math.sin(b) * 120 }; if (!g.zone.fits(q.x, q.y, 12) || !g.zone.fits(p.x, p.y, 10)) continue; const d = Math.hypot(q.x - h.x, q.y - h.y) + k * 6; if (d < best) { best = d; star = p; shade = q; } }
      g.fx({ k: 'vanish', x: f.x, y: f.y }); f.x = star.x; f.y = star.y; if (!pick) g.fx({ k: 'rock', x: s.x, y: s.y, r: 34, type: 'blunt' });
      const safe = circle(shade.x, shade.y, 48), dark = Math.atan2(shade.y - star.y, shade.x - star.x), wind = Math.max(i ? 1.05 : 1.4, 0.55 + Math.hypot(shade.x - h.x, shade.y - h.y) / 115);
      yield* steps(g, f, [{ s: [circle(hx, hy, FAR)], safe, wind }], { type: 'holy', fx: 'nova', pose: 'heave', rec: 0, show: () => {
        g.fx({ k: 'starnova', x: f.x, y: f.y, r: 120, type: 'holy' });
        for (let k = 1; k < 15; k++) g.fx({ k: 'starline', x: f.x, y: f.y, a: dark + (k / 15) * 6.283, r: 400, type: 'holy' }); // 陰の向きにだけ、光の筋が通らない
      } });
    }
    pose(f, 'stagger', 2.4); yield 2.4;
  },
  // 三人分の揺り籠。火が部屋を縞に這い、揺り籠の揺れに合わせて右へ左へ寄る。揺れるほど速くなり、最後に手を止めて子守唄が途切れる。
  *nurse(g, f) {
    const x = f.homeX, y = f.homeY, a = face(g, f), c = Math.cos(a), s = Math.sin(a), h = g.hero, u0 = (h.x - x) * -s + (h.y - y) * c, t = g.rng.chance(0.5) ? 1 : -1;
    // 初めの縞は、いま立っている所を通す。
    const bar = (o: number): Shape[] => [-3, -2, -1, 0, 1, 2, 3].map((k) => { const u = u0 + o + k * 236; return line(x - s * u - c * FAR, y + c * u - s * FAR, a, FAR * 2, 62); }).filter((_, k) => Math.abs(u0 + o + (k - 3) * 236) < 420);
    yield* steps(g, f, ([[0, 1.5], [84, 1.2], [0, 1.1], [-84, 1.05], [0, 1], [84, 0.95]] as const).map(([o, wind]) => ({ s: bar(o * t), wind })), { type: 'fire', fx: 'blast', pose: 'guard', rec: 2.5, show: strew(g, f, 'blast', 34, 62, 'fire') });
  },
  // 二つ打て。一つ休め。同じ所を続けて二度打ち、休みの間に次の所へ渡らせる。一つ目で動くと、二つ目に当たる。
  *heartward(g, f) {
    const x = f.homeX, y = f.homeY, on = [circle(x, y, 104), ring(x, y, FAR, 204)], mid = [ring(x, y, 204, 104)], beat = (s: Shape[], wind: number): { s: Shape[]; wind: number }[] => [{ s, wind }, { s, wind: 0.42 }];
    const mine = Math.abs(Math.hypot(g.hero.x - x, g.hero.y - y) - 154) < 50, [p, q] = mine ? [mid, on] : [on, mid], show = strew(g, f, 'ribrise', 34, 76, 'blunt');
    yield* steps(g, f, [...beat(p, 1.4), ...beat(q, 1.35), ...beat(p, 1.3), ...beat(q, 1.25)], { type: 'blunt', fx: 'ring', pose: 'heave', rec: 2.4, dmg: 0.8, show });
  },
};
