// 農地と古戦場の主の、最後の形。
import { charge, pose, face, dmgOf, reachOf, type Move } from '../foes';
import { crash } from '../bosses';
import { circle, line, foeStrike, type Shape } from '../combat';
import { FAR, steps } from './steps';

export const FIELD_FORMS: Record<string, Move['run']> = {
  // 門が両側から閉じ、挟まれた柱を砕く。残った細い所を、門番が通る。
  *warden(g, f) {
    const x = f.homeX, y = f.homeY, a = face(g, f), nx = -Math.sin(a), ny = Math.cos(a), leaf = (d: number, w: number): Shape => line(x + nx * d - Math.cos(a) * FAR, y + ny * d - Math.sin(a) * FAR, a, FAR * 2, w);
    for (const [i, [d, w]] of ([[430, 180], [192, 58], [94, 38]] as const).entries()) { const s = [leaf(d, w), leaf(-d, w)]; yield* steps(g, f, [{ s, wind: i ? 0.75 : 1 }], { type: 'blunt', fx: 'doorbreak', pose: 'guard', rec: i < 2 ? 0 : 0.1 }); for (const q of s) g.smash(q); }
    yield* charge(g, f, { wind: 0.8, dist: 420, speed: 420, rec: 0.05, dmg: 1.3, w: 26, heavy: true, pose: 'crouch' }); if (crash(g, f, 2.8)) return; pose(f, 'stagger', 1.7); yield 1.7;
  },
  // 塚の剣が、中から外へ渦を巻いて立ち上がる。立っていた剣の列も、渦に呑まれる。
  *swordheap(g, f) {
    pose(f, 'rise', 3); const { x, y } = f, a0 = face(g, f) - ((reachOf(g, f) - 34) / 15) * 0.5; // 渦の腕が、いま立っている所を通る
    for (let i = 0; i < 16; i++) { for (const arm of [0, 3.1416]) { const a = a0 + arm + i * 0.5, d = 40 + i * 15, c = circle(x + Math.cos(a) * d, y + Math.sin(a) * d, 34); g.tell(f, c, 0.85, true); g.after(0.85, () => { if (f.state === 'dead') return; foeStrike(g, f, c, dmgOf(f), 'cut', { push: 90 }); g.fx({ k: 'sword', x: c.x, y: c.y, r: 34, type: 'cut' }); g.smash(circle(c.x, c.y, 20)); }); } yield 0.13; }
    yield 0.8; pose(f, 'stagger', 1.9); yield 1.9;
  },
  // 橋板が一枚おきに焼け落ち、次に残りが落ちる。
  *rider(g, f) {
    const x = f.homeX, y = f.homeY, a = face(g, f), c = Math.cos(a), n = Math.sin(a), plank = (i: number): Shape => line(x + c * i * 62 + n * FAR, y + n * i * 62 - c * FAR, a + Math.PI / 2, FAR * 2, 25);
    const odd = [-9, -7, -5, -3, -1, 1, 3, 5, 7, 9].map(plank), even = [-8, -6, -4, -2, 0, 2, 4, 6, 8].map(plank);
    yield* steps(g, f, [{ s: odd, wind: 1.1 }, { s: even, wind: 0.8 }, { s: odd, wind: 0.8 }], { type: 'fire', fx: 'blast', pose: 'rear', rec: 0.2 });
    yield* charge(g, f, { wind: 0.7, dist: 460, speed: 540, rec: 1.9, dmg: 1.2, w: 23, heavy: true, pose: 'rear' });
  },
};
