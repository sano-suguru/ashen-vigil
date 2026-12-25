// 聖都の主の、最後の形。
import type { Game } from '../game';
import type { Foe } from '../types';
import { charge, pose, face, dmgOf, type Move } from '../foes';
import { leapTo } from '../bosses';
import { arc, circle, line, foeStrike, inShape, type Shape } from '../combat';
import { hypot } from '../../core/math';
import { FAR, steps } from './steps';

/** 技の中心。大群を率いて来た時は部屋がないので、主人公のいる所にする。 */
const heart = (g: Game, f: Foe): { x: number; y: number } => (f.horde ? { x: g.hero.x, y: g.hero.y } : { x: f.homeX, y: f.homeY });
/** (x, y) を通り、部屋の端から端まで届く帯。 */
const strip = (x: number, y: number, a: number, w: number): Shape => line(x - Math.cos(a) * FAR, y - Math.sin(a) * FAR, a, FAR * 2, w);
/** 帯に沿って溝を刻む絵。長い一枚にせず、見えている所へ継いで置く。 */
function gouge(g: Game, s: Shape): void { const c = Math.cos(s.dir), n = Math.sin(s.dir), at = (g.hero.x - s.x) * c + (g.hero.y - s.y) * n; for (let k = -3; k < 3; k++) { const t = at + k * 120; if (t > -60 && t < s.r) g.fx({ k: 'gouge', x: s.x + c * t, y: s.y + n * t, a: s.dir, r: 124, type: 'cut' }); } }

export const CITY_FORMS: Record<string, Move['run']> = {
  // 三人が十二に分けられた数だけ床が割れ、三人が順に、自分の四切れを取り返す。残るのは一人分だけ。
  *reliquary(g, f) {
    const { x, y } = heart(g, f), a0 = face(g, f) + 0.26, slice = (i: number): Shape => arc(x, y, a0 + i * 0.5236, FAR, 0.5236), t = g.rng.chance(0.5) ? 1 : 2;
    yield* steps(g, f, [0, 1, 2, 3].map((k) => ({ s: Array.from({ length: 12 }, (_, i) => i).filter((i) => (i + k * t) % 3 !== 0).map(slice), wind: k ? 1.2 : 1.6 })), { type: 'blunt', fx: 'bonerise', pose: 'slam', rec: 2.4, show(q) { for (const d of [70, 150, 235]) g.fx({ k: 'bonerise', x: x + Math.cos(q.dir) * d, y: y + Math.sin(q.dir) * d, r: 18 + d * 0.13 }); } });
  },
  // 眠らせぬ光が、身廊を三度満たす。立っていられるのは柱の陰だけで、折れた柱も、残った根元が人ひとりを隠す。
  *bishop(g, f) {
    const c = heart(g, f), h = g.hero, a = Math.atan2(h.y - c.y, h.x - c.x), piers = f.horde ? [] : g.zone.props.filter((p) => (p.breaks !== undefined || p.low) && hypot(p.x - c.x, p.y - c.y) < 420);
    for (const [k, [u, v]] of ([[0, 0], [70, 60], [-60, -70]] as const).entries()) {
      const q = g.zone.near(c.x + Math.cos(a) * u - Math.sin(a) * v, c.y + Math.sin(a) * u + Math.cos(a) * v, 10), wind = k ? 1.5 : 1.9, sx = f.x, sy = f.y;
      pose(f, 'rise', wind + 0.4, wind); for (let i = 1; i <= 18; i++) { f.x = sx + ((q.x - sx) * i) / 18; f.y = sy + ((q.y - sy) * i) / 18; yield 1 / 60; }
      const shade = piers.length > 2 ? piers.map((p) => { const d = Math.atan2(p.y - f.y, p.x - f.x); return line(p.x + Math.cos(d) * 12, p.y + Math.sin(d) * 12, d, 150, 27); }) : [0, 1, 2, 3, 4].map((i) => circle(c.x + Math.cos(a + i * 1.2566) * 110, c.y + Math.sin(a + i * 1.2566) * 110, 42));
      const all = circle(f.x, f.y, FAR); g.tell(f, all, wind); for (const s of shade) g.tell(f, s, wind, false, true); g.fx({ k: 'chargeup', x: f.x, y: f.y, n: wind });
      yield wind;
      foeStrike(g, f, all, dmgOf(f) * 1.2, 'holy', { push: 100, spare: shade.some((s) => inShape(s, h.x, h.y, 0)) });
      for (let i = 0; i < 12; i++) { const d = a + i * 0.5236; g.fx({ k: 'starline', x: f.x, y: f.y, a: d, r: g.postOn(f.x, f.y, d, 420, 0)?.d ?? 420, type: 'holy' }); }
      yield 0.25;
    }
    pose(f, 'kneel', 2.6); yield 2.6;
  },
  // 眠れなかった夜を、床いっぱいに数える。縦に四本、斜めに一本。三晩分を刻み、閂に縋って膝をつく。
  *firstkeeper(g, f) {
    const h = g.hero, a0 = face(g, f) + 1.571;
    for (let n = 0; n < 3; n++) {
      const a = a0 + n * 1.05, c = heart(g, f), nx = -Math.sin(a), ny = Math.cos(a), W = 116, off = (h.x - c.x) * nx + (h.y - c.y) * ny, base = off - Math.round(off / W) * W, wind = n ? 1.05 : 1.35;
      // 四本のうちの一本は、いま立っている所を通る。
      const at = [-1, 0, 1, 2].map((i) => i * W + base + Math.round((off - base) / W) * W);
      pose(f, 'slam', wind + 1.5, wind);
      at.forEach((d, i) => { const s = strip(c.x + nx * d, c.y + ny * d, a, 27); g.after(i * 0.12, () => { if (f.state !== 'dead') g.tell(f, s, wind, true); }); g.after(i * 0.12 + wind, () => { if (f.state === 'dead') return; foeStrike(g, f, s, dmgOf(f), 'cut', { push: 90 }); gouge(g, s); }); });
      yield wind + 0.5;
      const s = strip(h.x, h.y, a + 0.62, 27); g.tell(f, s, 0.95, true); yield 0.95;
      foeStrike(g, f, s, dmgOf(f) * 1.2, 'cut', { push: 120, heavy: true }); gouge(g, s); yield 0.2;
    }
    pose(f, 'kneel', 2.8); yield 2.8;
  },
  // 名を彫り、削り、また彫る。走った跡が部屋を渡る溝になって残り、彫った順に削られ、終わりにすべてが一度に彫り直される。
  *nameless(g, f) {
    const cut: Shape[] = [];
    for (let i = 0; i < 3; i++) { const a = face(g, f); cut.push(strip(f.x, f.y, a, 19)); yield* charge(g, f, { wind: i ? 0.5 : 0.8, dist: 300, speed: 680, rec: 0.12, dmg: 1, w: 16, type: 'cut', pose: 'crouch' }); }
    yield* steps(g, f, [...cut.map((s, i) => ({ s: [s], wind: i ? 0.6 : 0.95 })), { s: cut, wind: 1.1 }], { type: 'taint', fx: 'gouge', pose: 'slam', rec: 0.1, show: (q) => gouge(g, q) });
    yield* leapTo(g, f, { r: 66, air: 0.5, rec: 0.1, type: 'cut', pose: 'heave' }); pose(f, 'kneel', 2.3); yield 2.3;
  },
};
