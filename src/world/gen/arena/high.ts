// 高地と灰の荒野の、主の間。物の形は highhold（world/land/highhold.ts・art/land/highhold.ts）。
// どの間も、入口から奥の一点へ目が行くように組み、立つ所と隠れる所を片寄らせる。breaks を持つ物は、主の技で折れる（game/bosses.ts・deep-bosses.ts の各主）。
import type { Arena } from './index';
import { type Build, type Pt, G_PAVE, G_RUIN, G_WASTE, G_ROCK, G_GRAVE } from '../site';
import type { Prop } from '../../zone';
import { HIGHHOLD as H } from '../../land/highhold';
import { footlight } from './view';

/** 主の間の座標：真ん中から、奥への向きを 0 とした角と隔たり。 */
interface Room {
  at(q: number, d: number): Pt;
  /** 奥行き u（奥が正）と横 v（右が正）で見た所。 */
  grid(u: number, v: number): Pt;
  /** 正面を真ん中へ向けて置く。先に置いた大きな目印（石切り場の穴・巨人の骨）に掛かる物は置かない。 */
  put(v: number, p: Pt, o?: Partial<Prop>, turn?: number): void;
  /** 正面を ang（奥への向きから）へ向けて置く。 */
  turn(v: number, p: Pt, ang: number, o?: Partial<Prop>): void;
  /** 踏んで通れる低い物。 */
  low(v: number, p: Pt): void;
}
function room(b: Build, id: string, a: number, floor: number, k = 0.86): Room {
  const s = b.stage(id); b.c.patch(s.x, s.y, s.r * k, floor);
  const marks = b.z.props.filter((p) => p.kind === 'landmark'), free = (p: Pt): boolean => marks.every((m) => Math.hypot(m.x - p.x, m.y - p.y) > 118);
  const at = (q: number, d: number): Pt => ({ x: s.x + Math.cos(a + q) * d, y: s.y + Math.sin(a + q) * d });
  return {
    at, grid: (u, v) => at(Math.atan2(v, u), Math.hypot(u, v)),
    put(v, p, o = {}, turn = 0) { if (free(p)) b.face('highhold', v, p, Math.atan2(s.y - p.y, s.x - p.x) + turn, o); },
    turn(v, p, ang, o = {}) { if (free(p)) b.face('highhold', v, p, a + ang, o); },
    low(v, p) { b.put('highhold', v, p.x, p.y, b.rng.range(0, 6.28), { low: true }); },
  };
}

