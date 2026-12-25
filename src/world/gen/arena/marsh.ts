// 沼と森の、主の間。物の形は marshhold（world/land/marshhold.ts・art/land/marshhold.ts）。
// 座標は、入口から奥への向きを u、それに直角な向きを v とする。入口からの道と奥の下り口は v = 0 の上にあるので、そこは空けておく。
import type { Arena } from './index';
import { type Build, G_PAVE, G_RUIN, G_GRAVE } from '../site';
import type { Prop } from '../../zone';
import { MARSHHOLD, type Marshhold } from '../../land/marshhold';

/** 折れた後の型と、当たりの半径。 */
const BREAKS: Partial<Record<Marshhold, readonly [Marshhold, number]>> = { pier: ['pierDown', 15], belfry: ['belfryDown', 26], raft: ['raftDown', 50], prop: ['propDown', 18], cairn: ['cairnDown', 17], screen: ['screenDown', 30], stand: ['standDown', 11], lectern: ['lecternDown', 11], mooring: ['mooringDown', 13], hulk: ['hulkDown', 34], clutch: ['clutchDown', 17], jar: ['jarDown', 12], vat: ['vatDown', 16], rushlight: ['rushlightDown', 10] };
/** カメラの初めの向き（render/camera.ts の CAM_BASE）。世界の生成は描画を読み込まないので、値だけを写す。 */
const VIEW = Math.PI / 8;
interface Room { x: number; y: number; r: number; at(u: number, v: number): { x: number; y: number }; /** 正面を、奥の向きから turn だけ回した方へ向けて置く（3.14 で入口を向く）。 */ put(k: Marshhold, u: number, v: number, turn?: number): Prop; /** 正面を見せたい一枚（オルガン・当番の板）を、カメラの初めの向きで奥になる壁ぎわへ、部屋の中を向けて置く。道と、先に置いた物は避ける。 */ back(k: Marshhold, d: number): { x: number; y: number }; /** 上を歩く平たい物。 */ flat(k: Marshhold, u: number, v: number, turn: number, w: number): void; fire(u: number, v: number, r?: number): void; bits(kind: 'bonebits' | 'arms' | 'stones' | 'reeds', n: number, vs: number, u: readonly [number, number], v: readonly [number, number]): void; glow(u: number, v: number, z: number, r: number, rgb?: readonly [number, number, number]): void; /** 床を張る。 */ floor(g: number, list: readonly (readonly [number, number, number])[]): void }
function room(b: Build, id: string, a: number): Room {
  const s = b.stage(id), c = Math.cos(a), n = Math.sin(a), at = (u: number, v: number): { x: number; y: number } => ({ x: s.x + c * u - n * v, y: s.y + n * u + c * v });
  return {
    ...s, at,
    put(q, u, v, turn = Math.PI) { const br = BREAKS[q]; return b.face('marshhold', MARSHHOLD[q], at(u, v), a + turn, br ? { breaks: MARSHHOLD[br[0]], r: br[1] } : {}); },
    back(q, d) {
      const far = Math.atan2(-Math.cos(VIEW), -Math.sin(VIEW)), off = (x: number, y: number): number => Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y)));
      const t = [0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.2, -1.2].map((o) => far + o).find((o) => off(o, a) > 0.42 && off(o, a + Math.PI) > 0.42 && !b.z.props.some((p) => Math.hypot(p.x - s.x - Math.cos(o) * d, p.y - s.y - Math.sin(o) * d) < 84)) ?? far + 0.9, p = { x: s.x + Math.cos(t) * d, y: s.y + Math.sin(t) * d };
      b.face('marshhold', MARSHHOLD[q], p, t + Math.PI); return { x: s.x + Math.cos(t) * (d - 26), y: s.y + Math.sin(t) * (d - 26) };
    },
    flat(q, u, v, turn, w) { const p = at(u, v), br = BREAKS[q]; if (br) b.face('marshhold', MARSHHOLD[q], p, a + turn, { breaks: MARSHHOLD[br[0]], r: br[1], low: true, flat: w }); else b.z.decor.push({ kind: 'marshhold', variant: MARSHHOLD[q], x: p.x, y: p.y, r: 0, rot: a + turn, low: true, flat: w }); },
    fire(u, v, r = 190) { const p = at(u, v); b.brazier(p.x, p.y, r); },
    bits(kind, count, vs, u, v) { for (let i = 0; i < count; i++) { const p = at(b.rng.range(u[0], u[1]), b.rng.range(v[0], v[1])); b.decor(kind, b.rng.int(0, vs - 1), p.x, p.y); } },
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
    m.put('belfry', 150, 60, 1.9); m.put('belfry', -172, -152, 0.5);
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
  // 堂の底の聖歌隊席。三人の席は奥にあり、譜面台が五つ、互いに声の届く所へ残っている。オルガンは片側へ沈み、迫りは二つだけ立つ。
  undersong(b, id, a) {
    const m = room(b, id, a); m.glow(0, -30, 90, 280, [0.36, 0.5, 0.5]);
    m.floor(G_PAVE, [[-190, 0, 100], [-70, -20, 130], [80, 20, 150], [210, 0, 90]]);
    m.flat('poolWide', -60, 130, 0.5, 140); m.flat('poolWide', 150, -110, 2.1, 140); m.flat('poolWide', 20, -30, 1.2, 140); m.flat('pool', -210, -90, 0.2, 90); m.flat('pool', 230, 96, 1.7, 90);
    for (const [u, v, t] of [[-150, -64, 0.4], [-104, 130, -0.7], [66, 148, -1.7], [168, 60, 2.8], [44, -140, 1.5]] as const) m.put('lectern', u, v, t + Math.PI);
    m.put('stalls', 252, 150, Math.PI - 0.7); m.put('stalls', 110, 262, Math.PI - 1.25); m.put('stalls', -40, -262, 1.7);
    m.put('arch', -264, -118, 0.4); m.put('arch', -196, 214, 2.3);
    m.bits('reeds', 9, 6, [-270, -120], [-250, -160]); m.bits('stones', 9, 3, [-180, 200], [-190, 190]); m.bits('bonebits', 7, 3, [120, 250], [90, 220]);
    m.fire(-226, 76); m.fire(-120, -210); m.fire(8, 236); m.fire(272, -60);
    const o = m.back('organ', 268); b.light(o.x, o.y, 210, 40, [0.55, 0.85, 0.8], { k: 0.8, fire: false });
  },
  // 地下の渡し場。黒い水が斜めに流れ、両岸に石の船着きと繋ぎ杭。渡せなかった舟が、腹を上にして二艘。
  ferryman(b, id, a) {
    const m = room(b, id, a); m.glow(0, 0, 90, 280, [0.62, 0.62, 0.5]);
    m.floor(G_RUIN, [[-210, 0, 100], [-90, -120, 90], [110, 130, 100], [220, 0, 90]]);
    for (const [u, v, t] of [[-170, 176, 0.6], [-88, 104, 0.75], [-6, 30, 0.6], [76, -46, 0.8], [158, -124, 0.65], [226, -196, 0.7]] as const) m.flat('poolWide', u, v, t, 150);
    for (const [u, v] of [[-128, 34], [-36, -96], [70, 74], [176, -50], [-40, 176]] as const) m.put('mooring', u, v, b.rng.range(0, 6.28));
    m.put('quay', -148, -206, 0.72); m.put('quay', 176, 200, Math.PI + 0.78); m.put('toll', -222, 92, 0.9); m.glow(-214, 88, 40, 150);
    m.put('hulk', -196, -66, 0.3 - a); m.put('hulk', 128, -132, -0.35 - a);
    m.bits('reeds', 14, 6, [-230, -90], [120, 270]); m.bits('reeds', 9, 6, [170, 280], [-260, -140]); m.bits('stones', 9, 3, [-200, 200], [-200, 200]);
    m.fire(-60, -224); m.fire(250, 88); m.fire(40, 236); m.fire(-262, -30);
  },
  // 根の下の巣。齧られた主根が天井を支え、縄で編んだ寝床のまわりに、鈴の入った卵が生みつけられている。
  broodmother(b, id, a) {
    const m = room(b, id, a); m.glow(20, 0, 90, 280, [0.74, 0.58, 0.38]);
    m.floor(G_GRAVE, [[-200, 0, 80], [0, 0, 150], [90, 40, 140]]);
    m.flat('nest', 40, 6, 0.5, 170); m.flat('nest', 196, -128, 1.9, 170);
    for (const [u, v, t] of [[-120, 132, 0], [148, 152, 1.2], [10, -168, 2.6], [204, -68, 4]] as const) m.put('taproot', u, v, t);
    for (const [u, v] of [[-128, -84], [-58, 82], [74, 170], [122, -146], [176, 66]] as const) { m.put('clutch', u, v, b.rng.range(-0.8, 0.8) + Math.PI); m.glow(u, v, 14, 56, [1, 0.72, 0.36]); }
    m.put('cocoon', 254, 140, Math.PI - 0.5); m.put('cocoon', 60, -262, 1.4); m.put('cocoon', -224, 176, 2.5); m.put('rootarch', -238, -150, 0.6); m.put('rootarch', 0, 264, -1.4);
    m.bits('bonebits', 14, 3, [-60, 220], [-170, 170]); m.bits('stones', 8, 3, [-220, 220], [-220, 220]);
    m.fire(-216, 62); m.fire(-90, -206); m.fire(262, -180); m.fire(-66, 220);
  },
  // 油蔵。壁ぎわに大壺が残り、水桶が二つ。葦の灯が四つ、当番の板の前から入口まで、消されずに続いている。
  wickman(b, id, a) {
    const m = room(b, id, a);
    m.floor(G_PAVE, [[-200, 0, 90], [-60, 40, 120], [90, -20, 140], [220, 0, 90]]);
    for (const [u, v] of [[-142, 70], [-46, -120], [104, 122], [166, -78]] as const) { m.put('rushlight', u, v, b.rng.range(-0.5, 0.5) + Math.PI); m.glow(u, v, 60, 150); }
    for (const [u, v] of [[-190, -88], [-168, -122], [16, 176], [60, 192], [206, 74], [40, -196]] as const) m.put('jar', u, v, b.rng.range(-0.6, 0.6) + Math.PI);
    m.put('vat', -52, 104, 0.4); m.put('vat', 92, -128, 2); m.put('vat', 236, -60, 1.1);
    m.put('wicks', 214, -186, Math.PI + 0.7); m.put('wicks', -124, 218, 2.4); m.put('jars', -240, 96, 1); m.put('jars', 140, 240, 3.9); m.put('jars', -76, -240, 0.8);
    m.bits('bonebits', 7, 3, [140, 250], [60, 190]); m.bits('stones', 7, 3, [-190, 180], [-180, 180]);
    m.fire(-256, -34); m.fire(262, 60);
    const o = m.back('roster', 262); b.light(o.x, o.y, 200, 44, [1, 0.72, 0.42], { k: 0.9 });
  },
};
