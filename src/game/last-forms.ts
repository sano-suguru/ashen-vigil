// 主の死に際の形。体力が残りわずかになると、その者の話を最後まで見せる技を一つだけ足す。
// 手数を増やすのではなく、立つ所を読む順番を変える。打ち終わりには、必ず長い隙を置く。
import type { Game } from './game';
import type { Foe, Wound } from './types';
import { FOES, blow, charge, pose, face, dmgOf, reachOf, type Move, type Script } from './foes';
import { BOSSES, M, P, leapTo, sweepBeam } from './bosses';
import { arc, circle, line, ring, foeStrike, inShape, type Shape } from './combat';

/** 死に際に入る体力の割合。 */
const LAST = 0.25;
interface Step { s: readonly Shape[]; wind: number; /** 立っていれば当たらない所。青い印で見せる。 */ safe?: Shape }
const heart = (g: Game, f: Foe): { x: number; y: number } => (f.horde ? { x: g.hero.x, y: g.hero.y } : { x: f.homeX, y: f.homeY });

/** 予兆と打ち込みを順に繰り返す。一度の打ち込みで受けるのは、形が重なっていても一つだけ。 */
function* steps(g: Game, f: Foe, list: readonly Step[], o: { type: Wound; fx: string; pose: string; dmg?: number; rec: number }): Script {
  for (const { s, wind, safe } of list) {
    pose(f, o.pose, wind + 0.12, wind);
    for (const q of s) g.tell(f, q, wind);
    if (safe) g.tell(f, safe, wind, false, true);
    yield wind;
    let done = !!safe && inShape(safe, g.hero.x, g.hero.y, 0);
    for (const q of s) {
      const on = inShape(q, g.hero.x, g.hero.y, g.hero.r);
      if (!on || !done) foeStrike(g, f, q, dmgOf(f) * (o.dmg ?? 1.1), o.type, { push: 120 });
      done ||= on;
      g.fx({ k: o.fx, x: q.x, y: q.y, a: q.dir, r: q.r, type: o.type });
    }
    yield 0.12;
  }
  pose(f, 'stagger', o.rec); yield o.rec;
}

