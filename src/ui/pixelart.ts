// UI の枠・地・器の台。すべてコードで描き、data URL にして CSS から使う。石に彫り、鉄で留め、革を張った物に見せる。
// 1 ピクセル = UI の 1 単位。画面では整数倍（--s）に拡大し、ぼかさない。
import { mix } from '../art/stack/kit';
import { noise, Pix, T, tone, type Tones } from './draw';
import { pixelURL } from './png';

function px(img: ImageData, x: number, y: number, col: string, scale = 1): void {
  const n = parseInt(col.slice(1), 16);
  for (let j = 0; j < scale; j++) for (let i = 0; i < scale; i++) img.data.set([n >> 16, (n >> 8) & 255, n & 255, 255], ((y * scale + j) * img.width + x * scale + i) * 4);
}

// ---- 枠（9 分割で伸ばす） ----

/** 打ち延ばした鉄の縁。角には鋲を打った当て金。w は縁の太さ、corner は当て金の大きさ。 */
function ironFrame(S: number, w: number, corner: number): Pix {
  const p = new Pix(S);
  p.fill(0, 0, S, S, (x, y) => {
    const dx = Math.min(x, S - 1 - x), dy = Math.min(y, S - 1 - y), d = Math.min(dx, dy), plate = corner && dx + dy < corner && d < w + 3, W = plate ? w + 3 : w, lt = x + y < S - 1;
    if (d >= W || dx + dy < 1) return -1;
    if (d === 0 || d === W - 1) return 0x08070a;
    if (d === 1) return (lt ? T.iron[plate ? 0 : 1] : T.iron[3]);
    if (d === W - 2) return lt ? T.iron[4] : T.iron[2];
    const rust = noise(x >> 1, y >> 1, 3); return plate ? tone(T.bronze, 0.5 + noise(x, y, 4) * 0.2, x, y) : rust > 0.86 ? 0x5a3a2a : rust < 0.18 ? T.iron[3] : T.iron[2];
  });
  if (corner) for (const [x, y] of [[3, 3], [S - 5, 3], [3, S - 5], [S - 5, S - 5]]) { p.set(x, y, T.gold[0]); p.set(x + 1, y, T.gold[1]); p.set(x, y + 1, T.gold[2]); p.set(x + 1, y + 1, T.gold[4]); }
  return p;
}
/** 石に彫った窪み（装備と技を置く）。rim は縁に巡らす金物。 */
function niche(rim: Tones | null, lit = false): Pix {
  const S = 12, p = new Pix(S);
  p.fill(0, 0, S, S, (x, y) => { const d = Math.min(x, y, S - 1 - x, S - 1 - y), lt = x + y < S - 1; return d === 0 ? (lt ? T.stone[4] : T.stone[2]) : d === 1 ? (rim ? rim[lt ? 1 : 2] : lt ? T.stone[3] : T.stone[1]) : d === 2 ? (rim ? rim[lt ? 3 : 4] : 0x0b0a0a) : -1; });
  if (lit) for (const [x, y] of [[1, 1], [S - 2, 1], [1, S - 2], [S - 2, S - 2]]) p.set(x, y, T.gold[0]);
  return p;
}
/** 革の札。縁のすぐ内側に、筋を一本押す。破線の縫い目は、並ぶと切り取り線に見えて安っぽいので使わない。中は伸ばしてくり返すので、模様を置かず無地にする。 */
function leatherTag(t: Tones, seam: number): Pix {
  const S = 18, p = new Pix(S);
  p.fill(0, 0, S, S, (x, y) => { const dx = Math.min(x, S - 1 - x), dy = Math.min(y, S - 1 - y), d = Math.min(dx, dy); if (dx + dy < 2) return -1; if (d === 0) return 0x0d0908; if (d === 1) return x + y < S - 1 ? t[1] : t[4]; if (d === 3) return dx < 5 && dy < 5 ? seam : mix(t[3], seam, 0.3); if (d === 4) return t[4]; return t[3]; });
  return p;
}
/** 焦げた縁の羊皮紙。 */
function parchFrame(): Pix {
  const S = 20, p = new Pix(S);
  p.fill(0, 0, S, S, (x, y) => { const d = Math.min(x, y, S - 1 - x, S - 1 - y) + (noise(x >> 1, y >> 1, 2) - 0.5) * 1.6; return d < 0.1 ? -1 : d < 1.2 ? 0x2c1c10 : d < 2.4 ? 0x6b4c2c : d < 3.6 ? 0xa88958 : d < 5 ? 0xc4aa7a : -1; });
  return p;
}

// ---- 地（くり返す） ----

