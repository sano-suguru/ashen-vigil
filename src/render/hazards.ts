// 残る物・飛ぶ物の絵：矢・槍・骨・血の玉、地に広がる火・油・沼・煙、据えた鐘、仕掛け、巡る灯。
// 色の付いた玉や輪で済ませず、それぞれの物の形で描く。
import { GLOW, Sheet, cel, dith, noise, rand, sizeOf, turnOf, type Cel, type P3 } from './cels';
import { BLOOD, BONE, EARTH, FIRE, HERB, HOLY, ROT, STEEL, STONE, WAXFIRE, WOOD, bone, cage, chip, knot, spearHead, twine } from './strikes';
import { bellFrame, bellModel, jawModel, kegModel, lanternModel, potModel } from '../art/stack/fxprops';
import { moth } from './rite-art';
import { raven } from './relic-art';
import { SQ } from './stack';
import type { Patch } from '../game/types';

const G = GLOW, INK = 0x100d0b;
const shaft = (s: Sheet, a: number, b: number, w: number, col: readonly number[]): void => { s.line([a, 0, 0], [b, 0, 0], INK, w + 2); s.line([a, 0, 0.4], [b, 0, 0.4], col[0], w); if (w > 1.4) s.line([a, 0, -0.6], [b, 0, -0.6], col[1], w * 0.5); };
const head = (s: Sheet, x: number, len: number, w: number, col: readonly number[]): void => { s.stroke([{ p: [x, 0, 0], w: w + 2 }, { p: [x + len, 0, 0], w: 1.6 }], INK); s.stroke([{ p: [x, 0, 0], w }, { p: [x + len, 0, 0], w: 0.8 }], (t, e) => (e > 0.5 ? col[2] : t > 0.4 ? col[0] : col[1])); };
// 斜め上から見ると、羽や束の横幅が向きによって潰れる。軸と直角に読める幅を残す。
function breadth(s: Sheet): number {
  const [x,y] = s.at([1,0,0]);
  return Math.hypot(x,y) / SQ;
}
function fletch(s: Sheet, x: number, len: number, w: number, a: number, b: number): void {
  const width = w * breadth(s);
  for (const d of [-width, width]) s.stroke([{ p: [x,0,0], w: 1.2 }, { p: [x-len,d,0], w: 2.4 }, { p: [x-len-2,d,0], w: 1 }], d < 0 ? a : b);
}
/** 速さの筋。玉の尾の代わりに、切れた細い線を引く。 */
const wake = (s: Sheet, x: number, len: number, f: number, cols: readonly number[], wide = 3): void => { for (let i = 0; i < 4; i++) { const y = (i - 1.5) * wide * 0.7, a = x - len * (0.15 + 0.5 * rand(i, f)), b = a - len * (0.25 + 0.3 * rand(i, f, 2)); s.line([a, y, 0], [b, y, 0], cols[i % cols.length], 1, 0.6); } };

