// 聖都の、主の間。物の形は cityhold（world/land/cityhold.ts・art/land/cityhold.ts）。
import { type Build, G_HOLY, G_PAVE } from '../site';
import { G_MOSAIC } from '../../surface';
import { CAM_BASE } from '../../../game/constants';
import type { Arena } from './index';
import { CITYHOLD as H } from '../../land/cityhold';
import type { Prop } from '../../zone';

/** 部屋の真ん中から、奥へ u、右へ v の所に、面を to（既定は真ん中）へ向けて置く。 */
function layout(b: Build, id: string, a: number) {
  const s = b.stage(id), c = Math.cos(a), n = Math.sin(a);
  const at = (u: number, v: number): { x: number; y: number } => ({ x: s.x + c * u - n * v, y: s.y + n * u + c * v });
  return { s, at, set(k: number, u: number, v: number, o: { /** 面の向き。a からの回り。 */ turn?: number; breaks?: number; r?: number; tag?: string } = {}): void { const p = at(u, v), { turn, ...x } = o; b.face('cityhold', k, p, turn === undefined ? Math.atan2(s.y - p.y, s.x - p.x) : a + turn, x as Partial<Prop>); } };
}
/** 聖堂の床と、奥の三方に残った壁。屋根も手前の壁も落ちて、町の屋根が覗く。 */
function chancel(b: Build, id: string, a: number, half: number): void {
  const s = b.stage(id); b.c.patch(s.x, s.y, s.r * 1.12, G_HOLY, [G_PAVE]);
  for (const o of [-1, 1]) b.wall('sanctumwall', b.arc(s, s.r * 0.98, a + o * 0.2, a + o * half, 6), { v: 0, gap: 0.12 });
}
/**
 * 大聖堂の身廊：祭壇へ向かう模様の床の筋と、戦う間の外へ続く脇の廊・柱の列・窓のある壁。同じ柱が輪に並ぶだけで町の家に囲まれると、
 * 広場に見えた。画面の手前には立てない（主人公と主が隠れる）。置くのは歩けない所だけなので、戦う所の形は変わらない。
 */
function nave(b: Build, id: string, a: number): void {
  const { s, at } = layout(b, id, a), R = s.r * 1.6, c = Math.cos(a), n = Math.sin(a), { ground } = b.z;
  b.halls.push({ x: s.x, y: s.y, r: R });
  b.c.cells(s.x - R, s.y - R, s.x + R, s.y + R, (x, y, k) => {
    const dx = x - s.x, dy = y - s.y, u = dx * c + dy * n, v = Math.abs(-dx * n + dy * c);
    if (Math.hypot(dx, dy) > R || b.c.sd[k] > 0 && v > s.r * 1.3) return;
    ground[k] = v < 52 || Math.hypot(u - s.r * 0.62, v) < 96 ? G_MOSAIC : G_HOLY;
  });
  const far = (p: { x: number; y: number }): boolean => { const d = Math.atan2(p.y - s.y, p.x - s.x) + Math.PI / 2 + CAM_BASE; return Math.cos(d) > -0.1; }, clear = (p: { x: number; y: number }, r: number): boolean => [0, 1, 2, 3, 4, 5, 6, 7].every((i) => b.c.at(p.x + Math.cos(i * 0.785) * r, p.y + Math.sin(i * 0.785) * r) > 2);
  for (const v of [-1, 1]) {
    for (let u = -1.1; u <= 1.11; u += 0.36) { const p = at(u * s.r, v * s.r * 1.08); if (far(p) && clear(p, 24)) b.put('cityhold', H.pier, p.x, p.y, a - Math.PI / 2); }
    for (let u = -1.15; u <= 1.16; u += 78 / s.r) { const p = at(u * s.r, v * s.r * 1.32); if (far(p) && clear(p, 40)) b.put('sanctumwall', 0, p.x, p.y, a + (v > 0 ? Math.PI : 0)); }
  }
}
const PIER = { breaks: H.pierDown, r: 17 }, TALLY = { breaks: H.tallyDown, r: 15 }, SHELF = { breaks: H.shelfDown, r: 26 }, NAMES = { breaks: H.namesDown, r: 20 };