const fill = (S: number, f: (x: number, y: number) => number): string => new Pix(S).fill(0, 0, S, S, f).url();
/** 使い込んだ黒革。皺と擦れ。 */
const leatherFill = (): string => fill(64, (x, y) => { const g = noise(x, y, 7), w = Math.abs(Math.sin((x + Math.sin(y * 0.196) * 5) * 0.196) + Math.sin((y + Math.sin(x * 0.098) * 7) * 0.294)); return w < 0.05 ? 0x181312 : g > 0.96 ? 0x231c18 : g < 0.06 ? 0x1b1513 : 0x1e1816; });
const parchFill = (): string => fill(64, (x, y) => { const h = noise(x, y, 3), b = noise(x >> 3, y >> 3, 8); return h < 0.05 ? 0xb8a074 : h > 0.97 ? 0xdcc9a0 : b > 0.8 ? 0xc6b083 : 0xceb98c; });
const stoneFill = (): string => fill(64, (x, y) => { const row = y >> 4, X = x + (row & 1) * 16, u = X & 31, v = y & 15, n = noise(x, y, 5) * 0.16 + noise(X >> 5, row, 9) * 0.18; return u === 0 || v === 0 ? 0x151312 : u === 1 || v === 1 ? T.stone[2] : tone(T.stone, 0.6 + n, x, y, 0.2); });

// ---- 画面の下の台 ----

export const DOCK = { w: 356, h: 66, hp: [30, 33], sp: [326, 33], r: 25, slotX: 68, slotY: 25, step: 32 } as const;
/** 石の台。左右に器を抱き、中に技を置く窪みと、経験の溝を彫る。 */
function dock(): Pix {
  const { w, h, r, hp, sp, slotX, slotY, step } = DOCK, p = new Pix(w, h);
  p.fill(hp[0], 0, sp[0], h, (x, y) => { // 台石
    const e = Math.min(x - hp[0], sp[0] - x), top = 20 - Math.max(0, 16 - Math.abs(x - w / 2 + 0.5)) * 0.9 + (e < 34 ? 3 : 0); if (y < top || y > h - 2) return -1; if (y < top + 1 || y > h - 3) return 0x0c0b0b; if (y < top + 2) return T.stone[0]; if (y > h - 5) return T.stone[4];
    const chip = noise(x >> 1, y >> 1, 12); return chip > 0.93 ? T.stone[4] : tone(T.stone, 0.42 + (y - top) * 0.007 + noise(x, y, 5) * 0.12 + noise(x >> 4, y >> 4, 6) * 0.12, x, y, 0.25);
  });
  for (let i = 0; i < 7; i++) { const x0 = slotX + i * step - 2 + (i === 6 ? 2 : 0); p.fill(x0, slotY - 2, x0 + 31, slotY + 29, (x, y) => { const d = Math.min(x - x0, y - slotY + 2, x0 + 31 - x, slotY + 29 - y), lt = x - x0 + y - slotY + 2 < 31; return d === 0 ? (lt ? T.stone[4] : T.stone[1]) : d === 1 ? T.iron[lt ? 1 : 3] : d === 2 ? 0x0a0909 : 0x141110; }); }
  p.fill(slotX - 2, 58, slotX + 7 * step + 1, 61, (_x, y) => (y === 58 ? T.stone[4] : y === 61 ? T.stone[1] : 0x0c0a0a)); // 経験の溝
  for (const x of [slotX - 7, slotX + 7 * step + 6]) { p.bar(x, 24, x, 61, 3.4, T.iron); for (const y of [27, 43, 58]) p.ball(x, y, 1.6, T.bronze); } // 鉄の帯
  for (const [cx, cy] of [hp, sp]) for (let i = 0; i < 6; i++) { const a = 0.5 + (i / 5) * 2.14; p.bar(cx + Math.cos(a) * (r + 1), cy + Math.sin(a) * (r + 1), cx + Math.cos(a) * (r + 6), cy + Math.sin(a) * (r + 5), 3.4, T.iron, 1.8); } // 器を掴む爪
  p.poly([[w / 2 - 15, 5], [w / 2 + 15, 5], [w / 2 + 17, 12], [w / 2 + 12, 21], [w / 2 - 12, 21], [w / 2 - 17, 12]], T.bronze, 0.5); p.poly([[w / 2 - 11, 7], [w / 2 + 11, 7], [w / 2 + 12, 12], [w / 2 + 9, 19], [w / 2 - 9, 19], [w / 2 - 12, 12]], T.ink, 0.6); // レベルの銘板
  return p.outline();
}
/** 主の体力の棒を挟む、鉄の飾り。左右で一枚ずつ。 */
function bossCap(flip: boolean): Pix {
  const p = new Pix(26, 26), q = new Pix(26, 26); p.poly([[25, 8], [14, 6], [7, 13], [14, 20], [25, 18]], T.iron, 0.42); p.bar(13, 6, 4, 1, 2.6, T.iron, 1.2); p.bar(13, 20, 4, 25, 2.6, T.iron, 1.2); p.bar(7, 13, 0, 13, 3, T.iron, 1.2); p.ball(15, 12, 4.4, T.bone); p.fill(13, 15, 17, 18, (x, y) => (y > 16 && x & 1 ? 0x4a4038 : 0xb0a284)); p.set(13, 12, 0x8c2220); p.set(14, 12, 0xf08060); p.set(16, 12, 0xf08060); p.set(17, 12, 0x8c2220); p.outline();
  if (!flip) return p; for (let y = 0; y < 26; y++) for (let x = 0; x < 26; x++) q.px[25 - x + y * 26] = p.px[x + y * 26]; return q;
}

