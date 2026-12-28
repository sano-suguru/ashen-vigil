// 装備に宿る特別な効果の絵（src/game/virtues.ts）。技の絵を借りると、拾っても新しく見えず、技を使ったのと区別も付かない。
// 名の持ち主の道具（杭・切り石・角灯・割り符）を、その場に出す。
// 地に立てた蝋燭の輪は敵の大技の印なので、こちらでは使わない。体の手前に立つ物は低くし、主人公を隠さない。
import { breakSeal } from './wounds';
import { EARTH_ART } from './earth-art';
import { RITE_ART } from './rite-art';
import { ARCHERY_ART } from './archery-art';
import { JAVELIN_ART } from './javelin-art';
import { RETINUE_ART } from './retinue-art';
import { IRON_ART } from './iron-art';
import { ALCHEMY_ART } from './alchemy-art';
import { PRAYER_ART } from './votives';
import { GLOW, Sheet, cel, dith, noise, rand, type Cel, type P3 } from './cels';
import { BLOOD, BONE, EARTH, FIRE, HOLY, SMOKE, STEEL, STONE, WOOD, at4, dust, flames, hump, rocks, shard, bone, spray, twine, EDGE, type Strike } from './strikes';
import { bellModel, belfryModel, blockModel, flaskModel, skullModel, stakeModel, watchLampModel } from '../art/stack/fxprops';
import { hero } from '../art/stack/hero';
import { Model, type Ramp } from '../art/stack/kit';
import type { Look } from '../art/stack/resmats';
import { resident } from '../art/stack/resident';

const G = GLOW, INK = 0x14110e;
/** 奥の物から順に並べる。 */
const deep = (s: Sheet, n: number, at: (i: number) => readonly [number, number]): number[] => Array.from({ length: n }, (_, i) => i).sort((a, b) => s.at([...at(a), 0])[1] - s.at([...at(b), 0])[1]);
/** 小さなドット絵を、画面の向きのまま置く。k は残っている割合。 */
const icon = (s: Sheet, X: number, Y: number, rows: readonly string[], ink: Record<string, number>, k = 1): void => rows.forEach((row, j) => [...row].forEach((c, i) => { const v = ink[c], x = Math.round(X) + i - (row.length >> 1), y = Math.round(Y) + j; if (v !== undefined && (k >= 1 || dith(x + 64, y + 64, k))) s.dot(x, y, v & 0xffffff, v >= G ? 1 : 0); }));
/** 弾んで落ちる高さ。t は 0〜1。 */
const bounce = (t: number, h: number): number => (t < 0.62 ? 4 * h * (t / 0.62) * (1 - t / 0.62) : h * 1.1 * hump((t - 0.62) / 0.38));

/** 人の姿を一色の濃淡へ落とした影。影や魂は、生きた者の色を持たない。 */
const monos = new Map<Model, Model>();
const mono = (m: Model, r: Ramp): Model => { let q = monos.get(m); if (!q) monos.set(m, q = Object.assign(Object.create(Model.prototype) as Model, m, { mats: m.mats.map(() => ({ r })) })); return q; };
const SOLDIER: Look = { sex: 'm', age: 'adult', job: 'watchman', hair: 0, skin: 0, cloth: 0, armor: 2 }, CHILD: Look = { sex: 'f', age: 'child', job: 'none', hair: 3, skin: 0, cloth: 0 };

const LEAD = 0x1a1712, PANES = [[0x7cb4e0, 0x3c6c9c, 0x203c5c], [0xe07060, 0xa03430, 0x581c1c], [0xf4cc6c, 0xb8842c, 0x644416], [0x84c08c, 0x3c7c50, 0x1e4028]] as const;
/** 色硝子の護り：鉛で縁取った菱の硝子が、体のまわりに浮いて巡る。祈りの護り（尖った窓の枠が立つ）とは形で分ける。 */
export function glass(s: Sheet, side: 1 | -1, k: number, f: number): void {
  const N = 11;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 6.283 + f * 0.052, front = Math.sin(a) > 0; if (front !== side > 0) continue;
    const row = i % 3, z = [9, 25, 39][row], R = 21 + (1 - k) * 22, [X, Y] = s.at([Math.cos(a) * R, Math.sin(a) * R, z * k + (1 - k) * 4]), w = 4.4 * Math.max(0.45, Math.abs(Math.sin(a)) * 0.7 + 0.3), h = 7;
    if (front && Math.abs(X) < 10 && row) continue; // 顔と胸の前は空ける
    const P = PANES[i % 4], lit = Math.floor(f / 2) % N === i;
    for (let y = -h - 1; y <= h + 1; y++) for (let x = -7; x <= 7; x++) { const e = Math.abs(x) / w + Math.abs(y) / h, o = Math.abs(x) / (w + 1) + Math.abs(y) / (h + 1.4); if (o > 1) continue; s.dot(Math.round(X) + x, Math.round(Y) + y, e > 0.99 || Math.abs(x + y * 0.4) < 0.6 && i % 2 === 0 ? LEAD : lit && Math.abs(x - y * 0.5) < 1.6 ? 0xffffff : x + y < -2 ? P[0] : x + y < 3 ? P[1] : P[2], e < 0.99 && x + y < 3 ? 0.5 : 0); }
  }
}
export const glassCel = (front: boolean, f: number): Cel | null => cel(`glass|${front}|${f % 121}`, () => { const s = new Sheet(0, 34, 58); glass(s, front ? 1 : -1, 1, f % 121); return s; });

