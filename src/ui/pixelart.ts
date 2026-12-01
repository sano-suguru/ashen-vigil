// UI のドット絵（枠・地紋・アイコン）。すべてコードで描き、data URL にして CSS から使う。
// 1 画素 = UI の 1 単位。画面では整数倍（--s）に拡大し、ぼかさない。

type RGB = string;

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, col: RGB): void {
  ctx.fillStyle = col;
  ctx.fillRect(x, y, 1, 1);
}

function hash(x: number, y: number, s: number): number {
  let h = (x * 374761393 + y * 668265263 + s * 982451653) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// ---- 枠（9 分割で伸ばす） ----

export interface FrameArt {
  url: string;
  /** 角の大きさ（border-image-slice）。 */
  slice: number;
}

/** 黒鉄の枠。四隅に鋲。 */
function ironFrame(): FrameArt {
  const S = 16, E = 6;
  const [c, ctx] = canvas(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const d = Math.min(x, y, S - 1 - x, S - 1 - y);
      const corner = (x === 0 || x === S - 1) && (y === 0 || y === S - 1);
      if (corner) continue;
      const tl = x + y < S - 1; // 左上側か
      if (d === 0) px(ctx, x, y, '#09080a');
      else if (d === 1) px(ctx, x, y, tl ? '#6b6560' : '#2c292b');
      else if (d === 2) px(ctx, x, y, hash(x, y, 1) < 0.2 ? '#45403e' : '#4f4a47');
      else if (d === 3) px(ctx, x, y, tl ? '#2a2729' : '#5a5450');
      else if (d === 4) px(ctx, x, y, '#09080a');
    }
  // 鋲。
  for (const [x, y] of [[2, 2], [S - 4, 2], [2, S - 4], [S - 4, S - 4]]) {
    px(ctx, x, y, '#c8a860');
    px(ctx, x + 1, y, '#9c8040');
    px(ctx, x, y + 1, '#9c8040');
    px(ctx, x + 1, y + 1, '#5c4a24');
  }
  return { url: c.toDataURL(), slice: E };
}

/** 羊皮紙の縁（焦げた茶の線）。 */
function parchFrame(): FrameArt {
  const S = 12, E = 4;
  const [c, ctx] = canvas(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const d = Math.min(x, y, S - 1 - x, S - 1 - y);
      const corner = (x === 0 || x === S - 1) && (y === 0 || y === S - 1);
      if (corner) continue;
      if (d === 0) px(ctx, x, y, '#2a1f16');
      else if (d === 1) px(ctx, x, y, '#6a5034');
      else if (d === 2) px(ctx, x, y, '#a88a5c');
      else if (d === 3) px(ctx, x, y, '#c4ab7e');
    }
  return { url: c.toDataURL(), slice: E };
}

/** 細い鉄の枠（棒グラフ・小窓）。 */
function thinFrame(): FrameArt {
  const S = 8, E = 3;
  const [c, ctx] = canvas(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const d = Math.min(x, y, S - 1 - x, S - 1 - y);
      const corner = (x === 0 || x === S - 1) && (y === 0 || y === S - 1);
      if (corner) continue;
      const tl = x + y < S - 1;
      if (d === 0) px(ctx, x, y, '#09080a');
      else if (d === 1) px(ctx, x, y, tl ? '#5a5450' : '#2c292b');
      else if (d === 2) px(ctx, x, y, '#09080a');
    }
  return { url: c.toDataURL(), slice: E };
}

// ---- 地紋（くり返す） ----

function ironFill(): string {
  const S = 16;
  const [c, ctx] = canvas(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const h = hash(x, y, 7);
      px(ctx, x, y, h < 0.08 ? '#232125' : h > 0.94 ? '#1a191c' : '#1e1d20');
    }
  return c.toDataURL();
}

function parchFill(): string {
  const S = 64;
  const [c, ctx] = canvas(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const h = hash(x, y, 3);
      let col = '#d2bf96';
      if (h < 0.05) col = '#c6b088';
      else if (h > 0.975) col = '#dac8a2';
      px(ctx, x, y, col);
    }
  return c.toDataURL();
}

// ---- アイコン（文字の絵） ----

const PAL: Record<string, RGB> = {
  k: '#120f0e', // 縁
  w: '#e8dcc0', // 白
  y: '#d8b060', // 金
  Y: '#9c8040', // くすんだ金
  o: '#b07840', // 茶（パン）
  O: '#7a5030', // 濃い茶
  b: '#6a4a2c', // 木の皮
  B: '#8a6a44', // 木口
  g: '#9a9690', // 石
  G: '#6a6764', // 濃い石
  s: '#b8bcc4', // 鉄
  S: '#7a8088', // 濃い鉄
  r: '#a83a2a', // 血
  R: '#6a1e18', // 濃い血
  c: '#7a8090', // 雲
  C: '#a4aab4', // 明るい雲
  u: '#6a8aa8', // 雨
  m: '#d8d0b0', // 月
  e: '#a8b070', // 体力の黄緑
  v: '#5a7a44', // 葉
  V: '#3a5430', // 濃い葉
  p: '#c8c0e0', // 淡い花
};

const ICONS: Record<string, string[]> = {
  food: [
    '..kkkkk..',
    '.kooooOk.',
    'kooyoooOk',
    'koooyooOk',
    'kOooooOOk',
    '.kOOOOOk.',
    '..kkkkk..',
  ],
  wood: [
    '.kkkkkkk.',
    'kbbbbbBBk',
    'kbbbbBYBk',
    'kbbbbbBBk',
    'kbbbbBYBk',
    'kbbbbbBBk',
    '.kkkkkkk.',
  ],
  stone: [
    '...kkk...',
    '..kgggk..',
    '.kggwggk.',
    'kgggggGk.',
    'kggGgGGGk',
    '.kGGGGGk.',
    '..kkkkk..',
  ],
  herb: [
    '...kpk...',
    '..kpwpk..',
    '.kk.kvkk.',
    'kvvkkvvVk',
    '.kvvvvVk.',
    '..kVvVk..',
    '...kkk...',
  ],
  iron: [
    '...kkkkk.',
    '..kssssSk',
    '.kswsssSk',
    'kkkkkkSSk',
    'kssssSkk.',
    'kSSSSSk..',
    'kkkkkk...',
  ],
  heart: [
    '.kk...kk.',
    'krrk.krrk',
    'kwrrkrrRk',
    'krrrrrrRk',
    '.krrrrRk.',
    '..krrRk..',
    '...kRk...',
    '....k....',
  ],
  people: [
    '..kk..kk.',
    '.kwwkkwwk',
    '.kwwkkwwk',
    '..kk..kk.',
    '.kYYkkYYk',
    'kYYYkYYYk',
    'kYYYkYYYk',
  ],
  sun: [
    '...k.k...',
    '.k.kyk.k.',
    '..kyyyk..',
    'kkyyyyykk',
    '..kyyyk..',
    '.k.kyk.k.',
    '...k.k...',
  ],
  moon: [
    '..kkkk...',
    '.kmmmk...',
    'kmmmk....',
    'kmmmk....',
    'kmmmmk..k',
    '.kmmmmkk.',
    '..kkkk...',
  ],
  cloudy: [
    '...kkk...',
    '..kCCCk..',
    '.kkCCCCkk',
    'kCCCCCCCk',
    'kcCCCCCck',
    '.kkkkkkk.',
  ],
  rain: [
    '...kkk...',
    '.kkCCCkk.',
    'kCCCCCCCk',
    'kcccccccK',
    '.kkkkkkk.',
    '.u..u..u.',
    'u..u..u..',
  ],
  storm: [
    '...kkk...',
    '.kkcccKk.',
    'kcccccccK',
    'kccyccccK',
    '.kkykkkk.',
    '...yy....',
    '....y....',
  ],
  fog: [
    '.........',
    'CCCCC.cc.',
    '.........',
    '.cCCCCCC.',
    '.........',
    'cc.CCCCCc',
    '.........',
  ],
  corpse: [
    '.........',
    '..kkkkk..',
    'kkwwwwwkk',
    'kgwwwwwwk',
    'kkwwwwwkk',
    '..kkkkk..',
  ],
  snow: [
    '....w....',
    '.w..w..w.',
    '..w.w.w..',
    'wwwwwwwww',
    '..w.w.w..',
    '.w..w..w.',
    '....w....',
  ],
  cursor: [
    'kk....',
    'kyk...',
    'kyyk..',
    'kyyyk.',
    'kyyk..',
    'kyk...',
    'kk....',
  ],
  stamina: [
    '....kk...',
    '...kyk...',
    '..kyyk...',
    '.kyyyykk.',
    '..kkyyyk.',
    '...kyyk..',
    '...kyk...',
    '...kk....',
  ],
  shield: [
    'kkkkkkk',
    'ksssSSk',
    'ksYYYSk',
    'ksYsYSk',
    '.ksYSk.',
    '.kssSk.',
    '..kSk..',
    '...k...',
  ],
  torch: [
    '..y.y..',
    '.yryy..',
    '.yrrry.',
    '..yry..',
    '..kOk..',
    '..kbk..',
    '..kbk..',
    '..kbk..',
  ],
};

export function iconURL(name: keyof typeof ICONS | string): string {
  const rows = ICONS[name];
  if (!rows) return '';
  const w = Math.max(...rows.map((r) => r.length)), h = rows.length;
  const [c, ctx] = canvas(w, h);
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      const col = PAL[ch] ?? (ch === 'K' ? '#3a3a44' : null);
      if (col) px(ctx, x, y, col);
    }
  });
  return c.toDataURL();
}