// ---- 印 ----

const CURSOR_COL: Record<string, string> = { k: '#120f0e', y: '#d8b060' };
const CURSOR = [
  'kk....',
  'kyk...',
  'kyyk..',
  'kyyyk.',
  'kyyk..',
  'kyk...',
  'kk....',
];

/** 選んでいる項目の脇の三角。 */
function cursorMark(): string {
  const ctx = new ImageData(Math.max(...CURSOR.map((r) => r.length)), CURSOR.length);
  CURSOR.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] !== '.') px(ctx, x, y, CURSOR_COL[row[x]]); });
  return pixelURL(ctx);
}

/** 通常攻撃を一打放つごとに、照準の上の左右に金の鋲が立つ。中央の隙間と狙いは変えない。 */
function crosshair(marks: number, body = false): string {
  const ctx = new ImageData(30, 30);
  const points: [number, number, string][] = [[0, 0, '#f6c466']];
  const iron = marks === 2 ? '#ffdc8a' : '#e8dcc0';
  for (const side of [-1, 1]) {
    for (let d = 3; d <= 5; d++) {
      points.push([side * d, 0, iron], [0, side * d, iron]);
    }
    // 下に一対の鉤。連撃の鋲と位置も形も分け、体の輪郭と中央の金の点を残す。
    if (body) points.push([side*5, 3, '#76d5ff'], [side*5, 4, '#9ae8ff'], [side*4, 4, '#c6f7ff'], [side*3, 4, '#76d5ff']);
    if (marks >= (side < 0 ? 1 : 2)) {
      const x = 4 * side;
      points.push([x, -5, '#fff0ae'], [x - 1, -4, '#ffcb58'], [x + 1, -4, '#ffcb58'],
        [x, -3, '#cf7e2e'], [x, -4, '#fff8dc']);
    }
  }
  // 薄い霧や雪、白い骨の上でも見えるよう、外側の 1 ピクセルを墨で囲う。
  for (const [x, y] of points) {
    for (let dx = 0; dx < 4; dx++) for (let dy = 0; dy < 4; dy++) {
      px(ctx, 13 + x * 2 + dx, 13 + y * 2 + dy, '#261b16');
    }
  }
  for (const [x, y, col] of points) px(ctx, 7 + x, 7 + y, col, 2);
  return pixelURL(ctx);
}

/** 枠と地紋を CSS 変数に流し込む。起動時に一度呼ぶ。 */
export function installPixelArt(): void {
  const root = document.documentElement.style, put = (k: string, u: string): void => root.setProperty(`--${k}`, `url(${u})`);
  put('frame-iron', ironFrame(46, 6, 15).url()); put('frame-thin', ironFrame(16, 4, 0).url()); put('frame-parch', parchFrame().url());
  put('niche', niche(null).url()); put('niche1', niche(T.blue).url()); put('niche2', niche(T.gold).url()); put('niche3', niche([0xf0a468, 0xd07a3c, 0xa4552a, 0x6e331c, 0x3e1c12], true).url()); put('niche-on', niche(T.gold, true).url());
  put('tag', leatherTag(T.leather, 0xb08a58).url()); put('tag-on', leatherTag(T.red, 0xe0b050).url()); put('tag-dark', leatherTag([0x4a3c30, 0x3a2e25, 0x2a211b, 0x1e1814, 0x130f0d], 0x6a563c).url());
  put('fill-iron', leatherFill()); put('fill-parch', parchFill()); put('fill-stone', stoneFill());
  put('dock', dock().url()); put('boss-l', bossCap(false).url()); put('boss-r', bossCap(true).url());
  put('icon-cursor', cursorMark());
  // カーソルは 2 倍で出す（ブラウザのカーソルは拡大されないため、自前で大きく描く）。
  for (let marks = 0; marks <= 2; marks++) {
    root.setProperty(`--crosshair${marks || ''}`, `url(${crosshair(marks)}) 15 15, crosshair`);
    root.setProperty(`--aimed${marks || ''}`, `url(${crosshair(marks, true)}) 15 15, crosshair`);
  }
}

/** 小さい文字を残したまま 720p と 900p の間で急に倍にしない。 */
export function uiScale(): number {
  // 760×420 を UI の 1 倍の画面とみなす（900p で 2 倍、1440p で 3 倍）。
  return Math.max(1, Math.min(4, Math.floor(2 * Math.min(window.innerWidth / 760, window.innerHeight / 420)) / 2));
}