export const CITY_ARENAS: Readonly<Record<string, Arena>> = {
  // 身廊：柱の列が大司教の光を遮る。祈る者がいなくなってから、長椅子は脇の扉を塞ぐために寄せられ、当番の表だけが祭壇の側に残った。
  bishop(b, id, a) {
    const { at, set } = layout(b, id, a), { rng } = b;
    for (const [u, v] of [[-222, -122], [-108, -128], [186, -132], [-96, 122], [18, 132], [196, 118], [-20, -236]]) set(H.pier, u, v, { turn: Math.PI, ...PIER });
    // 初めから折れている二本。列は、もう揃っていない。
    set(H.pierDown, -214, 118, { turn: 2.2 }); set(H.pierDown, 34, -118, { turn: 0.7 });
    chancel(b, id, a, 1.25); nave(b, id, a);
    set(H.throne, 262, 128); set(H.rota, 258, -128); set(H.pulpit, -150, 226); set(H.pews, -128, -236, { turn: 1.4 }); set(H.pews, -196, -218, { turn: 1.9 }); set(H.pews, -66, 262, { turn: -1.7 });
    for (let i = 0; i < 7; i++) { const p = at(rng.range(170, 235), rng.range(-150, -70)); b.decor('scrap', rng.int(0, 1), p.x, p.y); }
    for (const [u, v] of [[-250, -74], [-172, 184], [232, -196], [206, 206]]) { const p = at(u, v); b.brazier(p.x, p.y, 190); }
  },
  // 大聖堂の奥：閂のない門の前。番の夜を数えた石が、門から広がる順に立つ。石の合間は、担いだ閂には狭い。
  firstkeeper(b, id, a) {
    const { at, set } = layout(b, id, a);
    chancel(b, id, a, 1.1); nave(b, id, a);
    set(H.gate, 258, 0, { turn: Math.PI }); set(H.bier, 176, 118, { turn: 2.6 }); set(H.seat, 196, -112, { turn: -2.7 });
    // 内の石は間を空けて五つ。外の石は、左の壁ぎわから列をなして詰まっていく。
    for (const [u, v, q] of [[96, -124, 3.0], [-34, -132, 3.3], [-128, -44, 2.9], [-96, 112, 3.2], [40, 148, 3.4]]) set(H.tally, u, v, { turn: q, ...TALLY });
    for (const [u, v] of [[132, -232], [84, -240], [36, -246], [-12, -248], [-60, -244], [-108, -236]]) set(H.tally, u, v, { turn: 1.5, ...TALLY });
    set(H.tallyDown, -152, -206, { turn: 1.2 }); set(H.tallyDown, 104, 214, { turn: -1 });
    // 代わりの者を迎える灯は、右の壁ぎわに並んだまま、一つも点らなかった。
    for (const [u, v, q] of [[-176, 212, -2.2], [-88, 252, -1.8], [8, 262, -1.55]]) set(H.lamps, u, v, { turn: q });
    for (const [u, v] of [[232, -72], [232, 72]]) { const p = at(u, v); b.light(p.x, p.y, 210, 26, [0.78, 0.84, 1], { fire: false, flicker: 0, k: 0.75 }); }
    for (const [u, v] of [[-232, -122], [-240, 116]]) { const p = at(u, v); b.brazier(p.x, p.y, 200); }
  },
  // 宝物庫：骨の棚が、参拝の列を曲げるための仕切りになっている。三人の聖遺物台を割ると、混ざった骨から一人分が離れる。
  reliquary(b, id, a) {
    const { at, set } = layout(b, id, a), { rng } = b;
    set(H.shelf, -148, -118, { turn: 0.5, ...SHELF }); set(H.shelf, -56, -214, { turn: 1.5, ...SHELF }); set(H.shelf, 66, -226, { turn: 1.7, ...SHELF }); set(H.shelf, -36, 214, { turn: -1.4, ...SHELF }); set(H.shelf, 128, 176, { turn: -2.3, ...SHELF });
    set(H.helm, 136, -118, { breaks: H.casketDown, r: 20, tag: 'saint:helm' }); set(H.lamp, 30, 132, { breaks: H.casketDown, r: 20, tag: 'saint:lamp' }); set(H.sword, -136, 96, { breaks: H.casketDown, r: 20, tag: 'saint:sword' });
    set(H.shelfDown, -170, 214, { turn: -1 }); set(H.votive, -238, -112, { turn: 0.5 }); set(H.votive, -214, -178, { turn: 0.9 });
    for (let i = 0; i < 10; i++) { const p = at(rng.range(-230, -120), rng.range(150, 250)); b.decor('bonebits', rng.int(0, 2), p.x, p.y); }
    for (const [u, v] of [[-232, 92], [-96, -252], [196, -178], [206, 108]]) { const p = at(u, v); b.brazier(p.x, p.y, 240); }
  },
  // 地下墓所の底：削られた名の石が、読む者へ面を揃えて並ぶ。奥の一枚は、まだ名がなく、次の者のために磨いてある。
  nameless(b, id, a) {
    const { at, set } = layout(b, id, a);
    for (const [u, v] of [[92, -132], [-18, -168], [-122, -138], [118, 118], [6, 158], [-104, 142]]) set(H.names, u, v, { turn: Math.PI, ...NAMES });
    set(H.namesDown, -196, 58, { turn: 2.8 }); set(H.namesDown, 44, -236, { turn: 3.4 });
    set(H.blank, 218, -122, { turn: 2.7 }); set(H.bench, 150, -206, { turn: 2.2 }); set(H.lots, 206, 132);
    for (const [u, v] of [[176, 188], [-206, -118], [-172, 204], [128, -52]]) { const p = at(u, v); b.brazier(p.x, p.y, 220); }
    { const p = at(176, -118); b.light(p.x, p.y, 170, 34, [0.8, 0.84, 0.96], { fire: false, flicker: 0, k: 0.8 }); }
  },
};