const iconCanvases = new Map<string, HTMLCanvasElement>();

/** アイコンを 1 画素 = 1 単位の canvas で返す（画面の上の層に描く行き先の印で使う。§31）。 */
export function iconCanvas(name: string): HTMLCanvasElement | null {
  let c = iconCanvases.get(name);
  if (c) return c;
  const rows = ICONS[name];
  if (!rows) return null;
  const w = Math.max(...rows.map((r) => r.length)), h = rows.length;
  const [cv, ctx] = canvas(w, h);
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const col = row[x] === '.' ? null : PAL[row[x]] ?? (row[x] === 'K' ? '#3a3a44' : null);
      if (col) px(ctx, x, y, col);
    }
  });
  iconCanvases.set(name, cv);
  return cv;
}

export function iconSize(name: string): [number, number] {
  const rows = ICONS[name];
  return rows ? [Math.max(...rows.map((r) => r.length)), rows.length] : [0, 0];
}

/** 照準（マウスカーソル）。 */
function crosshair(): string {
  const [c, ctx] = canvas(11, 11);
  for (const [x, y] of [[5, 0], [5, 1], [5, 2], [5, 8], [5, 9], [5, 10], [0, 5], [1, 5], [2, 5], [8, 5], [9, 5], [10, 5]]) px(ctx, x, y, '#e8dcc0');
  px(ctx, 5, 5, '#c8a860');
  return c.toDataURL();
}