type Fly = { reach: number; up: number; n: number; fps: number; draw(s: Sheet, f: number): void };
const AIRS = [0xdcd6c4, 0x9c9684, 0x6c675a];
/** 回りながら飛ぶ物の軸。地面に近い面で回す：縦の面で回すと、立った瞬間のコマが、宙に浮いた柱に見えた。k は 0〜1 で一回り。 */
const spin = (k: number) => { const a = k * 6.283, c = Math.cos(a), d = Math.sin(a); return (u: number): P3 => [c * u, d * u * 0.9, d * u * 0.22]; };
const FLY: Record<string, Fly> = {
  obol: { reach: 12, up: 15, n: 8, fps: 21, draw(s,f) {
    const a = Math.cos(f*0.785)*0.78;
    // 舟の刻印のある銅貨。輪郭を二重に残して転がす。
    const p = (n:number,r:number):P3 => [r*Math.cos(n)*a,r*Math.sin(n),r*Math.cos(n)*0.82];
    for (let i=0;i<16;i++) {
      const t = i*Math.PI/8, u=t+0.393;
      s.line([0,0,0],p(t,6.7),0x643018,3);
      s.line(p(t,6.9),p(u,6.9),INK,4);
      s.line(p(t,6.4),p(u,6.4),i<8 ? 0xcb8150 : 0xe8ba7d,2);
    }
    s.line(p(1.57,4),p(-1.57,4),0xebbb77,2);
    s.line([0,0,0],p(0,4),0xffdf9c,1.6);
    s.put(p(f*0.78,6.9),0xffecd1,0.4,2);
  } },
  ribwing: { reach: 21,up: 21,n: 6,fps: 22,draw(s,f) {
    const z = Math.cos(f*1.047)*8;
    for (const sign of [-1,1]) {
      const tip:P3 = [1,11*sign,z];
      s.line([-2,0,0],tip,INK,5,3);
      s.line([-2,0,0],tip,BONE[1],3,2);
      for (let i=0;i<4;i++) {
        const end:P3 = [-5-i*2,(16-i*2)*sign,z-i+1];
        s.line(tip,end,INK,4,2);
        s.line(tip,end,BONE[0],2,1);
      }
    }
    s.line([-11,0,-2],[8,0,3],INK,5,9);
    s.line([-10,0,-1],[8,0,4],BONE[1],2,6);
    s.line([7,0,3],[16,0,2],BONE[0],4,1);
    s.put([8,-2,5],0x7a2315,0.15,3);
  } },
  jaw: { reach: 20, up: 27, n: 8, fps: 24, draw(s, f) { s.model(jawModel(0.28), [0, 0, 0], f * 0.785); } },
  bees: { reach: 19, up: 16, n: 8, fps: 33, draw(s, f) {
    // 群れの先頭に大きな一匹。後ろはそれぞれ違う高さに浮き沈みする。
    for (let i = 4; i >= 0; i--) {
      const t = f * 0.785 + 2.37 * i, x = 4 - i * 4 + Math.sin(t) * 1.4;
      const y = Math.cos(t) * (i ? 5.4 : 1.8), z = Math.sin(t + i) * 2.2;
      const w = i ? 1.8 : 3.2;
      s.line([x + w, y, z], [x - w, y, z], INK, w + 1.2);
      s.put([x - w / 2, y, z], 0xffb032, 0, w * 0.7, w);
      s.line([x, y, z + 1], [x + 1, y + w * Math.cos(t), z + 2 + (f + i) % 2 * w], 0xdfdbc2, 1, 2);
    }
  } },
  moth: { reach: 17, up: 14, n: 8, fps: 35, draw: moth },
  raven: { reach: 23, up: 20, n: 8, fps: 22, draw: raven },
  arrow: { reach: 30, up: 9, n: 2, fps: 20, draw(s, f) {
    wake(s, -9, 17, f, AIRS, 2);
    shaft(s, -11, 3, 1, WOOD);
    fletch(s, -7, 4, 2.1, 0xe8e2d0, 0xb8b09a);
    head(s, 2, 5, 2.8, STEEL);
  } },
  greatarrow: { reach: 46, up: 14, n: 2, fps: 24, draw(s, f) {
    wake(s, -16, 30, f, [0xf6eed6, 0xc8bc98, 0x8a8064], 5);
    shaft(s, -20, 8, 1.8, WOOD);
    fletch(s, -13, 7, 3.4, 0xa03a30, 0x702620);
    head(s, 7, 10, 5, STEEL);
    const d = breadth(s);
    for (const v of [-d, d]) s.stroke([{ p: [18,0,0], w: 1 }, { p: [8,3.6*v,0], w: 1.3 }, { p: [-3,5.4*v,0], w: 0.6 }], 0xf6eed6);
  } },
  foearrow: { reach: 28, up: 8, n: 2, fps: 20, draw(s, f) {
    wake(s, -8, 16, f, [0xc07a5c, 0x7c3a30], 2);
    shaft(s, -11, 3, 1.2, [0xb8a47c, 0x7a6a4c]);
    fletch(s, -7, 4, 2.4, 0x7c3a30, 0x48201e);
    head(s, 2, 6, 3, [0xf0cdb0, 0xc07a5c, 0x7c3a30]);
  } },
  boundSpears: { reach: 52, up: 17, n: 3, fps: 22, draw(s, f) {
    wake(s, -20, 28, f, AIRS, 6);
    const d = breadth(s);
    for (const side of [-1, 1, 0]) {
      const gap = d * side, back: P3 = [-28, 3.7*gap, 0], neck: P3 = [6, 6.2*gap, 0];
      s.line(back, neck, INK, 3.75); s.line(back, neck, WOOD[1], 1.8);
      spearHead(s, neck, [side ? 17 : 21, 8.1*gap, 0], side ? 2.65 : 3.45);
    }
    for (const x of [-14, -1]) {
      const gap = (x < -10 ? 5.45 : 6.45)*d;
      s.line([x,-gap,0], [x,gap,0], 0x452620, 4.6);
      s.line([x+1,-gap,0], [x-1,gap,0], 0xba6145, 2);
    }
  } },
  pinion: { reach: 25, up: 19, n: 4, fps: 19, draw(s, f) {
    const z = 6 * Math.sin(f * 1.57);
    for (let i = 0; i < 6; i++) {
      const x = i * 3;
      s.line([-20 + x, 7 - i, z], [-12 + x, -1, 1], i % 2 ? 0xb8cbb9 : 0xe1e3d8, 1.9, 2.7);
    }
    s.line([-20, 0, z], [8, 0, 0], INK, 3, 1);
    s.line([-19, 0, z], [8, 0, 0], STEEL[0], 1);
    spearHead(s, [0, 0, 0], [14, 0, -2], 4.6);
  } },
  shadowSpear: { reach: 51, up: 16, n: 6, fps: 21, draw(s,f) {
    // 影は鏃を当たり位置の先に、尾は黒ずんだ糸とする。
    for (const j of [-1,1]) {
      s.stroke(Array.from({ length: 12 }, (_, i) => {
        const t = i/11;
        return { p: [-18-27*t,j*(1+5*t),1+Math.sin(t*8-f*1.04)*t*4] as P3,w:2.9-2.1*t };
      }), j > 0 ? 0x1f262d : 0x435469);
    }
    shaft(s,-26,-7,2.6,[0xc7dee6,0x97b1bd,0x394e60,0x171d27]);
    spearHead(s,[-11,0,0],[7,0,0],4.5,1,[0xe2f0ef,0x87b9b5,0x416675,0x23333e]);
    s.line([-11,0,0],[-7,0,0],0xd2ddcf,3.4);
  } },
  spear: { reach: 48, up: 14, n: 4, fps: 16, draw(s, f) { // 石突きに結んだ赤い布が、飛ぶ間はためく。矢羽根の付いた矢と分ける
    shaft(s, -24, 8, 1.8, WOOD); s.stroke(Array.from({ length: 10 }, (_, i) => { const t = i / 9; return { p: [-20 - t * 20, Math.sin(t * 7 - f * 1.57) * 4 * t, 0] as P3, w: 5 * (1 - t * 0.6) }; }), (t, e) => (e > 0.72 ? 0x2c0c0c : Math.sin(t * 9 - f * 1.57) > 0 ? 0xb03a2c : 0x7a221e)); s.line([-20, 0, 0], [-17, 0, 0], 0x3a1210, 4); spearHead(s, [6, 0, 0], [26, 0, 0], 3.6); } },
  bone: { reach: 26, up: 18, n: 8, fps: 26, draw(s, f) { const at = spin(f / 16); bone(s, [0, 0, 0], at(1), 14, 3.4, 1.8); wake(s, -8, 12, f, [ROT[1], ROT[2], ROT[3]], 3); } },
  quill: { reach: 20, up: 7, n: 2, fps: 20, draw(s, f) {
    if (f) s.line([-13, 0, 0], [-7, 0, 0], 0x732f20, 1.4);
    s.blade([-6, 0, 0], [9, 0, 0], t => 1.5 * (1-t) + 0.24,
      (t, v) => t < 0.24 ? BLOOD[1] : v < -0.1 ? BONE[0] : BONE[1], 0x18130c);
  } }, // 串刺し人の棘
  blood: { reach: 46, up: 18, n: 4, fps: 14, draw(s, f) { // 固まった黒い血の槍。棘が立ち、芯に腐りの緑が走る
    s.stroke([{ p: [-34, 0, 0], w: 0.8 }, { p: [-20, Math.sin(f * 1.57) * 2.4, 0], w: 3 }, { p: [-8, 0, 0], w: 4 }], (t, e) => (rand(Math.floor(t * 14), f) < 0.35 * (1 - t) ? 0 : e > 0.6 ? BLOOD[3] : BLOOD[2]));
    for (const [x, sg] of [[-10, 1], [-3, -1], [4, 1], [10, -1]] as const) s.blade([x, 0, 0], [x - 7, sg * 7, sg * 3], (t) => 1.8 * (1 - t) + 0.3, (_t, v) => (v < 0 ? BLOOD[0] : BLOOD[3]), 0x0c0806);
    s.blade([-14, 0, 0], [26, 0, 0], (t) => (t < 0.6 ? 1.6 + t * 3.4 : ((1 - t) / 0.4) * 3.6), (t, v) => (Math.abs(v - 0.1) < 0.2 && rand(Math.floor(t * 13), 3) < 0.75 ? ROT[1] : v < -0.35 ? 0xe06a58 : v < 0.2 ? BLOOD[0] : v < 0.6 ? BLOOD[2] : BLOOD[3]), 0x0c0806); for (let i = 0; i < 4; i++) s.put([-16 - i * 6, (rand(i, f) - 0.5) * 9, -rand(i, f, 2) * 6], BLOOD[(i % 2) + 1], 0, 2, 2); } },
  bile: { reach: 24, up: 14, n: 3, fps: 12, draw(s, f) { s.puff([0, 0, 0], 6.5, [ROT[0], ROT[1], ROT[2], ROT[4]], 1, f); for (let i = 0; i < 4; i++) s.puff([-7 - i * 3.4, (rand(i, f) - 0.5) * 5, -i * 0.6], 3 - i * 0.5, [ROT[1], ROT[2], ROT[4]], 1, i); s.rim(ROT[5]); } },
  wisp: { reach: 26, up: 22, n: 4, fps: 10, draw(s, f) { const c = [0xf2f8ff, 0xb4cdf0, 0x6e90c4, 0x3c5484]; s.puff([0, 0, 0], 5, [c[0], c[1], c[1], c[2]], 1, f, 1); for (let i = 0; i < 5; i++) s.puff([-5 - i * 3.6, Math.sin(i + f) * 2.4, 1 + i * 0.7], 3.6 - i * 0.6, [c[1], c[2], c[3]], 1, i + f, 0.7); s.put([2, -1.6, 0.6], 0x141c30, 0, 1, 2); s.put([2, 1.6, 0.6], 0x141c30, 0, 1, 2); } },
  foemote: { reach: 24, up: 20, n: 4, fps: 12, draw(s, f) { const c = [0xffe0b0, 0xe8764c, 0xa03228, 0x4a1418]; s.puff([0, 0, 0], 5.4, [c[0], c[1], c[2], c[3]], 1, f, 0.9); for (let i = 0; i < 4; i++) { const a = i * 1.57 + f * 0.4; s.stroke([{ p: [Math.cos(a) * 4, 0, Math.sin(a) * 4], w: 3 }, { p: [Math.cos(a) * 9 - 3, 0, Math.sin(a) * 9], w: 0.8 }], c[2]); } wake(s, -6, 12, f, [c[1], c[3]], 3); } },
  wick: { reach: 17, up: 14, n: 5, fps: 17, draw(s, f) {
    // 芯だけが折れて飛ぶ。元の蝋燭との大きさの差で、さらに枝分かれするかを見せる。
    const z = 1.2 * Math.cos(f * Math.PI * 0.4);
    s.line([-4, 0, z], [3, 0, 0], 0x463221, 3);
    s.line([-3, 0, z], [3, 0, 0], 0xf5d094, 1);
    s.tongue([1, 0, -1], 7 + Math.round(z), 5, WAXFIRE, 0.35 + 0.09 * z, -0.76 * s.c);
    s.put([-6 - f, Math.sin(f), 1 + f], HOLY[2], 1, 1, 2);
  } },
  shard: { reach: 16, up: 12, n: 4, fps: 18, draw(s, f) {
    // 割れた矢柄のささくれ。手甲の投げナイフと区別する。
    const k = Math.cos(f * Math.PI / 2);
    s.line([-5, 0, k], [3, 0, 0], INK, 3.5);
    s.line([-5, 0, k], [3, 0, 0], WOOD[0], 1.4);
    s.line([-8, k * 2, 2], [-3, 0, k], WOOD[1], 1.3);
    s.blade([0, 0, 0], [7, 0, 0], t => 2.7 * (1 - t), (_, e) => STEEL[e < 0 ? 0 : 2], INK);
    s.put([-10, -k * 3, 1], WOOD[0], 0, 2, 1);
  } },
  mote: { reach: 26, up: 26, n: 6, fps: 12, draw(s, f) { // 芯のある蝋燭が、火を後ろへなびかせて飛ぶ。火の雫だけにすると、ほかの祈りと見分けられない
    const w = Math.sin(f * 1.05) * 0.8; for (const ink of [true, false]) { const o = ink ? 1 : 0; for (let j = -8 - o; j <= 5 + o; j++) for (let i = -2 - o; i <= 2 + o; i++) s.dot(i, j + 1, ink ? 0x3a2a18 : j < -6 && Math.abs(i) < 2 ? 0xfff0c0 : i < -1 ? 0xfff8e4 : i < 1 ? 0xecdcb4 : 0xb89c6c, !ink && j < -5 ? 1 : 0); }
    s.dot(-2, -2, 0xfff8e4); s.dot(-3, -3, 0xecdcb4); s.dot(-3, -2, 0xecdcb4); s.dot(-3, -1, 0xb89c6c); s.dot(3, -4, 0xecdcb4); s.dot(3, -3, 0xb89c6c); s.dot(0, -9, 0x2a1a10); s.dot(0, -10, 0x2a1a10);
    s.tongue([0, 0, 9], 13 + (f % 3) * 2, 7, WAXFIRE, 0.2 + w * 0.1, -0.5 * s.c); for (let i = 0; i < 3; i++) s.put([-9 - i * 6, (rand(i, f) - 0.5) * 6, 4 + rand(i, f, 2) * 6], i ? HOLY[3] : HOLY[1], i ? 0 : 1, 1, 2); } },
  ember: { reach: 26, up: 20, n: 4, fps: 14, draw(s, f) { s.puff([0, 0, 0], 4.6, [FIRE[0], FIRE[1], FIRE[2], FIRE[3]], 1, f, 1); for (let i = 0; i < 4; i++) s.tongue([-4 - i * 3.6, Math.sin(i + f) * 2, -2], 8 - i, 5 - i * 0.8, FIRE, rand(i, f), -0.3); } },
  rotmote: { reach: 24, up: 16, n: 3, fps: 12, draw(s, f) { s.puff([0, 0, 0], 5, [ROT[1], ROT[3], ROT[4], ROT[5]], 1, f); s.put([1, 0, 1], ROT[0], 1, 2, 2); for (let i = 0; i < 3; i++) s.stroke([{ p: [-3, 0, 0], w: 3 }, { p: [-10, (i - 1) * 4, Math.sin(f + i) * 3], w: 2 }, { p: [-18, (i - 1) * 6 * Math.cos(f), 0], w: 0.8 }], ROT[4]); } },
  sword: { reach: 24, up: 20, n: 8, fps: 26, draw(s, f) { const at = spin(f / 8); s.stroke([{ p: at(-9), w: 3 }, { p: at(-4), w: 3 }], WOOD[2]); s.stroke([{ p: at(-4), w: 5.4 }, { p: at(15), w: 2 }], INK); s.stroke([{ p: at(-4), w: 3.4 }, { p: at(15), w: 0.8 }], (_t, e) => STEEL[e > 0.5 ? 2 : 0]); s.put(at(-4), 0x8a7a54, 0, 5, 3); } },
  gale: { reach: 34, up: 14, n: 3, fps: 18, draw(s, f) { // 刃の形の風：弓なりの鋼と、吹かれる草の切れ端
    for (const [d, w, c] of [[0, 5, 0], [-5, 3.4, 1], [-10, 2.2, 2]] as const) s.stroke(Array.from({ length: 13 }, (_, i) => { const t = i / 6 - 1; return { p: [d + 9 * (1 - t * t) - 4, t * (19 - c * 2), 0] as P3, w: w * (1 - t * t) + 0.5 }; }), (t, e) => (c && rand(Math.floor(t * 16), f, c) < 0.35 ? 0 : e > 0.62 ? STEEL[2] : STEEL[c] + (c ? 0 : G)));
    for (let i = 0; i < 6; i++) { const y = (rand(i, 3) - 0.5) * 34, x = -12 - rand(i, f) * 16; s.line([x, y, 0], [x - 5, y, (rand(i, f, 2) - 0.5) * 5], i % 2 ? 0x7c8a54 : AIRS[0], 1); } } },
  knife: { reach: 20, up: 12, n: 8, fps: 34, draw(s, f) { const at = spin(f / 8); s.line(at(-8), at(-3), INK, 4); s.line(at(-8), at(-3), 0x7a3a2a, 2); s.stroke([{ p: at(-3), w: 4.6 }, { p: at(9), w: 1.6 }], INK); s.stroke([{ p: at(-3), w: 2.8 }, { p: at(9), w: 0.8 }], (_t, e) => STEEL[e > 0.5 ? 2 : 0]); wake(s, -6, 14, f, AIRS, 2); } },
  stick: { reach: 22, up: 18, n: 8, fps: 22, draw(s, f) { const at = spin(f / 8); s.line(at(-11), at(11), INK, 4.4); s.line(at(-11), at(11), WOOD[1], 2.6); s.put(at(11), WOOD[0], 0, 3, 3); } },
  pot: { reach: 14, up: 20, n: 4, fps: 12, draw(s, f) { s.model(potModel(false), [0, 0, -5], f * 1.57); } },
  // 土の瓶は一度割れて火の入った下半分が跳ねる。
  clay: { reach: 16, up: 26, n: 8, fps: 26, draw(s, f) {
    const at = spin(f / 8);
    s.line(at(-6), at(6), INK, 7, 3);
    s.line(at(-6), at(6), 0x9b5737, 5, 1.5);
    s.line(at(-2), at(5), 0xd9945b, 2, 1);
    s.tongue([0, 0, 1], 8 + f % 4, 4, FIRE, f, -4);
    s.put([-6 - f, 0, 2], FIRE[1], 0.7, 2);
  } },
  nightlight: { reach: 18, up: 32, n: 6, fps: 13, draw(s, f) {
    s.line([-7, 0, 0], [7, 0, 0], INK, 5);
    s.line([-6, 0, 0], [6, 0, 0], HOLY[3], 3);
    s.line([0, 0, -3], [0, 0, 0], HOLY[2], 4);
    s.put([0, 0, 4], INK, 0, 6, 9);
    s.put([0, 0, 5], 0xdec793, 0.12, 4, 7);
    s.put([1, 0, 4], HOLY[0], 0.4, 1, 5);
    s.tongue([0, 0, 9], 9 + f % 3, 5, WAXFIRE, f, -1 - f % 3);
  } },
  backfire: { reach: 25, up: 29, n: 5, fps: 18, draw(s, f) {
    for (let i = -1; i <= 1; i++) {
      const x = i ? -6 : 4, h = 16 - f * 2 - Math.abs(i) * 3;
      s.tongue([x, 10 * i, 0], h, 6, FIRE, i + f + 5, 5 + f);
      s.line([x - 14, i * 8, 0], [x, i * 10, 1], FIRE[4], 3.1, 1.2);
      s.put([x + h - 1, i * 9, h + 2], FIRE[1], 0.7);
    }
  } },
  firepot: { reach: 16, up: 30, n: 4, fps: 12, draw(s, f) { s.model(potModel(true), [0, 0, -5], f * 1.57); s.tongue([0, 0, 8], 9 + f % 2 * 3, 6, FIRE, rand(f, 3), -0.35); } },
  keg: { reach: 14, up: 26, n: 4, fps: 8, draw(s, f) { s.model(kegModel(), [0, 0, -6], f * 1.57); } },
  stone: { reach: 11, up: 14, n: 8, fps: 31,
    draw(s, f) {
      const angle = f * Math.PI / 4;
      const point = (x: number, z: number): P3 =>
        [x*Math.cos(angle)-z*Math.sin(angle),0,z*Math.cos(angle)+x*Math.sin(angle)];
      s.line(point(-4,0), point(3,1), STONE[3], 5, 7);
      s.line(point(-3,2), point(4,0), STONE[1], 5, 6);
      s.line(point(-2,1), point(0,-3), STONE[2], 4, 2);
      s.line(point(-4,2), point(1,3), STONE[0], 2.7, 1);
      s.rim(INK);
    }
  },
  rock: { reach: 16, up: 16, n: 4, fps: 10, draw(s, f) { s.puff([0, 0, 0], 8, STONE, 1, 3 + f); s.rim(INK); s.line([-3, 0, 3], [2, 0, -2], STONE[3], 1); } },
  star: { reach: 22, up: 44, n: 3, fps: 14, draw(s, f) { for (let i = 0; i < 6; i++) s.puff([-i * 1.2, 0, i * 6], 5.4 - i * 0.8, [0xf4f9ff, 0xb8d2f6, 0x7f9cd0, 0x4a5f8c], 1 - i * 0.1, i + f, 0.9); for (let k = -8; k <= 8; k++) { s.put([k, 0, 0], 0xf4f9ff, 1); s.put([0, 0, k], 0xf4f9ff, 1); } } },
};
const BY_TYPE: Record<string, string> = { fire: 'ember', holy: 'mote', taint: 'rotmote' };
// 武器の火口は穂先の根元。夜でも矢羽根・槍の布・鉄の先端はそれぞれ読み取れる幅を残す。
const NECK: Record<string,number> = { arrow: 1, greatarrow: 6, spear: 6, boundSpears: 4 };
function binding(s: Sheet, x: number, type: string, f: number): void {
  const w = breadth(s), k = x > 1 ? 1.18 : 1;
  if (type === 'fire') {
    const d = x - (f % 2 ? 9 : 13)*k;
    s.stroke([{p:[x+1,0,0],w:3.6*k},{p:[x-3,0,0.6],w:5.4*k},
      {p:[d+3,0,2],w:2.5*k},{p:[d-2,0,3],w:0.8}], t => t < 0.42 ? FIRE[4] : FIRE[3]);
    s.stroke([{p:[x,0,0.5],w:3.2*k},{p:[x-5,0,1.8],w:2.3},{p:[d,0,3],w:0.7}],
      t => (t < 0.35 ? FIRE[0] : t < 0.63 ? FIRE[1] : FIRE[2]) + G);
    s.put([d-3, -1.8*w, f%2 ? 3 : 2], FIRE[2], 0.9, 2, 1);
  } else if (type === 'holy') {
    const a: P3 = [x-1,-w*4*k,0], b: P3 = [x-1,w*4*k,0];
    s.line(a, b, 0x5c3820, 3);
    s.line(a, b, HOLY[2], 1.5, 0.65);
    s.line([x-6*k,0,0], [x+1,0,0], HOLY[1], 2, 0.85);
    s.put([x-1,0,0], HOLY[0], 1, 2);
  } else {
    for (const sign of [-1,1]) {
      s.stroke([{p:[x-6,0,0],w:1.8}, {p:[x-2,3*k*w*sign,0],w:3.4}, {p:[x+1,0,0],w:1}],
        t => t<0.3 ? ROT[3] : t<0.65 ? ROT[1] : ROT[2]);
    }
    s.put([x-3,0,0], ROT[4], 0, 4, 3);
    s.put([x-7-(f%2)*4,w,-3-(f%2)], ROT[1], 0.2, 2, 2);
  }
}
/** 飛ぶ物。look が無い時は力の種類で決める。 */
export function flyCel(look: string, type: string, dir: number, t: number): Cel | null {
  if (look === 'lamp') return lanternCel(type, Math.floor(t * 12)); // 投げつけた巡る灯は、巡っていた時と同じ姿で飛ぶ
  const id = look === 'mote' ? BY_TYPE[type] ?? 'mote' : FLY[look] ? look : BY_TYPE[type] ?? 'mote', d = FLY[id], f = Math.floor(t * d.fps) % d.n, a = turnOf(dir, 32);
  const wrap = NECK[id] && BY_TYPE[type] ? type : '';
  return cel(`fly|${id}|${f}|${a}|${wrap}`, () => {
    const s = new Sheet((a / 32) * 6.283185, d.reach, d.up, d.up * 0.5);
    d.draw(s, f);
    if (wrap) binding(s, NECK[id], wrap, f);
    return s;
  });
}
/** 地に刺さった槍。 */
export const stuckCel = (dir: number, shadow = false): Cel | null => {
  const a = turnOf(dir, 16);
  return cel(`stuck|${a}|${+shadow}`, () => {
    const s = new Sheet((a/16)*6.283185, 23, 37);
    s.stroke([{ p: [0, 0, 0], w: 6 }, { p: [1, 0, 1], w: 4 }], EARTH[3]);
    s.line([0,0,0], [-13,0,24], INK, 3.4);
    s.line([0,0,0], [-13,0,24], shadow ? 0x86a7aa : WOOD[0], 1.6);
    s.line([-1,0,2], [-3,0,6], STEEL[0], 3);
    s.line([-3.4,0,7], [-4.6,0,9], shadow ? 0x21323d : 0x8a3028, 3);
    if (shadow) {
      for (const side of [-1,1]) {
        const p: P3 = [-12,0,22], q: P3 = [-14,side*3,27], tip: P3 = [-17,side*6,32];
        s.line(p,q,0x151923,4.3,3); s.line(q,tip,0x273143,3.2,1);
        s.line(p,q,0x8aafab,2,0.48);
      }
    }
    return s;
  });
};

