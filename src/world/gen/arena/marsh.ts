// 沼と森の、主の間。物の形は marshhold（world/land/marshhold.ts・art/land/marshhold.ts）。
// 座標は、入口から奥への向きを u、それに直角な向きを v とする。入口からの道と奥の下り口は v = 0 の上にあるので、そこは空けておく。
import type { Arena } from './index';
import { type Build, G_PAVE, G_RUIN, G_GRAVE } from '../site';
import type { Prop } from '../../zone';
import { MARSHHOLD, type Marshhold } from '../../land/marshhold';

/** 折れた後の型と、当たりの半径。 */
const BREAKS: Partial<Record<Marshhold, readonly [Marshhold, number]>> = { pier: ['pierDown', 15], belfry: ['belfryDown', 26], raft: ['raftDown', 50], prop: ['propDown', 18], cairn: ['cairnDown', 17], screen: ['screenDown', 30], stand: ['standDown', 11] };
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
  // 水の入った宿の広間。剥がれた床板が浮き床になって残り、壁は落ちて、部屋の戸だけが番号を付けたまま輪に立つ。
  plague(b, id, a) {
    const m = room(b, id, a);
    m.floor(G_RUIN, [[0, 0, 250]]);
    for (const [u, v, t] of [[-30, 20, 0.3], [130, 60, 1.6], [90, -140, 2.4], [-140, -90, 0.9], [-60, 170, 2.9]] as const) m.flat('poolWide', u, v, t, 140);
    for (const [u, v, t] of [[-152, -58, 0.25], [-64, 138, 1.3], [118, 112, 2.1], [62, -148, 0.7], [178, -56, 1.75]] as const) m.flat('raft', u, v, t, 74);
    for (const [q, d] of [[0.72, 268], [1.5, 274], [2.32, 266], [-0.8, 272], [-1.62, 264], [-2.4, 270]] as const) m.put('door', Math.cos(q) * d, Math.sin(q) * d, q + Math.PI + b.rng.range(-0.14, 0.14));
    m.put('counter', 40, -232, 1.75); m.glow(36, -222, 34, 150); m.put('stair', -20, 236, -1.2); m.put('bedstead', -196, -166, 1.1); m.put('bedstead', 196, 158, -2.1);
    m.bits('reeds', 8, 6, [150, 250], [-250, -120]); m.bits('stones', 8, 3, [-220, 220], [-220, 220]);
    m.fire(-226, 66); m.fire(-120, -206); m.fire(236, 70); m.fire(120, 206);
  },
  // 首吊りの広場。重くなった大枝を支えた木が四方に残り、縁者の積んだ名の石塚が、根の行く手に立つ。
  root(b, id, a) {
    const m = room(b, id, a);
    m.floor(G_GRAVE, [[0, 0, 170], [-150, 0, 80]]);
    for (const [u, v, t] of [[112, 112, 0.9], [92, -128, -0.6], [-96, 124, 2.4], [-118, -106, 3.8]] as const) m.put('prop', u, v, t);
    for (const [u, v] of [[-196, 74], [-14, -222], [24, 214], [196, -92]] as const) m.put('cairn', u, v, b.rng.range(-0.5, 0.5) + Math.PI);
    m.put('rootarch', -222, -176, 0.8); m.put('rootarch', 214, 124, 2.5); m.put('stools', -120, 208, 2.8); m.put('stools', 128, -218, 0.6);
    for (let i = 0; i < 5; i++) { const p = m.at(-250 + i * 26, (i % 2 ? 1 : -1) * (52 + i * 5)); b.decor('stones', b.rng.int(0, 2), p.x, p.y); }
    m.bits('bonebits', 12, 3, [-130, 130], [-130, 130]); m.bits('reeds', 6, 6, [-60, 240], [190, 260]);
    m.fire(-214, -36); m.fire(-60, 236); m.fire(110, 224); m.fire(60, -236);
  },
  // 礼拝堂の内陣。仕切りの石が灯の光をさえぎり、五つの背の高い灯台が、祭壇から広間の隅まで散る。
  lampkeeper(b, id, a) {
    const m = room(b, id, a);
    m.floor(G_PAVE, [[-130, 0, 110], [0, 0, 170], [140, 0, 110]]);
    m.put('lampaltar', 196, -118, Math.PI + 0.5); m.glow(180, -108, 50, 210);
    for (const [u, v, t] of [[-128, 74, 0.5], [-28, -148, 1.5], [92, 118, 2.3], [128, -44, 0.1]] as const) m.put('screen', u, v, t + Math.PI);
    for (const [u, v] of [[-176, -84], [-84, 186], [38, 196], [70, -196], [214, 62]] as const) { m.put('stand', u, v); m.glow(u, v, 104, 170); }
    m.put('jars', -222, 40, 1.2); m.put('jars', 150, 188, 3.6); m.put('jars', -96, -218, 0.4); m.put('jars', 236, -30, 2.8);
    m.bits('bonebits', 9, 3, [120, 220], [-200, 60]); m.bits('stones', 6, 3, [-160, 160], [-160, 160]);
  },
};