/** 枠と地紋を CSS 変数に流し込む。起動時に一度呼ぶ。 */
export function installPixelArt(): void {
  const root = document.documentElement.style;
  const iron = ironFrame(), parch = parchFrame(), thin = thinFrame();
  root.setProperty('--frame-iron', `url(${iron.url})`);
  root.setProperty('--frame-parch', `url(${parch.url})`);
  root.setProperty('--frame-thin', `url(${thin.url})`);
  root.setProperty('--fill-iron', `url(${ironFill()})`);
  root.setProperty('--fill-parch', `url(${parchFill()})`);
  root.setProperty('--icon-cursor', `url(${iconURL('cursor')})`);
  // カーソルは 2 倍で出す（ブラウザのカーソルは拡大されないため、自前で大きく描く）。
  const big = document.createElement('canvas');
  big.width = big.height = 22;
  const bctx = big.getContext('2d')!;
  bctx.imageSmoothingEnabled = false;
  const img = new Image();
  img.onload = () => {
    bctx.drawImage(img, 0, 0, 22, 22);
    root.setProperty('--crosshair', `url(${big.toDataURL()}) 11 11, crosshair`);
  };
  img.src = crosshair();
}

/** 画面の大きさから UI の拡大率（整数）を決める。 */
export function uiScale(): number {
  // 960×540 を UI の 1 倍の画面とみなす（1080p で 2 倍、ノート PC の画面で 1 倍）。
  return Math.max(1, Math.min(4, Math.floor(Math.min(window.innerWidth / 900, window.innerHeight / 520))));
}