const COIN = [0xffe9a0, 0xe0b040, 0x94681e] as const;
const coin = (s: Sheet, p: P3, spin: number): void => { const [X, Y] = s.at(p), w = [2, 1, 0, 1][spin & 3]; for (let j = -2; j <= 2; j++) for (let i = -w - 1; i <= w + 1; i++) { const e = Math.hypot(i / (w + 0.6), j / 2.3); s.dot(Math.round(X) + i, Math.round(Y) + j, e > 1 ? INK : i < 0 || !w ? COIN[0] : j > 0 ? COIN[2] : COIN[1], e > 1 ? 0 : 0.4); } };
// 兜の看破。目が開くと同時に脚を止め、印が切れる直前に閉じる。
const EYELIDS = [
  ['...kkkkkkkkk...', 'kkkbbbbbbbbbkkk', '...kkkkkkkkk...'],
  ['....kkkkkkk....','..kkbbwwwbbkk..','kkwwwwdkdwwwwkk','..kkbbhhhbbkk..','....kkkkkkk....'],
  ['.....kkkkk.....','...kkbbbbbkk...','..kbwwhhhdhwbk.','.kbwwhgdkdhwwk.','kbwwwhdkkdhwwwk','.kkwwhdkddhwwk.','...kkwhhhwwkk..','.....kkkkkk....'],
];
const LID_INK: Record<string, number> = { k: INK, b: 0xb28a57, w: 0xeedbb1, d: 0x685140, h: 0x8ddbc3, g: G + 0xb3e2d9 };
function lid(seconds: number): number {
  const t = Math.min(seconds, 3 - seconds, Math.abs(seconds - 1.64));
  return t < 0.04 ? 0 : t < 0.115 ? 1 : 2;
}
export function eyeCel(seconds: number): Cel | null {
  const n = lid(seconds);
  return cel(`notice|${n}`, () => {
    const s = new Sheet(0, 12, 12, 5), eye = EYELIDS[n];
    icon(s, 0, -6 - (eye.length >> 1), eye, LID_INK);
    return s;
  });
}
/** 賞金の触れ書き。釘で留めた羊皮紙に、顔の影と赤い蝋の封。 */
const BILL = ['......kkk......', '..kkkkknkkkkk..', '.kaaaaannaaaabk', '.kabbbbbbbbbabk', '.kaaaakkkaaabk.', '.kaaakkkkkaabk.', '.kaaakkkkkaabk.', '.kaaaakkkaaabk.', '.kaakkkkkkkabk.', '.kaaaaaaaaaabk.', '.kabbbbbbaarrk.', '.kaaaaaaaarrrrk', '.kabbbbaaakrrkk', '..kkaakkbbkkrk.', '....kk..kk..k..'];
const BILL_INK: Record<string, number> = { k: INK, a: 0xe6d6a8, b: 0x9a8454, n: 0xb0b4bc, r: 0xb0302a };
/** 首に賞金の掛かった敵の頭上に出し続ける札。 */
export const billCel = (f: number): Cel | null => { const g = f % 8; return cel(`bill|${g}`, () => { const s = new Sheet(0, 14, 22, 6); icon(s, 0, -16 + (g > 3 ? 1 : 0), BILL, BILL_INK); return s; }); };

const JACK = [['.k.....k.', '.kk...kk.', '.kkk.kkk.', '..kkkkk..', '...khkkb.', '..kkkk...', '.kk......'], ['.........', '....kkb..', '.kkkkkkk.', 'kkkkkkkkk', 'kk.khk.kk', 'k..kk...k', '..kk.....']];