// ───── 残る物

// 同じ地面を照らす光と、炎の高さ、踏める炭の描き分けを揃える。点けたのが主人公でも油には足を取られる。
export const hazardous = (p: Patch): boolean => p.team === 'foe' || !!p.hit.hazard && !p.hit.facility;

const PF: Record<Patch['kind'], { n: number; fps: number }> = { coffer: { n: 1, fps: 1 }, fire: { n: 4, fps: 7 }, oil: { n: 2, fps: 2 }, holy: { n: 3, fps: 4 }, rot: { n: 4, fps: 4 }, smoke: { n: 6, fps: 5 }, blood: { n: 1, fps: 1 }, bell: { n: 1, fps: 1 }, ghost: { n: 3, fps: 4 }, caltrops: { n: 1, fps: 1 } };
/** 縁の欠けた、地形に沿う形。種ごとに違う。 */
const lobe = (x: number, y: number, r: number, q: number): number => { const a = Math.atan2(y, x); return Math.hypot(x, y) / (r * (0.8 + 0.34 * noise(Math.cos(a) * 1.8 + 11, Math.sin(a) * 1.8 + 11, q))); };
/** 火の床に残る物。広い火（火壺）は割れた壺の破片、狭い火（燃え道・野焼き）は踏んだ足跡と散った藁。炎だけにすると、どの火も同じに見える。 */
function litter(s: Sheet, r: number, q: number): void {
  if (r >= 36) for (let i = 0; i < 7; i++) { const a = i * 0.9 + q, d = r * (0.72 + 0.3 * rand(i, q, 3)), b = i * 1.7, w = 3 + 2 * rand(i, q, 4), p: P3 = [Math.cos(a) * d, Math.sin(a) * d, 1]; s.blade(p, [p[0] + Math.cos(b) * w * 1.6, p[1] + Math.sin(b) * w * 1.6, 2], (t) => w * 0.7 * (1 - t * 0.6), (_t, v) => (v < -0.2 ? 0xd08a60 : v < 0.4 ? 0x9a5636 : 0x5e3220), INK); }
  else { for (const [x, y] of [[-7, -5], [6, 5]] as const) { s.stroke([{ p: [x + 4, y, 0], w: 5.4 }, { p: [x - 3, y, 0], w: 4 }], 0x080605); } for (let i = 0; i < 9; i++) { const a = i * 0.7 + q, d = r * (0.7 + 0.45 * rand(i, q, 3)), b = i * 2.1; s.line([Math.cos(a) * d, Math.sin(a) * d, 0], [Math.cos(a) * d + Math.cos(b) * 6, Math.sin(a) * d + Math.sin(b) * 6, 0], i % 3 ? 0xc09a50 : FIRE[2] + G, 1.2); } }
}
/** 地面に広がった所。keep は消え際に減る。 */
export function patchCel(kind: Patch['kind'], r0: number, id: number, t: number, keep: number, foe: boolean): Cel | null {
  const P = PF[kind], f = Math.floor(t * P.fps + id) % P.n, q = id % 4, r = kind === 'coffer' ? r0 : sizeOf(r0), k = Math.ceil(keep * 4) / 4; if (k <= 0) return null;
  return cel(`patch|${kind}|${r}|${q}|${f}|${k}|${foe ? 1 : 0}`, () => {
    const s = new Sheet(0, r + 6, 4), cut = (X: number, Y: number): boolean => k < 1 && !dith(X, Y, k);
    if (kind === 'coffer') {
      // 箱は地面に残る。淡い金具と蝋の筋は、矢を落とせる範囲で途切れる。
      s.plane(0,0,0,r+3,(x,y,X,Y) => {
        if (cut(X,Y)) return 0;
        const a = Math.atan2(y,x), d=Math.hypot(x,y);
        if (Math.abs(d-r0)<1.5 && Math.cos(a*20) > -0.37) return (d>=r0?0x6d4824:0xc8ae6a);
        if (Math.abs(d-r0+6)<0.9 && Math.cos(a*40)>0.75) return 0xf1d99a+G;
        if (Math.abs(x) <= 8 && Math.abs(y) <= 6) {
          if (Math.abs(x)>6.1 || Math.abs(y)>4.2) return 0xb2864b;
          return Math.abs(x)<1.3 || (Math.abs(y+1)<1&&Math.abs(x)<4) ? 0xe5d492+G : 0x453322;
        }
        return d<r0 && noise(x*0.17,y*0.17,q)>0.69 && dith(X,Y,0.21) ? 0x9b7841 : 0;
      });
    }
    else if (kind === 'fire' && !foe) {
      // 味方の残り火は鎮火しかけた炭。主人公が踏むと傷を負う火の床と明るさを分ける。
      s.plane(0, 0, 0, r + 4, (x, y, X, Y) => {
        const d = lobe(x, y, r, q);
        if (d > 1 || cut(X, Y)) return 0;
        const fleck = rand(X, Y, q);
        if (fleck < 0.11 + 0.64 * d ** 4) return 0;
        const coals = noise(x * 0.24 + 20, y * 0.24 + 35, q) + fleck * 0.14;
        if (coals > 0.73) {
          const spark = noise(x * 0.17 + f * 0.3 + 6, y * 0.18 + 26, q);
          if (spark > 0.72 && fleck > 0.6) return FIRE[3] + G;
          return spark > 0.54 ? 0x9b361c : spark > 0.31 ? 0x692416 : 0x43241b;
        }
        return coals > 0.56 ? 0x482a1f : coals > 0.35 ? 0x30241b : 0x251d18;
      });
      litter(s, r, q);
    } else if (kind === 'fire') s.plane(0, 0, 0, r + 4, (x, y, X, Y) => { const d = lobe(x, y, r, q); if (d > 1 || cut(X, Y)) return 0; const v = noise(x * 0.16 + 40, y * 0.16 + 40 + f * 0.4, q); if (d > 0.86) return dith(X, Y, 0.7) ? (v > 0.56 ? FIRE[4] + G : 0x1c1310) : 0; return v > 0.7 ? FIRE[2] + G : v > 0.6 ? FIRE[3] + G : v > 0.52 ? FIRE[5] : dith(X, Y, 0.8) ? 0x17110e : 0x241812; }), litter(s, r, q);
    else if (kind === 'oil') { // 飴色の縁、褐色の面、流れに沿って巻く艶と虹の膜。黒一色の面にすると、地に開いた穴に見える
      s.plane(0, 0, 0, r + 4, (x, y, X, Y) => { const d = lobe(x, y, r, q); if (d > 1 || cut(X, Y)) return 0; const u = noise(x * 0.045 + 20, y * 0.045 + 20, q) * 5 + f * 0.12, v = noise(x * 0.07 + Math.sin(u) * 0.9 + 30, y * 0.07 + Math.cos(u) * 0.9 + 30, q + 4), band = Math.abs(((v * 7) % 1) - 0.5); if (d > 0.95) return dith(X, Y, 0.7) ? 0x6e4a24 : 0; if (d > 0.88) return y < 0 ? 0x7a5630 : 0x4a3018; if (v > 0.68 && band < 0.1) return 0xa88450; if (v > 0.6 && band < 0.22) return 0x5e452b; if (v < 0.36 && band < 0.12) return [0x5c4a70, 0x3c6068, 0x6c5a30][Math.floor(v * 23) % 3]; return v > 0.5 ? 0x3a2817 : 0x291c11; });
      for (let i = 0; i < 7; i++) { const a = i * 0.9 + q, d = r * (0.98 + 0.12 * rand(i, q, 3)), k = 2 * rand(i, q, 4); const [X, Y] = s.at([Math.cos(a) * d, Math.sin(a) * d, 0]); const w = 2 + Math.round(k * 1.6); for (let v = -2; v <= 2; v++) for (let u = -w; u <= w; u++) if (Math.hypot(u / w, v / 2.2) <= 1) s.dot(Math.round(X) + u, Math.round(Y) + v, v < 0 ? 0x7a5630 : 0x291c11); } }
    else if (kind === 'rot') { // 黒い泥の沼：緑は縁の滲みと泡だけに使う。面に散らすと迷彩柄に見える
      s.plane(0, 0, 0, r + 4, (x, y, X, Y) => { const d = lobe(x, y, r, q); if (d > 1 || cut(X, Y)) return 0; const v = noise(x * 0.09 + 30, y * 0.2 + 30 + f * 0.1, q); return d > 0.93 ? (dith(X, Y, 0.75) ? ROT[3] : 0) : d > 0.84 ? (dith(X, Y, 0.6) ? ROT[4] : 0x11140c) : v > 0.7 && v < 0.74 ? ROT[3] : dith(X, Y, 0.5 + v * 0.5) ? 0x11140c : 0x1a2012; });
      for (let i = 0; i < 2 + r / 40; i++) { const a = i * 2.9 + q, d = r * 0.5 * rand(i, q, 7) + r * 0.12; for (let u = 0; u < 3; u++) s.stroke(Array.from({ length: 6 }, (_, k) => { const t = k / 5; return { p: [Math.cos(a) * d - 6 + 12 * t, Math.sin(a) * d + u * 6, 7 * Math.sin(t * 3.14) * (1 - u * 0.2)] as P3, w: 2 }; }), (_t, e) => (e < 0.5 ? 0x9a9068 : 0x4c4830)); }
      for (let i = 0; i < r / 7; i++) { const a = i * 2.4 + q, d = r * 0.78 * Math.sqrt((i + 0.5) / (r / 7)), g = (f + i) % 4, [X, Y] = s.at([Math.cos(a) * d, Math.sin(a) * d, 0]), k = 1.2 + g * 0.9; if (g < 3) for (let v = -Math.ceil(k); v <= k * 0.6; v++) for (let u = -Math.ceil(k); u <= k; u++) if (Math.hypot(u, v) <= k + 0.2) s.dot(Math.round(X) + u, Math.round(Y) + v, u + v < -k * 0.8 ? ROT[1] : Math.hypot(u, v) > k - 0.8 ? ROT[2] : ROT[4]); } }
    else if (kind === 'blood') s.plane(0, 0, 0, r + 4, (x, y, X, Y) => { const d = lobe(x, y, r, q); return d > 1 || cut(X, Y) ? 0 : d > 0.9 ? BLOOD[1] : noise(x * 0.1 + 5, y * 0.16 + 5, q) > 0.66 ? BLOOD[1] : d > 0.5 ? BLOOD[2] : BLOOD[3]; });
    else if (kind === 'holy') { s.plane(0, 0, 0, r + 4, (x, y, X, Y) => { const d = lobe(x, y, r, q); return d < 1 && !cut(X, Y) && noise(x * 0.2 + 5, y * 0.2 + 5, q) > 0.52 && dith(X, Y, 0.36) ? HOLY[3] : 0; }); for (let i = 0; i < r * r / 150; i++) { const a = i * 2.4 + q, d = r * 0.92 * Math.sqrt((i + 0.5) / (r * r / 150)), h = 3 + 4 * rand(i, q), sw = Math.sin(f * 2 + i) * 1.4; if (rand(i, q, 4) > k) continue; const p: P3 = [Math.cos(a) * d, Math.sin(a) * d, 0]; s.line(p, [p[0] + sw, p[1], h], HOLY[3], 1); s.put([p[0] + sw, p[1], h], i % 3 ? HOLY[1] : HOLY[0], 1, i % 3 ? 1 : 2, i % 3 ? 1 : 2); } }
    else if (kind === 'ghost') s.plane(0, 0, 0, r + 4, (x, y, X, Y) => { const d = lobe(x, y, r, q); const v = noise(x * 0.09 + 5 + f * 0.2, y * 0.18 + 5, q); return d < 1 && !cut(X, Y) && v > 0.5 && dith(X, Y, (v - 0.4) * 2.4) ? (v > 0.68 ? 0xc8dcf4 + G : 0x6c88b0) : 0; });
    else if (kind === 'caltrops') for (const [x, y, i] of Array.from({ length: Math.round(r * r / 48) }, (_, i) => { const a = i * 2.4 + q, d = r * 0.94 * Math.sqrt((i + 0.5) / (r * r / 48)); return [Math.cos(a) * d, Math.sin(a) * d, i] as const; }).sort((a, b) => a[1] - b[1])) { // 三本足で立つ鉄菱。上を向いた一本だけが光る
      if (rand(i, q, 6) > k) continue; const t = rand(i, q, 7) * 2; for (let j = 0; j < 3; j++) { const b = t + j * 2.094; s.line([x, y, 2.4], [x + Math.cos(b) * 3.4, y + Math.sin(b) * 3.4, 0], INK, 2.6); s.line([x, y, 2.4], [x + Math.cos(b) * 3.2, y + Math.sin(b) * 3.2, 0.4], STEEL[3], 1.2); } s.line([x, y, 2], [x, y, 7], INK, 2.6); s.line([x, y, 2.4], [x, y, 6.6], STEEL[1], 1.2); s.put([x, y, 7], STEEL[0], 0, 1, 1); }
    else if (kind === 'bell') s.plane(0, 0, 0, 24, (x, y, X, Y) => (Math.hypot(x, y) < 22 && dith(X, Y, 1.1 - Math.hypot(x, y) / 22) ? 0x15110c : 0));
    if (foe && kind !== 'fire') s.plane(0, 0, 0, r + 4, (x, y) => { const d = lobe(x, y, r, q); return d > 0.94 && d < 1.03 && noise(x * 0.3 + 5, y * 0.3 + 5, q) > 0.45 ? 0x8c2c24 : 0; });
    return s;
  });
}
// 薬煙の上がる火の粉と区別する。弾の速度が戻る外周に、横へ尾を引く赤錆色の煙。
const RUST = [0xb68a70, 0x905e52, 0x604248, 0x472f38];
export function powder(i: number, t: number, life: number): Cel | null {
  const k = Math.ceil(life*4)/4, f = Math.floor(5*t+i*1.3)%8, q = i%5;
  return cel(`powder|${q}|${f}|${k}`, () => {
    const s = new Sheet(0, 25, 30);
    for (let j=0; j<3; j++) {
      const b=(f+3*j)%8, swell=Math.sin((b+0.5)*Math.PI/8);
      s.puff([2*b-7,0,5+j*3], 5+7*swell, RUST, k*(0.35+swell*0.54), q*7+j);
    }
    return s;
  });
}
/** 煙の塊（人の背丈の層に置く）。灰白で、赤い熾が混じる。 */
export const smokeCel = (i: number, f: number, k: number): Cel | null => { const kk = Math.ceil(k * 4) / 4; return cel(`smk|${i % 5}|${f % 6}|${kk}`, () => { const s = new Sheet(0, 20, 34); s.puff([0, 0, 8 + (f % 6) * 0.8], 13 + (i % 3) * 2, HERB, 0.62 * kk, i * 7 + f); for (let e = 0; e < 3; e++) if (rand(i, e, 5) < 0.7 * kk) { const p: P3 = [(rand(i, e) - 0.5) * 20, 0, 2 + ((f % 6) * 3 + 11 * rand(i, e, 2)) % 22]; s.put(p, 0x8c2a18, 0.6, 4, 2); s.put(p, e ? 0xff7a30 : 0xffb060, 1, 2, 2); } return s; }); };
/** 立った炎。 */
export const fireCel = (i: number, f: number, h: number): Cel | null => { const H = Math.round(h); return cel(`fl|${i % 6}|${f % 6}|${H}`, () => { const s = new Sheet(0, 12, 40), g = f % 6; s.tongue([-2, 0, 0], H * (0.7 + 0.2 * Math.sin(g + i)), H * 0.42 + 2, FIRE, rand(i, g), 0.12); s.tongue([2, 0, 0], H * (0.8 + 0.25 * Math.sin(g * 1.7 + i)), H * 0.5 + 2, FIRE, rand(i, g, 2), -0.08); return s; }); };
/** 据えた鐘。ring は鳴ってからの時間（揺れ）。 */
export const bellCel = (angle: number, ring: number): Cel | null => { const w = ring < 0.6 ? Math.round(Math.sin(ring * 16) * (1 - ring / 0.6) * 5) / 10 : 0, a = turnOf(angle, 8); return cel(`bell|${a}|${w}|${ring < 0.5}`, () => { const s = new Sheet((a / 8) * 6.283185, 30, 66); s.model(bellFrame(26, true), [0, 0, 0], 0); s.model(bellModel(26, false, w, false), [0, 0, 1], 0);
  // 青銅の胴に金の帯を巻き、枠には白い布を結ぶ。降る鐘（象牙色で枠がない）と分ける
  const hot = ring < 0.5; for (const [z, R] of [[12, 9.6], [22, 7.4]] as const) for (let x = -R; x <= R; x++) { const u = x / R, X = Math.round(x + Math.sin(w) * (30 - z)), Y = -z - 1 + Math.round(2.6 * Math.sqrt(1 - u * u)); for (let j = 0; j < 2; j++) s.dot(X, Y + j, j ? 0x7c5220 : u < -0.3 ? HOLY[1] : u < 0.5 ? HOLY[2] : HOLY[3], hot && !j ? 1 : 0); }
  for (const v of [-1, 1]) s.stroke(Array.from({ length: 6 }, (_, i) => ({ p: [0, v * 15.5, 29 - i * 2.6] as P3, w: 3 - (i === 5 ? 1.4 : 0) })), (t, e) => (e > 0.75 ? 0x4a4030 : t > 0.7 && t < 0.82 ? 0xb03a2c : e < 0.4 ? 0xf0e8d4 : 0xb8ac90)); return s; }); };