const FORMS: Record<string, Move['run']> = {
  // 列の三人を、続けて。
  *headsman(g, f) { for (let i = 0; i < 3; i++) yield* leapTo(g, f, { r: 64, air: 0.5, rec: i < 2 ? 0.15 : 0.1, type: 'cut', pose: 'chop' }); pose(f, 'kneel', 2.2); yield 2.2; },
  // 門が両側から閉じる。残った細い所を、門番が通る。
  *warden(g, f) {
    const { x, y } = heart(g, f), a = face(g, f), nx = -Math.sin(a), ny = Math.cos(a), leaf = (d: number): Shape => line(x + nx * d - Math.cos(a) * 340, y + ny * d - Math.sin(a) * 340, a, 680, 38);
    yield* steps(g, f, [250, 172, 94].map((d, i) => ({ s: [leaf(d), leaf(-d)], wind: i ? 0.75 : 1 })), { type: 'blunt', fx: 'doorbreak', pose: 'guard', rec: 0.1 });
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
    const { x, y } = heart(g, f), a = face(g, f), c = Math.cos(a), n = Math.sin(a), plank = (i: number): Shape => line(x + c * i * 62 + n * 300, y + n * i * 62 - c * 300, a + Math.PI / 2, 600, 25);
    const odd = [-5, -3, -1, 1, 3, 5].map(plank), even = [-4, -2, 0, 2, 4].map(plank);
    yield* steps(g, f, [{ s: odd, wind: 1.1 }, { s: even, wind: 0.8 }, { s: odd, wind: 0.8 }], { type: 'fire', fx: 'blast', pose: 'rear', rec: 0.2 });
    yield* charge(g, f, { wind: 0.7, dist: 460, speed: 540, rec: 1.9, dmg: 1.2, w: 23, heavy: true, pose: 'rear' });
  },
  // 鐘の真下と外が、かわるがわる鳴る。
  *toller(g, f) { const { x, y } = f, on = circle(x, y, 112), out = ring(x, y, 330, 120); yield* steps(g, f, [on, out, on, out, on].map((s, i) => ({ s: [s], wind: i ? 0.85 : 1.2 })), { type: 'blunt', fx: 'bell', pose: 'heave', rec: 2.2 }); },
  // 開いている部屋は一つだけで、隣へ隣へと移っていく。
  *plague(g, f) { const { x, y } = heart(g, f), a0 = face(g, f), t = g.rng.chance(0.5) ? 1 : -1; yield* steps(g, f, [0, 1, 2, 3].map((i) => ({ s: [arc(x, y, a0 + t * i * 1.571, 330, 4.5)], wind: i ? 1.05 : 1.5 })), { type: 'taint', fx: 'gore', pose: 'slam', rec: 2.1 }); },
  // 吊られた者が枝から一斉に落ちる。幹の下だけが空き、次に根がそこを突く。
  *root(g, f) { const { x, y } = f, out = ring(x, y, 360, 122), on = circle(x, y, 112); yield* steps(g, f, [{ s: [out], wind: 2 }, { s: [on], wind: 1.05 }, { s: [out], wind: 1.05 }, { s: [on], wind: 1.05 }], { type: 'blunt', fx: 'hangfall', pose: 'attack', rec: 2.4 }); },
  // 灯が部屋を一回りし、消える前にもう一度、逆へ回る。
  *lampkeeper(g, f) { yield* sweepBeam(g, f, { len: 420, w: 11, turn: 5, dur: 3 }); yield* sweepBeam(g, f, { len: 420, w: 11, turn: -5, dur: 3 }); pose(f, 'stagger', 1.6); yield 1.6; },
  // 底の口が外から閉じ、中から開く。
  *quarry(g, f) { const { x, y } = heart(g, f), jaw = [ring(x, y, 330, 226), ring(x, y, 214, 118), circle(x, y, 106)]; yield* steps(g, f, [...jaw, ...[...jaw].reverse().slice(1)].map((s, i) => ({ s: [s], wind: i ? 0.9 : 1.2 })), { type: 'blunt', fx: 'quake', pose: 'attack', rec: 2.2 }); },
  // 巨人の両の手が、谷の片側ずつを押さえる。
  *bones(g, f) { const { x, y } = heart(g, f), a = face(g, f); yield* steps(g, f, [0, 3.1416, 1.5708, -1.5708].map((d, i) => ({ s: [arc(x, y, a + d, 330, 2.95)], wind: i ? 1.05 : 1.4 })), { type: 'blunt', fx: 'quake', pose: 'attack', rec: 2.2 }); },
  // 落ちない所を先に告げてから、そのとおりに落とす。
  *stargazer(g, f) {
    const { x, y } = heart(g, f), a = g.rng.range(0, 6.283), at: Shape[] = [];
    for (let i = 0; i < 4; i++) at.push(circle(x + Math.cos(a + i * 1.25) * 88, y + Math.sin(a + i * 1.25) * 88, 46));
    pose(f, 'guard', 1.8); for (const s of at) { g.tell(f, s, 0.55, false, true); yield 0.42; }
    yield* steps(g, f, at.map((safe, i) => ({ s: [circle(x, y, 330)], safe, wind: i ? 1.1 : 1.3 })), { type: 'holy', fx: 'star', pose: 'attack', rec: 2.1 });
  },
  // 暗がりに退いては、違う方から駆け込む。
  *manor(g, f) {
    let a = face(g, f);
    for (let i = 0; i < 4; i++) {
      g.fx({ k: 'vanish', x: f.x, y: f.y }); a += 1.9; const h = g.hero, p = g.zone.near(h.x - Math.cos(a) * 190, h.y - Math.sin(a) * 190, 10); f.x = p.x; f.y = p.y; g.fx({ k: 'howl', x: f.x, y: f.y });
      yield* charge(g, f, { wind: i ? 0.6 : 0.8, dist: 330, speed: 640, rec: 0.12, dmg: 1, w: 19, type: 'cut' });
    }
    yield* blow(g, f, { wind: 0.7, rec: 0.1, shape: 'circle', reach: 80, type: 'cut', dmg: 1.2 }); pose(f, 'crouch', 2.1); yield 2.1;
  },
};
for (const [id, run] of Object.entries(FORMS)) {
  // 初めの一度はすぐに見せ、その後はほかの技に混ぜる。
  (FOES[id].moves as Move[]).push(M('last', 0, 900, 13, run, { when: P(2), w: 8 }));
  (BOSSES[id] as { phases: readonly number[] }).phases = [...BOSSES[id].phases, LAST];
}