export const BOONS: Record<string, Strike> = {
  intercede: { n: 7, fps: 23, turn: 1, reach: () => 20, up: 9, down: 8, front: 18, air: breakSeal },
  ...PRAYER_ART,
  ...ALCHEMY_ART,
  ...IRON_ART,
  ...RETINUE_ART,
  ...JAVELIN_ART,
  ...ARCHERY_ART,
  ...RITE_ART,
  ...EARTH_ART,
  // 角笛に応じる二人は互いに走り抜ける。残像を重ねると、人数も危険な位置も読めなくなる。
  chargeLine: { n: 10, fps: 22, turn: 16, reach: () => 126, up: 46,
    air(s, f) {
      const w = Math.min(1, (9.7 - f) * 0.4, (f + 1) * 0.38);
      s.model(mono(hero(SOLDIER, 'shield', 'walk', f % 4, 1, 'spear'), [0xe6e7c4, 0x899c80, 0x505542, 0x31322f]), [f * 20 - 88, 0, 1], -1.5708, 0, w);
    } },
  riverCoin: { n: 9, fps: 21, turn: 1, reach: () => 24, up: 25,
    air(s, f) { coin(s, [0, 0, 18 - f * f / 5], f); },
    ground(s, f) {
      for (const q of [0, 3]) {
        const r = 3 + f * 2 - q;
        if (r > 0) s.plane(0, 0, 0, r + 1, (x, y, X, Y) =>
          Math.abs(Math.hypot(x,y) - r) < 1 && dith(X,Y,1 - f / 11) ? (q ? 0x2b4a56 : 0xaccac5) : 0);
      }
    } },
  again: { n: 7, fps: 15, turn: 16, reach: () => 34, up: 58, front: -6, // 二度死んだ兵：同じ一打をなぞる、紫がかった兵の影。振り終えると網目に崩れる
    ground(s, f) { s.plane(0, 0, 0, 32, (x, y, X, Y) => (Math.hypot(x - 13, y + 15) < 11 && dith(X, Y, 0.7 - f * 0.09) ? 0x181022 : 0)); },
    air(s, f) { s.model(mono(hero(SOLDIER, 'shield', 'attack', Math.min(2, f >> 1), 1, 'sword'), [0xc8b0f0, 0x8268b0, 0x4c386e, 0x241a36]), [13, -15, 0], -1.5708, 0, at4(f, [0.8, 1, 1, 0.95, 0.75, 0.5, 0.25])); } },
  strayed: { n: 9, fps: 13, turn: 1, reach: () => 18, up: 64, light: [[180, 205, 245], 0.12], // 迷い子：死骸から子供の姿の魂が起き上がり、裾から薄れる
    ground(s, f) { s.plane(0, 0, 0, 15, (x, y, X, Y) => { const d = Math.hypot(x, y) / (6 + f); return d < 1 && d > 0.62 && dith(X, Y, 0.8 - f * 0.08) ? 0x8ea8d4 : 0; }); },
    air(s, f) { s.model(mono(resident(CHILD, 'walk', (f >> 1) % 4), [0xe4efff, 0x9ab6e6, 0x5672ac, 0x2c3e6c]), [Math.sin(f * 0.8) * 2, 0, f * 2.6], 0.6, 0, at4(f, [0.5, 0.9, 1, 1, 0.95, 0.8, 0.6, 0.4, 0.2])); } },
  /** 杭打ち：鉄の輪を嵌めた太い杭が、敵の足元へ打ち込まれる。地は四角い穴のまわりだけが裂ける。 */
  stake: { n: 9, fps: 16, turn: 16, reach: (r) => r * 1.5, up: 84, ahead: 4,
    ground(s, f, r) { const k = at4(f, [0.3, 0.8, 1]); for (let i = 0; i < 4; i++) { const a = 0.7 + i * 1.571, l = r * k * (0.9 + 0.3 * rand(i, 4)), e: P3 = [Math.cos(a) * l, Math.sin(a) * l, 0], m: P3 = [e[0] * 0.5 + 2, e[1] * 0.5 - 2, 0]; s.stroke([{ p: [0, 1, 0], w: 9 }, { p: [m[0], m[1] + 1, 0], w: 5.4 }, { p: e, w: 1.4 }], EARTH[0]); s.stroke([{ p: [0, 0, 0], w: 8 }, { p: m, w: 4.4 }, { p: e, w: 0.8 }], 0x0e0a08); } s.plane(0, 0, 0, 12, (x, y) => (Math.max(Math.abs(x), Math.abs(y)) < 8 ? 0x0a0806 : Math.max(Math.abs(x), Math.abs(y)) < 9.6 ? EARTH[1] : 0)); },
    air(s, f, r) { s.model(stakeModel(), [0, 0, at4(f, [30, 0, 0, 1, 0, 0, 0, 0, 0])], 0.3, 0, at4(f, [1, 1, 1, 1, 1, 1, 0.8, 0.5, 0.25]));
      if (f < 3) for (const o of [-9, 0, 9]) for (let u = 0; u < 10 - f * 3; u++) s.put([o * 0.5, o * 0.6, at4(f, [74, 46, 48]) + u + Math.abs(o) * 0.2], f ? 0xd8c8a0 : EARTH[0], 0, 1, 1); // 木槌の落ちた勢い
      if (f) { spray(s, 12, [0, 0, 38], 0, 3.14, r * 0.9, 16, f / 9, [WOOD[0], 0xc09a62, WOOD[2]], 4, 2.2); rocks(s, 8, 5, r, 15, 0.1 + f * 0.11, 6, EARTH, 2.4); } if (f && f < 5) dust(s, 7, r * (0.3 + f * 0.12), 6, 0.9 - f * 0.18, 5); } },
  /** 石切り場：まっすぐな切り目に沿って、矢で割った切り石が一つずつ地から押し上がる。 */
  hewn: { n: 9, fps: 15, turn: 16, reach: () => 40, up: 46, seeds: 3,
    ground(s, f) { s.plane(0, 0, 0, 24, (x, y) => { const m = Math.abs(y); if (Math.abs(x) > 17 || m > 10) return 0; return m > 8.6 || Math.abs(x) > 15.6 ? (rand(Math.floor(x / 4), Math.floor(y / 4)) < 0.75 ? STONE[1] : 0) : m > 7 ? STONE[3] : 0x100d0b; }); for (let i = 0; i < 4; i++) if (f < 7) s.put([-12 + i * 8, 11, 0], 0x0c0a08, 0, 2, 3); },
    air(s, f, _r, q) { const h = Math.round((15 + 5 * rand(q, 3)) * at4(f, [0.4, 0.95, 1.1, 1, 1, 0.9, 0.7, 0.45, 0.22])); s.model(blockModel(Math.max(2, h)), [0, (rand(q, 5) - 0.5) * 4, 0], (rand(q, 6) - 0.5) * 0.3); if (f < 6) { rocks(s, 6, 8, 26, 15, 0.1 + f * 0.15, q + 3, STONE, 2); for (const sg of [-1, 1]) s.puff([2, sg * 13, 2 + f], 5 - f * 0.6, STONE, 0.85 - f * 0.15, q + sg); } } },
  /** 石運び：背の石を下ろした重さで、縄掛けの石が跳ね転がり、土埃が低く走る。 */
  burden: { n: 9, fps: 15, turn: 1, reach: (r) => r + 20, up: 40, seeds: 2,
    ground(s, f, r) { for (const [x, y] of [[-6, -3], [7, 3]]) s.stroke([{ p: [x, y - 5, 0], w: 8 }, { p: [x, y + 6, 0], w: 6.4 }], 0x0f0b08); const d = r * at4(f, [0.35, 0.6, 0.8, 0.92, 1]); if (f < 7) for (let i = 0; i < 14; i++) { const a = i * 0.449 + 0.1 * rand(i, 2), l = 9 + 7 * rand(i, 3); s.stroke([{ p: [Math.cos(a) * (d - l), Math.sin(a) * (d - l), 0], w: 1 }, { p: [Math.cos(a) * d, Math.sin(a) * d, 0], w: 5 - f * 0.5 }], (t) => (rand(Math.floor(t * 8), i, f) < f * 0.12 ? 0 : i % 2 ? EARTH[0] : EARTH[1])); } },
    air(s, f, r, q) { const t = (f + 0.6) / 9, L = 6, at = (i: number): [number, number] => { const a = i * 1.047 + 0.5 + q * 0.4, d = r * (0.42 + 0.5 * Math.min(1, t * 1.7)); return [Math.cos(a) * d, Math.sin(a) * d]; }; for (const i of deep(s, L, at)) { const [x, y] = at(i); s.model(blockModel(8, true), [x, y, bounce(Math.min(1, t * 1.25), 15 + 6 * rand(i, q))], i + (t < 0.8 ? f * 0.5 : 4), 0, at4(f, [1, 1, 1, 1, 1, 1, 1, 0.6, 0.3])); if (f > 3 && f < 7) s.puff([x + 3, y, 2], 4 - (f - 4), EARTH, 0.8, i + f); } } },
  /** 歩哨：立ち止まった足元に、丸石が一つずつ噛み合って据わる。 */
  footing: { n: 12, fps: 13, turn: 1, reach: (r) => r + 8, up: 16,
    ground(s, f, r) { const R = r + 4, k = f / 5; s.plane(0, 0, 0, R, (x, y) => { const d = Math.hypot(x, y) / R, a = Math.atan2(y, x), ring = Math.floor(d * 3.2), n = [5, 9, 14, 18][ring] ?? 18, u = ((a + 3.1416) / 6.283) * n + ring * 0.5, c = Math.floor(u), e = Math.max(Math.abs((u - c) - 0.5) * 2, Math.abs(d * 3.2 - ring - 0.5) * 2); if (ring > 2 || rand(c % n, ring, 2) * 0.7 + ring * 0.12 > k || f > 8 && rand(c, ring, 5) < (f - 8) * 0.28) return 0; return e > 0.84 ? 0x14100c : y - Math.cos(u) > 0.4 * R * d ? 0x4a443a : rand(c, ring, 9) > 0.5 ? 0x8a8070 : 0x6e6658; }); },
    air(s, f, r) { for (let i = 0; i < 6; i++) { const a = i * 1.05, d = r * 0.9; if (f < 6) s.puff([Math.cos(a) * d, Math.sin(a) * d, 1 + f * 0.6], 3.6 - f * 0.4, EARTH, 0.8 - f * 0.12, i); } if (f >= 6) s.put([r * 0.7, 2, 2], STONE[0]); if (f >= 6) for (let i = 0; i < 6; i++) s.put([Math.cos(i) * r, Math.sin(i) * r, 1], STONE[1]); } },
  /** 屠殺人：地を走る血の筋。重なる敵の向こうにも、刃先がきらめく。 */
  cleaver: { n: 9, fps: 19, turn: 1, reach: (r) => r * 1.12, up: 22, seeds: 2,
    ground(s, f, r, q) {
      const front = r * at4(f, [0.36, 0.64, 0.87, 1]);
      s.plane(0, 0, 0, front, (x, y, X, Y) => {
        const a = Math.atan2(y, x) * 5, d = Math.hypot(x, y) / front;
        if (d > 1 || !dith(X, Y, 1.36 - f * 0.14)) return 0;
        const m = noise(Math.cos(a) * 1.6 + d * 1.4 + 12, Math.sin(a) * 1.6 + 12, q);
        if (m + 0.15 * noise(20 + x / 4, 20 + y / 3, q) < 0.39 + d * 0.36) return 0;
        return d > 0.82 && f < 4 ? BLOOD[0] : m < 0.72 || d < 0.27 ? BLOOD[3] : BLOOD[2];
      });
    },
    air(s, f, r, q) {
      for (let i = 0; i < 7; i++) {
        const a = i * 0.898 + q * 0.66, t = (f + 0.65 + rand(i, q)) / 7.5;
        if (t > 1) continue;
        const point = (u: number): P3 => {
          const d = r * (0.26 + u * (0.52 + 0.22 * rand(i, 7, q)));
          return [Math.cos(a) * d, Math.sin(a) * d, hump(u) * (8 + 8 * rand(i, 6, q))];
        };
        const p = point(t);
        if (Math.abs(s.at(p)[0]) < 9 && s.at(p)[1] < 5) continue;
        s.line(point(Math.max(0, t - 0.23)), p, BLOOD[2], 1, 2.5);
        s.put(p, f < 3 ? 0xe15042 : BLOOD[0], 0, 2);
      }
      if (f < 4) {
        const a = q ? 2.9 : 0.24, p = (v: number): P3 => [Math.cos(a + v) * r * 0.82, Math.sin(a + v) * r * 0.82, 9 - f * 2 + 9 * v];
        s.stroke([-0.42, -0.25, -0.1, 0.03, 0.21].map((v, i) => ({ p: p(v + f * 0.12), w: [1, 2, 3.2, 2, 0.5][i] })),
          (t, e) => e > 0.5 ? BLOOD[1] : f > 1 ? BLOOD[0] : t > 0.4 ? STEEL[1] : BLOOD[0]);
      }
    } },
  /** 納骨堂：積まれた髑髏の柱が崩れ、髑髏と腿の骨が転がり出る。 */
  charnel: { n: 10, fps: 15, turn: 1, reach: (r) => r * 1.2, up: 56, seeds: 2,
    ground(s, f, r, q) { s.plane(0, 0, 0, r, (x, y, X, Y) => { const d = Math.hypot(x, y) / (r * at4(f, [0.35, 0.55, 0.7])), v = noise(x * 0.11 + 30, y * 0.16 + 30, q); return d > 1 || v < 0.44 + d * 0.2 || !dith(X, Y, 1.1 - f * 0.08) ? 0 : v > 0.7 ? 0x9a8f70 : 0x5e543e; }); },
    air(s, f, r, q) { const t = Math.min(1, (f + 0.3) / 7), N = 7, at = (i: number): [number, number] => { const a = i * 0.898 + q * 0.7, d = r * 0.95 * (0.12 + t * (0.55 + 0.35 * rand(i, q))); return [Math.cos(a) * d, Math.sin(a) * d]; };
      for (const i of deep(s, N, at)) { const [x, y] = at(i), z = t < 0.1 ? 4 + (i % 3) * 9 : bounce(t, 16 + 12 * rand(i, q, 2)), k = at4(f, [1, 1, 1, 1, 1, 1, 1, 1, 0.6, 0.3]); s.model(skullModel(), [x, y, z], i * 1.7 + f * (t < 1 ? 0.5 : 0), 0, k); }
      for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.4, d = r * t * (0.5 + 0.5 * rand(i, q, 5)), b = a + f * 0.6; if (f > 7 && i % 2) continue; bone(s, [Math.cos(a) * d, Math.sin(a) * d, 2 + bounce(t, 11)], [Math.cos(b) * 0.95, Math.sin(b) * 0.95, 0.2], 13, 3.2); } } },
  /** 炉守り：焚き口を開けた炉のように、低い火の舌が四方へ真横に吹き出す。体は炎の外に残す。 */
  furnace: { n: 10, fps: 15, turn: 1, reach: (r) => r * 1.35, up: 46, seeds: 2, light: [[255, 140, 50], 0.4],
    ground(s, f, r, q) { const R = r * at4(f, [0.5, 0.85, 1]); s.plane(0, 0, 0, R, (x, y) => { const a = Math.atan2(y, x), d = Math.hypot(x, y) / R, v = noise(Math.cos(a) * 4 + 9 + d * 2, Math.sin(a) * 4 + 9, q); if (d < 0.2 || d > 0.62 + v * 0.45) return 0; return f < 8 && noise(x * 0.35 + 40, y * 0.35 + 40, q) > 0.8 ? FIRE[f < 4 ? 2 : 4] + G : v > 0.42 && noise(x * 0.12 + 60, y * 0.2 + 60, q + 1) > 0.34 + d * 0.22 + Math.max(0, f - 6) * 0.1 ? (noise(x * 0.3 + 9, y * 0.4 + 9, q) > 0.5 ? 0x2c211a : 0x1f1712) : 0; }); },
    air(s, f, r, q) { const N = 9, at = (i: number): [number, number] => { const a = i * 0.698 + 0.26 - q * 0.3 + (rand(i, q, 7) - 0.5) * 0.4; return [Math.cos(a), Math.sin(a)]; }, far = r * at4(f, [0.5, 0.86, 1.05, 1.12, 1.15, 1.18]), near = r * at4(f, [0.2, 0.22, 0.28, 0.42, 0.6, 0.75, 0.85]);
      for (const i of deep(s, N, at)) { const [c0, n0] = at(i), L = 0.72 + 0.36 * rand(i, q, 8), c = c0 * L, n = n0 * L; for (let j = 0; j < 8; j++) { const u = (j + 0.5) / 8, d = near + (far - near) * u; if (d < 18) continue; const p: P3 = [c * d, n * d + 0, 3 + u * 4 + f * 0.7], size = (3 + 9 * u * (1.35 - u * 0.75)) * (1 - f * 0.05), hot = f * 0.11 + u * 0.4 + rand(i, j, q) * 0.12, low = s.at([c * d, n * d, 0])[1] > 0 && Math.abs(c * d) < 16;
        if (f > 7 && rand(i, j, f) < 0.4) continue; s.puff(low ? [p[0], p[1], 2] : p, low ? size * 0.72 : size, hot < 0.3 ? [FIRE[0], FIRE[1], FIRE[2], FIRE[3]] : hot < 0.65 ? [FIRE[1], FIRE[2], FIRE[3], FIRE[4]] : hot < 0.95 ? [FIRE[3], FIRE[4], SMOKE[2], SMOKE[3]] : SMOKE, Math.max(0.15, 1.35 - hot * 0.7), i * 8 + j, hot < 0.75 ? 1 : 0); } if (f < 6) s.tongue([c * far * 0.96, n * far * 0.96, 3], 12 - f, 8, FIRE, rand(i, f), c * 0.7); }
      if (f < 7) spray(s, 12, [0, 0, 6], 0, 3.14, r * 1.25, 12, 0.2 + f * 0.11, [FIRE[1], FIRE[2], FIRE[4]], q, 1.8, 1); } },
  /** 火葬人：井桁に組んだ薪が燃え上がる。 */
  bier: { n: 9, fps: 14, turn: 1, reach: (r) => r * 1.3, up: 70, seeds: 2, light: [[255, 150, 60], 0.35],
    ground(s, _f, r, q) { s.plane(0, 0, 0, r, (x, y, X, Y) => { const d = Math.hypot(x, y) / r; return dith(X, Y, 1.3 - d * 1.3) && noise(x * 0.13 + 9, y * 0.13 + 9, q) > d * 0.6 ? 0x17110d : 0; }); },
    air(s, f, r, q) { const k = at4(f, [0.5, 1]), w = r * 0.62; for (let j = 0; j < 3; j++) for (const o of [-1, 1]) { const z = (2 + j * 5) * k, c = j % 2, a: P3 = c ? [o * w * 0.6, -w, z] : [-w, o * w * 0.6, z], b: P3 = c ? [o * w * 0.6, w, z] : [w, o * w * 0.6, z]; s.blade(a, b, () => 2.6, (t, v) => (f > 4 && rand(Math.floor(t * 9), j, 3) < 0.4 ? FIRE[3] + G : v < 0 ? WOOD[f > 4 ? 2 : 0] : WOOD[f > 4 ? 3 : 2]), INK); }
      flames(s, 11, w * 0.9, 40 * at4(f, [0.5, 0.9, 1, 1, 0.95, 0.8, 0.6, 0.45, 0.3]), f, q); if (f < 7) spray(s, 9, [0, 0, 18], 0, 3.14, 16, 26, (f + 0.5) / 7, [FIRE[0], FIRE[2], FIRE[3]], q, 1.6, 1); } },
  /** 串刺し人：体から長い骨の棘が斜め上へ突き出る。骨の輪（刃の束が巡る）と違い、根元は体にあり、先へ細く尖る。 */
  impale: { n: 8, fps: 17, turn: 1, reach: (r) => r + 22, up: 66,
    air(s, f, r) { const N = 11, k = at4(f, [0.6, 1.08, 1, 1, 1, 1, 1, 1]), off = Math.max(0, f - 3) * 7, at = (i: number): [number, number] => [Math.cos((i / N) * 6.283 + 0.5 * rand(i, 6)), Math.sin((i / N) * 6.283 + 0.5 * rand(i, 6))];
      for (const i of deep(s, N, at)) { const [c, n] = at(i), l = (r * 0.62 + r * 0.6 * rand(i, 2)) * k, low = s.at([c * 30, n * 30, 0])[1] > 4, a: P3 = [c * (9 + off), n * (9 + off), low ? 8 : 15], b: P3 = [c * (l + off), n * (l + off), (low ? 11 : 27) + 9 * rand(i, 3)]; if (f > 5 && rand(i, f) < (f - 5) * 0.35) continue;
        s.blade(a, b, (t) => 3.1 * (1 - t) ** 0.7 + 0.3, (t, v) => (t < 0.07 + 0.08 * rand(i, 8) ? BLOOD[2] : v < -0.2 ? BONE[0] : v < 0.4 ? BONE[1] : BONE[2]), 0x18130c); } if (f < 5) spray(s, 12, [0, 0, 14], 0, 3.14, r * 0.7, 12, (f + 0.6) / 6, BLOOD, 3, 2); } },
  /** 薬売り：栓の飛んだ瓶が転げ、赤い薬の泡が足元から溢れて押し寄せる。 */
  tonic: { n: 10, fps: 13, turn: 1, reach: (r) => r + 14, up: 48, seeds: 2,
    ground(s, f, r, q) { const R = r * at4(f, [0.3, 0.55, 0.75, 0.9, 1]); s.plane(0, 0, 0, R, (x, y, X, Y) => { const a = Math.atan2(y, x), d = Math.hypot(x, y) / (R * (0.75 + 0.35 * noise(Math.cos(a) * 3 + 9, Math.sin(a) * 3 + 9, q))); return d > 1 || !dith(X, Y, (d > 0.8 ? 0.9 : 0.5) - Math.max(0, f - 5) * 0.16) ? 0 : d > 0.8 ? 0x9a4a50 : 0x4a2228; }); },
    air(s, f, r, q) { const R = r * at4(f, [0.3, 0.55, 0.75, 0.9, 1]), M = 26, at = (i: number): [number, number] => { const a = i * 2.4 + q, d = R * (0.5 + 0.5 * Math.sqrt((i + 0.5) / M)); return [Math.cos(a) * d, Math.sin(a) * d]; };
      for (const i of deep(s, M, at)) { const [x, y] = at(i); if (Math.hypot(x, y) < 17 || rand(i, 9) < (f - 5) * 0.24) continue; const [X, Y] = s.at([x, y, 3 + ((f * 2 + i * 3) % 9)]), k = Math.round(2 + 4 * rand(i, q, 2)), C = [[0xf0b8a8, 0xb05458, 0x6a2a34], [0xf0d0a0, 0xb8804c, 0x6e4426], [0xd8b4d0, 0x8c5a8c, 0x4c2e50]][i % 3]; for (let v = -k - 1; v <= k + 1; v++) for (let u = -k - 1; u <= k + 1; u++) { const e = Math.hypot(u, v); if (e > k + 0.4) continue; if (e > k - 0.7) s.dot(Math.round(X) + u, Math.round(Y) + v, u + v < 0 ? C[0] : C[1]); else if (u < 0 && v < 0 && e > k - 2.2 && k > 2) s.dot(Math.round(X) + u, Math.round(Y) + v, 0xfff4e4); else if (dith(X + u + 64 | 0, Y + v + 64 | 0, 0.4)) s.dot(Math.round(X) + u, Math.round(Y) + v, C[2]); } }
      const t = Math.min(1, (f + 0.5) / 8), bt = (i: number): [number, number] => { const a = i * 1.257 + 0.5, d = r * 0.8 * (0.2 + 0.8 * t); return [Math.cos(a) * d, Math.sin(a) * d]; }; if (f < 9) for (const i of deep(s, 5, bt)) { const [x, y] = bt(i); s.model(flaskModel(i), [x, y, bounce(t, 16)], i + f, 0, f > 7 ? 0.5 : 1); if (f < 5) s.put([x * 1.25, y * 1.25, 14 + 24 * t], 0xc09a64, 0, 3, 3); } } },
  /** 鐘楼：頭上の奥に鐘楼の屋根と揺れる鐘が立ち、棲みついた烏の群れが四方へ飛び立つ。 */
  belfry: { n: 9, fps: 13, turn: 1, reach: () => 30, up: 118, ahead: -16,
    air(s, f) { const k = at4(f, [0.5, 1, 1, 1, 1, 0.85, 0.6, 0.35, 0.18]); s.model(bellModel(20, false, at4(f, [0.1, 0.5, 0.7, 0.4, -0.1, -0.5, -0.3, 0]), false), [0, 0, 55], 0, 0, k); s.model(belfryModel(), [0, 0, 50], 0.4, 0, k); } },
  jackdaws: { n: 9, fps: 13, turn: 1, reach: (r) => r + 22, up: 58, seeds: 2,
    ground(s, f, r, q) { const d = r * at4(f, [0.3, 0.52, 0.7, 0.84, 0.94, 1]); for (let i = 0; i < 18; i++) { const a = i * 0.349 + 0.12 * rand(i, q), l = 7 + 9 * rand(i, q, 2); if (rand(i, q, 3) < f * 0.09) continue; s.stroke([{ p: [Math.cos(a) * (d - l), Math.sin(a) * (d - l), 0], w: 0.8 }, { p: [Math.cos(a) * d, Math.sin(a) * d, 0], w: 3.4 - f * 0.2 }], i % 3 ? EARTH[0] : 0xc8a85c); } },
    air(s, f, r, q) { const N = 15, at = (i: number): [number, number] => { const a = i * 0.419 + 0.3 * rand(i, q), d = 14 + r * 0.95 * ((f + 0.6) / 9) ** 0.8 * (0.75 + 0.35 * rand(i, q, 4)); return [Math.cos(a) * d, Math.sin(a) * d]; }; for (const i of deep(s, N, at)) { const [x, y] = at(i), [X, Y] = s.at([x, y, 14 + 16 * rand(i, q, 5) + f * 2.4]), rows = JACK[(f + i) % 2]; if (f > 6 && rand(i, f) < 0.35) continue; for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) icon(s, X + ox, Y + oy, rows, { k: 0x56607a, h: 0x56607a, b: 0x56607a }); icon(s, X, Y, x < 0 ? rows.map((o) => [...o].reverse().join('')) : rows, { k: 0x14151c, h: 0x4c5468, b: 0xe0b050 }); } } },
  /** 城門守り：落とし格子が目の前に落ち、そのまま前へ押し出る。盾の一打（丸い盾の残像）とは、鉄の格子の形で分ける。 */
  portcullis: { n: 9, fps: 17, turn: 16, reach: (r) => r + 34, up: 62, ahead: 16,
    ground(s, f, r) { const d = r * at4(f, [0.36, 0.42, 0.6, 0.78, 0.9, 0.96]); if (f > 1) for (let i = -4; i <= 4; i++) s.stroke([{ p: [r * 0.36, i * 7, 0], w: 1 }, { p: [d, i * 7, 0], w: 3 }], f > 6 && i % 2 ? EARTH[3] : 0x120e0a); },
    air(s, f, r) { const d = r * at4(f, [0.36, 0.42, 0.6, 0.78, 0.9, 0.96]), z = at4(f, [22, 0]), k = at4(f, [1, 1, 1, 1, 1, 0.85, 0.65, 0.4, 0.2]), W = 28, ink = (a: P3, b: P3, w: number, c: readonly number[]): void => s.blade(a, b, () => w, (_t, v, X, Y) => (k < 1 && !dith(X + 64, Y + 64, k) ? 0 : v < -0.2 ? c[0] : v < 0.4 ? c[1] : c[2]), INK), IRON = [0xa6aab4, 0x666b78, 0x383b46];
      for (let i = -4; i <= 4; i++) { const y = i * 7; ink([d, y, z + 4], [d, y, z + 36], 1.7, IRON); s.blade([d, y, z + 5], [d, y, z - 3], (t) => 2.6 * (1 - t) + 0.3, (_t, v) => (k < 0.7 ? 0 : v < 0 ? 0xd8dce4 : IRON[1]), INK); } for (let j = 0; j < 4; j++) ink([d, -W - 2, z + 8 + j * 9], [d, W + 2, z + 8 + j * 9], 1.8, IRON); if (k > 0.8) for (let j = 0; j < 4; j++) for (let i = -4; i <= 4; i++) s.put([d, i * 7, z + 8 + j * 9], (i + j) % 3 ? 0xc8ccd6 : 0x8c5a3c, 0, 2, 2);
      if (f) { rocks(s, 9, r * 0.4, r * 1.2, 12, 0.1 + f * 0.11, 4, STONE, 2.2); for (let i = -3; i <= 3; i++) if (f < 7) s.puff([d + 4, i * 9, 2 + f * 0.6], 6 - f * 0.5, EARTH, 0.95 - f * 0.13, i + 9); } } },
  /** 決闘人：手袋が目の前の地に投げ落とされ、踏み越えを禁じる線が土に引かれる。 */
  gauntlet: { n: 12, fps: 14, turn: 16, reach: () => 60, up: 46, ahead: 32,
    ground(s, f) { const k = Math.min(1, f / 4), l = 26 * k; if (f) { s.stroke([{ p: [44, -l, 0], w: 1 }, { p: [43, 0, 0], w: 3.4 }, { p: [44.6, l, 0], w: 1 }], 0x100c09); s.stroke([{ p: [46, -l, 0], w: 0.8 }, { p: [45.4, 0, 0], w: 1.8 }, { p: [46.4, l, 0], w: 0.8 }], EARTH[0]); } },
    air(s, f) { const z = at4(f, [26, 9, 0, 3, 0, 0]), [X, Y] = s.at([at4(f, [18, 28, 33]), 0, z]), k = at4(f, [1, 1, 1, 1, 1, 1, 1, 1, 1, 0.7, 0.45, 0.2]); icon(s, X, Y - 13, ['...kkk.kkk....', '..kwrkkwrkkkk.', '..kwrkkwrkkwrk', '..kwrkkwrkkwrk', 'kkkwrrrwrrrwrk', 'kwrkwrrrrrrrrk', '.kwrrrrrrrrrdk', '..kwrrrrrrrdk.', '...kdrrrrrdk..', '...kggggggk...', '..kwrrrrrrdk..', '..kwrrrrrrddk.', '..kkkkkkkkkkk.'], { k: INK, w: 0xe0705c, r: 0xa8342c, d: 0x641c1c, g: 0xe0b050 }, k); if (f === 2 || f === 3) for (const o of [-8, 8]) s.puff([33, o, 1], 4, EARTH, 0.9, f + o); } },
  /** 決闘人の一打：まっすぐな細剣が一筋に通り、手袋と同じ赤い飾り布が巻いて残る。 */
  riposteLine: { n: 8, fps: 17, turn: 32, reach: (r) => r + 34, up: 42, ahead: 20, light: [[230, 235, 255], 0.16],
    air(s, f, r) { const to = (r + 28) * at4(f, [0.7, 1]), k = at4(f, [1, 1, 1, 0.8, 0.55, 0.3, 0.15, 0.05]), from = at4(f, [4, 6, 12, 24, 36, 48, 58, 64]); if (from < to - 6) s.blade([from, 0, 15], [to, 0, 15], (t) => 1.9 * (1 - t) + 0.5, (_t, v, X, Y) => (k < 1 && !dith(X + 64, Y + 64, k) ? 0 : v < 0 ? 0xffffff + G : STEEL[1]), EDGE);
      if (f < 3) for (const sg of [-1, 1]) s.stroke([{ p: [to - 6, 0, 15], w: 2.4 }, { p: [to - 2, sg * 11, 15 + sg * 5], w: 0.6 }], 0xffffff + G);
      const n = 22; s.stroke(Array.from({ length: n }, (_, i) => { const t = i / (n - 1), a = t * 15 + f * 0.8; return { p: [8 + t * (to - 18), Math.cos(a) * (4 + 3 * t + f * 0.7), 15 + Math.sin(a) * (4 + 3 * t + f * 0.7)] as P3, w: 3.4 * (1 - f * 0.08) * hump(0.12 + t * 0.8, 0.5) }; }), (t, e) => (rand(Math.floor(t * 18), 3) < (f - 2) * 0.18 ? 0 : e > 0.6 ? 0x641c1c : Math.sin(t * 15 + f * 0.8) > 0 ? 0xd05040 : 0x8c2a24)); if (f) spray(s, 9, [to - 8, 0, 15], 0, 0.5, 24, 9, f / 8, BLOOD, 4, 2); } },
  /** 賞金稼ぎ：触れ書きが獲物の頭上に打ち付けられる。 */
  posted: { n: 6, fps: 15, turn: 1, reach: () => 22, up: 52, air(s, f) { icon(s, 0, at4(f, [-46, -30, -14, -17, -16, -16]), BILL, BILL_INK); if (f > 1 && f < 5) for (const a of [-0.5, -1.2, -1.9, -2.6]) s.line([Math.cos(a) * (5 + f * 2), 0, 14 - Math.sin(a) * (5 + f * 2)], [Math.cos(a) * (8 + f * 2.4), 0, 14 - Math.sin(a) * (8 + f * 2.4)], 0xe8dcb8, 1.6); } },
  /** 賞金の支払い：財布の口が開き、金貨がこぼれて跳ねる。 */
  payout: { n: 12, fps: 14, turn: 1, reach: () => 40, up: 74,
    air(s, f) { const k = at4(f, [1, 1, 1, 1, 1, 1, 1, 1, 0.8, 0.5, 0.25]), [X, Y] = s.at([0, 0, 0]); for (let i = 0; i < 15; i++) { const a = i * 0.85, t = (f + 1) / 11 - (i % 4) * 0.06; if (t < 0.02 || t > 1 || f > 8 && rand(i, f) < 0.4) continue; const d = 10 + 26 * t * (0.6 + 0.6 * rand(i, 2)); coin(s, [Math.cos(a) * d, Math.sin(a) * d, 2 + (1 - t) * 48 * Math.min(1, t * 5) + 14 * hump(t)], f + i); } icon(s, X, Y - 66 + (f > 1 ? 0 : 5 - f * 2), ['...kk..kk...', '...kgkkgk...', '....kbbk....', '...krrrrk...', '..kwbbbbdk..', '.kwbbbbbbdk.', '.kwbbbbbbdk.', '.kwbbbbbddk.', '..kbbbbddk..', '...kkkkkk...'], { k: INK, g: 0xe0b050, r: 0xb03a2c, w: 0xb08858, b: 0x7c5a36, d: 0x4e3620 }, k); } },
  /** 数え役：六つの刻みが入った割り符。刻みが端から順に灯る。 */
  notches: { n: 13, fps: 13, turn: 1, reach: () => 30, up: 78,
    air(s, f) { const k = at4(f, [0.6, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.8, 0.5, 0.25]), W = 21, [X, Y] = s.at([0, 0, 60 + Math.min(4, f)]), x0 = Math.round(X), y0 = Math.round(Y); for (let x = -W; x <= W; x++) for (let y = -5; y <= 5; y++) { const e = Math.abs(x) === W || Math.abs(y) === 5, n = Math.floor((x + W - 4) / 6), u = (x + W - 4) % 6, cut = n >= 0 && n < 6 && u < 3 && y < 2 - Math.abs(u - 1) && y > -5; if (Math.abs(x) === W && Math.abs(y) === 5 || !dith(x + 64, y + 64, k)) continue; const on = f > n + 1; s.dot(x0 + x, y0 + y, e && !cut ? INK : cut ? (on ? (y < -1 ? HOLY[0] : HOLY[2]) : INK) : y < -2 ? 0xc09a62 : y > 2 ? 0x5c4024 : noise(x * 0.2 + 9, y * 0.9 + 9, 2) > 0.55 ? 0x9a7448 : 0x84603a, cut && on ? 1 : 0); } twine(s, [[W + 0.5, 0, 60], [W + 5, 0, 55], [W + 3, 0, 48]], 1); if (f > 7 && f < 11) for (let i = 0; i < 7; i++) s.put([-18 + i * 6, 0, 70 + (f - 7) * 2 + rand(i, 2) * 4], HOLY[1], 1, 1, 2); } },
  /** 夜回り：鉤の付いた竿に吊った角灯を、肩越しに掲げる。 */
  lantern: { n: 14, fps: 12, turn: 1, reach: () => 34, up: 84, light: [[255, 210, 130], 0.3],
    air(s, f) { const z = at4(f, [0.5, 0.85, 1]) * 62, k = at4(f, [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.8, 0.6, 0.35, 0.15]), sw = Math.sin(f * 0.9) * 2.4 * (1 - f / 16); s.blade([13, 3, 0], [17, 3, z], () => 1.4, (_t, v, X, Y) => (!dith(X + 64, Y + 64, k) ? 0 : v < 0 ? WOOD[0] : WOOD[2]), INK); s.stroke([{ p: [17, 3, z], w: 2.6 }, { p: [21, 3, z + 5], w: 2.4 }, { p: [26, 3, z + 2], w: 2.2 }, { p: [26, 3, z - 2], w: 2 }], (_t, e) => (e > 0.7 ? INK : 0x7a7c84)); s.model(watchLampModel(), [26 + sw, 3, z - 20], 0.5, 0, k); } },
  /** 殿：足元の四方に、鉄の角灯が据わる。 */
  lamps: { n: 7, fps: 11, turn: 1, reach: (r) => r + 12, up: 34, light: [[255, 210, 130], 0.12],
    ground(s, f, r) { for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.94, X = Math.cos(a) * r, Y = Math.sin(a) * r; s.plane(0, 0, 0, r + 11, (x, y, U, V) => { const d = Math.hypot(x - X, y - Y) / 11; return d < 1 && dith(U, V, (1 - d) * (0.6 - f * 0.05)) ? 0xb08a4c : 0; }); } },
    air(s, f, r) { const at = (i: number): [number, number] => [Math.cos(i * 1.2566 + 0.94) * r, Math.sin(i * 1.2566 + 0.94) * r]; for (const i of deep(s, 5, at)) { const [x, y] = at(i); s.model(watchLampModel(true), [x, y, 0], 0.4 + i, 0, at4(f, [1, 1, 1, 1, 1, 0.8, 0.45])); } } },
  /** 硝子職人：色硝子の欠片が寄り集まって、体のまわりに浮く。 */
  panes: { n: 8, fps: 15, turn: 1, reach: () => 48, up: 60, front: 9, light: [[200, 220, 255], 0.12], air(s, f) { glass(s, 1, at4(f, [0.2, 0.5, 0.78, 0.94, 1]), f); if (f < 4) for (let i = 0; i < 8; i++) shard(s, [Math.cos(i * 0.8) * (40 - f * 8), Math.sin(i * 0.8) * (40 - f * 8), 10 + 5 * (i % 3)], i, 4, 2); } },
  panesBack: { n: 8, fps: 15, turn: 1, reach: () => 48, up: 60, front: -9, air(s, f) { glass(s, -1, at4(f, [0.2, 0.5, 0.78, 0.94, 1]), f); } },
};