export const lanternCel = (type: string, f: number): Cel | null => cel(`lan|${type}|${f % 4}`, () => { const s = new Sheet(0, 14, 30, 6); if (type === 'fire') { s.tongue([0, 0, -4], 13 + f % 4, 8, FIRE, rand(f, 1)); } else if (type === 'taint') { s.puff([0, 0, 0], 6, [ROT[0], ROT[1], ROT[3], ROT[5]], 1, f % 4, 0.5); s.rim(ROT[5]); s.put([-2, 0, 1], ROT[5], 0, 2, 2); s.put([2, 0, 1], ROT[5], 0, 2, 2); } else s.model(lanternModel(), [0, 0, -5 + (f % 4 === 1 ? 1 : 0)], f * 0.3); return s; });
export const kegCel = (angle: number, f: number): Cel | null => { const a = turnOf(angle, 8); return cel(`kegs|${a}|${f % 3}`, () => { const s = new Sheet((a / 8) * 6.283185, 14, 34); s.model(kegModel(), [0, 0, 0]); s.put([1.6, 0, 20 + f % 3], FIRE[0], 1, 2, 2); s.put([1.6 + (f % 3) - 1, 0, 23], FIRE[2], 1, 1, 1); return s; }); };
/** 仕掛け：虎挟み・縄の輪・刻んだ札。 */
export const trapCel = (look: string, r: number, k: number, charged = false, frame = 0): Cel | null => {
  const R = sizeOf(r), g = Math.ceil(k * 3);
  const lit = look === 'rune' && k >= 1;
  const wick = lit ? charged ? 3 : 1 : 0, phase = lit ? frame % 4 : 0;
  return cel(`trap|${look}|${R}|${g}|${wick}|${phase}`, () => {
    const s = new Sheet(look === 'rune' ? 0.2 : 0.6, Math.max(18, R), 18);
    if (look === 'rune') { // 土に半ば埋めた木札。縄で縛り、真ん中を蝋で封じてある。張り終えると蝋に火が点る
      s.plane(1.4, 0, 0, 15, (x, y, X, Y) => { const e = 11 - Math.abs(x) - (Math.abs(y) > 5 ? 2 : 0); if (Math.abs(y) > 7.4 || e < 0) return dith(X, Y, 0.5) && Math.abs(x) < 13 && Math.abs(y) < 9.4 ? 0x1e1914 : 0; return e < 1.4 || Math.abs(y) > 6.2 ? 0x2a1c12 : noise(x * 0.12, y * 0.7, 4) > 0.55 ? 0x9a7448 : 0x74552f; });
      // 縄の両端が、範囲を絞った時にも踏ませられる幅の目安になる。
      const span = Math.max(10, R * 0.7);
      for (const side of [-1, 1]) {
        const x = side * 6, tip: P3 = [span * side, 0, 1];
        twine(s, [[x, -8, 2], [x + 0.6, 0, 3], [x, 8, 2]], 1.1);
        twine(s, [[x, -6, 2], tip, [x, 6, 2]], 0.64);
        knot(s, tip);
        if (wick === 3) {
          s.puff(tip, 2.5, [0xedb261, 0xcb5740, 0x782a1d], 1, 2);
          s.tongue([tip[0], 0, 3], 10 + (phase + side + 1) % 3, 3.8, WAXFIRE, phase * 0.3, -side * 0.18);
        }
      }
      s.puff([0, 0, 4], 4, [0xc24a38, 0x96302a, 0x641e1c, 0x34100f], 1, 3);
      if (lit) s.tongue([0, 0, 5], (charged ? 11 : 6) + phase % 2, charged ? 4 : 2.6, WAXFIRE, 0.15 + phase * 0.17);
    }
    else if (look === 'snare') { twine(s, Array.from({ length: 24 }, (_, i) => { const a = (i / 23) * 6.283; return [Math.cos(a) * 11, Math.sin(a) * 11, 1] as P3; }), 1.4); twine(s, [[11, 0, 1], [16, 3, 0], [21, 2, 0]], 1.2); knot(s, [11, 0, 2]); }
    else {
      s.model(jawModel(g / 3), [0, 0, 0]);
      if (look === 'saw' || look === 'bloodyJaw') {
        for (let i = 0; i < 13; i++) {
          const a = i * 0.483;
          s.line([9 * Math.cos(a), 9 * Math.sin(a), 3], [8 * Math.cos(a), 8 * Math.sin(a), 8], look === 'saw' ? 0xbd986b : i % 2 ? 0x782316 : 0x501716, 3, 1);
        }
      }
    }
    return s;
  });
};
/** 穢れの衣：足元から地を這って広がる腐り。縁は輪に揃えず、舌のように伸び縮みして、届く所まで黒い根が走る。 */
export const shroudCel = (r: number, f: number): Cel | null => { const R = sizeOf(r), F = f % 8; return cel(`shr|${R}|${F}`, () => { const s = new Sheet(0, R + 10, 20), ph = (F / 8) * 6.283;
  s.plane(0, 0, 0, R + 2, (x, y, X, Y) => { const a = Math.atan2(y, x), h = Math.hypot(x, y), reach = 0.62 + 0.36 * noise(Math.cos(a) * 3.2 + 20, Math.sin(a) * 3.2 + 20, 3) + 0.05 * Math.sin(a * 3 + ph), d = h / (R * reach); if (d > 1) return 0; const v = noise(x * 0.1 + 30 + Math.cos(ph) * 0.4, y * 0.16 + 30 + Math.sin(ph) * 0.4, 5); if (d > 0.93) return dith(X, Y, 0.8) ? ROT[3] : 0; return v > 0.66 ? (dith(X, Y, 1.4 - d) ? ROT[3] : ROT[4]) : v < 0.42 && dith(X, Y, 1.25 - d) ? ROT[5] : dith(X, Y, 1.05 - d * 0.75) ? ROT[4] : 0; });
  for (let i = 0; i < 11; i++) { const a = i * 0.571 + 0.2, l = R * (0.8 + 0.2 * rand(i, 2)) * (0.93 + 0.07 * Math.sin(ph + i * 1.3)); s.stroke(Array.from({ length: 7 }, (_, j) => { const t = j / 6, b = a + 0.22 * Math.sin(t * 5 + i); return { p: [Math.cos(b) * (12 + (l - 12) * t), Math.sin(b) * (12 + (l - 12) * t), 1.4 * hump4(t)] as P3, w: 4.4 * (1 - t) + 0.8 }; }), (t, e) => (e > 0.62 ? ROT[2] : t > 0.9 ? ROT[1] : ROT[5])); }
  for (let i = 0; i < 8; i++) { const a = i * 2.4 + 1, d = R * (0.3 + 0.5 * rand(i, 6)), g = (F + i * 3) % 8; if (g < 4) s.puff([Math.cos(a) * d, Math.sin(a) * d, 0], 1.2 + g * 0.7, [ROT[1], ROT[2], ROT[3]], 1, i); }
  return s; }); };