export const HIGH_ARENAS: Readonly<Record<string, Arena>> = {
  // 底は口だった：片側は石工の切り残した段、もう片側は床から生えた石の牙。二つが、奥の穴へ向けて閉じていく。
  quarry(b, id, a) {
    const { rng } = b, k = room(b, id, a, G_WASTE);
    for (const [q, d] of [[2.15, 292], [1.78, 288], [1.4, 292], [1.02, 296], [0.64, 300]] as const) k.put(H.BENCH, k.at(q, d));
    for (let i = 0; i < 9; i++) k.put(i % 3 === 1 ? H.FANG_LOW : H.FANG, k.at(-0.12 - i * 0.27, 296 - (i % 3 === 1 ? 26 : 0) + rng.range(-6, 6)), {}, rng.range(-0.25, 0.25));
    // 吊り石の櫓。床を割って出る蟲に脚を折らせると、石が落ちる。
    for (const [u, v] of [[70, 128], [-118, 96], [18, -148]] as const) k.put(H.DERRICK, k.grid(u, v), { breaks: H.DERRICK_DOWN, r: 24 }, rng.range(-0.4, 0.4));
    k.turn(H.SLEDGE, k.grid(-214, -78), 0.2); k.turn(H.SLEDGE, k.grid(-150, -176), -0.35); k.turn(H.SLEDGE, k.grid(142, -74), 0.6);
    for (const [u, v] of [[-196, 150], [-96, 206], [160, 178], [-66, -96]] as const) k.low(H.SUPPER, k.grid(u, v));
    for (let i = 0; i < 14; i++) { const p = k.at(rng.range(0, 6.28), rng.range(60, 230)); b.decor(i % 3 ? 'rubble' : 'scrap', rng.int(0, 1), p.x, p.y); }
    for (const [q, d] of [[2.62, 270], [0.86, 236], [-0.98, 232]] as const) { const p = k.at(q, d); b.brazier(p.x, p.y); }
  },
  // 王の広間：継いだあばらが、束ねた玉座まで身廊のように並ぶ。間に、王が体を継ぎ足すための骨の束が立つ。
  bones(b, id, a) {
    const { rng } = b, k = room(b, id, a, G_GRAVE, 0.6);
    k.put(H.THRONE, k.at(0, 278));
    for (const [u, v] of [[-208, 112], [-104, 156], [16, 184], [138, 172], [-196, -122], [30, -190], [146, -166]] as const) k.turn(H.RIB, k.grid(u, v), v > 0 ? -Math.PI / 2 : Math.PI / 2, { breaks: H.RIB_DOWN, r: 14 });
    k.low(H.RIB_DOWN, k.grid(-88, -168));
    for (const [u, v] of [[84, 88], [-114, 72], [-28, -98], [112, -70]] as const) k.put(H.BUNDLE, k.grid(u, v), { breaks: H.BUNDLE_DOWN, r: 18 });
    footlight(b, b.stage(id)); // 王も骨。背の骨の束に溶けないよう、手前から照らす。
    k.put(H.HAND, k.at(-2.2, 262)); k.put(H.HAND, k.at(1.95, 276));
    for (const q of [0.52, -0.5, 1.2, -1.28, 2.5]) k.put(H.TAGS, k.at(q, 286));
    for (let i = 0; i < 26; i++) { const p = k.at(rng.range(-0.6, 0.6), rng.range(120, 250)), q = k.at(rng.range(0, 6.28), rng.range(140, 300)); b.decor('bonebits', rng.int(0, 2), i % 2 ? p.x : q.x, i % 2 ? p.y : q.y); }
    for (const [q, d] of [[0.3, 236], [-0.3, 236], [2.72, 262]] as const) { const p = k.at(q, d); b.brazier(p.x, p.y); }
  },
  // 破れた円屋根の下：残った壁と書棚の側から、空の開いた側へ大筒が向く。落ちた石だけが、床を割って塔の中にある。
  stargazer(b, id, a) {
    const { rng } = b, k = room(b, id, a, G_PAVE, 0.9);
    for (const q of [0.34, 0.7, 1.06, 1.42, -0.02]) k.put(H.VAULT, k.at(q, 298)); for (const [q, d] of [[1.8, 276], [2.1, 284], [2.4, 280]] as const) k.put(H.SHELF, k.at(q, d), {}, rng.range(-0.2, 0.2)); k.put(H.SHELF, k.at(2.12, 216), {}, 0.7);
    k.put(H.ORRERY, k.grid(214, 58)); k.turn(H.SCOPE, k.at(-0.86, 246), -1.1); k.put(H.METEOR, k.grid(-24, -196));
    // 立て鏡。近くで浴びせられた光を跳ね返し、割れる。
    for (const [u, v] of [[88, 138], [-106, 112], [118, -104], [-150, -88]] as const) k.put(H.LENS, k.grid(u, v), { breaks: H.LENS_DOWN, r: 22 });
    for (let i = 0; i < 12; i++) { const p = k.at(rng.range(1.2, 2.7), rng.range(120, 250)); b.decor('scrap', rng.int(0, 1), p.x, p.y); }
    const m = k.grid(-24, -172), o = k.grid(196, 52); b.light(m.x, m.y, 190, 12, [0.5, 0.7, 1], { fire: false, flicker: 0, pulse: true, k: 0.8 }); b.light(o.x, o.y, 170, 18, [1, 0.8, 0.5], { k: 0.6 }); const s = k.at(2.12, 238); b.light(s.x, s.y, 130, 12, [1, 0.72, 0.42], { k: 0.7 });
  },
  // 晩餐の終わらない広間：長机が鉤の手に残り、奥の炉に火が入っている。客の椅子は、立ち上がった時のまま。
  manor(b, id, a) {
    const { rng } = b, k = room(b, id, a, G_PAVE, 0.9);
    k.put(H.HEARTH, k.at(0, 272));
    for (const [u, v, t] of [[72, 116, Math.PI / 2], [-66, 120, Math.PI / 2], [-20, -132, Math.PI / 2 + 0.12]] as const) k.turn(H.TABLE, k.grid(u, v), t, { breaks: H.TABLE_DOWN, r: 36 });
    for (const [u, v] of [[150, 40], [142, -88], [-148, 36], [-124, -92]] as const) k.put(H.CANDLES, k.grid(u, v), { breaks: H.CANDLES_DOWN, r: 13 });
    for (const [q, d] of [[0.62, 226], [-0.62, 226], [1.24, 238], [-1.2, 238], [1.94, 236], [-2.16, 232]] as const) k.put(H.PILLAR, k.at(q, d));
    for (const [u, v] of [[70, 74], [-52, 82], [8, 168], [-96, 166], [-28, -92], [34, -172], [-70, -174]] as const) k.low(H.CHAIRS, k.grid(u, v));
    for (let i = 0; i < 9; i++) { const p = k.at(rng.range(0, 6.28), rng.range(70, 240)); b.relic(rng.pick(['charbeam', 'ashbed'] as const), p.x, p.y); }
    const h = k.at(0, 236); b.light(h.x, h.y, 260, 14, [1, 0.56, 0.26], { k: 1.1 }); for (const [u, v] of [[150, 40], [142, -88], [-148, 36], [-124, -92]] as const) { const p = k.grid(u, v); b.light(p.x, p.y, 130, 26, [1, 0.7, 0.4], { k: 0.8 }); }
  },
  // 掘り場の行き止まり：段数を刻んだ壁へ向けて、坑木の枠が蛇のように並ぶ。枠の灯だけが道しるべになる。
  foreman(b, id, a) {
    const { rng } = b, k = room(b, id, a, G_ROCK), props = [[-168, 62], [-92, 128], [22, 146], [128, 92], [84, -112], [-64, -138]] as const;
    for (const q of [-0.46, 0, 0.46]) k.put(H.FACE, k.at(q, 296)); for (const [q, d] of [[0.94, 290], [-0.95, 290], [2.3, 288]] as const) k.put(H.LADDERS, k.at(q, d));
    props.forEach(([u, v], i) => { const p = k.grid(u, v); k.turn(H.PROP, p, Math.PI + [0.5, 0.2, -0.3, -0.9, 0.7, -0.4][i], { breaks: H.PROP_DOWN, r: 24 }); b.light(p.x, p.y, 175, 20, [1, 0.7, 0.36], { k: 0.95 }); });
    k.low(H.STAIR, k.at(1.5, 236)); k.low(H.STAIR, k.at(-1.72, 214)); k.turn(H.CART, k.grid(-196, -120), 0.5); k.turn(H.CART, k.grid(-30, -236), 1.4); k.put(H.CART, k.at(1.96, 258), {}, 1.2);
    for (let i = 0; i < 18; i++) { const p = k.at(rng.range(0, 6.28), rng.range(50, 280)); b.decor('rubble', rng.int(0, 1), p.x, p.y); }
    const f = k.at(0, 250); b.light(f.x, f.y, 230, 16, [1, 0.74, 0.42], { k: 1 });
  },
  // 落ちた所：割れた殻が奥で口を開け、破片が外へ突き立つ。村の者は、入口の側で見上げたまま灰になっている。
  fallenstar(b, id, a) {
    const { rng } = b, k = room(b, id, a, G_WASTE), cold = (p: Pt, r: number, n: number): void => b.light(p.x, p.y, r, 14, [0.5, 0.72, 1], { fire: false, flicker: 0, pulse: true, k: n });
    k.put(H.SHELL, k.at(0, 292));
    for (const [u, v] of [[96, 126], [-56, 158], [76, -132], [-104, -116], [-168, 34]] as const) { const p = k.grid(u, v); k.put(H.SHARD, p, { breaks: H.SHARD_DOWN, r: 20 }, rng.range(-0.3, 0.3)); cold(p, 130, 0.55); }
    for (const [q, d, m] of [[2.52, 262, 1], [2.84, 276, 0], [-2.5, 268, 1], [-2.16, 278, 0], [2.18, 282, 0], [-1.84, 284, 1]] as const) k.put(m ? H.GAZERS : H.GAZER, k.at(q, d));
    for (const q of [1.22, -1.2, 0.82]) k.put(H.SPOIL, k.at(q, 280), {}, rng.range(-0.3, 0.3));
    for (let i = 0; i < 16; i++) { const p = k.at(rng.range(0, 6.28), rng.range(40, 250)); b.decor('rubble', rng.int(0, 1), p.x, p.y); }
    cold(k.at(0, 262), 270, 1); cold(k.at(0, 20), 230, 0.7); for (const q of [2.6, -2.4]) { const p = k.at(q, 236); b.light(p.x, p.y, 150, 12, [1, 0.72, 0.42], { k: 0.7 }); }
  },
  // 子ども部屋：三つの寝台が片側に並び、奥の戸は外から焼けている。衝立が、戸から寝台を隠すように立つ。
  nurse(b, id, a) {
    const { rng } = b, k = room(b, id, a, G_RUIN);
    k.put(H.DOOR, k.at(0, 294));
    for (const [u, v] of [[74, 186], [-34, 204], [-138, 186]] as const) { const p = k.grid(u, v); k.put(H.BED, p, { breaks: H.BED_DOWN, r: 30 }); const l = k.grid(u, v - 40); b.light(l.x, l.y, 150, 14, [1, 0.76, 0.5], { k: 0.8 }); }
    k.put(H.CRADLE, k.grid(22, -170)); k.put(H.HORSE, k.grid(-128, -150), {}, 0.8); k.put(H.HORSE, k.grid(-206, 84), {}, -0.6);
    for (const [u, v, t] of [[134, 96, 2.5], [120, -96, 3.7], [-44, -106, 4.4], [-70, 88, 1.3]] as const) k.turn(H.SCREEN, k.grid(u, v), t, { breaks: H.SCREEN_DOWN, r: 26 });
    for (let i = 0; i < 9; i++) { const p = k.at(rng.range(-0.5, 0.5), rng.range(150, 262)); b.relic(rng.pick(['charbeam', 'ashbed'] as const), p.x, p.y); }
    const d = k.at(0, 262), c = k.grid(22, -140); b.light(d.x, d.y, 250, 12, [1, 0.48, 0.22], { k: 1.1 }); b.light(c.x, c.y, 150, 12, [1, 0.76, 0.5], { k: 0.8 }); const e = k.grid(-190, 0); b.light(e.x, e.y, 170, 12, [1, 0.7, 0.42], { k: 0.7 });
  },
  // 胸の中：両側からあばらが閉じ、奥に心の太鼓が吊られる。背骨の塊が、床を斜めに横切る。
  heartward(b, id, a) {
    const { rng } = b, k = room(b, id, a, G_GRAVE);
    k.put(H.HEART, k.at(0, 292));
    for (const q of [0.5, 0.88, 1.26, 1.64, 2.02, 2.4]) for (const s of [-1, 1]) if (!(s < 0 && q === 1.64)) k.put(H.CHESTRIB, k.at(q * s, 286));
    for (const [u, v] of [[-172, -58], [-104, -104], [-18, -138], [76, -156]] as const) k.turn(H.SPINE, k.grid(u, v), 2.2);
    // 合図の太鼓。番の拍に、休みの所で応える。
    const drums = [[92, 118], [-78, 126], [138, -62]] as const; for (const [u, v] of drums) { const p = k.grid(u, v); k.put(H.DRUM, p, { breaks: H.DRUM_DOWN, r: 20 }); b.light(p.x, p.y, 165, 16, [1, 0.62, 0.36], { k: 0.85 }); }
    k.put(H.BIRDCAGE, k.at(1.5, 236)); k.put(H.BIRDCAGE, k.at(-1.66, 262)); k.put(H.BIRDCAGE, k.at(-0.72, 246));
    for (let i = 0; i < 20; i++) { const p = k.at(rng.range(0, 6.28), rng.range(60, 280)); b.decor('bonebits', rng.int(0, 2), p.x, p.y); }
    const h = k.at(0, 252); b.light(h.x, h.y, 260, 18, [1, 0.42, 0.32], { fire: false, flicker: 0, pulse: true, k: 1.1 }); for (const [u, v] of [[-170, 20], [-40, -90]] as const) { const p = k.grid(u, v); b.light(p.x, p.y, 170, 12, [1, 0.7, 0.42], { k: 0.7 }); }
  },
};
