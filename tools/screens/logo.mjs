// npm run dev の後、一枚のロゴを焼き直す。起動や遊び方のために描画の場所を増やさない。
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.route('**/logo.html', r => r.fulfill({ contentType: 'text/html', body: '<link rel="stylesheet" href="/src/loading.css">' }));
  await page.goto((process.env.BASE_URL || 'http://localhost:5173') + '/logo.html');
  const png = await page.evaluate(drawLogo);
  await writeFile(new URL('../../src/assets/logo.png', import.meta.url), Buffer.from(png, 'base64'));
} finally {
  await browser.close();
}

async function drawLogo() {
  /**
   * タイトル画面の題名（ロゴ）。
   * 題名の文字は Cinzel Decorative を UI の 1 ピクセルのマスで描いてから、
   * 濃淡の境で 0/1 に割ってドットにする（ほかの UI と同じく、にじみのないドット絵になる）。
   * 上に屋根付きの墓地の門（題名の Lychgate）を置き、左右に細い罫を引く。
   * 色は、上が明るく下がくすむ金。輪郭は焦げ茶、右下に黒い影。
   */

  const FONT = "700 30px 'CinzelDeco'";
  const TEXT = 'LYCHGATE';

  /** 門のドット絵。g＝金、d＝暗い金（屋根の面）、.＝なし。 */
  const GATE = [
    '............g............',
    '...........ggg...........',
    '............g............',
    '..........ggggg..........',
    '........ggdddddgg........',
    '......ggdddddddddgg......',
    '....ggdddddddddddddgg....',
    '..ggdddddddddddddddddgg..',
    'ggggggggggggggggggggggggg',
    '...gg...............gg...',
    '...gg...............gg...',
    '...gg...............gg...',
    '...gg...............gg...',
    '...gg...............gg...',
    '..gggg.............gggg..',
  ];

  const OUTLINE = [22, 15, 10];
  const SHADOW = [5, 4, 5];

  /** 上(t=0)から下(t=1)への金。 */
  function gold(t) {
    const c = Math.min(1, Math.max(0, t));
    const band = c > 0.52 && c < 0.6 ? 14 : 0; // 中ほどに細い照り
    return [238 - 64 * c + band, 222 - 86 * c + band, 178 - 108 * c + band];
  }

  await document.fonts.load(FONT, TEXT);
  const W = 240, H = 64;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');

  // 1. 文字を描いて 0/1 に割る
  x.font = FONT;
  x.letterSpacing = '4px';
  const spacing = x.letterSpacing === '4px' ? 4 : 0; // 字間に非対応のブラウザでは 0
  x.textBaseline = 'alphabetic';
  x.fillStyle = '#fff';
  const tw = Math.round(x.measureText(TEXT).width - spacing); // 最後の字の後ろの字間は数えない
  const base = 54, textTop = base - 22; // textTop は大文字の上端（色の濃淡の起点）
  x.fillText(TEXT, Math.round((W - tw) / 2), base);
  const src = x.getImageData(0, 0, W, H).data;
  const mask = new Uint8Array(W * H); // 0＝なし、1＝金、2＝暗い金
  for (let i = 0; i < W * H; i++) mask[i] = src[i * 4 + 3] > 110 ? 1 : 0;

  // 2. 門
  const gw = GATE[0].length, gx = Math.floor((W - gw) / 2), gy = 2;
  GATE.forEach((row, ry) => {
    for (let rx = 0; rx < gw; rx++) {
      const ch = row[rx];
      if (ch !== '.') mask[(gy + ry) * W + gx + rx] = ch === 'd' ? 2 : 1;
    }
  });

  // 3. 左右の罫と菱形（門の軒の高さ）
  const ry = gy + 8, gap = 6, lineLen = 64;
  for (const dir of [-1, 1]) {
    const start = dir < 0 ? gx - gap : gx + gw - 1 + gap;
    for (let k = 0; k < lineLen; k++) mask[ry * W + start + dir * k] = 2;
    const tip = start + dir * (lineLen + 2);
    for (const [dx, dy] of [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1]]) mask[(ry + dy) * W + tip + dx] = 1;
  }

  // 4. 色を塗る：金 → 輪郭 → 影
  const out = x.createImageData(W, H), d = out.data;
  const at = (px, py) => (px >= 0 && py >= 0 && px < W && py < H ? mask[py * W + px] : 0);
  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const m = mask[py * W + px];
      let col = null, a = 255;
      if (m === 1) {
        const inGate = py < gy + GATE.length;
        col = inGate ? gold((py - gy) / GATE.length * 0.7) : gold((py - textTop) / (base - textTop));
      } else if (m === 2) {
        const g = gold(0.75);
        col = [g[0] * 0.55, g[1] * 0.55, g[2] * 0.55];
      } else if (at(px - 1, py) || at(px + 1, py) || at(px, py - 1) || at(px, py + 1)) {
        col = OUTLINE;
      } else if (at(px - 2, py - 2) || at(px - 1, py - 2) || at(px - 2, py - 1)) {
        col = SHADOW; a = 210;
      }
      if (!col) continue;
      const i = (py * W + px) * 4;
      d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = a;
    }
  }
  x.clearRect(0, 0, W, H);
  x.putImageData(out, 0, 0);
  return c.toDataURL().split(',')[1];
}