const hump4 = (t: number): number => Math.max(0, 4 * t * (1 - t));
/** 穢れの衣の裾：足元に垂れてほつれる黒緑の布。脛までを覆い、体は隠さない。 */
export const hemCel = (f: number): Cel | null => cel(`hem|${f % 8}`, () => { const s = new Sheet(0, 20, 30), ph = ((f % 8) / 8) * 6.283; for (let i = 0; i < 7; i++) { const a = 0.2 + i * 0.457, sw = Math.sin(ph + i * 1.7) * 2; s.blade([Math.cos(a) * 9, Math.sin(a) * 9, 15 + 3 * rand(i, 1)], [Math.cos(a) * 14 + sw, Math.sin(a) * 14, -1], (t) => 1.6 + 2.6 * hump4(0.2 + t * 0.7), (t, v, X, Y) => (t < 0.2 && !dith(X + 64, Y + 64, t * 5) ? 0 : t > 0.8 && rand(X, 3) < 0.5 ? 0 : v < -0.66 ? (i % 3 ? ROT[3] : ROT[2]) : v < 0.1 ? ROT[4] : ROT[5])); } return s; });
/** 護りの祈りをまとっている間の枠。front は手前の半分か。消える前は薄れる。 */
export const wardCel = (front: boolean, f: number): Cel | null => cel(`ward|${front}|${f % 11}`, () => { const s = new Sheet(0, 34, 66); cage(s, front ? 1 : -1, 1, f % 11); return s; });
/** 打つ直前の知らせ。何が動くのかで絵を変える：刃は刃文を走る光、布ははためき、蹄と車輪は掻かれた土、枝は散る葉、鐘は落ちる錆、素手は爪の先。 */
export type Cue = 'blade' | 'cloth' | 'dirt' | 'kickoff' | 'leaf' | 'rust' | 'claw' | 'cord' | 'mist';
const CUES: Record<string, Cue> = { banner: 'cloth', boneflag: 'cloth', horse: 'dirt', cart: 'dirt', dog: 'kickoff', beetle: 'kickoff', worm: 'dirt', tree: 'leaf', rootheart: 'leaf', root: 'leaf', bell: 'rust', hanged: 'cord', wraith: 'mist', crow: 'claw', werewolf: 'claw' };
/** 蹴りは弓が光らず、踏み切る足元の土が跳ねる。 */
export const cueOf = (kind: string, armed: boolean, pose = ''): Cue => pose === 'kick' ? 'dirt' : CUES[kind] ?? (armed ? 'blade' : 'claw');
/** 足元に出す知らせ（得物の先でなく、体の下）。 */
export const LOW_CUE: ReadonlySet<Cue> = new Set(['dirt', 'kickoff']);
export const glintCel = (f: number, cue: Cue): Cel | null => { const g = Math.min(4, f); return cel(`glint|${g}|${cue}`, () => { const s = new Sheet(0, 24, 22, 14), t = (g + 0.5) / 5;
  if (cue === 'blade') { const n = [3, 5, 6, 4, 2][g]; s.blade([-n, 0, -n * 0.7], [n, 0, n * 0.7], (u) => [0.8, 1.2, 1.5, 1, 0.6][g] * 4 * u * (1 - u) + 0.2, (u) => (Math.abs(u - 0.5) < 0.3 ? 0xffffff + G : STEEL[1])); }
  else if (cue === 'cloth') for (let i = 0; i < 3; i++) s.stroke(Array.from({ length: 7 }, (_, k) => { const u = k / 6; return { p: [-3 - u * (10 + 5 * t), 0, 4 - i * 4 + Math.sin(u * 5 + g * 1.5 + i) * 3 * u] as P3, w: 3 * (1 - u * 0.7) }; }), (u, e) => (e > 0.7 ? 0x2a1213 : Math.sin(u * 5 + g * 1.5 + i) > 0 ? 0xa0463a : 0x74302a));
  else if (cue === 'dirt') { for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 5 + 13 * t * (0.5 + 0.5 * rand(i, 1)), z = 26 * t * (1 - t) * (0.5 + rand(i, 2)); chip(s, ...s.at([Math.cos(a) * d, Math.sin(a) * d, z]), 1.2 + 1.5 * rand(i, 3), i, EARTH); } for (let i = 0; i < 4; i++) s.puff([(i - 1.5) * 8, 3, 1 + g], 4 - g * 0.5, EARTH, 0.8 - g * 0.16, i); }
  else if (cue === 'kickoff') for (let i = 0; i < 6; i++) { const a = i * 1.7, d = 2 + 9 * t * (0.5 + rand(i, 1)); s.put([Math.cos(a) * d, Math.sin(a) * d * 0.5, 1 + 18 * t * (1 - t) * rand(i, 2)], EARTH[i % 2], 0, 2, 1 + (i % 2)); } // 小さい獣は、土煙に構えが埋もれる。後ろ足が掻いた粒だけにする
  else if (cue === 'leaf') for (let i = 0; i < 7; i++) { const x = (rand(i, 1) - 0.5) * 22 + g * 1.4, z = 8 - (10 + 9 * rand(i, 2)) * t + 5 * rand(i, 3), b = g * 0.9 + i * 2; s.blade([x, 0, z], [x + Math.cos(b) * 4, 0, z + Math.sin(b) * 2.4], (u) => 1.5 * (0.3 + 3 * u * (1 - u)), (_u, v) => (i % 3 === 0 ? 0x3a2e24 : v < 0 ? 0x8a8a4a : 0x55582e)); }
  else if (cue === 'rust') { for (let i = 0; i < 12; i++) { const x = (i - 5.5) * 3, z = 4 - 16 * t * (0.4 + 0.7 * rand(i, 2)); chip(s, x, -z, 0.8 + 1.1 * rand(i, 3), i, [0xc08a50, 0x8a5a34, 0x54341e]); } }
  else if (cue === 'cord') { const n = 5 + g; for (let i = 0; i < 6; i++) { const a = i * 1.05 + g * 0.5; s.stroke([{ p: [Math.cos(a) * n * 0.6, 0, Math.sin(a) * n * 0.6], w: 1.6 }, { p: [Math.cos(a + 0.5) * n * 1.2, 0, Math.sin(a + 0.5) * n * 1.2], w: 0.7 }], i % 2 ? 0xd8bc84 : 0x8a6a3c); } }
  else if (cue === 'mist') for (let i = 0; i < 5; i++) s.puff([(rand(i, 1) - 0.5) * 16, 0, -4 + i * 3 + g * 2], 4.4 - g * 0.5, [0xc8d6e8, 0x8296b4, 0x4c5c7a, 0x2c3850], 0.85 - g * 0.15, i);
  else for (let i = -1; i <= 1; i++) { const l = [2, 3, 4, 3, 2][g]; s.blade([i * 2.6 - 0.6, 0, 1.6], [i * 2.6 + 1, 0, 1.6 - l], (u) => 0.9 * (1 - u) + 0.2, () => 0xf0e2c0, 0x1a120c); }
  return s; }); };
