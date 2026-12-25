// 沼と森の、主の間。物の形は marshhold（world/land/marshhold.ts・art/land/marshhold.ts）。
// 座標は、入口から奥への向きを u、それに直角な向きを v とする。入口からの道と奥の下り口は v = 0 の上にあるので、そこは空けておく。
import type { Arena } from './index';
import { type Build, G_PAVE } from '../site';
import type { Prop } from '../../zone';
import { MARSHHOLD, type Marshhold } from '../../land/marshhold';

/** 折れた後の型と、当たりの半径。 */
const BREAKS: Partial<Record<Marshhold, readonly [Marshhold, number]>> = { pier: ['pierDown', 15], belfry: ['belfryDown', 26], raft: ['raftDown', 50], prop: ['propDown', 18], cairn: ['cairnDown', 17], screen: ['screenDown', 24], stand: ['standDown', 11] };
interface Room { x: number; y: number; r: number; at(u: number, v: number): { x: number; y: number }; /** 正面を、奥の向きから turn だけ回した方へ向けて置く（3.14 で入口を向く）。 */ put(k: Marshhold, u: number, v: number, turn?: number): Prop; /** 上を歩く平たい物。 */ flat(k: Marshhold, u: number, v: number, turn: number, w: number): void; fire(u: number, v: number, r?: number): void; bits(kind: 'bonebits' | 'arms' | 'stones' | 'reeds', n: number, vs: number, u: readonly [number, number], v: readonly [number, number]): void; glow(u: number, v: number, z: number, r: number, rgb?: readonly [number, number, number]): void; /** 床を張る。 */ floor(g: number, list: readonly (readonly [number, number, number])[]): void }
function room(b: Build, id: string, a: number): Room {
  const s = b.stage(id), c = Math.cos(a), n = Math.sin(a), at = (u: number, v: number): { x: number; y: number } => ({ x: s.x + c * u - n * v, y: s.y + n * u + c * v });
  return {
    ...s, at,
    put(k, u, v, turn = Math.PI) { const br = BREAKS[k]; return b.face('marshhold', MARSHHOLD[k], at(u, v), a + turn, br ? { breaks: MARSHHOLD[br[0]], r: br[1] } : {}); },
    flat(k, u, v, turn, w) { const p = at(u, v), br = BREAKS[k]; if (br) b.face('marshhold', MARSHHOLD[k], p, a + turn, { breaks: MARSHHOLD[br[0]], r: br[1], low: true, flat: w }); else b.z.decor.push({ kind: 'marshhold', variant: MARSHHOLD[k], x: p.x, y: p.y, r: 0, rot: a + turn, low: true, flat: w }); },
    fire(u, v, r = 190) { const p = at(u, v); b.brazier(p.x, p.y, r); },
    bits(kind, k, vs, u, v) { for (let i = 0; i < k; i++) { const p = at(b.rng.range(u[0], u[1]), b.rng.range(v[0], v[1])); b.decor(kind, b.rng.int(0, vs - 1), p.x, p.y); } },
    glow(u, v, z, r, rgb = [1, 0.72, 0.42]) { const p = at(u, v); b.light(p.x, p.y, r, z, rgb, { k: 0.9 }); },
    floor(g, list) { for (const [u, v, r] of list) { const p = at(u, v); b.c.patch(p.x, p.y, r, g); } },
  };
}

export const MARSH_ARENAS: Readonly<Record<string, Arena>> = {
  // 沈んだ堂の身廊。二列の束ね柱のうち三本はもう折れ、落ちずに残った鐘が二つ、架に吊ってある。奥は割れた窓の後陣。
  toller(b, id, a) {
    const m = room(b, id, a);
    m.floor(G_PAVE, [[-180, 0, 90], [-90, 30, 100], [20, -20, 120], [130, 10, 110], [220, -10, 80]]);
    m.flat('poolWide', 30, 40, 0.4, 140); m.flat('pool', -170, -110, 1.9, 90); m.flat('pool', 190, 120, 2.6, 90);
    m.put('apse', 262, -170, Math.PI - 0.62); m.put('apse', 268, 176, Math.PI + 0.62);
    for (const [u, v] of [[-196, 122], [-74, -132], [66, 138], [176, -96]] as const) m.put('pier', u, v, b.rng.int(0, 3) * 1.571);
    for (const [u, v, t] of [[-62, 146, 0.4], [70, -146, 2.2]] as const) { const p = m.put('pier', u, v, t); b.z.fell(p); }
    m.put('belfry', 150, 60, 1.9); m.put('belfry', -172, -40 - 112, 0.5);
    m.put('pews', -238, 66, 0.1); m.put('pews', -250, -78, 0.3); m.put('pews', -120, 214, 2.4);
    const r = m.at(-14, -34); b.z.decor.push({ kind: 'marshhold', variant: MARSHHOLD.ropes, x: r.x, y: r.y, r: 0, rot: a, low: true, flat: 40 });
    m.bits('reeds', 9, 6, [150, 270], [90, 250]); m.bits('reeds', 7, 6, [-240, -120], [-250, -170]); m.bits('stones', 10, 3, [-120, 200], [-180, 180]);
    m.fire(-120, -216); m.fire(222, 40); m.fire(20, 226); m.fire(110, -214);
  },
};