/** 印（受けるダメージが増す）：頭の脇に浮く、割れた兜の欠片。付けた技の属性で物が変わる：聖は灼けた聖痕の札、穢は腐った爪、ほかは割れ目の開いた兜。体力バーの上に載るので、背を低くする。 */
export const markCel = (type: string, f: number): Cel | null => { const k = f % 6, id = type === 'holy' || type === 'taint' ? type : 'steel'; return cel(`mk|${id}|${k}`, () => { const s = new Sheet(0, 12, 16, 6), b = [0, 0, 1, 1, 1, 0][k], P = MARKS[id]; P.rows.forEach((row, j) => [...row].forEach((c, i) => { const q = P.ink[c]; if (q !== undefined && q >= 0) s.dot(i - (row.length >> 1), j - P.rows.length - b, q & 0xffffff, q >= G ? 1 : 0); })); return s; }); };
const MARKS: Record<string, { rows: string[]; ink: Record<string, number> }> = {
  // 真ん中から割れ、血の滲む兜
  steel: { rows: ['....kkkkkk.....', '...kaabbck.k...', '..kaabbck.kck..', '..kabbbbkrkcck.', '..kkkkkkk.kkkk.', '..k....k..k..k.', '..kkkkkkk.kkkk.', '..kabbbckrkbck.', '..kabbkck.kcck.', '...kbck.k.kck..', '....kk.....k...'], ink: { k: 0x14161c, a: 0xe4eaf2, b: 0x97a1b0, c: 0x5a6272, r: 0xc83a30 } },
  // 焼き鏝の跡：赤く灼けた鐘の紋
  holy: { rows: ['.....kkk.....', '....kgwgk....', '...kgwwogk...', '...kgwoogk...', '..kgwwoogok..', '..kgwoooook..', '.kgwwooooook.', '.kkkkkkkkkkk.', '.....kwk.....', '......k......'], ink: { k: 0x3a2410, g: 0xeec054, w: 0xfff0b8 + G, o: 0xc07a28 } },
  // 皮膚に食い込んだ腐りの爪
  taint: { rows: ['.kk..kkk..kk.', 'kgdk.kgdkkgdk', 'kgdkkgddkgddk', '.kgdkgddkgdk.', '.kddkkgdkddk.', '..kdkkddkdk..', '..kkk.kdkkk..', '...y...k.y...', '......y......'], ink: { k: 0x0c100a, g: 0x9cb84c, d: 0x3a5024, y: 0xcfe070 } },
};
